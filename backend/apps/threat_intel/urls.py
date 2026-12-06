from django.urls import path
from . import views

urlpatterns = [
    path("status/", views.status_view),
    path("refresh/", views.refresh_view),
    path("check/", views.check_view),
    path("scan-url/", views.scan_url_view),
    path("check-email/", views.check_email_view),
]
