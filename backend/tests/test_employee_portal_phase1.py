import hashlib
from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from apps.awareness.models import TrainingCourse, TrainingProgress, EmployeePhishingReport, AwarenessScoreSnapshot
from apps.organizations.models import Organization, Membership, PhishingCampaign, PhishingTarget

User = get_user_model()


def mk_user(prefix, email=None):
    email = email or f"{prefix}@example.com"
    return User.objects.create_user(username=email, email=email, password="Pass12345!")


def mk_org(name, slug, owner):
    org = Organization.objects.create(name=name, slug=slug, created_by=owner)
    Membership.objects.create(organization=org, user=owner, role="owner")
    return org


def auth(user):
    c = APIClient()
    c.force_authenticate(user=user)
    return c


@pytest.mark.django_db
def test_employee_profile_requires_membership_and_returns_own_data():
    owner = mk_user("owner1")
    emp = mk_user("emp1")
    outsider = mk_user("out1")
    org = mk_org("Acme", "acme-emp1", owner)
    Membership.objects.create(organization=org, user=emp, role="employee")
    c = auth(emp)
    r = c.get(f"/api/v1/organizations/{org.id}/me/profile/")
    assert r.status_code == 200
    data = r.json()
    assert data["employee"]["email"] == emp.email
    assert data["membership"]["role"] == "employee"
    assert "awareness_score" in data
    assert data["awareness_score"]["scoring_version"] == "v1"
    assert "breakdown" in data["awareness_score"]
    c2 = auth(outsider)
    r2 = c2.get(f"/api/v1/organizations/{org.id}/me/profile/")
    assert r2.status_code == 404
    r3 = c.get(f"/api/v1/organizations/{org.id}/me/profile/?user_id={owner.id}")
    assert r3.status_code == 200
    assert r3.json()["employee"]["email"] == emp.email


@pytest.mark.django_db
def test_cross_tenant_isolation_on_training():
    owner = mk_user("owner2")
    emp = mk_user("emp2")
    org1 = mk_org("A", "a-iso", owner)
    org2 = mk_org("B", "b-iso", owner)
    Membership.objects.create(organization=org1, user=emp, role="employee")
    course = TrainingCourse.objects.create(organization=org2, title="Secret", description="", content="", status="published")
    c = auth(emp)
    assert c.get(f"/api/v1/organizations/{org2.id}/me/training/").status_code == 404
    assert c.post(f"/api/v1/organizations/{org2.id}/me/training/{course.id}/complete/", {"acknowledgement": True}, format="json").status_code == 404


@pytest.mark.django_db
def test_training_completion_is_server_validated_and_idempotent():
    owner = mk_user("owner3")
    emp = mk_user("emp3")
    org = mk_org("Acme3", "acme3", owner)
    Membership.objects.create(organization=org, user=emp, role="employee")
    course = TrainingCourse.objects.create(organization=org, title="Phishing 101", description="d", content="c", estimated_duration=2, status="published")
    c = auth(emp)
    r = c.post(f"/api/v1/organizations/{org.id}/me/training/{course.id}/complete/", {}, format="json")
    assert r.status_code == 400
    assert r.json()["code"] == "completion_conditions_not_met"
    r2 = c.post(f"/api/v1/organizations/{org.id}/me/training/{course.id}/complete/", {"acknowledgement": True}, format="json")
    assert r2.status_code == 400
    prog = TrainingProgress.objects.get(organization=org, employee=emp, course=course)
    assert prog.status in ("in_progress", "not_started")
    assert prog.completed_at is None
    prog.started_at = timezone.now() - timedelta(minutes=10)
    prog.save(update_fields=["started_at"])
    r3 = c.post(f"/api/v1/organizations/{org.id}/me/training/{course.id}/complete/", {"acknowledgement": True}, format="json")
    assert r3.status_code == 200
    prog.refresh_from_db()
    assert prog.status == "completed"
    assert prog.progress_percentage == 100
    assert prog.completed_at is not None
    r4 = c.post(f"/api/v1/organizations/{org.id}/me/training/{course.id}/complete/", {"acknowledgement": True}, format="json")
    assert r4.status_code == 200
    assert TrainingProgress.objects.filter(organization=org, employee=emp, course=course).count() == 1


@pytest.mark.django_db
def test_employee_cannot_download_org_reports():
    owner = mk_user("owner4")
    emp = mk_user("emp4")
    org = mk_org("Acme4", "acme4", owner)
    Membership.objects.create(organization=org, user=emp, role="employee")
    c = auth(emp)
    r = c.get(f"/api/v1/organizations/{org.id}/reports/")
    assert r.status_code == 403
    r2 = c.post(f"/api/v1/organizations/{org.id}/reports/generate/", {"type": "security_posture"}, format="json")
    assert r2.status_code == 403


@pytest.mark.django_db
def test_campaign_track_token_invalid_and_expired():
    owner = mk_user("owner5")
    org = mk_org("Acme5", "acme5", owner)
    camp = PhishingCampaign.objects.create(organization=org, name="C", template="password_reset", status="simulated", created_by=owner, expires_at=timezone.now() - timedelta(hours=1))
    raw = "secret-token-123"
    PhishingTarget.objects.create(campaign=camp, email="t@example.com", status="sent", token=raw, token_hash=hashlib.sha256(raw.encode()).hexdigest())
    c = APIClient()
    r = c.get(f"/api/v1/campaigns/track/{raw}/")
    assert r.status_code == 400
    r2 = c.get(f"/api/v1/campaigns/track/bad-token/")
    assert r2.status_code == 400


@pytest.mark.django_db
def test_campaign_track_token_idempotent_and_no_employee_leak():
    owner = mk_user("owner6")
    org = mk_org("Acme6", "acme6", owner)
    camp = PhishingCampaign.objects.create(organization=org, name="C2", template="password_reset", status="simulated", created_by=owner, expires_at=timezone.now() + timedelta(days=1))
    raw = "secret-token-456"
    target = PhishingTarget.objects.create(campaign=camp, email="victim@example.com", status="sent", token=raw, token_hash=hashlib.sha256(raw.encode()).hexdigest())
    c = APIClient()
    r = c.post(f"/api/v1/campaigns/track/{raw}/")
    assert r.status_code == 200
    assert r.json() == {"ok": True}
    target.refresh_from_db()
    assert target.status == "clicked"
    assert target.click_confirmed_at is not None
    r2 = c.post(f"/api/v1/campaigns/track/{raw}/")
    assert r2.status_code == 200
    target.refresh_from_db()
    assert target.status == "clicked"


@pytest.mark.django_db
def test_report_phishing_validation_and_isolation():
    owner = mk_user("owner7")
    emp = mk_user("emp7")
    other = mk_user("other7")
    org = mk_org("Acme7", "acme7", owner)
    org2 = mk_org("Acme7b", "acme7b", owner)
    Membership.objects.create(organization=org, user=emp, role="employee")
    Membership.objects.create(organization=org2, user=other, role="employee")
    c = auth(emp)
    bad = c.post(f"/api/v1/organizations/{org.id}/me/report-phishing/", {"suspicious_url": "not-a-url"}, format="json")
    assert bad.status_code == 400
    ok = c.post(f"/api/v1/organizations/{org.id}/me/report-phishing/", {"subject": "Suspicious", "suspicious_url": "https://evil.example.com", "description": "phish"}, format="json")
    assert ok.status_code == 201
    report_id = ok.json()["id"]
    assert EmployeePhishingReport.objects.filter(id=report_id, organization=org, employee=emp).exists()
    c2 = auth(other)
    assert c2.post(f"/api/v1/organizations/{org.id}/me/report-phishing/", {"subject": "x"}, format="json").status_code == 404
    assert EmployeePhishingReport.objects.filter(organization=org2).count() == 0


@pytest.mark.django_db
def test_awareness_score_snapshot_created_on_completion():
    owner = mk_user("owner8")
    emp = mk_user("emp8")
    org = mk_org("Acme8", "acme8", owner)
    Membership.objects.create(organization=org, user=emp, role="employee")
    course = TrainingCourse.objects.create(organization=org, title="C", description="", content="", estimated_duration=1, status="published")
    c = auth(emp)
    c.post(f"/api/v1/organizations/{org.id}/me/training/{course.id}/complete/", {"acknowledgement": True}, format="json")
    prog = TrainingProgress.objects.get(organization=org, employee=emp, course=course)
    prog.started_at = timezone.now() - timedelta(minutes=10)
    prog.save(update_fields=["started_at"])
    r = c.post(f"/api/v1/organizations/{org.id}/me/training/{course.id}/complete/", {"acknowledgement": True}, format="json")
    assert r.status_code == 200
    assert AwarenessScoreSnapshot.objects.filter(organization=org, employee=emp).exists()
    snap = AwarenessScoreSnapshot.objects.filter(organization=org, employee=emp).latest("calculated_at")
    assert snap.scoring_version == "v1"
    assert isinstance(snap.scoring_breakdown, dict)
