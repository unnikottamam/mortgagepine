---
title: Documents & storage
sidebar_position: 5
---

# Documents & storage

## Upload → extract → review → confirm

1. An agent uploads a file on the contact page (`POST …/contacts/{id}/documents`,
   max 15 MB). It's stored via `services/storage.py` as `PENDING`.
2. The Celery task `extract_document` runs **Claude-vision** extraction
   (`services/extraction.py`) and writes draft fields → `EXTRACTED`. If
   `ANTHROPIC_API_KEY` is blank, it stays `PENDING` for manual entry.
3. The agent reviews/corrects the fields and **confirms** them
   (`PATCH …/documents/{id}`) → `CONFIRMED`. Only confirmed documents feed
   affordability (human in the loop).

The UI polls while a document is `PENDING` so extraction results appear without a
manual refresh.

## Storage backends

`services/storage.py` is pluggable, selected by env:

| Backend | When | Download |
|---|---|---|
| **Local filesystem** | `R2_*` env blank (dev default) | API streams the bytes |
| **Cloudflare R2** (S3-compatible, boto3) | all `R2_*` set | redirect to a short-lived **presigned URL** |

`save_file` / `read_file` / `delete_file` work the same on both;
`signed_url(key)` returns a presigned GET for R2 (TTL `R2_SIGNED_URL_TTL`), or
`None` when the caller must stream.

## Encryption at rest

Optional app-layer **Fernet** encryption (`DOCUMENTS_ENCRYPTION_KEY`, a base64
key). When set, bytes are encrypted before upload (defense in depth on top of
R2's own at-rest encryption). Because a direct signed URL would hand back
ciphertext, encrypted downloads are **API-proxied and decrypted** instead.

## Download path

`GET …/documents/{id}/download` redirects to a signed URL (R2, unencrypted) or
streams the decrypted bytes. It's fronted by a same-origin Next route handler at
`/api/documents/[id]` that keeps the JWT server-side and follows the redirect.
Every download is recorded in the [audit log](./reporting-audit) as
`document.downloaded`.

## Document checklist (planned)

Per-deal required-document checklists with expiry/version tracking, plus a client
light-portal for upload, are a Phase 3 item — see the [Roadmap](../roadmap).
