from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from django.core.management import call_command

from apps.threat_intel.redis_store import get_source_stats, check_domain
from apps.threat_intel.services import (
    scan_url as scan_url_service,
    check_email_breach as check_email_breach_service,
    get_provider_status,
    ThreatIntelError,
)
from .throttles import ThreatIntelScanUserRateThrottle


@api_view(["GET"])
@permission_classes([IsAdminUser])
def status_view(request):
    return Response({
        "feeds": [
            {"source": "openphish", **get_source_stats("openphish")},
            {"source": "urlhaus", **get_source_stats("urlhaus")},
        ],
        "providers": get_provider_status(),
    })


@api_view(["POST"])
@permission_classes([IsAdminUser])
def refresh_view(request):
    """Trigger refresh synchronously (blocks a few seconds). P21.2 will
    move this to Celery."""
    try:
        call_command("refresh_threat_feeds", source="all", verbosity=0)
        return Response({"triggered": True})
    except Exception:
        return Response({"triggered": False}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["GET"])
@permission_classes([IsAdminUser])
def check_view(request):
    """Admin-only check for debugging. Returns whether domain is in feeds.
    Never includes raw domain in response (privacy)."""
    domain = request.query_params.get("domain", "").strip()
    if not domain:
        return Response({"error": "domain required"}, status=400)
    match = check_domain(domain)
    if not match:
        return Response({"matched": False})
    return Response({
        "matched": True,
        "source": match["source"],
        "confidence": match["confidence"],
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([ThreatIntelScanUserRateThrottle])
def scan_url_view(request):
    url = (request.data or {}).get("url")
    deep = bool((request.data or {}).get("deep", False))
    if not isinstance(url, str) or not url.strip():
        return Response({"code": "invalid_input", "message": "url is required"}, status=status.HTTP_400_BAD_REQUEST)
    if len(url) > 2048:
        return Response({"code": "invalid_input", "message": "url is too long"}, status=status.HTTP_400_BAD_REQUEST)
    try:
        result = scan_url_service(url.strip(), deep=deep)
        return Response(result)
    except ValueError as e:
        return Response({"code": "invalid_input", "message": str(e)}, status=status.HTTP_400_BAD_REQUEST)
    except ThreatIntelError as e:
        http_status = status.HTTP_429_TOO_MANY_REQUESTS if e.code == "rate_limited" else status.HTTP_502_BAD_GATEWAY
        return Response({"code": e.code, "message": str(e), "provider_status": e.status_code}, status=http_status)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([ThreatIntelScanUserRateThrottle])
def check_email_view(request):
    email = (request.data or {}).get("email")
    if not isinstance(email, str) or not email.strip():
        return Response({"code": "invalid_input", "message": "email is required"}, status=status.HTTP_400_BAD_REQUEST)
    if len(email) > 254:
        return Response({"code": "invalid_input", "message": "email is too long"}, status=status.HTTP_400_BAD_REQUEST)
    try:
        result = check_email_breach_service(email.strip())
        return Response(result)
    except ValueError as e:
        return Response({"code": "invalid_input", "message": str(e)}, status=status.HTTP_400_BAD_REQUEST)
    except ThreatIntelError as e:
        http_status = status.HTTP_429_TOO_MANY_REQUESTS if e.code == "rate_limited" else status.HTTP_502_BAD_GATEWAY
        return Response({"code": e.code, "message": str(e), "provider_status": e.status_code}, status=http_status)
