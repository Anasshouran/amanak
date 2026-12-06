import os
import uuid

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.billing.models import Plan
from apps.legal.models import LegalDocument, ContractAcceptance
from apps.organizations.models import Organization, Membership
from apps.reports.models import Report

User = get_user_model()


@pytest.fixture
def user(db):
    return User.objects.create_user(email="b2b@test.local", username="b2buser", password="pass12345")


@pytest.fixture
def org(user):
    org = Organization.objects.create(name="Acme", slug=f"acme-{uuid.uuid4().hex[:6]}", created_by=user)
    Membership.objects.create(organization=org, user=user, role="owner")
    return org


@pytest.fixture
def auth_client(user):
    c = APIClient()
    c.force_authenticate(user=user)
    return c


@pytest.mark.django_db
def test_legal_document_by_type():
    LegalDocument.objects.create(
        title="Terms",
        doc_type="tos",
        language="en",
        content_markdown="# Terms",
        version="1.0",
        is_active=True,
    )
    c = APIClient()
    r = c.get("/api/v1/legal/documents/tos/")
    assert r.status_code == 200
    assert r.data["doc_type"] == "tos"
    assert r.data["title"] == "Terms"


@pytest.mark.django_db
def test_legal_accept_contract(auth_client, org):
    doc = LegalDocument.objects.create(
        title="DPA",
        doc_type="dpa",
        language="en",
        content_markdown="# DPA",
        version="1.0",
        is_active=True,
    )
    r = auth_client.post("/api/v1/legal/accept/", {"organization_id": str(org.id), "document_id": doc.id}, format="json")
    assert r.status_code == 201
    assert ContractAcceptance.objects.filter(organization=org, document=doc).count() == 1


@pytest.mark.django_db
def test_enterprise_plans_endpoint():
    Plan.objects.update_or_create(
        id="business",
        defaults={"name_en": "Business", "name_ar": "Business", "currency": "USD", "is_active": True, "audience": "business"},
    )
    Plan.objects.update_or_create(
        id="enterprise",
        defaults={"name_en": "Enterprise", "name_ar": "Enterprise", "currency": "USD", "is_active": True, "audience": "enterprise"},
    )
    c = APIClient()
    r = c.get("/api/v1/billing/enterprise-plans/")
    assert r.status_code == 200
    ids = {p["id"] for p in r.data}
    assert "business" in ids
    assert "enterprise" in ids
    for p in r.data:
        assert "max_seats" in p
        assert "features" in p
        assert "is_custom_pricing" in p


@pytest.mark.django_db
def test_report_generate_and_download(auth_client, org, tmp_path, settings):
    settings.MEDIA_ROOT = str(tmp_path)
    r = auth_client.post(f"/api/v1/organizations/{org.id}/reports/generate/", {"type": "security_posture"}, format="json")
    assert r.status_code == 201
    report_id = r.data["id"]
    report = Report.objects.get(id=report_id)
    assert report.report_type == "security_posture"
    assert report.file_path
    assert os.path.exists(report.file_path)

    dl = auth_client.get(f"/api/v1/organizations/{org.id}/reports/{report_id}/download/")
    assert dl.status_code == 200
