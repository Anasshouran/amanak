from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="LegalDocument",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=200)),
                ("doc_type", models.CharField(choices=[("tos", "Terms of Service"), ("dpa", "Data Processing Agreement"), ("sla", "Service Level Agreement"), ("msa", "Master Service Agreement")], max_length=16)),
                ("language", models.CharField(choices=[("en", "English"), ("ar", "Arabic")], default="en", max_length=8)),
                ("content_markdown", models.TextField()),
                ("version", models.CharField(default="1.0", max_length=32)),
                ("is_active", models.BooleanField(default=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "ordering": ["doc_type", "language", "-updated_at"],
            },
        ),
        migrations.CreateModel(
            name="ContractAcceptance",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("accepted_at", models.DateTimeField(auto_now_add=True)),
                ("ip", models.GenericIPAddressField(blank=True, null=True)),
                ("user_agent", models.CharField(blank=True, max_length=256)),
                ("document", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="acceptances", to="legal.legaldocument")),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="contract_acceptances", to="organizations.organization")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="contract_acceptances", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-accepted_at"],
            },
        ),
        migrations.AddIndex(
            model_name="legaldocument",
            index=models.Index(fields=["doc_type", "language", "is_active"], name="legal_legal_doc_typ_6a4a0e_idx"),
        ),
        migrations.AddIndex(
            model_name="contractacceptance",
            index=models.Index(fields=["organization", "document"], name="legal_contr_organiz_2df1b7_idx"),
        ),
        migrations.AddIndex(
            model_name="contractacceptance",
            index=models.Index(fields=["user", "document"], name="legal_contr_user_id_3f0c2a_idx"),
        ),
    ]
