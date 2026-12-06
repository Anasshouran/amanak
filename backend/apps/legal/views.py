from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import Membership, Organization
from .models import LegalDocument, ContractAcceptance
from .serializers import LegalDocumentSerializer, ContractAcceptanceSerializer, AcceptContractSerializer


class LegalDocumentByTypeView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, doc_type):
        lang = request.query_params.get("lang", "en")
        qs = LegalDocument.objects.filter(doc_type=doc_type, is_active=True)
        # prefer requested language, fallback to any active
        doc = qs.filter(language=lang).order_by("-updated_at").first()
        if not doc:
            doc = qs.order_by("-updated_at").first()
        if not doc:
            return Response({"code": "not_found", "message": "Document not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(LegalDocumentSerializer(doc).data)


class LegalDocumentListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        qs = LegalDocument.objects.filter(is_active=True).order_by("doc_type", "language")
        doc_type = request.query_params.get("type")
        if doc_type:
            qs = qs.filter(doc_type=doc_type)
        return Response(LegalDocumentSerializer(qs, many=True).data)


class AcceptContractView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        ser = AcceptContractSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        org_id = ser.validated_data["organization_id"]
        doc_id = ser.validated_data["document_id"]

        org = get_object_or_404(Organization, pk=org_id, is_active=True)
        # must be a member
        if not Membership.objects.filter(organization=org, user=request.user).exists():
            return Response({"code": "forbidden", "message": "Not a member of this organization."}, status=status.HTTP_403_FORBIDDEN)

        doc = get_object_or_404(LegalDocument, pk=doc_id, is_active=True)
        acceptance, created = ContractAcceptance.objects.get_or_create(
            organization=org,
            user=request.user,
            document=doc,
            defaults={
                "ip": request.META.get("REMOTE_ADDR"),
                "user_agent": (request.META.get("HTTP_USER_AGENT") or "")[:256],
            },
        )
        data = ContractAcceptanceSerializer(acceptance).data
        return Response(data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)
