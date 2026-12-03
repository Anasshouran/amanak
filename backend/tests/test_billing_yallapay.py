"""YallaPaySudan payment creation and webhook handling.

The gateway is always mocked here: no sandbox credentials are required and no
network calls are made.
"""

import json
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.billing.models import Payment, Subscription
from apps.billing.yallapay import YallaPayConfigError, YallaPayRequestError

User = get_user_model()

CREATE_URL = "/api/v1/billing/payments/create/"
WEBHOOK_URL = "/api/v1/billing/webhooks/yallapay/"

AMOUNTS = {"pro": {"monthly": 5000, "yearly": 50000}}


def client_for(user):
    c = APIClient()
    token = RefreshToken.for_user(user)
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return c


@pytest.fixture
def payer(db):
    return User.objects.create_user(
        email="payer@example.com", username="payer", password="passA12345!"
    )


@pytest.fixture
def payer_client(payer):
    return client_for(payer)


def _create_ok(*args, **kwargs):
    return {
        "responseCode": "0",
        "responseMessage": "OK",
        "paymentUrl": "https://checkout.yallapaysudan.com/pay/abc123",
        "paymentReferenceId": "yp-ref-1",
        "currentDate": "2026-12-03",
        "currentTime": "10:00:00",
    }


# ---- create payment ---------------------------------------------------------


@pytest.mark.django_db
def test_create_payment_disabled(payer_client):
    with override_settings(YALLAPAY_ENABLED=False):
        resp = payer_client.post(CREATE_URL, {"plan_id": "pro", "period": "monthly"}, format="json")
    assert resp.status_code == 503
    assert resp.data["code"] == "payment_disabled"
    assert Payment.objects.count() == 0


@pytest.mark.django_db
def test_create_payment_unknown_plan(payer_client):
    with override_settings(YALLAPAY_ENABLED=True, YALLAPAY_PLAN_AMOUNTS=AMOUNTS):
        resp = payer_client.post(CREATE_URL, {"plan_id": "nope", "period": "monthly"}, format="json")
    assert resp.status_code == 404
    assert resp.data["code"] == "not_found"


@pytest.mark.django_db
def test_create_payment_missing_plan_amount(payer_client):
    with override_settings(YALLAPAY_ENABLED=True, YALLAPAY_PLAN_AMOUNTS={}):
        resp = payer_client.post(CREATE_URL, {"plan_id": "pro", "period": "monthly"}, format="json")
    assert resp.status_code == 400
    assert resp.data["code"] == "payment_amount_not_configured"


@pytest.mark.django_db
def test_create_payment_below_gateway_minimum(payer_client):
    with override_settings(
        YALLAPAY_ENABLED=True,
        YALLAPAY_PLAN_AMOUNTS={"pro": {"monthly": 999}},
    ):
        resp = payer_client.post(CREATE_URL, {"plan_id": "pro", "period": "monthly"}, format="json")
    assert resp.status_code == 400
    assert resp.data["code"] == "invalid_amount"


@pytest.mark.django_db
def test_create_payment_rejects_bad_period(payer_client):
    with override_settings(YALLAPAY_ENABLED=True, YALLAPAY_PLAN_AMOUNTS=AMOUNTS):
        resp = payer_client.post(CREATE_URL, {"plan_id": "pro", "period": "weekly"}, format="json")
    assert resp.status_code == 400
    assert resp.data["code"] == "invalid_input"


@pytest.mark.django_db
def test_create_payment_requires_auth():
    resp = APIClient().post(CREATE_URL, {"plan_id": "pro"}, format="json")
    assert resp.status_code in (401, 403)


@pytest.mark.django_db
@override_settings(YALLAPAY_ENABLED=True, YALLAPAY_PLAN_AMOUNTS=AMOUNTS, YALLAPAY_CURRENCY="SDG")
def test_create_payment_success(payer_client, payer):
    with patch("apps.billing.yallapay.create_payment_link", side_effect=_create_ok) as gateway:
        resp = payer_client.post(CREATE_URL, {"plan_id": "pro", "period": "monthly"}, format="json")

    assert resp.status_code == 201
    body = resp.data
    assert body["status"] == "pending"
    assert Decimal(body["amount"]) == Decimal("5000")
    assert body["currency"] == "SDG"
    assert body["payment_url"].startswith("https://")
    assert gateway.call_args.kwargs["amount"] == 5000

    payment = Payment.objects.get(id=body["id"])
    assert payment.user == payer
    assert payment.plan_id == "pro"
    assert payment.provider == "yallapay"
    assert payment.provider_payment_id == "yp-ref-1"
    assert payment.client_reference_id == body["client_reference_id"]


@pytest.mark.django_db
@override_settings(YALLAPAY_ENABLED=True, YALLAPAY_PLAN_AMOUNTS=AMOUNTS)
def test_create_payment_gateway_failure_marks_row_failed(payer_client):
    with patch(
        "apps.billing.yallapay.create_payment_link",
        side_effect=YallaPayRequestError("boom", response_code="99"),
    ):
        resp = payer_client.post(CREATE_URL, {"plan_id": "pro", "period": "monthly"}, format="json")

    assert resp.status_code == 502
    assert resp.data["code"] == "payment_gateway_error"
    payment = Payment.objects.get()
    assert payment.status == "failed"
    assert payment.payment_url == ""


@pytest.mark.django_db
@override_settings(YALLAPAY_ENABLED=True, YALLAPAY_PLAN_AMOUNTS=AMOUNTS)
def test_create_payment_missing_api_key(payer_client):
    with patch(
        "apps.billing.yallapay.create_payment_link",
        side_effect=YallaPayConfigError("no key"),
    ):
        resp = payer_client.post(CREATE_URL, {"plan_id": "pro", "period": "monthly"}, format="json")

    assert resp.status_code == 503
    assert resp.data["code"] == "payment_not_configured"


# ---- webhook ----------------------------------------------------------------


def _pending_payment(user, reference="amanak-ref-1"):
    return Payment.objects.create(
        user=user,
        plan_id="pro",
        period="monthly",
        amount=5000,
        currency="SDG",
        client_reference_id=reference,
        provider="yallapay",
        status="pending",
    )


def _post_webhook(payload, signature="sig", timestamp="1700000000000"):
    body = json.dumps(payload)
    return APIClient().post(
        WEBHOOK_URL,
        data=body,
        content_type="application/json",
        HTTP_YALLAPAY_SIGNATURE=signature,
        HTTP_YALLAPAY_TIMESTAMP=timestamp,
    )


@pytest.mark.django_db
@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_webhook_invalid_signature(payer):
    _pending_payment(payer)
    payload = {"clientReferenceId": "amanak-ref-1", "status": "SUCCESSFUL"}
    with patch("apps.billing.yallapay.verify_webhook_signature", return_value=False):
        resp = _post_webhook(payload)
    assert resp.status_code == 401
    assert Payment.objects.get().status == "pending"


@pytest.mark.django_db
@override_settings(YALLAPAY_WEBHOOK_SECRET="")
def test_webhook_not_configured(payer):
    _pending_payment(payer)
    payload = {"clientReferenceId": "amanak-ref-1", "status": "SUCCESSFUL"}
    resp = _post_webhook(payload)
    assert resp.status_code == 503
    assert resp.json()["code"] == "webhook_not_configured"


@pytest.mark.django_db
@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_webhook_missing_reference(payer):
    payload = {"status": "SUCCESSFUL"}
    with patch("apps.billing.yallapay.verify_webhook_signature", return_value=True):
        resp = _post_webhook(payload)
    assert resp.status_code == 400
    assert resp.json()["code"] == "invalid_payload"


@pytest.mark.django_db
@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_webhook_unknown_reference_is_acknowledged(payer):
    payload = {"clientReferenceId": "does-not-exist", "status": "SUCCESSFUL"}
    with patch("apps.billing.yallapay.verify_webhook_signature", return_value=True):
        resp = _post_webhook(payload)
    assert resp.status_code == 200
    assert resp.json()["code"] == "ignored"


@pytest.mark.django_db
@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_webhook_success_upgrades_subscription(payer):
    payment = _pending_payment(payer)
    payload = {
        "clientReferenceId": payment.client_reference_id,
        "paymentReferenceId": "yp-ref-9",
        "status": "SUCCESSFUL",
    }
    with patch("apps.billing.yallapay.verify_webhook_signature", return_value=True):
        resp = _post_webhook(payload)

    assert resp.status_code == 200
    assert resp.json()["status"] == "successful"

    payment.refresh_from_db()
    assert payment.status == "successful"
    assert payment.provider_payment_id == "yp-ref-9"
    assert payment.applied_at is not None

    sub = Subscription.objects.get(user=payer)
    assert sub.plan_id == "pro"
    assert sub.status == "active"
    assert sub.provider == "yallapay"
    assert sub.provider_subscription_id == "yp-ref-9"
    assert sub.current_period_end > sub.current_period_start


@pytest.mark.django_db
@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_webhook_duplicate_delivery_is_idempotent(payer):
    payment = _pending_payment(payer)
    payload = {
        "clientReferenceId": payment.client_reference_id,
        "paymentReferenceId": "yp-ref-9",
        "status": "SUCCESSFUL",
    }
    with patch("apps.billing.yallapay.verify_webhook_signature", return_value=True):
        first = _post_webhook(payload)
    payment.refresh_from_db()
    applied_at = payment.applied_at
    sub = Subscription.objects.get(user=payer)
    period_end = sub.current_period_end

    with patch("apps.billing.yallapay.verify_webhook_signature", return_value=True):
        second = _post_webhook(payload)

    assert first.status_code == second.status_code == 200
    payment.refresh_from_db()
    sub.refresh_from_db()
    assert Payment.objects.count() == 1
    assert payment.applied_at == applied_at
    assert sub.current_period_end == period_end


@pytest.mark.django_db
@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_webhook_failed_status_does_not_upgrade(payer):
    payment = _pending_payment(payer)
    before = Subscription.objects.get(user=payer).plan_id
    payload = {
        "clientReferenceId": payment.client_reference_id,
        "paymentReferenceId": "yp-ref-bad",
        "status": "FAILED",
    }
    with patch("apps.billing.yallapay.verify_webhook_signature", return_value=True):
        resp = _post_webhook(payload)

    assert resp.status_code == 200
    assert resp.json()["status"] == "failed"
    payment.refresh_from_db()
    assert payment.status == "failed"
    assert payment.applied_at is None
    assert Subscription.objects.get(user=payer).plan_id == before


@pytest.mark.django_db
@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_webhook_failed_after_success_keeps_subscription(payer):
    payment = _pending_payment(payer)
    success = {
        "clientReferenceId": payment.client_reference_id,
        "paymentReferenceId": "yp-ref-9",
        "status": "SUCCESSFUL",
    }
    with patch("apps.billing.yallapay.verify_webhook_signature", return_value=True):
        _post_webhook(success)
        _pending_payment(payer, reference="amanak-ref-2")
        late_failure = {
            "clientReferenceId": payment.client_reference_id,
            "paymentReferenceId": "yp-ref-9",
            "status": "FAILED",
        }
        resp = _post_webhook(late_failure)

    assert resp.status_code == 200
    payment.refresh_from_db()
    assert payment.status == "successful"
    assert Subscription.objects.get(user=payer).plan_id == "pro"


# ---- signature verification -------------------------------------------------


def _sign(secret, timestamp, body):
    import hashlib
    import hmac

    message = (str(timestamp) + ".").encode("utf-8") + body
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_verify_webhook_signature_accepts_valid_hmac():
    import time

    from apps.billing.yallapay import verify_webhook_signature

    body = b'{"status":"SUCCESSFUL"}'
    ts = str(int(time.time() * 1000))
    assert verify_webhook_signature(
        signature=_sign("whsec", ts, body), timestamp=ts, raw_body=body
    )


@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_verify_webhook_signature_rejects_wrong_secret():
    import time

    from apps.billing.yallapay import verify_webhook_signature

    body = b'{"status":"SUCCESSFUL"}'
    ts = str(int(time.time() * 1000))
    assert not verify_webhook_signature(
        signature=_sign("other", ts, body), timestamp=ts, raw_body=body
    )


@override_settings(YALLAPAY_WEBHOOK_SECRET="whsec")
def test_verify_webhook_signature_rejects_stale_timestamp():
    from apps.billing.yallapay import verify_webhook_signature

    body = b'{"status":"SUCCESSFUL"}'
    ts = "1000000000000"  # 2001
    assert not verify_webhook_signature(
        signature=_sign("whsec", ts, body), timestamp=ts, raw_body=body
    )
