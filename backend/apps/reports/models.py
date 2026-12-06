from django.conf import settings
from django.db import models


class Report(models.Model):
    TYPES = [
        ("security_posture", "Security Posture"),
        ("compliance", "Compliance"),
        ("phishing", "Phishing"),
        ("executive", "Executive Summary"),
    ]

    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        related_name="reports",
    )
    report_type = models.CharField(max_length=32, choices=TYPES)
    period_start = models.DateField(null=True, blank=True)
    period_end = models.DateField(null=True, blank=True)
    generated_at = models.DateTimeField(auto_now_add=True)
    generated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="generated_reports",
    )
    file_path = models.CharField(max_length=500, blank=True)
    summary = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-generated_at"]
        indexes = [
            models.Index(fields=["organization", "report_type", "-generated_at"]),
        ]

    def __str__(self):
        return f"{self.organization_id}:{self.report_type}:{self.generated_at.date()}"
