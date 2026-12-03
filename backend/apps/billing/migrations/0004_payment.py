from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("billing", "0003_add_billing_plan_metadata"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="Payment",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("period", models.CharField(choices=[("monthly", "Monthly"), ("yearly", "Yearly")], max_length=8)),
                ("amount", models.DecimalField(decimal_places=2, max_digits=12)),
                ("currency", models.CharField(default="SDG", max_length=8)),
                ("client_reference_id", models.CharField(max_length=128, unique=True)),
                ("provider", models.CharField(default="yallapay", max_length=32)),
                ("provider_payment_id", models.CharField(blank=True, max_length=128)),
                ("status", models.CharField(choices=[("pending", "Pending"), ("successful", "Successful"), ("failed", "Failed"), ("cancelled", "Cancelled"), ("revoked", "Revoked"), ("expired", "Expired"), ("unknown", "Unknown")], default="pending", max_length=16)),
                ("payment_url", models.URLField(blank=True, max_length=2048)),
                ("transaction_date", models.DateField(blank=True, null=True)),
                ("raw_create_response", models.JSONField(blank=True, default=dict)),
                ("raw_webhook_payload", models.JSONField(blank=True, default=dict)),
                ("applied_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("plan", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="payments", to="billing.plan")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="billing_payments", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-created_at"],
            },
        ),
        migrations.AddIndex(
            model_name="payment",
            index=models.Index(fields=["user", "status", "-created_at"], name="billing_pay_user_id_b935bc_idx"),
        ),
        migrations.AddIndex(
            model_name="payment",
            index=models.Index(fields=["provider_payment_id"], name="billing_pay_provide_f843f3_idx"),
        ),
    ]
