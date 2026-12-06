from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("billing", "0004_payment"),
    ]

    operations = [
        migrations.AddField(
            model_name="plan",
            name="max_seats",
            field=models.PositiveIntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="plan",
            name="features",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="plan",
            name="is_custom_pricing",
            field=models.BooleanField(default=False),
        ),
    ]
