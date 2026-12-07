from django.urls import path
from . import views_awareness

urlpatterns = [
    path("<int:campaign_id>/simulate/", views_awareness.campaign_simulate, name="campaign-simulate"),
    # Secure token-only tracking endpoint (no numeric IDs). Prefer this for new campaigns.
    path("track/<str:token>/", views_awareness.campaign_track_token, name="campaign-track-token"),
    # Legacy endpoints (contain numeric IDs) kept for backward compatibility.
    path("<int:campaign_id>/track/<int:target_id>/", views_awareness.campaign_track, name="campaign-track"),
    path("<int:campaign_id>/report/<int:target_id>/", views_awareness.campaign_report, name="campaign-report"),
]
