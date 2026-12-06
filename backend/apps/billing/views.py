import json
import uuid
from decimal import Decimal

from django.conf import settings
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.http import JsonResponse
from dateutil.relativedelta import relativedelta
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response

from .models import Payment, Plan, Subscription
from .serializers import PlanSerializer, SubscriptionSerializer
from .throttles import (
    BillingPaymentUserRateThrottle,
    BillingReadUserRateThrottle,
    BillingWebhookIPRateThrottle,
    BillingWriteUserRateThrottle,
)
from . import yallapay
from common.gating import current_usage, get_limit


class BillingViewSet(viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]
    throttle_classes = [BillingReadUserRateThrottle]

    def get_permissions(self):
        if self.action in ("plans", "enterprise_plans"):
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_authenticators(self):
        if getattr(self, "action", None) in ("plans", "enterprise_plans"):
            return []
        return super().get_authenticators()

    @action(detail=False, methods=["get"], url_path="plans", throttle_classes=[])
    def plans(self, request):
        qs = Plan.objects.filter(is_active=True).order_by("sort_order")
        return Response(PlanSerializer(qs, many=True).data)

    @action(detail=False, methods=["get"], url_path="enterprise-plans", throttle_classes=[])
    def enterprise_plans(self, request):
        qs = Plan.objects.filter(is_active=True, audience__in=["business", "enterprise"]).order_by("sort_order")
        return Response(PlanSerializer(qs, many=True).data)

    @action(detail=False, methods=["get"], url_path="org-usage", throttle_classes=[])
    def org_usage(self, request):
        from .throttles import BillingOrgUsageUserRateThrottle
        throttle = BillingOrgUsageUserRateThrottle()
        if not throttle.allow_request(request, self):
            throttle.log_to_history(request, self)
            return Response({"detail": "Request was throttled."}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        from apps.organizations.models import Membership, Organization
        from django.contrib.auth import get_user_model
        User = get_user_model()

        org_id = request.query_params.get("org_id")
        if not org_id:
            return Response({"code": "invalid_input"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            org = Organization.objects.get(pk=org_id, is_active=True)
        except Exception:
            return Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)
        membership = Membership.objects.filter(organization=org, user=request.user).first()
        if not membership:
            return Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)
        if membership.role != "owner":
            return Response({"code": "forbidden"}, status=status.HTTP_403_FORBIDDEN)

        sub = Subscription.objects.filter(user=request.user, status="active").first()
        plan_id = sub.plan_id if sub and sub.plan_id else ""
        limits = sub.plan.limits if sub and sub.plan else {}
        org_features = limits.get("org_features", {})

        member_count = Membership.objects.filter(organization=org).count()
        device_count = 0
        incident_count = 0
        ai_used = 0
        try:
            from devices.models import Device
            device_count = Device.objects.filter(context_id=org.id).count()
        except Exception:
            pass
        try:
            from incidents.models import Incident
            incident_count = Incident.objects.filter(context_id=org.id).count()
        except Exception:
            pass
        try:
            ai_used = current_usage(request.user, "ai_requests")
        except Exception:
            pass

        max_members = int(org_features.get("max_members", limits.get("seats_included", 10) if False else 10))
        if sub and sub.plan_id == "business":
            max_members = 10
        elif sub and sub.plan_id == "enterprise":
            max_members = -1

        return Response(
            {
                "plan": plan_id,
                "members": {"used": member_count, "limit": max_members if max_members != 10 or plan_id != "business" else (10 if plan_id == "business" else max_members)},
                "devices": {"used": device_count, "limit": -1},
                "incidents": {"used": incident_count, "limit": -1},
                "ai_requests": {"used": ai_used, "limit": int(limits.get("ai_requests_per_month", -1))},
            }
        )

    @action(detail=False, methods=["get"], url_path="subscription")
    def subscription(self, request):
        from apps.billing.signals import ensure_subscription
        sub = ensure_subscription(request.user)
        return Response(SubscriptionSerializer(sub).data)

    @action(detail=False, methods=["post"], url_path="subscription/change", throttle_classes=[BillingWriteUserRateThrottle])
    def change(self, request):
        from apps.billing.signals import ensure_subscription
        sub = ensure_subscription(request.user)
        if sub.provider != "manual":
            return Response({"code": "provider_not_configured"}, status=status.HTTP_400_BAD_REQUEST)
        plan_id = request.data.get("plan_id")
        period = request.data.get("period") or "monthly"
        if period not in ("monthly", "yearly"):
            return Response({"code": "invalid_input"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            plan = Plan.objects.get(pk=plan_id, is_active=True)
        except Plan.DoesNotExist:
            return Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)
        sub.plan = plan
        sub.period = period
        sub.save()
        return Response({"kind": "manual", "checkout_url": None, "subscription": SubscriptionSerializer(sub).data})

    @action(detail=False, methods=["post"], url_path="subscription/cancel", throttle_classes=[BillingWriteUserRateThrottle])
    def cancel(self, request):
        from apps.billing.signals import ensure_subscription
        sub = ensure_subscription(request.user)
        sub.cancel_at_period_end = True
        sub.save()
        return Response(SubscriptionSerializer(sub).data)

    @action(detail=False, methods=["post"], url_path="subscription/resume", throttle_classes=[BillingWriteUserRateThrottle])
    def resume(self, request):
        from apps.billing.signals import ensure_subscription
        sub = ensure_subscription(request.user)
        sub.cancel_at_period_end = False
        sub.save()
        return Response(SubscriptionSerializer(sub).data)

    @action(detail=False, methods=["get"], url_path="usage")
    def usage(self, request):
        features = ["scans", "ai_requests", "awareness_sessions", "monitored_emails", "password_entries", "two_factor_entries", "family_members"]
        out = {}
        for f in features:
            used = current_usage(request.user, f)
            limit = get_limit(request.user, f)
            out[f] = {"used": used, "limit": limit}
        out["ai_enabled"] = bool(get_limit(request.user, "ai_enabled"))
        out["export_enabled"] = bool(get_limit(request.user, "export_enabled"))
        return Response(out)

    @action(
        detail=False,
        methods=["post"],
        url_path="payments/create",
        throttle_classes=[BillingPaymentUserRateThrottle],
    )
    def create_payment(self, request):
        if not getattr(settings, "YALLAPAY_ENABLED", False):
            return Response({"code": "payment_disabled"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        plan_id = request.data.get("plan_id")
        period = request.data.get("period") or "monthly"
        if period not in ("monthly", "yearly"):
            return Response({"code": "invalid_input"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            plan = Plan.objects.get(pk=plan_id, is_active=True)
        except Plan.DoesNotExist:
            return Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)
        if not plan.is_available:
            return Response({"code": "plan_unavailable"}, status=status.HTTP_400_BAD_REQUEST)

        amount = _resolve_yallapay_amount(plan_id, period)
        if amount is None:
            return Response({"code": "payment_amount_not_configured"}, status=status.HTTP_400_BAD_REQUEST)
        if int(amount) < 1000:
            return Response({"code": "invalid_amount"}, status=status.HTTP_400_BAD_REQUEST)

        from apps.billing.signals import ensure_subscription
        sub = ensure_subscription(request.user)
        # Allow first-time payment from manual/free; block if another active external provider owns it.
        if sub.provider not in ("manual", "yallapay"):
            return Response({"code": "provider_not_configured"}, status=status.HTTP_400_BAD_REQUEST)

        client_reference_id = f"amanak-{request.user.id}-{uuid.uuid4().hex[:24]}"
        success_url = request.data.get("success_url") or getattr(settings, "YALLAPAY_SUCCESS_URL", "") or None
        failed_url = request.data.get("failed_url") or getattr(settings, "YALLAPAY_FAILED_URL", "") or None
        description = f"AMANAK {plan.name_en} {period}"

        payment = Payment.objects.create(
            user=request.user,
            plan=plan,
            period=period,
            amount=Decimal(str(amount)),
            currency=getattr(settings, "YALLAPAY_CURRENCY", "SDG"),
            client_reference_id=client_reference_id,
            provider="yallapay",
            status="pending",
            transaction_date=timezone.now().date(),
        )

        try:
            payload = yallapay.create_payment_link(
                amount=int(amount),
                client_reference_id=client_reference_id,
                description=description,
                success_url=success_url,
                failed_url=failed_url,
            )
        except yallapay.YallaPayConfigError as exc:
            payment.status = "failed"
            payment.raw_create_response = {"error": "config"}
            payment.save(update_fields=["status", "raw_create_response", "updated_at"])
            return Response({"code": "payment_not_configured", "message": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except yallapay.YallaPayRequestError as exc:
            payment.status = "failed"
            payment.raw_create_response = {"error": str(exc), "gateway_code": exc.response_code, "payload": exc.payload}
            payment.save(update_fields=["status", "raw_create_response", "updated_at"])
            return Response(
                {"code": "payment_gateway_error", "message": str(exc), "gateway_code": exc.response_code},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        payment.payment_url = payload.get("paymentUrl") or ""
        payment.provider_payment_id = str(payload.get("paymentReferenceId") or "")
        payment.raw_create_response = payload
        payment.save(update_fields=["payment_url", "provider_payment_id", "raw_create_response", "updated_at"])

        return Response(
            {
                "id": payment.id,
                "status": payment.status,
                "plan_id": plan.id,
                "period": payment.period,
                "amount": str(payment.amount),
                "currency": payment.currency,
                "client_reference_id": payment.client_reference_id,
                "payment_url": payment.payment_url,
            },
            status=status.HTTP_201_CREATED,
        )


def _resolve_yallapay_amount(plan_id: str, period: str):
    amounts = getattr(settings, "YALLAPAY_PLAN_AMOUNTS", {}) or {}
    plan_amounts = amounts.get(plan_id) or {}
    value = plan_amounts.get(period)
    if value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _apply_successful_payment(payment: Payment, webhook_payload: dict):
    if payment.status == "successful" and payment.applied_at:
        return payment
    now = timezone.now()
    start = now
    if payment.period == "yearly":
        end = start + relativedelta(years=1)
    else:
        end = start + relativedelta(months=1)

    sub, _ = Subscription.objects.get_or_create(
        user=payment.user,
        defaults={
            "plan": payment.plan,
            "status": "active",
            "period": payment.period,
            "current_period_start": start,
            "current_period_end": end,
            "provider": "yallapay",
        },
    )
    sub.plan = payment.plan
    sub.status = "active"
    sub.period = payment.period
    sub.current_period_start = start
    sub.current_period_end = end
    sub.cancel_at_period_end = False
    sub.provider = "yallapay"
    sub.provider_subscription_id = str(webhook_payload.get("paymentReferenceId") or payment.provider_payment_id or "")
    sub.save()

    payment.status = "successful"
    payment.provider_payment_id = str(webhook_payload.get("paymentReferenceId") or payment.provider_payment_id or "")
    payment.raw_webhook_payload = webhook_payload
    payment.applied_at = now
    payment.save(update_fields=["status", "provider_payment_id", "raw_webhook_payload", "applied_at", "updated_at"])
    return payment


@csrf_exempt
@require_http_methods(["POST"])
def yallapay_webhook(request):
    throttle = BillingWebhookIPRateThrottle()
    if not throttle.allow_request(request, None):
        return JsonResponse({"code": "throttled"}, status=429)

    raw_body = request.body or b""
    signature = request.headers.get("YallaPay-Signature") or request.META.get("HTTP_YALLAPAY_SIGNATURE", "")
    timestamp = request.headers.get("YallaPay-TimeStamp") or request.META.get("HTTP_YALLAPAY_TIMESTAMP", "")

    try:
        ok = yallapay.verify_webhook_signature(signature=signature, timestamp=timestamp, raw_body=raw_body)
    except yallapay.YallaPayConfigError:
        return JsonResponse({"code": "webhook_not_configured"}, status=503)
    if not ok:
        return JsonResponse({"code": "invalid_signature"}, status=401)

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception:
        return JsonResponse({"code": "invalid_payload"}, status=400)

    client_reference_id = str(payload.get("clientReferenceId") or "")
    if not client_reference_id:
        return JsonResponse({"code": "invalid_payload"}, status=400)

    try:
        payment = Payment.objects.select_related("user", "plan").get(client_reference_id=client_reference_id)
    except Payment.DoesNotExist:
        return JsonResponse({"code": "ignored", "reason": "unknown_reference"}, status=200)

    raw_status = str(payload.get("status") or "unknown").strip().upper()
    status_map = {
        "SUCCESSFUL": "successful",
        "FAILED": "failed",
        "CANCELLED": "cancelled",
        "REVOKED": "revoked",
        "EXPIRED": "expired",
    }
    mapped = status_map.get(raw_status, "unknown")

    if mapped == "successful":
        _apply_successful_payment(payment, payload)
        return JsonResponse({"ok": True, "status": "successful"}, status=200)

    if payment.status != "successful":
        payment.status = mapped
        payment.provider_payment_id = str(payload.get("paymentReferenceId") or payment.provider_payment_id or "")
        payment.raw_webhook_payload = payload
        payment.save(update_fields=["status", "provider_payment_id", "raw_webhook_payload", "updated_at"])
    return JsonResponse({"ok": True, "status": mapped}, status=200)
