import pytest
from fastapi import HTTPException

from app.api.deps import is_admin
from app.api.routes import _assert_can_touch_lead
from app.models import Lead, Role, User


def _user(role: Role, uid: str = "u1") -> User:
    return User(id=uid, email=f"{uid}@x.test", role=role, organization_id="o")


def _lead(assignee_id: str | None) -> Lead:
    return Lead(id="l1", organization_id="o", name="Lead", assignee_id=assignee_id)


def test_is_admin_for_owner_and_admin_only():
    assert is_admin(_user(Role.OWNER)) is True
    assert is_admin(_user(Role.ADMIN)) is True
    assert is_admin(_user(Role.AGENT)) is False


def test_admin_can_touch_any_lead():
    admin = _user(Role.OWNER, "admin")
    _assert_can_touch_lead(admin, _lead(assignee_id="someone-else"))  # no raise
    _assert_can_touch_lead(admin, _lead(assignee_id=None))


def test_agent_can_touch_own_or_unowned_lead():
    agent = _user(Role.AGENT, "a1")
    _assert_can_touch_lead(agent, _lead(assignee_id="a1"))  # own — ok
    _assert_can_touch_lead(agent, _lead(assignee_id=None))  # unowned — claimable


def test_agent_cannot_touch_other_agents_lead():
    agent = _user(Role.AGENT, "a1")
    with pytest.raises(HTTPException) as exc:
        _assert_can_touch_lead(agent, _lead(assignee_id="a2"))
    assert exc.value.status_code == 403
