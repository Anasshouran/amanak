"""Role → permission map for organizations (P18.1a).

Kept deliberately small and data-driven so later phases (policies, audit,
billing) can hang more permission names off the same map without touching the
models.
"""

ROLE_PERMISSIONS = {
    "owner": {
        "manage_org",
        "manage_members",
        "manage_billing",
        "view_audit",
        "manage_policies",
        "view_org_reports",
        "generate_org_reports",
        "view_self_portal",
        "report_phishing",
    },
    "admin": {
        "manage_members",
        "view_audit",
        "manage_policies",
        "view_org_reports",
        "generate_org_reports",
        "view_self_portal",
        "report_phishing",
    },
    "analyst": {"view_audit", "view_self_portal", "report_phishing"},
    "employee": {"view_self_portal", "report_phishing"},
    "auditor": {"view_audit", "view_self_portal"},
}


def has_permission(membership, permission: str) -> bool:
    return permission in ROLE_PERMISSIONS.get(membership.role, set())
