"""YallaPaySudan gateway integration (server-side only).

Auth: Bearer token in Authorization header. All secrets come from Django settings
and must never be logged or sent to clients.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from typing import Any, Dict, Optional

import requests
from django.conf import settings


class YallaPayError(Exception):
    """Base error for YallaPay integration."""


class YallaPayConfigError(YallaPayError):
    """Missing or invalid configuration."""


class YallaPayRequestError(YallaPayError):
    """Gateway rejected the request or returned an unexpected response."""

    def __init__(self, message: str, response_code: Optional[str] = None, payload: Any = None):
        super().__init__(message)
        self.response_code = response_code
        self.payload = payload


def _get_settings(name: str, default: str = "") -> str:
    return str(getattr(settings, name, default) or default)


def create_payment_link(
    *,
    amount: int,
    client_reference_id: str,
    description: str = "",
    success_url: Optional[str] = None,
    failed_url: Optional[str] = None,
    commission_paid_by_customer: bool = False,
    timeout: int = 30,
) -> Dict[str, Any]:
    """Create a one-time payment link via YallaPaySudan.

    Returns the parsed JSON response. Raises YallaPayError on failure.
    """
    api_key = _get_settings("YALLAPAY_API_KEY")
    if not api_key:
        raise YallaPayConfigError("YALLAPAY_API_KEY is not configured")

    base_url = _get_settings("YALLAPAY_BASE_URL", "https://gateway-dev.yallapaysudan.com/api/v1").rstrip("/")
    url = f"{base_url}/gateway/generatePaymentLink"

    body: Dict[str, Any] = {
        "amount": int(amount),
        "clientReferenceId": client_reference_id,
        "commissionPaidByCustomer": bool(commission_paid_by_customer),
    }
    if description:
        body["description"] = description[:255]
    if success_url:
        body["paymentSuccessfulRedirectUrl"] = success_url
    if failed_url:
        body["paymentFailedRedirectUrl"] = failed_url

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Accept": "application/json",
        "Content-Type": "application/json",
    }

    try:
        resp = requests.post(url, json=body, headers=headers, timeout=timeout)
    except requests.RequestException as exc:
        raise YallaPayRequestError(f"Network error talking to YallaPay: {exc}") from exc

    try:
        payload = resp.json()
    except ValueError as exc:
        raise YallaPayRequestError(f"Invalid JSON from YallaPay (status {resp.status_code})") from exc

    if resp.status_code >= 400:
        code = str(payload.get("responseCode") or payload.get("code") or resp.status_code)
        msg = payload.get("responseMessage") or payload.get("message") or "YallaPay request failed"
        raise YallaPayRequestError(msg, response_code=code, payload=payload)

    # Success responses still carry responseCode
    response_code = str(payload.get("responseCode") or "0")
    if response_code != "0":
        msg = payload.get("responseMessage") or "YallaPay rejected the request"
        raise YallaPayRequestError(msg, response_code=response_code, payload=payload)

    payment_url = payload.get("paymentUrl") or ""
    if not payment_url.startswith("https://"):
        raise YallaPayRequestError("YallaPay response missing a valid https paymentUrl", payload=payload)

    return payload


def verify_webhook_signature(*, signature: str, timestamp: str, raw_body: bytes) -> bool:
    """Verify YallaPay webhook HMAC-SHA256 signature.

    Signed message is: `"{timestamp}.{raw_body_utf8}"` (timestamp + '.' + raw body bytes).
    Compares in constant time.
    """
    secret = _get_settings("YALLAPAY_WEBHOOK_SECRET")
    if not secret:
        raise YallaPayConfigError("YALLAPAY_WEBHOOK_SECRET is not configured")

    if not signature or not timestamp:
        return False

    # Timestamp freshness: allow 5 minutes in either direction
    try:
        ts_ms = int(str(timestamp).strip())
    except ValueError:
        return False
    now_ms = int(time.time() * 1000)
    if abs(now_ms - ts_ms) > 5 * 60 * 1000:
        return False

    message = (str(timestamp).strip() + ".").encode("utf-8") + raw_body
    computed = hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest().lower()
    provided = str(signature).strip().lower()
    return hmac.compare_digest(computed, provided)
