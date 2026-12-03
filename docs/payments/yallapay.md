# YallaPaySudan payments

Local (SDG) subscriptions are processed through [YallaPaySudan][yp]. The API
key and webhook secret stay on the Django server; the mobile app only receives
a hosted-checkout URL.

## Flow

```
Expo app ──(1) POST /api/v1/billing/payments/create/──▶ Django
   ▲                                                      │
   │                                   (2) generatePaymentLink (server key)
   │                                                      ▼
   └────(3) payment_url ◀────────────────────────── YallaPaySudan
(4) app opens payment_url in the in-app browser
(5) YallaPaySudan ──webhook──▶ Django ──▶ verifies HMAC, upgrades subscription
(6) app re-reads GET /api/v1/billing/subscription/ (redirect is not proof)
```

## Configuration

| Env var | Meaning |
| --- | --- |
| `YALLAPAY_ENABLED` | `true` enables the create-payment endpoint. |
| `YALLAPAY_BASE_URL` | Sandbox: `https://gateway-dev.yallapaysudan.com/api/v1`, production: `https://gateway.yallapaysudan.com/api/v1`. |
| `YALLAPAY_API_KEY` | Merchant token (`test_sk_*` in sandbox, `sk_*` in production). |
| `YALLAPAY_WEBHOOK_SECRET` | Secret used for the `YallaPay-Signature` HMAC. |
| `YALLAPAY_SUCCESS_URL` / `YALLAPAY_FAILED_URL` | Optional absolute HTTPS redirects shown by the checkout. |
| `YALLAPAY_CURRENCY` | `SDG` by default. |
| `YALLAPAY_PLAN_AMOUNTS` | JSON map of plan → period → amount in SDG, e.g. `{"pro":{"monthly":5000,"yearly":50000}}`. Amounts are validated against the gateway minimum of 1000. |

Plan prices in the database remain in USD; `YALLAPAY_PLAN_AMOUNTS` is the
explicit SDG charge for each plan/period and is required before a checkout can
be created.

## Endpoints

### `POST /api/v1/billing/payments/create/`

Authenticated (JWT). Body: `{"plan_id": "pro", "period": "monthly"}`.

Returns `201` with `{id, status, plan_id, period, amount, currency,
client_reference_id, payment_url}`. A `Payment` row is created before the
gateway call so every attempt is auditable, including failures.

Stable error codes:

- `payment_disabled` (503) — `YALLAPAY_ENABLED` is false.
- `plan_unavailable` / `not_found` (400/404).
- `payment_amount_not_configured` / `invalid_amount` (400).
- `payment_not_configured` (503) — missing API key.
- `payment_gateway_error` (502) — gateway rejected or was unreachable.

### `POST /api/v1/billing/webhooks/yallapay/`

Public, CSRF-exempt, IP-throttled. Configure this URL in the YallaPaySudan
dashboard.

- Signature: lowercase hex HMAC-SHA256 of `"<YallaPay-TimeStamp>.<raw body>"`
  keyed with `YALLAPAY_WEBHOOK_SECRET`, header `YallaPay-Signature`.
- Timestamp tolerance: 5 minutes in either direction.
- Statuses: `SUCCESSFUL`, `FAILED`, `CANCELLED`, `REVOKED`, `EXPIRED`.
- Only `SUCCESSFUL` upgrades the subscription (plan, period, provider
  `yallapay`, period start/end) and marks the payment applied. Duplicate
  deliveries are idempotent. A late failure never downgrades an already
  successful payment.
- Unknown `clientReferenceId` is acknowledged with `200 {"code":"ignored"}` so
  the gateway stops retrying.

## Sandbox testing

1. Set `YALLAPAY_ENABLED=true`, the sandbox base URL, a `test_sk_*` key, a
   webhook secret and `YALLAPAY_PLAN_AMOUNTS`.
2. Expose Django over a public HTTPS tunnel and register
   `https://<host>/api/v1/billing/webhooks/yallapay/` in the sandbox dashboard.
3. Create a payment from the app (Upgrade screen) or curl, pay on the hosted
   page, and confirm the `Payment` row becomes `successful` and the user's
   `Subscription` switches to the purchased plan.
4. The automated suite (`backend/tests/test_billing_yallapay.py`) mocks the
   gateway, so it needs no sandbox credentials.

[yp]: https://yallapaysudan.com
