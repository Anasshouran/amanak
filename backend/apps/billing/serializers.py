from rest_framework import serializers
from .models import Plan, Subscription


class PlanSerializer(serializers.ModelSerializer):
    price_sdg = serializers.SerializerMethodField()

    class Meta:
        model = Plan
        fields = (
            "id",
            "name_en",
            "name_ar",
            "price_monthly",
            "price_yearly",
            "price_sdg",
            "currency",
            "limits",
            "is_active",
            "audience",
            "seats_included",
            "max_seats",
            "features",
            "is_custom_pricing",
            "price_note",
            "is_available",
        )

    def get_price_sdg(self, obj):
        from django.conf import settings
        amounts = getattr(settings, "YALLAPAY_PLAN_AMOUNTS", {}) or {}
        plan_amounts = amounts.get(obj.id) or {}
        monthly = plan_amounts.get("monthly")
        yearly = plan_amounts.get("yearly")
        def _norm(v):
            if v is None:
                return None
            try:
                return int(v)
            except (TypeError, ValueError):
                return None
        return {"monthly": _norm(monthly), "yearly": _norm(yearly), "currency": "SDG"}


class SubscriptionSerializer(serializers.ModelSerializer):
    plan = PlanSerializer(read_only=True)

    class Meta:
        model = Subscription
        fields = (
            "id",
            "plan",
            "status",
            "period",
            "current_period_start",
            "current_period_end",
            "cancel_at_period_end",
            "provider",
        )
