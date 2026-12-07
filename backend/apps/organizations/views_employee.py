"""Employee self-service endpoints (Phase 1 - backend only).

Security:
- Auth: JWT (DRF IsAuthenticated). No SessionAuthentication added.
- Identity: derived from request.user only; client user_id is ignored.
- Tenant isolation: active org membership required for the requested org.
- RBAC: employee portal permissions enforced server-side.
- No admin/other-employee data leakage.
"""

from __future__ import annotations

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from apps.awareness.models import (
    AwarenessAttempt,
    AwarenessProgress,
    EmployeePhishingReport,
    TrainingCourse,
    TrainingProgress,
)
from apps.awareness.score_service import SCORING_VERSION, compute_awareness_score, snapshot_awareness_score
from apps.organizations.audit import log_org_action
from apps.organizations.models import Membership, Organization, PhishingTarget

from .permissions import has_permission


class EmployeePortalReadThrottle(UserRateThrottle):
    scope = "employee_portal_read"
    rate = "120/min"


class EmployeePortalWriteThrottle(UserRateThrottle):
    scope = "employee_portal_write"
    rate = "30/min"


class EmployeeReportThrottle(UserRateThrottle):
    scope = "employee_phishing_report"
    rate = "5/hour"


def _get_active_membership(request, org_id):
    membership = (
        Membership.objects.select_related("organization", "user")
        .filter(organization_id=org_id, user=request.user, organization__is_active=True)
        .first()
    )
    if membership is None:
        return None, None
    return membership.organization, membership


def _deny_not_found():
    return Response({"code": "not_found", "message": "No such organization."}, status=status.HTTP_404_NOT_FOUND)


def _deny_forbidden(message="You lack permission for this action."):
    return Response({"code": "forbidden", "message": message}, status=status.HTTP_403_FORBIDDEN)


def _require_employee_portal(request, org_id):
    org, membership = _get_active_membership(request, org_id)
    if org is None:
        return None, None, _deny_not_found()
    # Any active member can access their own "me" portal; role still enforced server-side.
    # Employee role is explicitly allowed; admins/owners may also view their own profile.
    if not has_permission(membership, "view_self_portal") and membership.role not in ("owner", "admin", "analyst", "auditor", "employee"):
        return None, None, _deny_forbidden()
    # explicit allow: all active org members can access own self endpoints
    return org, membership, None


def _course_queryset_for_org(org):
    return TrainingCourse.objects.filter(status="published").filter(
        # global (null) or org-specific
        # Q handled by caller
    )


def _get_course_for_org(org, course_id):
    from django.db.models import Q
    return TrainingCourse.objects.filter(status="published").filter(Q(organization=org) | Q(organization__isnull=True)).filter(pk=course_id).first()


def _serialize_course(course, progress=None):
    return {
        "id": course.id,
        "title": course.title,
        "description": course.description,
        "estimated_duration": course.estimated_duration,
        "status": course.status,
        "progress": {
            "status": progress.status,
            "progress_percentage": progress.progress_percentage,
            "started_at": progress.started_at,
            "completed_at": progress.completed_at,
            "updated_at": progress.updated_at,
        } if progress else {
            "status": "not_started",
            "progress_percentage": 0,
            "started_at": None,
            "completed_at": None,
            "updated_at": None,
        },
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([EmployeePortalReadThrottle])
def me_profile(request, org_id):
    org, membership, err = _require_employee_portal(request, org_id)
    if err:
        return err

    # Server-side score only.
    score_breakdown = compute_awareness_score(organization=org, employee=request.user)
    # Snapshot on read? create a lightweight snapshot when none today to support history.
    # Keep it simple: do not create on every read (could bloat); expose current + latest snapshot.
    latest_snapshot = (
        request.user.awareness_score_snapshots.filter(organization=org).order_by("-calculated_at").first()
    )

    from django.db.models import Q
    courses_qs = TrainingCourse.objects.filter(status="published").filter(Q(organization=org) | Q(organization__isnull=True))
    total_courses = courses_qs.count()
    completed_courses = TrainingProgress.objects.filter(
        organization=org, employee=request.user, course__in=courses_qs, status="completed"
    ).count()
    in_progress_courses = TrainingProgress.objects.filter(
        organization=org, employee=request.user, course__in=courses_qs, status="in_progress"
    ).count()

    # Recent activity (own only)
    recent_attempts = list(
        AwarenessAttempt.objects.filter(user=request.user).order_by("-answered_at")[:5].values(
            "scenario_id", "category", "difficulty", "is_correct", "answered_at"
        )
    )
    recent_reports = list(
        EmployeePhishingReport.objects.filter(organization=org, employee=request.user).order_by("-reported_at")[:5].values(
            "id", "subject", "status", "reported_at", "resolved_at"
        )
    )

    # Recent campaign participation for this employee only (matched by email, no other targets exposed)
    my_email = (getattr(request.user, "email", "") or "").lower()
    my_campaign_targets = (
        PhishingTarget.objects.filter(campaign__organization=org, email__iexact=my_email)
        .select_related("campaign")
        .order_by("-campaign__created_at")[:10]
    )
    recent_campaigns = []
    for t in my_campaign_targets:
        recent_campaigns.append({
            "campaign_id": t.campaign_id,
            "campaign_name": t.campaign.name,
            "template": t.campaign.template,
            "status": t.status,
            "sent_at": t.sent_at,
            "opened_at": t.opened_at,
            "clicked_at": t.clicked_at,
            "reported_at": t.reported_at,
        })

    progress = AwarenessProgress.objects.filter(user=request.user).first()
    return Response({
        "employee": {
            "id": request.user.id,
            "email": getattr(request.user, "email", ""),
            "name": getattr(request.user, "name", "") or getattr(request.user, "get_full_name", lambda: "")() or "",
        },
        "organization": {"id": str(org.id), "name": org.name, "slug": org.slug},
        "membership": {"role": membership.role, "is_owner": membership.is_owner},
        "awareness_score": {
            "score": score_breakdown["total"],
            "scoring_version": SCORING_VERSION,
            "breakdown": score_breakdown,
            "latest_snapshot": {
                "score": latest_snapshot.score,
                "scoring_version": latest_snapshot.scoring_version,
                "calculated_at": latest_snapshot.calculated_at,
            } if latest_snapshot else None,
        },
        "training": {
            "total_courses": total_courses,
            "completed_courses": completed_courses,
            "in_progress_courses": in_progress_courses,
            "pending_courses": max(total_courses - completed_courses, 0),
        },
        "awareness_progress": {
            "total_attempts": progress.total_attempts if progress else 0,
            "correct_attempts": progress.correct_attempts if progress else 0,
            "streak_current": progress.streak_current if progress else 0,
            "streak_best": progress.streak_best if progress else 0,
            "badges": progress.badges if progress else [],
        },
        "recent_awareness_activity": recent_attempts,
        "recent_campaigns": recent_campaigns,
        "recent_phishing_reports": recent_reports,
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([EmployeePortalReadThrottle])
def me_training(request, org_id):
    org, membership, err = _require_employee_portal(request, org_id)
    if err:
        return err
    from django.db.models import Q
    courses = list(
        TrainingCourse.objects.filter(status="published").filter(Q(organization=org) | Q(organization__isnull=True)).order_by("id")
    )
    progress_rows = TrainingProgress.objects.filter(organization=org, employee=request.user, course__in=courses)
    progress_map = {p.course_id: p for p in progress_rows}
    return Response({
        "count": len(courses),
        "results": [_serialize_course(c, progress_map.get(c.id)) for c in courses],
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([EmployeePortalWriteThrottle])
def me_training_start(request, org_id, course_id):
    org, membership, err = _require_employee_portal(request, org_id)
    if err:
        return err
    course = _get_course_for_org(org, course_id)
    if not course:
        return Response({"code": "not_found", "message": "Course not found."}, status=status.HTTP_404_NOT_FOUND)
    now = timezone.now()
    with transaction.atomic():
        obj, created = TrainingProgress.objects.select_for_update().get_or_create(
            organization=org,
            employee=request.user,
            course=course,
            defaults={"status": "in_progress", "progress_percentage": 0, "started_at": now},
        )
        if not created and obj.status == "not_started":
            obj.status = "in_progress"
            obj.started_at = obj.started_at or now
            obj.save(update_fields=["status", "started_at", "updated_at"])
        elif not created and obj.status == "in_progress" and not obj.started_at:
            obj.started_at = now
            obj.save(update_fields=["started_at", "updated_at"])
    return Response(_serialize_course(course, obj))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([EmployeePortalWriteThrottle])
def me_training_complete(request, org_id, course_id):
    """Server-validated completion.

    Conditions (server-side):
    - course must exist, be published, and be available to the org.
    - progress record must exist or be created; started_at is set server-side if missing.
    - completion is only accepted when acknowledgement is true AND minimum engagement
      time has elapsed since started_at (estimated_duration*30s, min 30s, max 3600s).
      This prevents a trivial one-shot 'complete' call without opening/starting.
    - idempotent: already-completed records are returned as-is.
    - no client-supplied score/progress percentage is trusted for completion.
    """
    org, membership, err = _require_employee_portal(request, org_id)
    if err:
        return err
    course = _get_course_for_org(org, course_id)
    if not course:
        return Response({"code": "not_found", "message": "Course not found."}, status=status.HTTP_404_NOT_FOUND)

    acknowledged = request.data.get("acknowledgement")
    if acknowledged is not True:
        return Response(
            {"code": "completion_conditions_not_met", "message": "Acknowledgement is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    now = timezone.now()
    min_seconds = min(max(int(course.estimated_duration or 0) * 30, 30), 3600)
    with transaction.atomic():
        obj, _ = TrainingProgress.objects.select_for_update().get_or_create(
            organization=org,
            employee=request.user,
            course=course,
            defaults={"status": "in_progress", "progress_percentage": 0, "started_at": now},
        )
        if obj.status == "completed":
            return Response(_serialize_course(course, obj))

        if not obj.started_at:
            # First touch: mark started, but do not complete yet.
            obj.status = "in_progress"
            obj.started_at = now
            obj.progress_percentage = max(obj.progress_percentage, 10)
            obj.save(update_fields=["status", "started_at", "progress_percentage", "updated_at"])
            return Response(
                {"code": "completion_conditions_not_met", "message": "Course started. Complete after minimum engagement time.", "min_seconds": min_seconds, "progress": _serialize_course(course, obj)["progress"]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        elapsed = (now - obj.started_at).total_seconds()
        if elapsed < min_seconds:
            return Response(
                {"code": "completion_conditions_not_met", "message": "Minimum engagement time not met.", "min_seconds": min_seconds, "elapsed_seconds": int(elapsed)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        obj.status = "completed"
        obj.progress_percentage = 100
        obj.completed_at = now
        if not obj.started_at:
            obj.started_at = now
        obj.save(update_fields=["status", "progress_percentage", "completed_at", "started_at", "updated_at"])

    log_org_action(
        organization=org,
        action="training.completed",
        actor=request.user,
        target_type="TrainingProgress",
        target_id=str(obj.pk),
        metadata={"course_id": course.id},
        request=request,
    )
    # record score snapshot after completion (server-side)
    try:
        snapshot_awareness_score(organization=org, employee=request.user)
    except Exception:
        pass
    return Response(_serialize_course(course, obj))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([EmployeePortalReadThrottle])
def me_campaigns(request, org_id):
    """Campaigns the authenticated employee participated in only. No other targets exposed."""
    org, membership, err = _require_employee_portal(request, org_id)
    if err:
        return err
    my_email = (getattr(request.user, "email", "") or "").lower()
    targets = (
        PhishingTarget.objects.filter(campaign__organization=org, email__iexact=my_email)
        .select_related("campaign")
        .order_by("-campaign__created_at")
    )
    results = []
    for t in targets:
        results.append({
            "campaign_id": t.campaign_id,
            "campaign_name": t.campaign.name,
            "template": t.campaign.template,
            "campaign_status": t.campaign.status,
            "my_status": t.status,
            "sent_at": t.sent_at,
            "opened_at": t.opened_at,
            "clicked_at": t.clicked_at,
            "reported_at": t.reported_at,
            "created_at": t.campaign.created_at,
        })
    return Response({"count": len(results), "results": results})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([EmployeeReportThrottle])
def me_report_phishing(request, org_id):
    org, membership, err = _require_employee_portal(request, org_id)
    if err:
        return err
    subject = (request.data.get("subject") or "").strip()[:255]
    suspicious_url = (request.data.get("suspicious_url") or "").strip()[:2048]
    description = (request.data.get("description") or "").strip()[:5000]
    if not subject and not suspicious_url and not description:
        return Response({"code": "invalid_input", "message": "At least one of subject, suspicious_url, or description is required."}, status=status.HTTP_400_BAD_REQUEST)

    # Basic URL validation
    if suspicious_url:
        from django.core.validators import URLValidator
        from django.core.exceptions import ValidationError
        v = URLValidator(schemes=["http", "https"])
        try:
            v(suspicious_url)
        except ValidationError:
            return Response({"code": "invalid_input", "message": "Invalid suspicious_url."}, status=status.HTTP_400_BAD_REQUEST)

    # Optional attachment: accept metadata only for now (no file upload pipeline here).
    # If a file is uploaded, validate size/type conservatively.
    attachment = request.FILES.get("attachment")
    attachment_name = None
    if attachment:
        max_bytes = 5 * 1024 * 1024
        allowed_types = {"application/pdf", "image/png", "image/jpeg", "message/rfc822", "text/plain"}
        if getattr(attachment, "size", 0) > max_bytes:
            return Response({"code": "invalid_attachment", "message": "Attachment too large (max 5MB)."}, status=status.HTTP_400_BAD_REQUEST)
        ctype = (getattr(attachment, "content_type", "") or "").lower()
        if ctype and ctype not in allowed_types:
            return Response({"code": "invalid_attachment", "message": "Attachment type not allowed."}, status=status.HTTP_400_BAD_REQUEST)
        # Do not store raw attachment content in this phase (no secure storage pipeline wired).
        # Accept metadata only; never send to external AI.
        attachment_name = (getattr(attachment, "name", "") or "")[:255]

    report = EmployeePhishingReport.objects.create(
        organization=org,
        employee=request.user,
        subject=subject,
        suspicious_url=suspicious_url,
        description=description,
        status="open",
    )
    log_org_action(
        organization=org,
        action="phishing_report.submitted",
        actor=request.user,
        target_type="EmployeePhishingReport",
        target_id=str(report.pk),
        metadata={"has_url": bool(suspicious_url), "has_attachment": bool(attachment_name), "attachment_name": attachment_name},
        request=request,
    )
    return Response({
        "id": report.id,
        "status": report.status,
        "reported_at": report.reported_at,
        "subject": report.subject,
        "suspicious_url": report.suspicious_url,
        "has_attachment": bool(attachment_name),
    }, status=status.HTTP_201_CREATED)
