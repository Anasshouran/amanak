from django.urls import path
from .views import BillingViewSet, yallapay_webhook

urlpatterns = [
    path("plans/", BillingViewSet.as_view({"get": "plans"}), name="billing-plans"),
    path("enterprise-plans/", BillingViewSet.as_view({"get": "enterprise_plans"}), name="billing-enterprise-plans"),
    path("org-usage/", BillingViewSet.as_view({"get": "org_usage"}), name="billing-org-usage"),
    path("subscription/", BillingViewSet.as_view({"get": "subscription"}), name="billing-subscription"),
    path("subscription/change/", BillingViewSet.as_view({"post": "change"}), name="billing-change"),
    path("subscription/cancel/", BillingViewSet.as_view({"post": "cancel"}), name="billing-cancel"),
    path("subscription/resume/", BillingViewSet.as_view({"post": "resume"}), name="billing-resume"),
    path("usage/", BillingViewSet.as_view({"get": "usage"}), name="billing-usage"),
    path("payments/create/", BillingViewSet.as_view({"post": "create_payment"}), name="billing-payment-create"),
    path("webhooks/yallapay/", yallapay_webhook, name="billing-yallapay-webhook"),
]
