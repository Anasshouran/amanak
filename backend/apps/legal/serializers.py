from rest_framework import serializers
from .models import LegalDocument, ContractAcceptance


class LegalDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = LegalDocument
        fields = ["id", "title", "doc_type", "language", "content_markdown", "version", "is_active", "updated_at"]


class ContractAcceptanceSerializer(serializers.ModelSerializer):
    document_type = serializers.CharField(source="document.doc_type", read_only=True)
    document_version = serializers.CharField(source="document.version", read_only=True)
    document_language = serializers.CharField(source="document.language", read_only=True)

    class Meta:
        model = ContractAcceptance
        fields = ["id", "organization", "user", "document", "document_type", "document_version", "document_language", "accepted_at"]
        read_only_fields = ["id", "user", "accepted_at"]


class AcceptContractSerializer(serializers.Serializer):
    organization_id = serializers.UUIDField()
    document_id = serializers.IntegerField()
