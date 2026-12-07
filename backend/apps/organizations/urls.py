"""Organizations API URLs (P18.1a)."""

from django.urls import path

from .views import OrganizationViewSet
from . import views_awareness
from . import views_employee

urlpatterns = [
    # Collection: list + create
    path(
        "",
        OrganizationViewSet.as_view({"get": "list", "post": "create"}),
        name="organization-list",
    ),
    # Accept an invitation (not scoped to an organization id — the token
    # identifies the organization). Declared before the <uuid:pk> routes so
    # "invitations" is never parsed as a UUID.
    path(
        "invitations/accept/",
        OrganizationViewSet.as_view({"post": "accept_invitation"}),
        name="organization-invitation-accept",
    ),
    # Detail: retrieve + update + soft delete
    path(
        "<uuid:pk>/",
        OrganizationViewSet.as_view(
            {"get": "retrieve", "patch": "update", "delete": "destroy"}
        ),
        name="organization-detail",
    ),
    # Members
    path(
        "<uuid:pk>/members/",
        OrganizationViewSet.as_view({"get": "members"}),
        name="organization-members",
    ),
    path(
        "<uuid:pk>/members/invite/",
        OrganizationViewSet.as_view({"post": "invite"}),
        name="organization-member-invite",
    ),
    path(
        "<uuid:pk>/members/<int:user_id>/",
        OrganizationViewSet.as_view(
            {"patch": "member_detail", "delete": "remove_member"}
        ),
        name="organization-member-detail",
    ),
    # Overview (P18.1c2)
    path(
        "<uuid:pk>/overview/",
        OrganizationViewSet.as_view({"get": "overview"}),
        name="organization-overview",
    ),
    # Activity (P18.2)
    path(
        "<uuid:pk>/activity/",
        OrganizationViewSet.as_view({"get": "activity"}),
        name="organization-activity",
    ),
    # Invitations
    path(
        "<uuid:pk>/invitations/",
        OrganizationViewSet.as_view({"get": "invitations"}),
        name="organization-invitations",
    ),
    path(
        "<uuid:pk>/invitations/<int:invitation_id>/",
        OrganizationViewSet.as_view({"delete": "revoke_invitation"}),
        name="organization-invitation-detail",
    ),
    # Audit (P18.4)
    path(
        "<uuid:pk>/audit/",
        OrganizationViewSet.as_view({"get": "audit"}),
        name="organization-audit",
    ),
    path("<uuid:org_id>/campaigns/", views_awareness.org_campaigns, name="organization-campaigns"),

    # Employee self-service (Phase 1)
    path("<uuid:org_id>/me/profile/", views_employee.me_profile, name="org-me-profile"),
    path("<uuid:org_id>/me/training/", views_employee.me_training, name="org-me-training"),
    path("<uuid:org_id>/me/training/<int:course_id>/start/", views_employee.me_training_start, name="org-me-training-start"),
    path("<uuid:org_id>/me/training/<int:course_id>/complete/", views_employee.me_training_complete, name="org-me-training-complete"),
    path("<uuid:org_id>/me/campaigns/", views_employee.me_campaigns, name="org-me-campaigns"),
    path("<uuid:org_id>/me/report-phishing/", views_employee.me_report_phishing, name="org-me-report-phishing"),

    # Reports (B2B)
    path("<uuid:org_id>/reports/", __import__("apps.reports.views", fromlist=["ReportListCreateView"]).ReportListCreateView.as_view(), name="organization-reports"),
    path("<uuid:org_id>/reports/generate/", __import__("apps.reports.views", fromlist=["ReportListCreateView"]).ReportListCreateView.as_view(), name="organization-reports-generate"),
    path("<uuid:org_id>/reports/<int:report_id>/download/", __import__("apps.reports.views", fromlist=["ReportDownloadView"]).ReportDownloadView.as_view(), name="organization-report-download"),
]
