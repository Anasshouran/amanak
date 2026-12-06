from django.urls import path
from .views import ReportListCreateView, ReportDownloadView

urlpatterns = [
    path("", ReportListCreateView.as_view(), name="org-reports"),
    path("<int:report_id>/download/", ReportDownloadView.as_view(), name="org-report-download"),
]
