from django.conf import settings
from django.db import models


class LegalDocument(models.Model):
    DOC_TYPES = [
        ("tos", "Terms of Service"),
        ("dpa", "Data Processing Agreement"),
        ("sla", "Service Level Agreement"),
        ("msa", "Master Service Agreement"),
    ]
    LANGUAGES = [("en", "English"), ("ar", "Arabic")]

    title = models.CharField(max_length=200)
    doc_type = models.CharField(max_length=16, choices=DOC_TYPES)
    language = models.CharField(max_length=8, choices=LANGUAGES, default="en")
    content_markdown = models.TextField()
    version = models.CharField(max_length=32, default="1.0")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["doc_type", "language", "-updated_at"]
        indexes = [
            models.Index(fields=["doc_type", "language", "is_active"]),
        ]

    def __str__(self):
        return f"{self.doc_type}:{self.language}:v{self.version}"


class ContractAcceptance(models.Model):
    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        related_name="contract_acceptances",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="contract_acceptances",
    )
    document = models.ForeignKey(
        LegalDocument,
        on_delete=models.PROTECT,
        related_name="acceptances",
    )
    accepted_at = models.DateTimeField(auto_now_add=True)
    ip = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=256, blank=True)

    class Meta:
        ordering = ["-accepted_at"]
        indexes = [
            models.Index(fields=["organization", "document"]),
            models.Index(fields=["user", "document"]),
        ]

    def __str__(self):
        return f"{self.organization_id}:{self.document_id}:{self.user_id}"
