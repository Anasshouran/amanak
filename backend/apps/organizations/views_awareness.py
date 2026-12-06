import secrets
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response

from .models import Organization, Membership, PhishingCampaign, PhishingTarget
from .serializers import PhishingCampaignSerializer


def _org_member(request, org_id):
    membership = Membership.objects.select_related("organization").filter(
        organization_id=org_id, user=request.user, organization__is_active=True
    ).first()
    if not membership:
        return None, None
    return membership.organization, membership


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
    if not name:
        return Response({"code": "invalid_input", "message": "name is required"}, status=status.HTTP_400_BAD_REQUEST)
    if template not in dict(PhishingCampaign.TEMPLATE_CHOICES):
        return Response({"code": "invalid_input", "message": "invalid template"}, status=status.HTTP_400_BAD_REQUEST)
    if not isinstance(emails, list) or not emails:
        return Response({"code": "invalid_input", "message": "target_emails is required"}, status=status.HTTP_400_BAD_REQUEST)

    campaign = PhishingCampaign.objects.create(
        organization=org,
        name=name[:120],
        template=template,
        status="draft",
        created_by=request.user,
    )
    seen = set()
    for raw in emails[:100]:
        email = str(raw or "").strip().lower()
        if not email or "@" not in email or email in seen:
            continue
        seen.add(email)
        PhishingTarget.objects.create(
            campaign=campaign,
            email=email,
            status="pending",
            token=secrets.token_urlsafe(24),
        )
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

    now = timezone.now()
    campaign.targets.filter(status="pending").update(status="sent", sent_at=now)
    campaign.status = "simulated"
    campaign.save(update_fields=["status"])
    campaign = PhishingCampaign.objects.filter(pk=campaign.pk).prefetch_related("targets").first()
    return Response(PhishingCampaignSerializer(campaign).data)


@api_view(["GET"])
@permission_classes([AllowAny])
def campaign_track(request, campaign_id, target_id):
    target = get_object_or_404(PhishingTarget, pk=target_id, campaign_id=campaign_id)
    token = request.query_params.get("token", "")
    if not token or token != target.token:
        return Response({"code": "invalid_token"}, status=status.HTTP_400_BAD_REQUEST)
    if not target.clicked_at:
        target.clicked_at = timezone.now()
        target.status = "clicked"
        target.save(update_fields=["clicked_at", "status"])
    return Response({"ok": True, "status": target.status, "campaign_id": campaign_id, "target_id": target_id})


@api_view(["POST"])
@permission_classes([AllowAny])
def campaign_report(request, campaign_id, target_id):
    target = get_object_or_404(PhishingTarget, pk=target_id, campaign_id=campaign_id)
    token = request.data.get("token") or request.query_params.get("token", "")
    if not token or token != target.token:
        return Response({"code": "invalid_token"}, status=status.HTTP_400_BAD_REQUEST)
    if not target.reported_at:
        target.reported_at = timezone.now()
        target.status = "reported"
        target.save(update_fields=["reported_at", "status"])
    return Response({"ok": True, "status": target.status})
