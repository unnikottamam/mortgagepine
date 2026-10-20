"""Client portal — email magic-link access with a short-lived session.

Knowing a Contact's `portal_token` only lets you *request* a secure link, which
is emailed to the client's address on file. Clicking it verifies the email and
mints a short-lived session (a few hours) that actually grants access to the
status + document checklist. The long-lived token never exposes data on its own.

Flow:
  GET  /v1/portal/{token}/info          -> org + masked email (for the gate page)
  POST /v1/portal/{token}/request-link  -> email a magic link (always 200)
  POST /v1/portal/verify {code}         -> magic code -> session token
  GET  /v1/portal/me                    -> status + checklist  (session bearer)
  POST /v1/portal/checklist/{id}/upload -> upload a document    (session bearer)
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_portal_token, decode_portal_token
from app.db.base import get_db
from app.models import (
    ApplicantRole,
    ChecklistItem,
    Contact,
    Deal,
    DealApplicant,
    Document,
    DocumentStatus,
    Organization,
)
from app.schemas import (
    ChecklistItemOut,
    PortalDeal,
    PortalInfo,
    PortalSession,
    PortalVerifyIn,
    PortalView,
)
from app.services import audit, checklist, storage
from app.services import email as email_service
from app.workers.tasks import extract_document

router = APIRouter(prefix="/v1/portal", tags=["portal"])

MAX_DOC_BYTES = 15 * 1024 * 1024
_bearer = HTTPBearer(auto_error=False)


def _contact_by_token(db: Session, token: str) -> Contact:
    contact = db.execute(
        select(Contact).where(Contact.portal_token == token)
    ).scalars().first()
    if contact is None:
        raise HTTPException(status_code=404, detail="portal not found")
    return contact


def _mask_email(email: str | None) -> str | None:
    if not email or "@" not in email:
        return None
    name, _, domain = email.partition("@")
    shown = name[0] if name else ""
    return f"{shown}{'*' * max(len(name) - 1, 1)}@{domain}"


def get_portal_contact(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> Contact:
    """Resolve the client from a valid, unexpired portal **session** token."""
    if creds is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="not authenticated")
    contact_id = decode_portal_token(creds.credentials, "session")
    if contact_id is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="session expired")
    contact = db.get(Contact, contact_id)
    if contact is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="session invalid")
    return contact


def _item_out(db: Session, item: ChecklistItem) -> ChecklistItemOut:
    # client_safe: never expose the filename/content to the client — only that a
    # document is on file.
    doc = db.get(Document, item.document_id) if item.document_id else None
    return ChecklistItemOut(**checklist.item_view(item, doc, client_safe=True))


def _is_primary(db: Session, deal_id: str, contact_id: str) -> bool:
    primary = db.execute(
        select(DealApplicant).where(
            DealApplicant.deal_id == deal_id, DealApplicant.role == ApplicantRole.PRIMARY
        )
    ).scalars().first()
    return primary is not None and primary.contact_id == contact_id


def _items_for(db: Session, deal_id: str, contact_id: str) -> list[ChecklistItem]:
    """Items this applicant is responsible for: assigned to them, plus any
    unassigned (deal-level) items if they are the primary applicant."""
    items = db.execute(
        select(ChecklistItem)
        .where(ChecklistItem.deal_id == deal_id)
        .order_by(ChecklistItem.created_at)
    ).scalars().all()
    primary = _is_primary(db, deal_id, contact_id)
    return [
        i
        for i in items
        if i.applicant_contact_id == contact_id or (i.applicant_contact_id is None and primary)
    ]


def _view_for(db: Session, contact: Contact) -> PortalView:
    org = db.get(Organization, contact.organization_id)
    # Deals this person is an applicant on (primary, co-borrower, or guarantor).
    deal_ids = [
        a.deal_id
        for a in db.execute(
            select(DealApplicant).where(DealApplicant.contact_id == contact.id)
        ).scalars().all()
    ]
    deals = (
        db.execute(select(Deal).where(Deal.id.in_(deal_ids)).order_by(Deal.created_at))
        .scalars().all()
        if deal_ids
        else []
    )
    out: list[PortalDeal] = []
    for deal in deals:
        items = _items_for(db, deal.id, contact.id)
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


# --- gate: info + request a magic link + verify ----------------------------

@router.get("/{token}/info", response_model=PortalInfo)
def portal_info(token: str, db: Session = Depends(get_db)) -> PortalInfo:
    """Minimal, non-sensitive info for the sign-in gate (org + masked email)."""
    contact = _contact_by_token(db, token)
    org = db.get(Organization, contact.organization_id)
    return PortalInfo(
        org_name=org.name if org else "",
        email_masked=_mask_email(contact.email),
        has_email=bool(contact.email),
    )


@router.post("/{token}/request-link", status_code=200)
def request_link(token: str, request: Request, db: Session = Depends(get_db)) -> dict:
    """Email a short-lived secure link to the client's address on file.

    Always returns ok (never reveals whether a contact/email exists)."""
    contact = _contact_by_token(db, token)
    if contact.email:
        code = create_portal_token(contact.id, "magic", settings.portal_magic_link_minutes)
        link = f"{settings.web_base_url.rstrip('/')}/portal/{token}/verify?code={code}"
        email_service.send_email(
            contact.email,
            "Your secure document portal link",
            f"<p>Here's your secure link to view your application and upload documents. "
            f"It expires in {settings.portal_magic_link_minutes} minutes.</p>"
            f'<p><a href="{link}">Open my portal</a></p>',
        )
        audit.record(
            db, org_id=contact.organization_id, actor=None, request=request,
            action="portal.link_requested", entity_type="contact", entity_id=contact.id,
            summary=f"Portal magic link emailed to {_mask_email(contact.email)}",
        )
        db.commit()
    return {"ok": True}


@router.post("/verify", response_model=PortalSession)
def verify(payload: PortalVerifyIn, db: Session = Depends(get_db)) -> PortalSession:
    contact_id = decode_portal_token(payload.code, "magic")
    if contact_id is None:
        raise HTTPException(status_code=400, detail="link expired or invalid")
    contact = db.get(Contact, contact_id)
    if contact is None:
        raise HTTPException(status_code=400, detail="link expired or invalid")
    session_token = create_portal_token(contact.id, "session", settings.portal_session_minutes)
    return PortalSession(session_token=session_token, contact_first_name=contact.first_name)


# --- session-gated data + upload -------------------------------------------

@router.get("/me", response_model=PortalView)
def portal_me(
    contact: Contact = Depends(get_portal_contact),
    db: Session = Depends(get_db),
) -> PortalView:
    return _view_for(db, contact)


@router.post("/checklist/{item_id}/upload", response_model=ChecklistItemOut, status_code=201)
async def portal_upload(
    item_id: str,
    request: Request,
    file: UploadFile = File(...),
    contact: Contact = Depends(get_portal_contact),
    db: Session = Depends(get_db),
) -> ChecklistItemOut:
    """Client uploads a file for one checklist item (same pipeline as agent uploads)."""
    item = db.get(ChecklistItem, item_id)
    if item is None or item.organization_id != contact.organization_id:
        raise HTTPException(status_code=404, detail="checklist item not found")
    # The item must be one this applicant is responsible for (assigned to them,
    # or an unassigned deal-level item when they're the primary).
    on_deal = db.execute(
        select(DealApplicant).where(
            DealApplicant.deal_id == item.deal_id, DealApplicant.contact_id == contact.id
        )
    ).scalars().first()
    mine = item.applicant_contact_id == contact.id or (
        item.applicant_contact_id is None and _is_primary(db, item.deal_id, contact.id)
    )
    if on_deal is None or not mine:
        raise HTTPException(status_code=404, detail="checklist item not found")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="empty file")
    if len(data) > MAX_DOC_BYTES:
        raise HTTPException(status_code=413, detail="file too large (max 15 MB)")

    # Replace = new version: supersede the current document (soft delete; the
    # agent can still see it until it's purged ~10 days later).
    replaced = False
    if item.document_id:
        old = db.get(Document, item.document_id)
        if old is not None and old.deleted_at is None:
            old.deleted_at = datetime.now(UTC)
            replaced = True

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
        summary=(
            f"Client {'replaced' if replaced else 'uploaded'} {item.doc_type.value} "
            f"document for “{item.label}” via portal"
        ),
    )
    db.commit()
    db.refresh(item)
    try:
        extract_document.delay(doc.id)
    except Exception:  # noqa: BLE001, S110 - never fail the upload on a broker hiccup
        pass
    return _item_out(db, item)
