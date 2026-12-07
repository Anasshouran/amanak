import hashlib
import secrets

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .audit import log_org_action
from .models import Membership, Organization, PhishingCampaign, PhishingTarget
from .serializers import PhishingCampaignSerializer


class CampaignTrackAnonThrottle(AnonRateThrottle):
    scope = "campaign_track_anon"
    rate = "60/min"


class CampaignReportAnonThrottle(AnonRateThrottle):
    scope = "campaign_report_anon"
    rate = "20/min"


def _hash_token(raw: str) -> str:
    return hashlib.sha256((raw or "").encode("utf-8")).hexdigest()


def _org_member(request, org_id):
    membership = Membership.objects.select_related("organization").filter(
        organization_id=org_id, user=request.user, organization__is_active=True
    ).first()
    if not membership:
        return None, None
    return membership.organization, membership


def _mask_target_for_employee(target: PhishingTarget):
    # Never expose token/hash/email metadata in public responses.
    return {"status": target.status}


def _find_target_by_token(raw_token: str):
    token = (raw_token or "").strip()
    if not token:
        return None
    token_hash = _hash_token(token)
    # Prefer hash match (new/secure). Fallback to legacy plaintext token.
    target = PhishingTarget.objects.select_related("campaign", "campaign__organization").filter(token_hash=token_hash).first()
    if target:
        return target
    return PhishingTarget.objects.select_related("campaign", "campaign__organization").filter(token=token).first()


def _campaign_is_active_for_tracking(campaign: PhishingCampaign):
    if campaign.status not in ("simulated", "draft", "completed"):
        return False
    if campaign.expires_at and campaign.expires_at < timezone.now():
        return False
    # draft campaigns should not be trackable
    if campaign.status == "draft":
        return False
    return True


def _is_probable_scanner(request) -> bool:
    ua = (request.META.get("HTTP_USER_AGENT") or "").lower()
    # Heuristic only. Documented limitation: cannot perfectly distinguish all scanners.
    markers = [
        "bot", "scanner", "crawl", "spider", "proofpoint", "mimecast",
        "defender", "safelinks", "urlscan", "barracuda", "trendmicro",
        "security", "monitor", "preview", "fetch", "headless",
    ]
    return any(m in ua for m in markers)


def _record_audit(target: PhishingTarget, action: str, request, metadata=None):
    try:
        log_org_action(
            organization=target.campaign.organization,
            action=action,
            actor=None,
            target_type="PhishingTarget",
            target_id=str(target.pk),
            metadata=metadata or {},
            request=request,
        )
    except Exception:
        # Audit logging must not break tracking response; failures are server-side.
        pass


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def org_campaigns(request, org_id):
    org, membership = _org_member(request, org_id)
    if org is None:
        return Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)

    if request.method == "GET":
        qs = PhishingCampaign.objects.filter(organization=org).prefetch_related("targets").order_by("-created_at")
        return Response(PhishingCampaignSerializer(qs, many=True).data)

    # POST create
    if membership.role not in ("owner", "admin"):
        return Response({"code": "forbidden"}, status=status.HTTP_403_FORBIDDEN)

    name = (request.data.get("name") or "").strip()
    template = (request.data.get("template") or "password_reset").strip()
    emails = request.data.get("target_emails") or []
    expires_at = request.data.get("expires_at")
    if not name:
        return Response({"code": "invalid_input", "message": "name is required"}, status=status.HTTP_400_BAD_REQUEST)
    if template not in dict(PhishingCampaign.TEMPLATE_CHOICES):
        return Response({"code": "invalid_input", "message": "invalid template"}, status=status.HTTP_400_BAD_REQUEST)
    if not isinstance(emails, list) or not emails:
        return Response({"code": "invalid_input", "message": "target_emails is required"}, status=status.HTTP_400_BAD_REQUEST)

    parsed_expires = None
    if expires_at:
        from django.utils.dateparse import parse_datetime
        parsed_expires = parse_datetime(str(expires_at))
        if parsed_expires is None:
            return Response({"code": "invalid_input", "message": "invalid expires_at"}, status=status.HTTP_400_BAD_REQUEST)
        if timezone.is_naive(parsed_expires):
            parsed_expires = timezone.make_aware(parsed_expires, timezone.get_current_timezone())

    campaign = PhishingCampaign.objects.create(
        organization=org,
        name=name[:120],
        template=template,
        status="draft",
        created_by=request.user,
        expires_at=parsed_expires,
    )
    seen = set()
    for raw in emails[:100]:
        email = str(raw or "").strip().lower()
        if not email or "@" not in email or email in seen:
            continue
        seen.add(email)
        raw_token = secrets.token_urlsafe(32)
        PhishingTarget.objects.create(
            campaign=campaign,
            email=email,
            status="pending",
            token=raw_token,  # legacy compat; also hashed below
            token_hash=_hash_token(raw_token),
        )
    log_org_action(organization=org, action="phishing_campaign.created", actor=request.user, target_type="PhishingCampaign", target_id=str(campaign.pk), metadata={"target_count": campaign.targets.count()}, request=request)
    campaign = PhishingCampaign.objects.filter(pk=campaign.pk).prefetch_related("targets").first()
    return Response(PhishingCampaignSerializer(campaign).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def campaign_simulate(request, campaign_id):
    campaign = get_object_or_404(PhishingCampaign.objects.select_related("organization"), pk=campaign_id)
    membership = Membership.objects.filter(organization=campaign.organization, user=request.user).first()
    if not membership:
        return Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)
    if membership.role not in ("owner", "admin"):
        return Response({"code": "forbidden"}, status=status.HTTP_403_FORBIDDEN)
    if campaign.expires_at and campaign.expires_at < timezone.now():
        return Response({"code": "campaign_expired", "message": "Campaign is expired."}, status=status.HTTP_400_BAD_REQUEST)

    now = timezone.now()
    campaign.targets.filter(status="pending").update(status="sent", sent_at=now)
    campaign.status = "simulated"
    campaign.save(update_fields=["status"])
    log_org_action(organization=campaign.organization, action="phishing_campaign.simulated", actor=request.user, target_type="PhishingCampaign", target_id=str(campaign.pk), metadata={}, request=request)
    campaign = PhishingCampaign.objects.filter(pk=campaign.pk).prefetch_related("targets").first()
    return Response(PhishingCampaignSerializer(campaign).data)


def _handle_track(request, target: PhishingTarget, *, confirm: bool):
    """Shared tracking logic.

    Security model:
    - Token is opaque secret (no numeric IDs required in new endpoint).
    - Campaign expiry/state is validated.
    - Events are idempotent.
    - Automated GET requests are recorded as 'opened' (scanner/prefetch signal) and
      NOT counted as confirmed human click unless confirm=True.
    - confirm=True represents an explicit human interaction signal (e.g. POST/confirm action).

    Limitation (documented): user-agent heuristics cannot perfectly identify all scanners.
    """
    campaign = target.campaign
    if not _campaign_is_active_for_tracking(campaign):
        return Response({"code": "invalid_or_expired"}, status=status.HTTP_400_BAD_REQUEST)

    now = timezone.now()
    scanner = _is_probable_scanner(request)
    with transaction.atomic():
        t = PhishingTarget.objects.select_for_update().select_related("campaign", "campaign__organization").get(pk=target.pk)
        meta = dict(t.interaction_meta or {})
        events = list(meta.get("events") or [])
        # Idempotent event recording (bounded)
        def add_event(kind):
            if len(events) < 20:
                events.append({"kind": kind, "at": now.isoformat(), "scanner": scanner})

        if confirm and not scanner:
            # Confirmed human interaction.
            if not t.click_confirmed_at:
                t.click_confirmed_at = now
            if not t.clicked_at:
                t.clicked_at = now
            if t.status not in ("reported",):
                t.status = "clicked"
            add_event("confirmed_click")
            meta["last_confirmed_at"] = now.isoformat()
        else:
            # Open/prefetch/scanner or non-confirmed GET.
            if not t.opened_at:
                t.opened_at = now
            # Do not downgrade reported/clicked.
            if t.status in ("pending", "sent"):
                t.status = "opened"
            add_event("open")
            meta["last_opened_at"] = now.isoformat()

        meta["events"] = events
        t.interaction_meta = meta
        update_fields = ["interaction_meta", "status", "opened_at", "clicked_at", "click_confirmed_at"]
        t.save(update_fields=update_fields)
        action = "phishing_target.clicked" if (confirm and not scanner) else "phishing_target.opened"
        _record_audit(t, action, request, metadata={"scanner_heuristic": scanner, "confirmed": bool(confirm and not scanner)})

    # Do not leak employee/campaign details.
    return Response({"ok": True})


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@throttle_classes([CampaignTrackAnonThrottle])
def campaign_track_token(request, token):
    """Secure token-only tracking endpoint (no numeric IDs in URL)."""
    target = _find_target_by_token(token)
    if not target:
        return Response({"code": "invalid_token"}, status=status.HTTP_400_BAD_REQUEST)
    confirm = request.method == "POST" or request.query_params.get("confirm") == "1"
    return _handle_track(request, target, confirm=confirm)


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([CampaignTrackAnonThrottle])
def campaign_track(request, campaign_id, target_id):
    """Legacy endpoint kept for backward compatibility.

    Contains numeric IDs in URL (legacy). Prefer /api/v1/campaigns/track/<token>/.
    """
    target = get_object_or_404(PhishingTarget.objects.select_related("campaign", "campaign__organization"), pk=target_id, campaign_id=campaign_id)
    token = request.query_params.get("token", "")
    if not token:
        return Response({"code": "invalid_token"}, status=status.HTTP_400_BAD_REQUEST)
    # constant-time compare against hash or legacy token
    token_hash = _hash_token(token)
    ok = (target.token_hash and secrets.compare_digest(target.token_hash, token_hash)) or secrets.compare_digest(target.token or "", token)
    if not ok:
        return Response({"code": "invalid_token"}, status=status.HTTP_400_BAD_REQUEST)
    # Legacy behavior: GET marks clicked (backward compat for existing tests/links).
    # The secure token-only endpoint uses scanner-safe open/confirm model.
    campaign = target.campaign
    if not _campaign_is_active_for_tracking(campaign):
        return Response({"code": "invalid_or_expired"}, status=status.HTTP_400_BAD_REQUEST)
    now = timezone.now()
    with transaction.atomic():
        t = PhishingTarget.objects.select_for_update().get(pk=target.pk)
        if not t.clicked_at:
            t.clicked_at = now
            t.click_confirmed_at = t.click_confirmed_at or now
            t.status = "clicked"
            meta = dict(t.interaction_meta or {})
            events = list(meta.get("events") or [])
            if len(events) < 20:
                events.append({"kind": "legacy_get_click", "at": now.isoformat()})
            meta["events"] = events
            t.interaction_meta = meta
            t.save(update_fields=["clicked_at", "click_confirmed_at", "status", "interaction_meta"])
            _record_audit(t, "phishing_target.clicked_legacy", request, metadata={"legacy": True})
    return Response({"ok": True, "status": "clicked", "campaign_id": campaign_id, "target_id": target_id})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([CampaignReportAnonThrottle])
def campaign_report(request, campaign_id, target_id):
    target = get_object_or_404(PhishingTarget.objects.select_related("campaign", "campaign__organization"), pk=target_id, campaign_id=campaign_id)
    token = (request.data.get("token") or request.query_params.get("token") or "").strip()
    if not token:
        return Response({"code": "invalid_token"}, status=status.HTTP_400_BAD_REQUEST)
    token_hash = _hash_token(token)
    ok = (target.token_hash and secrets.compare_digest(target.token_hash, token_hash)) or secrets.compare_digest(target.token or "", token)
    if not ok:
        return Response({"code": "invalid_token"}, status=status.HTTP_400_BAD_REQUEST)
    if not _campaign_is_active_for_tracking(target.campaign):
        return Response({"code": "invalid_or_expired"}, status=status.HTTP_400_BAD_REQUEST)
    now = timezone.now()
    with transaction.atomic():
        t = PhishingTarget.objects.select_for_update().get(pk=target.pk)
        if not t.reported_at:
            t.reported_at = now
            t.status = "reported"
            t.save(update_fields=["reported_at", "status"])
            _record_audit(t, "phishing_target.reported", request, metadata={})
    return Response({"ok": True, "status": "reported"})
