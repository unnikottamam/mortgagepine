"""Public client portal (token-gated, no login).

A client opens /portal/<token> (resolved from Contact.portal_token) to see their
application status and document checklist, and to upload the requested files —
which flow into the same extraction/review pipeline as agent uploads.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import get_db
from app.models import ChecklistItem, Contact, Deal, Document, DocumentStatus, Organization
from app.schemas import ChecklistItemOut, PortalDeal, PortalView
from app.services import audit, checklist, storage
from app.workers.tasks import extract_document

router = APIRouter(prefix="/v1/portal", tags=["portal"])

MAX_DOC_BYTES = 15 * 1024 * 1024


def _contact_by_token(db: Session, token: str) -> Contact:
    contact = db.execute(
        select(Contact).where(Contact.portal_token == token)
    ).scalars().first()
    if contact is None:
        raise HTTPException(status_code=404, detail="portal not found")
    return contact


def _item_out(db: Session, item: ChecklistItem) -> ChecklistItemOut:
    doc = db.get(Document, item.document_id) if item.document_id else None
    return ChecklistItemOut(**checklist.item_view(item, doc))


@router.get("/{token}", response_model=PortalView)
def portal_view(token: str, db: Session = Depends(get_db)) -> PortalView:
    contact = _contact_by_token(db, token)
    org = db.get(Organization, contact.organization_id)
    deals = db.execute(
        select(Deal)
        .where(Deal.organization_id == contact.organization_id, Deal.contact_id == contact.id)
        .order_by(Deal.created_at)
    ).scalars().all()
    out: list[PortalDeal] = []
    for deal in deals:
        items = db.execute(
            select(ChecklistItem)
            .where(ChecklistItem.deal_id == deal.id)
            .order_by(ChecklistItem.created_at)
        ).scalars().all()
        out.append(
            PortalDeal(
                deal_id=deal.id,
                stage=deal.stage.value,
                product=deal.product,
                items=[_item_out(db, i) for i in items],
            )
        )
    return PortalView(
        contact_first_name=contact.first_name,
        org_name=org.name if org else "",
        deals=out,
    )


@router.post("/{token}/checklist/{item_id}/upload", response_model=ChecklistItemOut, status_code=201)
async def portal_upload(
    token: str,
    item_id: str,
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> ChecklistItemOut:
    """Client uploads a file for one checklist item (same pipeline as agent uploads)."""
    contact = _contact_by_token(db, token)
    item = db.get(ChecklistItem, item_id)
    if item is None or item.organization_id != contact.organization_id:
        raise HTTPException(status_code=404, detail="checklist item not found")
    # The item must belong to one of this client's own deals.
    deal = db.get(Deal, item.deal_id)
    if deal is None or deal.contact_id != contact.id:
        raise HTTPException(status_code=404, detail="checklist item not found")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="empty file")
    if len(data) > MAX_DOC_BYTES:
        raise HTTPException(status_code=413, detail="file too large (max 15 MB)")

    key = storage.save_file(contact.organization_id, file.filename or "document", data)
    doc = Document(
        organization_id=contact.organization_id,
        contact_id=contact.id,
        doc_type=item.doc_type,
        filename=file.filename or "document",
        content_type=file.content_type,
        storage_key=key,
        status=DocumentStatus.PENDING,
    )
    db.add(doc)
    db.flush()
    item.document_id = doc.id
    audit.record(
        db, org_id=contact.organization_id, actor=None, request=request,
        action="document.uploaded", entity_type="document", entity_id=doc.id,
        summary=f"Client uploaded {item.doc_type.value} document “{doc.filename}” via portal",
    )
    db.commit()
    db.refresh(item)
    try:
        extract_document.delay(doc.id)
    except Exception:  # noqa: BLE001, S110 - never fail the upload on a broker hiccup
        pass
    return _item_out(db, item)
