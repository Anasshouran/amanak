import os
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.audit import log_org_action
from apps.organizations.models import Membership, Organization
from apps.organizations.permissions import has_permission
from .models import Report
from .services import generate_report


def _get_org_for_user(org_id, user):
    org = get_object_or_404(Organization, pk=org_id, is_active=True)
    membership = Membership.objects.filter(organization=org, user=user).first()
    if not membership:
        # 404 to avoid leaking existence
        return None, None, Response({"code": "not_found", "message": "No such organization."}, status=status.HTTP_404_NOT_FOUND)
    return org, membership, None


class ReportListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, org_id):
        org, membership, err = _get_org_for_user(org_id, request.user)
        if err:
            return err
        if not has_permission(membership, "view_org_reports"):
            return Response({"code": "forbidden", "message": "You lack permission for this action."}, status=status.HTTP_403_FORBIDDEN)
        qs = Report.objects.filter(organization=org).order_by("-generated_at")
        data = [{
            "id": r.id,
            "report_type": r.report_type,
            "period_start": r.period_start,
            "period_end": r.period_end,
            "generated_at": r.generated_at,
            "generated_by": r.generated_by_id,
            "file_name": os.path.basename(r.file_path) if r.file_path else "",
            "summary": r.summary,
        } for r in qs[:100]]
        return Response({"count": qs.count(), "results": data})

    def post(self, request, org_id):
        org, membership, err = _get_org_for_user(org_id, request.user)
        if err:
            return err
        if not has_permission(membership, "generate_org_reports"):
            return Response({"code": "forbidden", "message": "Only authorized org admins can generate reports."}, status=status.HTTP_403_FORBIDDEN)

        report_type = (request.data.get("type") or request.data.get("report_type") or "").strip()
        if report_type not in {c[0] for c in Report.TYPES}:
            return Response({"code": "invalid_input", "message": "Invalid report type."}, status=status.HTTP_400_BAD_REQUEST)
        period_start = parse_date(str(request.data.get("period_start"))) if request.data.get("period_start") else None
        period_end = parse_date(str(request.data.get("period_end"))) if request.data.get("period_end") else None

        try:
            report = generate_report(org, report_type, generated_by=request.user, period_start=period_start, period_end=period_end)
        except ValueError as e:
            return Response({"code": "invalid_input", "message": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"code": "report_generation_failed", "message": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        log_org_action(
            organization=org,
            action="report.generated",
            actor=request.user,
            target_type="Report",
            target_id=str(report.pk),
            metadata={"report_type": report.report_type},
            request=request,
        )
        return Response({
            "id": report.id,
            "report_type": report.report_type,
            "period_start": report.period_start,
            "period_end": report.period_end,
            "generated_at": report.generated_at,
            "file_name": os.path.basename(report.file_path),
            "summary": report.summary,
        }, status=status.HTTP_201_CREATED)


class ReportDownloadView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, org_id, report_id):
        org, membership, err = _get_org_for_user(org_id, request.user)
        if err:
            return err
        if not has_permission(membership, "view_org_reports"):
            return Response({"code": "forbidden", "message": "You lack permission for this action."}, status=status.HTTP_403_FORBIDDEN)
        report = get_object_or_404(Report, pk=report_id, organization=org)
        if not report.file_path or not os.path.exists(report.file_path):
            return Response({"code": "not_found", "message": "Report file not found."}, status=status.HTTP_404_NOT_FOUND)
        log_org_action(
            organization=org,
            action="report.downloaded",
            actor=request.user,
            target_type="Report",
            target_id=str(report.pk),
            metadata={"report_type": report.report_type},
            request=request,
        )
        return FileResponse(open(report.file_path, "rb"), as_attachment=True, filename=os.path.basename(report.file_path))
