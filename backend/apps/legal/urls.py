from django.urls import path
from .views import LegalDocumentByTypeView, LegalDocumentListView, AcceptContractView

urlpatterns = [
    path("documents/", LegalDocumentListView.as_view(), name="legal-documents"),
    path("documents/<str:doc_type>/", LegalDocumentByTypeView.as_view(), name="legal-document-by-type"),
    path("accept/", AcceptContractView.as_view(), name="legal-accept"),
]
