import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.organizations.models import Organization, Membership, PhishingCampaign, PhishingTarget

User = get_user_model()


@pytest.mark.django_db
def test_org_admin_can_create_and_simulate_campaign():
    owner = User.objects.create_user(username="owner@example.com", email="owner@example.com", password="Pass12345!")
    org = Organization.objects.create(name="Acme", slug="acme", created_by=owner)
    Membership.objects.create(organization=org, user=owner, role="owner")

    c = APIClient()
    c.force_authenticate(user=owner)

    r = c.post(f"/api/v1/organizations/{org.id}/campaigns/", {
        "name": "Password reset test",
        "template": "password_reset",
        "target_emails": ["employee@test.com", "employee2@test.com"],
    }, format="json")
    assert r.status_code == 201
    data = r.json()
    assert data["status"] == "draft"
    assert len(data["targets"]) == 2
    assert data["stats"]["total"] == 2

    campaign_id = data["id"]
    r2 = c.post(f"/api/v1/campaigns/{campaign_id}/simulate/")
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["status"] == "simulated"
    assert all(t["status"] == "sent" for t in d2["targets"])

    target = d2["targets"][0]
    r3 = c.get(f"/api/v1/campaigns/{campaign_id}/track/{target['id']}/?token={target['token']}")
    assert r3.status_code == 200
    assert r3.json()["status"] == "clicked"

    # detail/list reflects clicked
    r4 = c.get(f"/api/v1/organizations/{org.id}/campaigns/")
    assert r4.status_code == 200
    got = [x for x in r4.json() if x["id"] == campaign_id][0]
    assert got["stats"]["clicked"] == 1


@pytest.mark.django_db
def test_member_cannot_create_campaign():
    owner = User.objects.create_user(username="o2@example.com", email="o2@example.com", password="Pass12345!")
    member = User.objects.create_user(username="m2@example.com", email="m2@example.com", password="Pass12345!")
    org = Organization.objects.create(name="Beta", slug="beta", created_by=owner)
    Membership.objects.create(organization=org, user=owner, role="owner")
    Membership.objects.create(organization=org, user=member, role="employee")

    c = APIClient()
    c.force_authenticate(user=member)
    r = c.post(f"/api/v1/organizations/{org.id}/campaigns/", {
        "name": "x",
        "template": "password_reset",
        "target_emails": ["employee@test.com"],
    }, format="json")
    assert r.status_code == 403
