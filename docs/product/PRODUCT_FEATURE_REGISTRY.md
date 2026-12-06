# AMANAK Product Feature Registry

> Living registry. Status is based on repository evidence (code/routes/tests), not marketing claims.
> Last updated: 2026-12-06

## Status legend (catalog-aligned)
- **VERIFIED**: manually acceptance-tested with evidence.
- **REPORTED_COMPLETE**: implemented in code and/or tests pass, but manual acceptance evidence not recorded yet.
- **NEEDS_TESTING**: implemented but requires validation.
- **IN_PROGRESS**: actively being built.
- **PLANNED**: not implemented yet.
- **BLOCKED**: cannot proceed due to dependency/decision.
- **DEPRECATED**: replaced or should not be used.

## Registry

| Feature ID | Product | Feature | Repo paths (primary) | Tests / checks | Status | Evidence / notes |
|---|---|---|---|---|---|---|
| AUTH-001 | Core/Web+Mobile | Email/password registration & login (JWT) | `backend/apps/accounts/`, `backend/config/urls.py`, `apps/web/src/pages/Login.tsx`, `apps/web/src/pages/Register.tsx`, `apps/mobile/src/app/(auth)/` | `backend/tests/test_auth.py` (and related), web/mobile tests passing | REPORTED_COMPLETE | JWT auth endpoints under `/api/v1/auth/`; web+mobile login/register screens present. |
| AUTH-002 | Core/Web+Mobile | 2FA (TOTP) setup/verify/backup codes | `backend/apps/two_factor/`, `apps/web/src/pages/TwoFactor.tsx`, `apps/mobile/src/app/(tabs)/2fa.tsx` | `backend/tests/test_two_factor.py`, web/mobile typecheck+tests | REPORTED_COMPLETE | 2FA endpoints under `/api/v1/two-factor/`; QR/secret + verify flows in web/mobile. |
| SEC-001 | Core/Web+Mobile | URL/message scan (rule-based scanner) | `backend/apps/scanner/`, `apps/web/src/pages/Scanner.tsx`, `apps/mobile/src/app/(tabs)/scanner.tsx` | `backend/tests/test_scanner.py`, `tests/security/test_rules.py` | REPORTED_COMPLETE | Scan API `/api/v1/scan/*`; web/mobile scanner UI wired to API. |
| SEC-002 | Core/Web+Mobile | Threat intelligence lookups (Safe Browsing / VirusTotal / XposedOrNot) | `backend/apps/threat_intel/services.py`, `backend/apps/threat_intel/views.py`, `apps/web/src/pages/Scanner.tsx`, `apps/web/src/pages/BreachMonitor.tsx`, `apps/mobile/src/app/(tabs)/scanner.tsx`, `apps/mobile/src/app/(tabs)/breach.tsx` | `backend/tests/test_threat_intel.py` (mocked), web/mobile tests passing | REPORTED_COMPLETE | Real provider lookups wired; depends on API keys. No-key fallback returns friendly unavailable/no_providers_configured handling. |
| SEC-003 | Core/Web+Mobile | Breach monitoring (email checks) | `backend/apps/breach_monitor/`, `apps/web/src/pages/BreachMonitor.tsx`, `apps/mobile/src/app/(tabs)/breach.tsx` | `backend/tests/test_breach_monitor.py` | REPORTED_COMPLETE | Breach monitor APIs under `/api/v1/breach/`; UI shows results/history. |
| VAULT-001 | Core/Mobile+Web | Password vault (encrypted storage) | `backend/apps/password_vault/`, `apps/web/src/pages/PasswordVault.tsx`, `apps/mobile/src/app/(tabs)/passwords.tsx`, `apps/mobile/src/crypto/` | `backend/tests/test_password_vault.py` | REPORTED_COMPLETE | Vault API under `/api/v1/password-vault/`; client-side crypto used in mobile vault flows. |
| ORG-001 | B2B/Web | Organizations, memberships, invitations, roles | `backend/apps/organizations/`, `apps/web/src/pages/OrgDashboard.tsx`, `apps/web/src/pages/Organizations.tsx` | org-related backend tests | REPORTED_COMPLETE | Org APIs under `/api/v1/organizations/`; dashboard/members/invite/audit UI present. |
| ORG-002 | B2B/Web | Org security dashboard (score/KPIs/incidents/devices) | `backend/apps/organizations/`, `backend/apps/security_score/`, `apps/web/src/pages/OrgDashboard.tsx` | web/org tests, backend org tests | REPORTED_COMPLETE | Dashboard shows KPIs and tables; role-gated views. |
| B2B-001 | B2B/Web+Backend | Phishing simulation campaigns (no real email sending) | `backend/apps/organizations/models.py`, `backend/apps/organizations/views_awareness.py`, `backend/apps/organizations/urls.py`, `apps/web/src/pages/OrgAwareness.tsx` | `backend/tests/test_org_phishing_campaigns.py` | REPORTED_COMPLETE | Campaign create/list/simulate/track endpoints; web `/org/awareness` UI; tracking updates `clicked`. Simulation only. |
| B2B-002 | B2B/Backend | Legal documents + contract acceptance (ToS/DPA/SLA/MSA) | `backend/apps/legal/`, `backend/config/urls.py` | `backend/tests/test_b2b_commercial.py` | REPORTED_COMPLETE | `/api/v1/legal/documents/`, `/api/v1/legal/documents/{type}/`, `/api/v1/legal/accept/`. |
| B2B-003 | B2B/Backend | Organization reports (security/compliance/phishing/executive PDF) | `backend/apps/reports/`, `backend/apps/organizations/urls.py` | `backend/tests/test_b2b_commercial.py` | REPORTED_COMPLETE | Report generation/list/download endpoints under `/api/v1/organizations/{id}/reports/`. |
| BILL-001 | Commercial/Web+Mobile+Backend | Plans/subscriptions + YallaPay integration (local gateway) | `backend/apps/billing/`, `apps/web/src/pages/Pricing.tsx`, `apps/web/src/pages/Billing.tsx`, `apps/mobile/src/app/upgrade.tsx` | `backend/tests/test_billing.py` | REPORTED_COMPLETE | YallaPay create-payment + webhook implemented; SDG display supported; live payments require real gateway secrets/config. |
| FAM-001 | Family | Family workspace (create/manage family group) | `backend/apps/family/`, `apps/web/src/pages/Family.tsx`, `apps/mobile/src/app/` (family-related screens) | backend family tests / smoke | REPORTED_COMPLETE | Family app/API exists (`/api/v1/family/`); web/mobile family screens present. Needs manual acceptance evidence. |
| FAM-002 | Family | Family invitations and member management | `backend/apps/family/`, `apps/web/src/pages/Family.tsx` | backend family tests / manual | REPORTED_COMPLETE | Invitation/member management flows exist in code; manual acceptance evidence not recorded. |
| AI-001 | AI | AI security assistant chat/guidance | `backend/apps/ai_assistant/`, `apps/web/src/pages/AIAssistant.tsx`, `apps/web/src/pages/Chat.tsx`, `apps/mobile/src/app/(tabs)/ai-chat.tsx` | `backend/tests/test_ai_assistant.py` | REPORTED_COMPLETE | AI endpoints under `/api/v1/ai/`; web/mobile chat UI wired. Live responses depend on provider config/keys. |
| AI-002 | AI | Explain scan results (AI explanation) | `backend/apps/ai_assistant/`, `apps/web/src/pages/Scanner.tsx` | AI assistant tests (partial coverage) | REPORTED_COMPLETE | Scanner UI includes explain action; depends on AI provider availability/policy. |
| BILL-002 | B2B Billing | Enterprise plans endpoint & B2B plan metadata | `backend/apps/billing/models.py`, `backend/apps/billing/views.py`, `backend/apps/billing/urls.py` | `backend/tests/test_b2b_commercial.py` | REPORTED_COMPLETE | `/api/v1/billing/enterprise-plans/` returns business/enterprise plans with `max_seats/features/is_custom_pricing`. |
| LEG-001 | B2B Legal | Legal docs + digital contract acceptance (API) | `backend/apps/legal/`, `backend/config/urls.py` | `backend/tests/test_b2b_commercial.py` | REPORTED_COMPLETE | ToS/DPA/SLA/MSA retrieval + acceptance records implemented; public web/mobile legal UI still limited. |
| REP-001 | B2B Reports | PDF security/compliance/phishing/executive reports (API) | `backend/apps/reports/`, `backend/apps/organizations/urls.py` | `backend/tests/test_b2b_commercial.py` | REPORTED_COMPLETE | Report generation/list/download implemented; org dashboard report UI not fully surfaced yet. |
| MOB-IOS-001 | Mobile | iOS app release (App Store) | `apps/mobile/`, `apps/mobile/eas.json` | manual | PLANNED | Expo codebase supports iOS, but App Store signing/release pipeline and store listing not completed. |
| BILL-PLAY-001 | Billing | Google Play Billing (subscriptions/in-app) | (none) | none | PLANNED | No Google Play Billing integration in code; current mobile checkout uses YallaPay web flow. |
| OPS-CELERY-001 | Ops/Backend | Background jobs (Celery workers/beat) | `backend/` (no active Celery config in settings) | none | PLANNED | No Celery app/settings/task pipeline configured in current settings; async jobs not productionized. |
| ENT-SSO-001 | Enterprise | SSO/SAML/OIDC enterprise login | (none) | none | PLANNED | No SSO/SAML implementation found in backend/apps or web/mobile auth flows. |

## Next entries to add (backlog)
- Awareness training content/courses model (beyond phishing simulation)
- Mobile org-admin awareness/reporting UI
- Feature flags / plan entitlement enforcement per feature
- Public legal pages in web UI (currently API-backed)
- Report download UI in web org dashboard
- Manual acceptance test evidence per REPORTED_COMPLETE feature (to promote to VERIFIED)
