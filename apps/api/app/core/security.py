from __future__ import annotations

from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

from app.core.config import settings


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), password_hash.encode())
    except ValueError:
        return False


def create_access_token(user_id: str, organization_id: str) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": user_id,
        "org": organization_id,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError:
        return None


# --- Teammate invite tokens (emailed set-password link) --------------------

def create_invite_token(user_id: str, days: int = 7) -> str:
    now = datetime.now(UTC)
    payload = {"sub": user_id, "typ": "invite", "iat": now, "exp": now + timedelta(days=days)}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_invite_token(token: str) -> str | None:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError:
        return None
    if payload.get("typ") != "invite":
        return None
    return payload.get("sub")


# --- Client-portal tokens (email magic link + short-lived session) ---------

def create_portal_token(contact_id: str, typ: str, minutes: int) -> str:
    """Signed, expiring token for the client portal. `typ` is 'magic' (emailed,
    single-use-ish, short) or 'session' (set as a cookie after verification)."""
    now = datetime.now(UTC)
    payload = {
        "sub": contact_id,
        "typ": typ,
        "iat": now,
        "exp": now + timedelta(minutes=minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_portal_token(token: str, expected_typ: str) -> str | None:
    """Return the contact id if the token is valid, unexpired, and the right type."""
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError:
        return None
    if payload.get("typ") != expected_typ:
        return None
    return payload.get("sub")
