# AMANAK Product Feature Registry

**Document:** Product Feature Registry
**Project:** AMANAK — أمانك
**Version:** 1.0
**Date:** 2026-12-06
**Companion document:** [`AMANAK_MASTER_PRODUCT_CATALOG_2027.md`](AMANAK_MASTER_PRODUCT_CATALOG_2027.md)
**Status:** Working baseline — verified against the repository, not against marketing copy

---

## 1. Purpose

This registry is the **source of truth for what AMANAK actually implements**. It links every
product feature to the code that implements it, the API that exposes it, the tests that exercise
it, and the security documentation that covers it.

The 2027 catalog describes the **vision**. This registry describes the **current reality**. A
catalog claim may only be presented to a customer, investor, or auditor after it has a row here
with an evidence-backed status.

---

## 2. Status definitions

| Status | Meaning in this registry |
|---|---|
| `VERIFIED` | Implementation exists and the referenced automated tests pass in the audit run below. |
| `REPORTED_COMPLETE` | Implementation or artifact exists, but this audit did not independently execute a test that proves the end-to-end behavior (e.g. native device, deployed infrastructure, E2E suite not run). |
| `NEEDS_TESTING` | Implementation exists but either has no direct automated coverage or depends on native/manual validation that is still pending. |
| `NEEDS_SECURITY_REVIEW` | Implementation exists and handles sensitive data or trust boundaries, but no completed security review was found for that specific surface. |
| `IN_PROGRESS` | Work exists in the working tree but is not committed, or is explicitly mid-phase. |
| `PLANNED` | No implementation found. Approved for future development or offered only as a commercial service. |
| `BLOCKED` | Cannot proceed because of an unresolved dependency. |
| `DEPRECATED` | No longer supported. |

> `VERIFIED` in this document means **implementation + passing automated acceptance tests**. It
> does not replace manual product acceptance or a dedicated security review, which are tracked
> separately in the catalog's acceptance criteria.

---

## 3. Audit method and baseline

| Item | Value |
|---|---|
| Repository | `swnamhmd/amanak` (local working tree) |
| Branch | `master` |
| Baseline commit | `be33b38` — `feat(web): fix and test B2B reports & legal pages` |
| Working tree | Clean at the time of this revision (see §7). |
| Backend tests | `POSTGRES_HOST=127.0.0.1 pytest -q` from the repository root (see §3.1) |
| Web tests | `npm test -w @amanak/web` → **244 passed / 66 files** (includes the two new B2B page tests) |
| Mobile tests | `npm test -w @amanak/mobile` → **137 passed / 36 files** |
| E2E (Playwright) | Specs present, **not executed** in this audit → `REPORTED_COMPLETE` |
| Native device tests | Not executed → push, biometric, QR, and store release are `NEEDS_TESTING` |
| Deployed infrastructure | No production deployment found in release notes → infra rows are `REPORTED_COMPLETE` |

The full suite must be run from the repository root (see `AGENTS.md`); running it from `backend/`
collects only part of the suite.

### 3.1 Backend test run

<!-- BACKEND-BASELINE:START -->
| Item | Value |
|---|---|
| Command | `POSTGRES_HOST=127.0.0.1 pytest -q --create-db` (run from the repository root) |
| Result | **759 passed, 2 warnings in 358.73s (0:05:58)** |
| Exit code | `0` |
| Test database | Dropped and recreated from migrations (clean `--create-db`) |
| Includes | `backend/tests/` (backend logic), `tests/security/` (scanner, analyzers, ReDoS, isolation), and the 4 committed B2B commercial tests |
| Not included | Playwright E2E, native device tests, deployed-infrastructure checks |
<!-- BACKEND-BASELINE:END -->

---

## 4. Summary by status

<!-- STATUS-SUMMARY:START -->
| Status | Count |
|---|---|
| `VERIFIED` | 93 |
| `REPORTED_COMPLETE` | 16 |
| `NEEDS_TESTING` | 3 |
| `NEEDS_SECURITY_REVIEW` | 1 |
| `IN_PROGRESS` | 2 |
| `PLANNED` | 30 |
| `BLOCKED` | 0 |
| `DEPRECATED` | 0 |
| **Total** | **145** |
<!-- STATUS-SUMMARY:END -->

---

## 5. Registry

### 5.1 Identity and access — `ACC`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| ACC-01 | Personal | Registration with email verification. Creates user + default subscription. | `backend/accounts/views.py` (`register`, `verify_email`), `backend/accounts/serializers.py` | `POST /api/v1/auth/register/`, `GET/POST /api/v1/auth/verify-email/` | `backend/tests/test_auth.py` | `docs/security/enumeration-protection.md` | `VERIFIED` | Free | Views and serializers exist; auth tests pass. |
| ACC-02 | Personal | Login, short-lived JWT access tokens, rotating refresh tokens, logout blacklist. | `backend/accounts/views.py` (`login`, `refresh_token`, `logout`), `backend/config/settings.py` (`SIMPLE_JWT`) | `POST /api/v1/auth/login/`, `/refresh-token/`, `/logout/` | `backend/tests/test_auth.py` | `docs/security/security-baseline.md` | `VERIFIED` | All plans | JWT settings present; rotation/blacklist tests pass. |
| ACC-03 | Personal | Password reset request + confirm with expiring token. | `backend/accounts/views.py` (`password_reset_request`, `password_reset_confirm`) | `POST /api/v1/auth/password-reset-request/`, `/password-reset-confirm/` | `backend/tests/test_auth.py` | `docs/security/enumeration-protection.md` | `VERIFIED` | All plans | Token flow implemented; tests pass. |
| ACC-04 | Personal / Business | Account inventory (service, username, notes, sharing scope) with owner isolation. | `backend/accounts/views.py` (`AccountViewSet`), `backend/accounts/models.py` (`Account`), `backend/common/context.py` | `GET/POST /api/v1/accounts/`, `GET/PATCH/DELETE /api/v1/accounts/{id}/` | `backend/tests/test_isolation.py`, `backend/tests/test_sharing.py`, `backend/tests/test_context.py` | `docs/decisions/ADR-0017-resource-sharing.md` | `VERIFIED` | Free / Pro / Business | Owner-scoped CRUD; cross-user and context tests pass. |
| ACC-05 | Personal | Session list, login activity feed, and revoke-all-sessions. | `backend/accounts/views.py` (`me_sessions`, `me_activity`, `revoke_all_sessions`), `backend/accounts/models.py` (`LoginEvent`) | `GET /api/v1/me/sessions/`, `POST /api/v1/me/sessions/revoke-all/`, `GET /api/v1/me/activity/` | `backend/tests/test_me_endpoints.py`, `apps/web/e2e/security-activity.spec.ts` | `docs/security/enumeration-protection.md` | `VERIFIED` | Pro / Family / Business | Backend tests pass; web activity page has an E2E spec (not run). |
| ACC-06 | Personal | Suspicious login detection (new device, repeated failures) with alerts, email, and push. | `backend/accounts/compromise.py`, `backend/accounts/models.py` (`LoginEvent`, `SessionAlert`) | `GET /api/v1/me/alerts/`, `POST /api/v1/me/alerts/{id}/read/` | `backend/tests/test_compromise.py` | `docs/security/security-baseline.md` | `VERIFIED` | Pro / Family / Business | Detection logic and alert endpoints tested. |
| ACC-07 | Personal | One-time personal data export (JSON) with expiry and secret exclusion. | `backend/accounts/views.py` (`me_export`, `me_export_download`) | `POST /api/v1/me/export/`, `GET /api/v1/me/export/{token}/` | `backend/tests/test_me_endpoints.py` | `docs/security/security-baseline.md` | `VERIFIED` | Pro / Family / Business | One-time, TTL, owner-scope, and secret-exclusion tests pass. |
| ACC-08 | Personal | Profile preferences (display name, locale) with strict field allow-list. | `backend/accounts/views.py` (`me`), `backend/accounts/serializers/` | `GET/PATCH /api/v1/me/` | `backend/tests/test_me_endpoints.py` | `docs/security/enumeration-protection.md` | `VERIFIED` | All plans | Self-promotion and email-change attempts are rejected by tests. |
| ACC-09 | Personal | Account-invitation acceptance/decline (organization seats). | `backend/accounts/views_invitations.py`, `backend/accounts/models.py` (`Invitation`) | `GET /api/v1/me/invitations/`, `POST /api/v1/me/invitations/{id}/accept/`, `/decline/` | `backend/tests/test_invitations_ui.py`, `backend/tests/test_organizations.py` | `docs/security/cross-tenant-isolation.md` | `VERIFIED` | Business / Enterprise | Invitation accept/decline flows tested; cross-tenant tests pass. |

### 5.2 Personal security — `PER`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| PER-01 | Personal | Dashboard with account, device, open-incident counts and security score. | `backend/security_score/views.py` (`dashboard`), `apps/web/src/pages/Dashboard.tsx`, `apps/mobile/src/app/(tabs)/dashboard.tsx` | `GET /api/v1/dashboard/` | `backend/tests/test_security_score.py`, `apps/web/e2e/dashboard.spec.ts`, `apps/mobile/src/components/__tests__/ScoreCard.test.tsx` | `docs/security/security-baseline.md` | `VERIFIED` | Free | Aggregate endpoint tested; web/mobile unit tests pass. |
| PER-02 | Personal | Security score computation and daily snapshot history (7/30/90 days). | `backend/security_score/` (`views.py`, `services.py`, `models.py`, `signals.py`) | `GET/POST /api/v1/dashboard/security-score/`, `GET /api/v1/dashboard/security-score/history/` | `backend/tests/test_security_score.py`, `backend/tests/test_score_history.py` | `docs/security/security-baseline.md` | `VERIFIED` | Free / Pro | Score and gap-filled history tested. |
| PER-03 | Personal | Offline deterministic URL phishing scanner (no network, no AI). | `backend/scanner/`, `security-engine/analyzers/url_analyzer.py`, `security-engine/rules/url/` | `POST /api/v1/scan/url` | `backend/tests/test_scanner.py`, `tests/security/test_rules.py`, `tests/security/test_analyzers.py`, `tests/security/test_redos.py` | `docs/security/scanner-rules.md` | `VERIFIED` | Free / Pro | Rules, analyzers, ReDoS, and API tests pass; ruleset version `2026.10.1`. |
| PER-04 | Personal | Offline deterministic message phishing scanner (links, urgency, credential requests). | `backend/scanner/`, `security-engine/analyzers/message_analyzer.py`, `security-engine/rules/message/` | `POST /api/v1/scan/message` | `backend/tests/test_scanner.py`, `tests/security/test_rules.py` | `docs/security/scanner-rules.md` | `VERIFIED` | Free / Pro | Message rules and API tests pass. |
| PER-05 | Personal | Scan history, owner-scoped, with redacted preview and evidence cap. | `backend/scanner/models.py`, `backend/scanner/views.py` (`history`), `security-engine/redact.py` | `GET /api/v1/scan/history` | `backend/tests/test_scanner_isolation.py`, `tests/security/test_evidence_cap.py`, `apps/web/e2e/scanner.spec.ts` | `docs/security/scanner-rules.md` | `VERIFIED` | Free / Pro | Isolation and evidence-cap tests pass. |
| PER-06 | Personal | Device inventory (name, platform, last seen), owner- and context-scoped. | `backend/devices/` | `GET/POST /api/v1/devices/`, `GET/PATCH/DELETE /api/v1/devices/{id}/` | `backend/tests/test_isolation.py`, `backend/tests/test_org_dashboard.py` | `docs/decisions/ADR-0017-resource-sharing.md` | `VERIFIED` | Free / Pro / Business | CRUD and cross-user isolation tested. |
| PER-07 | Personal | Incident history: report, update, resolve. | `backend/incidents/` | `GET/POST /api/v1/incidents/`, `GET/PATCH/DELETE /api/v1/incidents/{id}/` | `backend/tests/test_isolation.py`, `backend/tests/test_org_dashboard.py` | `docs/security/security-baseline.md` | `VERIFIED` | Free / Pro / Business | Owner-scoped CRUD and org context tested. |
| PER-08 | Personal | In-app notification inbox, read state, and per-category preferences. | `backend/apps/notifications/` (`models.py`, `views.py`) | `GET /api/v1/notifications/`, `POST /api/v1/notifications/{id}/read/`, `/mark-all-read/`, `GET/PATCH /api/v1/notifications/preferences/` | `backend/tests/test_me_endpoints.py`, `backend/tests/test_advanced_admin.py` | `docs/security/security-baseline.md` | `VERIFIED` | All plans | Preferences and inbox behavior tested; push is separate (PER-09). |
| PER-09 | Personal | Expo push notifications for breach hits, family alerts, and session alerts. | `backend/apps/notifications/push.py`, `signals_push.py`, `apps/mobile/src/lib/push.ts` | `GET/POST /api/v1/me/push-tokens/`, `DELETE /api/v1/me/push-tokens/{id}/` | `backend/tests/test_push.py`, `apps/mobile/src/lib/__tests__/push.test.ts` | `docs/security/security-baseline.md` | `NEEDS_TESTING` | Pro / Family / Business | Unit tests pass, but release notes state native device push testing is pending. |
| PER-10 | Personal | Opt-in, provider-agnostic breach monitoring (HIBP; null by default). | `backend/apps/breach_monitor/` (`providers/hibp_provider.py`, `router.py`), `apps/web/src/pages/BreachMonitor.tsx` | `GET/POST /api/v1/breach/monitored-emails/`, `DELETE .../{id}/`, `POST /api/v1/breach/check/`, `GET /api/v1/breach/hits/` | `backend/tests/test_breach_monitor.py`, `apps/web/e2e/breach.spec.ts` | `docs/security/breach-monitor-privacy.md`, `docs/decisions/ADR-0005-breach-monitor-consent.md` | `VERIFIED` | Pro / Family / Business | Consent, disabled-by-default, and provider tests pass. |
| PER-11 | Personal | Password security guidance and general security guidance through the AI assistant. | `backend/apps/ai_assistant/services.py` (`GUIDANCE_TOPICS`), `apps/web/src/pages/AIAssistant.tsx`, `apps/mobile/src/app/(tabs)/ai.tsx` | `POST /api/v1/ai/guidance` | `backend/tests/test_ai_endpoints.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Guidance endpoint tested; disabled-by-default path returns 503. |
| PER-12 | Personal | Personal security recommendations (contextual, non-AI). | — | — | — | — | `PLANNED` | Pro / Family | No recommendation engine found; only static text inside generated reports (`backend/apps/reports/services.py`). |
| PER-13 | Personal | Threat-intelligence lookup UI (URL reputation, email breach). | `apps/web/src/pages/ThreatIntel.tsx`, `backend/apps/threat_intel/urls.py` | `GET /api/v1/threat-intel/status/`, `POST /scan-url/`, `/check-email/` | `apps/web/src/pages/__tests__/ThreatIntel.test.tsx`, `backend/tests/test_threat_intel.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Business | Page and backend tests pass; live providers require API keys. |

### 5.3 Vault and mobile security — `VLT`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| VLT-01 | Personal | Server-blind password vault: server stores ciphertext + IV only. | `backend/apps/password_vault/`, `apps/web/src/pages/PasswordVault.tsx`, `apps/mobile/src/app/(tabs)/passwords.tsx` | `GET/POST/DELETE /api/v1/password-vault/profile/`, `GET/POST /entries/`, `PATCH/DELETE /entries/{id}/` | `backend/tests/test_password_vault.py`, `apps/web/src/components/vault/__tests__/security.test.tsx`, `apps/web/e2e/password-vault.spec.ts` | `docs/security/password-vault-privacy.md`, `docs/decisions/ADR-0009-password-vault-server-blind.md` | `VERIFIED` | Pro | Backend vault tests and client security tests pass. |
| VLT-02 | Personal | Client-side PBKDF2 + AES-GCM cryptography for vault payloads. | `apps/web/src/crypto/` (`kdf.ts`, `aes.ts`, `passwordPayload.ts`), `apps/mobile/src/lib/vault/` (`vault.ts`, `passwordPayload.ts`) | — (client only) | `apps/web/src/crypto/__tests__/`, `apps/mobile/src/lib/vault/__tests__/` | `docs/security/password-vault-privacy.md` | `VERIFIED` | Pro | KDF, AES, payload, and parity tests pass on web and mobile. |
| VLT-03 | Personal | Password generator and strength estimation. | `apps/web/src/crypto/generator.ts`, `strength.ts`, `apps/mobile/src/lib/vault/generator.ts` | — (client only) | `apps/web/src/crypto/__tests__/generator.test.ts`, `strength.test.ts`, `apps/mobile/src/lib/vault/__tests__/generator.test.ts` | `docs/security/password-vault-privacy.md` | `VERIFIED` | Pro | Generator/strength tests pass. |
| VLT-04 | Personal | Server-blind TOTP authenticator vault with rotating codes. | `backend/apps/two_factor/`, `apps/web/src/pages/TwoFactor.tsx`, `apps/mobile/src/app/(tabs)/2fa.tsx` | `GET/POST/PATCH/DELETE /api/v1/two-factor/profile/`, `GET/POST /entries/`, `PATCH/DELETE /entries/{id}/` | `backend/tests/test_two_factor.py`, `apps/web/src/crypto/__tests__/totp.test.ts`, `apps/web/e2e/2fa.spec.ts` | `docs/security/2fa-privacy.md`, `docs/decisions/ADR-0006-2fa-server-blind.md` | `VERIFIED` | Pro | Vault and TOTP tests pass; server stores ciphertext only. |
| VLT-05 | Personal | Recovery codes for the 2FA vault (hashed, single-use, encrypted payload). | `backend/apps/two_factor/` (`models.py` `RecoveryCode`, `views.py`) | `GET/POST/DELETE /api/v1/two-factor/recovery-codes/`, `POST .../redeem/`, `POST .../complete/` | `backend/tests/test_recovery_codes.py`, `apps/web/e2e/recovery-codes.spec.ts` | `docs/decisions/ADR-0016-recovery-codes.md` | `VERIFIED` | Pro | Recovery-code lifecycle tests pass. |
| VLT-06 | Personal | Biometric app/vault unlock backed by device keystore (opt-in). | `apps/mobile/src/lib/biometrics.ts`, `components/settings/BiometricToggle.tsx`, `components/AppLockGate.tsx` | — (client only) | `apps/mobile/src/lib/__tests__/biometrics.test.ts` | `docs/decisions/ADR-0007-noble-for-mobile-crypto.md` | `NEEDS_TESTING` | Pro | Unit tests pass; native biometric prompt not tested on a physical device. |
| VLT-07 | Personal | Offline cache of encrypted vault profiles/entries (no keys, no master password). | `apps/mobile/src/lib/offlineCache.ts`, `components/OfflineBadge.tsx` | — (client only) | `apps/mobile/src/lib/__tests__/offlineCache.test.ts`, `components/__tests__/OfflineBadge.test.tsx` | `docs/security/2fa-privacy.md` | `VERIFIED` | Pro | Cache stores ciphertext only; tests pass. |
| VLT-08 | Personal | QR-code scanning to add TOTP entries. | `apps/mobile/src/app/(tabs)/2fa.tsx` (`CameraView`), `apps/web/src/components/vault/TwoFactorAddModal.tsx` | — (client only) | No direct QR test; `apps/web/e2e/2fa.spec.ts` covers manual entry only | — | `NEEDS_TESTING` | Pro | Camera code exists; native QR scan untested and web scan path unverified. |
| VLT-09 | Personal | Mobile secure token storage and API-base hardening. | `apps/mobile/src/lib/apiUrl.ts`, `apps/mobile/app.config.js`, `expo-secure-store` usage | — (client only) | `apps/mobile/src/lib/__tests__/apiUrl.test.ts`, `apps/mobile/src/lib/__tests__/apiSettings.test.ts` | `docs/security/security-baseline.md` | `VERIFIED` | All plans | Release builds fail if API URL is missing or not HTTPS. |

### 5.4 Family protection — `FAM`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| FAM-01 | Family | Family workspace create/rename/delete with account-password confirmation on delete. | `backend/apps/family/` (`models.py` `Family`, `views.py`, `services.py`), `apps/web/src/pages/Family.tsx` | `GET/POST/PATCH/DELETE /api/v1/family/` | `backend/tests/test_family.py`, `apps/web/e2e/family.spec.ts` | `docs/security/family-privacy.md`, `docs/decisions/ADR-0010-family-protection.md` | `VERIFIED` | Family | Workspace lifecycle and guardian-only rules tested. |
| FAM-02 | Family | Member invitations, accept/decline, removal, and self-leave. | `backend/apps/family/views.py`, `services.py` | `GET/POST /api/v1/family/invitations/`, `DELETE .../{id}/`, `POST .../accept/` | `backend/tests/test_family.py` | `docs/security/family-privacy.md` | `VERIFIED` | Family | Invitation, expiry, wrong-email, and membership tests pass. |
| FAM-03 | Family | Roles (guardian/member) and guardianship transfer. | `backend/apps/family/models.py` (`FamilyMembership`), `services.py` (`transfer_guardianship`) | `POST /api/v1/family/transfer/` | `backend/tests/test_family.py` | `docs/decisions/ADR-0010-family-protection.md` | `VERIFIED` | Family | Transfer and permission tests pass. |
| FAM-04 | Family | Per-member, per-category privacy sharing toggles (incidents, devices, breach, scans). | `backend/apps/family/models.py` (`FamilyMembership` share flags), `services.py` (`shared_payload`) | `GET/PATCH /api/v1/family/me/` | `backend/tests/test_family.py` | `docs/security/family-privacy.md` | `VERIFIED` | Family | Defaults false; member-controlled; gated payload tests pass. |
| FAM-05 | Family | Family dashboard: member list, roles, aggregate security score, shared device count. | `backend/apps/family/views.py` (`members`, `member_detail`), `services.py` (`member_security_score`) | `GET /api/v1/family/members/`, `GET /api/v1/family/members/{user_id}/` | `backend/tests/test_family.py`, `apps/web/e2e/family.spec.ts` | `docs/security/family-privacy.md` | `VERIFIED` | Family | Guardian/member visibility tests pass. |
| FAM-06 | Family | High-severity incident alerts to the family guardian. | `backend/apps/family/signals.py`, `services.py`, `models.py` (`FamilyAlert`) | `GET /api/v1/family/alerts/` | `backend/tests/test_family.py` | `docs/security/family-privacy.md` | `VERIFIED` | Family | Alert creation respects sharing flags; retention purge command exists. |
| FAM-07 | Family | Family security alerts UI and family protection reports. | `packages/api-client/index.ts` (`getFamilyAlerts`), i18n strings only | `GET /api/v1/family/alerts/` | No UI test | — | `REPORTED_COMPLETE` | Family | API client method exists; no page renders family alerts or family reports. |
| FAM-08 | Family | Age-appropriate awareness content and parental controls. | — | — | — | — | `PLANNED` | Family | No age metadata or parental-control policy model found. |

### 5.5 Business and enterprise — `ORG`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| ORG-01 | Business | Organization workspace create/list/read/rename/soft-delete (creator becomes owner). | `backend/apps/organizations/` (`models.py`, `views.py`, `services.py`) | `GET/POST /api/v1/organizations/`, `GET/PATCH/DELETE /api/v1/organizations/{id}/` | `backend/tests/test_organizations.py` | `docs/security/cross-tenant-isolation.md` | `VERIFIED` | Business | Soft delete, slug rules, and last-owner rules tested. |
| ORG-02 | Business | Five-role RBAC (owner, admin, analyst, employee, auditor) with explicit permission map. | `backend/apps/organizations/models.py` (`Membership.ROLES`), `permissions.py` | `PATCH/DELETE /api/v1/organizations/{id}/members/{user_id}/` | `backend/tests/test_organizations.py` (`test_role_permission_map`), `test_org_dashboard.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Business | Role map and role-gated view tests pass. |
| ORG-03 | Business | Team invitations with 7-day expiry, single use, email match, revoke. | `backend/apps/organizations/services.py`, `views.py` | `GET/POST /api/v1/organizations/{id}/invitations/`, `POST /invitations/accept/`, `DELETE .../{invitation_id}/` | `backend/tests/test_organizations.py`, `backend/tests/test_invitations_ui.py` | `docs/security/enumeration-protection.md` | `VERIFIED` | Business | Expiry/used-token/wrong-email tests pass. |
| ORG-04 | Business | Organization dashboard overview (members, devices, open incidents, rolled-up score). | `backend/apps/organizations/views.py` (`overview`), `apps/web/src/pages/OrgDashboard.tsx`, `apps/mobile/src/app/(tabs)/org.tsx` | `GET /api/v1/organizations/{id}/overview/` | `backend/tests/test_org_dashboard.py`, `apps/web/src/pages/__tests__/OrgDashboard.test.tsx` | `docs/security/cross-tenant-isolation.md` | `VERIFIED` | Business | Aggregate-only response; no member PII; tests pass. |
| ORG-05 | Business | Organization activity feed and audit log with before/after diffs and secret sanitization. | `backend/apps/organizations/audit.py`, `models.py` (`OrgAuditLog`), `views.py` (`activity`, `audit`), `apps/web/src/pages/OrgAudit.tsx` | `GET /api/v1/organizations/{id}/activity/`, `GET /api/v1/organizations/{id}/audit/` | `backend/tests/test_org_audit.py`, `backend/tests/test_org_dashboard.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Business / Enterprise | Audit actions, role visibility, and secret redaction tested. |
| ORG-06 | Business | Org-shared devices and incidents through context switching. | `backend/common/context.py`, `backend/common/middleware.py`, `backend/devices/views.py`, `backend/incidents/views.py` | `GET/POST /api/v1/devices/`, `GET/POST /api/v1/incidents/` with `X-Context` | `backend/tests/test_context.py`, `backend/tests/test_cross_tenant_attacks.py` | `docs/security/cross-tenant-isolation.md` | `VERIFIED` | Business | Context isolation and cross-tenant attack matrix pass. |
| ORG-07 | Business | Phishing simulation campaigns (draft → simulated) with target tracking and tokenized click/report endpoints. No real email delivery. | `backend/apps/organizations/models.py` (`PhishingCampaign`, `PhishingTarget`), `views_awareness.py`, `apps/web/src/pages/OrgAwareness.tsx` | `GET/POST /api/v1/organizations/{id}/campaigns/`, `POST /api/v1/campaigns/{id}/simulate/`, `GET .../track/{target}/`, `POST .../report/{target}/` | `backend/tests/test_org_phishing_campaigns.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Business | Admin-only creation; simulate never sends email; tests pass. |
| ORG-08 | Business | Campaign analytics: totals, click rate, report rate, per-target status. | `backend/apps/organizations/serializers.py` (`PhishingCampaignSerializer.get_stats`), `apps/web/src/pages/OrgAwareness.tsx` | Included in campaigns response | `backend/tests/test_org_phishing_campaigns.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Business | Stats fields computed and rendered; backend tests pass. |
| ORG-09 | Business | Security reports (PDF): security posture, phishing, executive, compliance. | `backend/apps/reports/` (`models.py`, `services.py`, `views.py`), `backend/apps/organizations/urls.py` | `GET/POST /api/v1/organizations/{org_id}/reports/`, `POST .../reports/generate/`, `GET .../reports/{id}/download/` | `backend/tests/test_b2b_commercial.py` | — | `VERIFIED` | Business / Enterprise | Committed in `32e19c9`; PDF generate/list/download tested in the full suite. |
| ORG-10 | Enterprise | Legal document delivery and contract acceptance (ToS, DPA, MSA, SLA). | `backend/apps/legal/` (`models.py`, `views.py`, fixtures), `backend/config/urls.py` | `GET /api/v1/legal/documents/`, `GET /api/v1/legal/documents/{doc_type}/`, `POST /api/v1/legal/accept/` | `backend/tests/test_b2b_commercial.py` | — | `VERIFIED` | Enterprise | Committed in `32e19c9`; acceptance ties to org membership and records IP/UA; tests pass. |
| ORG-11 | Enterprise | Enterprise/Business plan metadata endpoint (`max_seats`, `features`, `is_custom_pricing`). | `backend/apps/billing/models.py`, `serializers.py`, `views.py` (`enterprise_plans`) | `GET /api/v1/billing/enterprise-plans/` | `backend/tests/test_b2b_commercial.py` | — | `VERIFIED` | Business / Enterprise | Committed in `32e19c9`; test asserts shape and plan IDs. |
| ORG-12 | Business | Organization billing usage and feature gating (seats, members, org features). | `backend/apps/billing/views.py` (`org_usage`), `backend/common/gating.py`, `backend/apps/billing/plans.py` | `GET /api/v1/billing/org-usage/` | `backend/tests/test_billing_business.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Business | Seat/feature gating tested. |
| ORG-13 | Enterprise | Strict tenant and cross-user isolation (backend enforced). | `backend/common/context.py`, `backend/apps/organizations/permissions.py`, all org-scoped viewsets | All org-scoped endpoints | `backend/tests/test_cross_tenant_attacks.py`, `backend/tests/test_tenant_isolation.py`, `backend/tests/test_isolation.py` | `docs/security/cross-tenant-isolation.md` | `VERIFIED` | Business / Enterprise | 16-test cross-tenant matrix plus isolation suites pass. |
| ORG-14 | Business | Security policy management. | `backend/apps/organizations/permissions.py` (`manage_policies` permission key only) | — | — | — | `PLANNED` | Business / Enterprise | Permission name exists; no policy model, API, or UI. |
| ORG-15 | Enterprise | Incident assignment and tracking (assignee, status workflow, SLA). | `backend/incidents/models.py` (only `resolved` boolean) | — | — | — | `PLANNED` | Enterprise | No assignee/status/SLA fields found. |
| ORG-16 | Business | Organization asset inventory. | `backend/devices/`, `backend/incidents/` (org-shared context) | `GET /api/v1/devices/` | `backend/tests/test_context.py` | `docs/decisions/ADR-0017-resource-sharing.md` | `REPORTED_COMPLETE` | Business | Devices act as an inventory in org context; no dedicated asset model/owner/classification. |
| ORG-17 | Enterprise | Multi-department management. | — | — | — | — | `PLANNED` | Enterprise | No department model, API, or UI found. |
| ORG-18 | Enterprise | Enterprise identity integration (SSO/SAML/OIDC). | — | — | — | — | `PLANNED` | Enterprise | No SSO/SAML/OIDC integration found; only JWT password auth. |
| ORG-19 | Enterprise | Advanced analytics beyond the overview/activity aggregates. | `backend/apps/organizations/views.py` (`overview`, `activity`) | `GET /api/v1/organizations/{id}/overview/`, `/activity/` | `backend/tests/test_org_dashboard.py` | — | `REPORTED_COMPLETE` | Enterprise | Basic aggregates exist; no time-series/benchmark/export analytics. |
| ORG-20 | Enterprise | Compliance reporting with framework mapping. | `backend/apps/reports/models.py` (`compliance` report type) | `POST /api/v1/organizations/{org_id}/reports/generate/` | `backend/tests/test_b2b_commercial.py` | — | `VERIFIED` | Enterprise | Report type committed in `32e19c9`; no framework/control mapping or evidence export yet. |
| ORG-21 | Enterprise | Configurable per-tenant retention policies. | `backend/apps/family/services.py` (`ALERT_RETENTION_DAYS = 90`), `backend/apps/staff/management/commands/purge_old_admin_logs.py` | — | — | — | `PLANNED` | Enterprise | Retention is fixed (90 days) or CLI-flag based; no tenant-level configuration. |
| ORG-22 | Enterprise | Operational SLA, dedicated support, and custom deployment. | `backend/apps/legal/fixtures/legal_documents.json` (SLA template) | `GET /api/v1/legal/documents/sla/` | `backend/tests/test_b2b_commercial.py` | — | `PLANNED` | Enterprise | Only a legal template exists; no SLA monitoring, support tier, or per-customer deployment. |
| ORG-23 | Enterprise | Advanced integration APIs for customers. | `docs/api/openapi.yaml`, `backend/config/urls.py` | Versioned REST API (`/api/v1/`) | — | — | `REPORTED_COMPLETE` | Enterprise | REST API and OpenAPI spec exist; no customer-specific integration surface or API keys. |
| ORG-24 | Business / Enterprise | Organization reports UI (`/org/reports`): generate, list, and download PDF reports. | `apps/web/src/pages/OrgReports.tsx`, `apps/web/src/App.tsx`, `apps/web/src/design/components/Nav.tsx`, `packages/api-client/index.ts` | `GET/POST /api/v1/organizations/{id}/reports/`, `POST .../reports/generate/`, `GET .../reports/{id}/download/` | `apps/web/src/pages/__tests__/OrgReports.test.tsx` | — | `VERIFIED` | Business / Enterprise | Renders the list and generates a report; component test passes; `tsc --noEmit` passes. |
| ORG-25 | Enterprise | Organization legal/settings UI (`/org/settings`): view legal documents and accept contracts. | `apps/web/src/pages/OrgSettings.tsx`, `apps/web/src/App.tsx`, `apps/web/src/design/components/Nav.tsx`, `packages/api-client/index.ts` | `GET /api/v1/legal/documents/`, `GET /api/v1/legal/documents/{doc_type}/`, `POST /api/v1/legal/accept/` | `apps/web/src/pages/__tests__/OrgSettings.test.tsx` | — | `VERIFIED` | Enterprise | Lists documents and accepts one; component test passes; `tsc --noEmit` passes. |

### 5.6 Awareness and training — `AWR`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| AWR-01 | Business | Awareness scenario library (28 YAML scenarios across email/message categories). | `security-engine/awareness/scenarios/`, `backend/apps/awareness/scenarios_loader.py` | `GET /api/v1/awareness/scenarios/`, `GET /api/v1/awareness/scenarios/{id}/`, `GET /api/v1/awareness/categories/` | `backend/apps/awareness/tests/test_awareness.py` | `docs/security/security-baseline.md` | `VERIFIED` | Free / Pro / Business | Loader validates every scenario has a correct answer; public payload excludes answers. |
| AWR-02 | Personal / Business | Quiz grading, progress, streaks, and badges. | `backend/apps/awareness/models.py` (`AwarenessAttempt`, `AwarenessProgress`), `views.py` | `POST /api/v1/awareness/answer/`, `GET /api/v1/awareness/progress/`, `POST /api/v1/awareness/reset/` | `backend/apps/awareness/tests/test_awareness.py`, `apps/web/e2e/awareness.spec.ts` | — | `VERIFIED` | Free / Pro / Business | Grading, badges, reset, and isolation tests pass. |
| AWR-03 | Business | Security awareness campaigns for organizations (same campaign model as phishing simulation). | `backend/apps/organizations/models.py`, `views_awareness.py` | `GET/POST /api/v1/organizations/{id}/campaigns/` | `backend/tests/test_org_phishing_campaigns.py` | — | `VERIFIED` | Business | Campaign creation/simulation tested. |
| AWR-04 | Business | Training completion tracking. | `backend/apps/awareness/models.py` (`AwarenessProgress` attempts/streak/badges) | `GET /api/v1/awareness/progress/` | `backend/apps/awareness/tests/test_awareness.py` | — | `REPORTED_COMPLETE` | Business | Tracks quiz attempts and badges, not assigned courses or completion of a curriculum. |
| AWR-05 | Business | Awareness reports (phishing campaign report type). | `backend/apps/reports/services.py` (`_collect_phishing`) | `POST /api/v1/organizations/{org_id}/reports/generate/` | `backend/tests/test_b2b_commercial.py` | — | `VERIFIED` | Business | Report generator committed in `32e19c9`; click/report rates included. |
| AWR-06 | Business | Real phishing email delivery and safe landing pages. | `backend/apps/organizations/views_awareness.py` (`campaign_simulate` only marks targets sent) | `POST /api/v1/campaigns/{id}/simulate/` | `backend/tests/test_org_phishing_campaigns.py` | — | `PLANNED` | Business | No email backend call and no landing-page UI; simulation is explicitly no-email. |
| AWR-07 | Family | Age-appropriate family awareness content. | — | — | — | — | `PLANNED` | Family | Scenario schema has category/difficulty only; no age bands. |
| AWR-08 | Business / Enterprise | Instructor-led workshops and custom training material. | — | — | — | — | `PLANNED` | Services | Professional service offering; no delivery tooling in the repository. |

### 5.7 Threat intelligence — `TI`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| TI-01 | Personal / Business | Google Safe Browsing URL reputation lookup with timeout and error mapping. | `backend/apps/threat_intel/services.py` (`scan_url_google_safe_browsing`) | `POST /api/v1/threat-intel/scan-url/` | `backend/tests/test_threat_intel.py` | — | `VERIFIED` | Pro / Business | Provider call, 429, and cache behavior tested with mocks. |
| TI-02 | Personal / Business | VirusTotal URL analysis lookup. | `backend/apps/threat_intel/services.py` (`scan_url_virustotal`) | `POST /api/v1/threat-intel/scan-url/` | `backend/tests/test_threat_intel.py` | — | `VERIFIED` | Pro / Business | Submit/analysis flow exists; tested via mocked HTTP. |
| TI-03 | Business | URLScan.io integration. | `backend/config/settings.py` (`URLSCAN_API_KEY`), `services.py` (`get_provider_status` only) | `GET /api/v1/threat-intel/status/` | `backend/tests/test_threat_intel.py` (status only) | — | `PLANNED` | Business | Key and status flag exist, but no scan function or request path. |
| TI-04 | Personal | XposedOrNot email breach check. | `backend/apps/threat_intel/services.py` (`check_email_breach`) | `POST /api/v1/threat-intel/check-email/` | `backend/tests/test_threat_intel.py` | `docs/security/breach-monitor-privacy.md` | `VERIFIED` | Pro | Breach, cache, and 429 tests pass with mocks. |
| TI-05 | Business | OpenPhish feed ingestion into Redis domain-hash store. | `backend/apps/threat_intel/fetchers.py` (`fetch_openphish`), `redis_store.py`, management command | `POST /api/v1/threat-intel/refresh/` | `backend/tests/test_threat_intel.py` | — | `VERIFIED` | Business | Feed parsing, storage, TTL, and refresh command tested. |
| TI-06 | Business | URLhaus feed ingestion into Redis domain-hash store. | `backend/apps/threat_intel/fetchers.py` (`fetch_urlhaus`), `redis_store.py` | `POST /api/v1/threat-intel/refresh/` | `backend/tests/test_threat_intel.py` | — | `VERIFIED` | Business | CSV parsing and refresh tests pass. |
| TI-07 | Personal / Business | Scanner enrichment with threat-intel domain match. | `backend/scanner/services.py`, `security-engine/rules/url/threat_intel.yaml` | `POST /api/v1/scan/url` | `backend/tests/test_threat_intel.py` (`TestScannerTI`) | `docs/security/scanner-rules.md` | `VERIFIED` | Pro / Business | Match and clean cases tested. |
| TI-08 | Personal | Threat history. | `backend/scanner/models.py` (`ScanResult.matches`), `backend/apps/threat_intel/` (no history model) | `GET /api/v1/scan/history` (scan history only) | `backend/tests/test_scanner_isolation.py` | — | `PLANNED` | Pro | No dedicated threat-history endpoint/model; only scan history retains TI matches. |
| TI-09 | Business | Malware indicator analysis as a standalone service. | `backend/apps/threat_intel/services.py` (Safe Browsing threat types only) | — | — | — | `PLANNED` | Business | No IoC/hash/malware-analysis engine; only provider threat-type matching. |
| TI-10 | Business | SSRF protection and safe redirect handling for user-supplied URLs. | `backend/apps/threat_intel/services.py` (URLs are sent as data to fixed provider endpoints) | — | — | — | `PLANNED` | Business | Scanner never fetches user URLs; no redirect-following or private-IP guard because no such fetch exists. Claim should be reworded. |
| TI-11 | Personal / Business | Redis caching, request throttling, and provider failure handling. | `backend/apps/threat_intel/services.py`, `redis_store.py`, `backend/apps/threat_intel/throttles.py` | All threat-intel endpoints | `backend/tests/test_threat_intel.py` | — | `VERIFIED` | Pro / Business | Cache keys are hashed; provider errors degrade safely; tests pass. |

### 5.8 AI security — `AI`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| AI-01 | Personal / Business | AI gateway disabled by default; endpoints return 503 when off. | `backend/config/settings.py` (`AI_ENABLED=false`), `ai/gateway/`, `backend/apps/ai_assistant/` | `/api/v1/ai/*` | `backend/tests/test_ai_endpoints.py` | `docs/security/ai-privacy.md` | `VERIFIED` | All plans | Disabled-path and no-conversation tests pass. |
| AI-02 | Personal / Business | Provider-independent gateway with Ollama, OpenAI, Anthropic, Groq, OpenRouter, fake, and null providers. | `ai/gateway/router.py`, `provider.py`, `*_provider.py` | Indirect via `/api/v1/ai/*` | `backend/tests/test_ai_gateway.py`, `test_ai_ollama.py`, `test_ai_p204.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Router selection and provider abstractions tested. |
| AI-03 | Personal / Business | Local Ollama mode with timeout, unreachable-host handling, and redaction. | `ai/gateway/ollama_provider.py` | Indirect via `/api/v1/ai/*` | `backend/tests/test_ai_ollama.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Local-mode tests pass. |
| AI-04 | Personal / Business | Cloud AI requires explicit consent and a configured provider (fail-closed). | `ai/gateway/router.py` (`CLOUD_PROVIDERS`), `backend/config/settings.py` (`AI_CLOUD_CONSENT`) | `/api/v1/ai/*` | `backend/tests/test_ai_p204.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Missing-consent and consent-true routing tests pass. |
| AI-05 | Personal / Business | AI guidance by curated topic (phishing, passwords, 2FA, general). | `backend/apps/ai_assistant/services.py`, `build_guidance_prompt` | `POST /api/v1/ai/guidance` | `backend/tests/test_ai_endpoints.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Topic allow-list and privacy tests pass. |
| AI-06 | Personal / Business | AI explanation of an existing deterministic scan (metadata only, no raw input). | `backend/apps/ai_assistant/services.py` (`build_explain_scan_prompt`) | `POST /api/v1/ai/explain-scan` | `backend/tests/test_ai_p192.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Redaction, caching, and rate-limit tests pass. |
| AI-07 | Personal / Business | AI chat with conversations and optional content storage (hashes by default). | `backend/apps/ai_assistant/views_chat.py`, `models.py` (`AIConversation`, `AIMessage`), `urls_chat.py` | `GET/POST /api/v1/ai/conversations/`, `/conversations/{id}/` | `backend/tests/test_ai_endpoints.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Conversations store hashes unless content storage is enabled; tests pass. |
| AI-08 | Personal / Business | Sensitive-data redaction before any provider call (local and cloud policies). | `security-engine/redact.py`, `redaction_cloud.py`, `ai/gateway/provider.py` | Indirect via all AI endpoints | `backend/tests/test_ai_gateway.py`, `test_ai_p204.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Redaction and prompt-cap tests pass. |
| AI-09 | Personal / Business | Prompt-injection detection, neutralization, and flagging. | `ai/gateway/safety.py`, `backend/apps/ai_assistant/services.py` | All AI endpoints | `backend/tests/test_ai_ollama.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Injection flagging and no-instruction-leak tests pass. |
| AI-10 | Personal / Business | No vault secrets or auth tokens sent to AI providers. | `ai/gateway/provider.py`, `backend/apps/ai_assistant/services.py` | All AI endpoints | `backend/tests/test_ai_ollama.py` (`test_ollama_never_sends_credentials`) | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Credential-exclusion test passes. |
| AI-11 | Personal / Business | AI rate limits, daily quotas, timeouts, and usage logging without content. | `backend/config/settings.py` (`AI_DAILY_LIMIT`, `AI_TIMEOUT`), `backend/apps/ai_assistant/throttles.py`, `models.py` (`AIConversation`) | All AI endpoints | `backend/tests/test_ai_endpoints.py`, `test_ai_p192.py` | `docs/security/ai-privacy.md` | `VERIFIED` | Pro / Family / Business | Throttle and no-content-logging tests pass. |
| AI-12 | Personal / Business | AI output validation / content moderation. | `ai/gateway/provider.py` (`AIResponse` normalization only) | — | — | — | `PLANNED` | Pro / Business | No output moderation or safety classifier found; responses are returned as untrusted text. |
| AI-13 | Personal / Business | Asynchronous AI processing through Celery. | `backend/requirements.txt` (`celery>=5.3`), no Celery app, worker, broker config, or compose service | — | — | — | `PLANNED` | Business / Enterprise | Dependency only; AI requests execute synchronously in the web process. |
| AI-14 | Business | Dedicated AI Phishing Analyst. | `backend/scanner/` + `POST /api/v1/ai/explain-scan` | `POST /api/v1/ai/explain-scan` | `backend/tests/test_ai_p192.py` | `docs/security/ai-privacy.md` | `REPORTED_COMPLETE` | Business | Deterministic phishing scanner plus AI explanation exists; no separate analyst workflow. |
| AI-15 | Business | AI Threat Analyst, AI Incident Analyst, AI security reports, AI recommendations. | — | — | — | — | `PLANNED` | Business / Enterprise | No code paths found; report recommendations are static strings, not AI. |
| AI-16 | Staff | Staff AI settings: provider/model selection, consent, test, disable. | `backend/apps/ai_assistant/views.py`, `models.py` (`AIProviderConfig`), `apps/web/src/pages/staff/AISettings.tsx` | `GET/PATCH /api/v1/ai/settings/`, `GET/PATCH /api/v1/staff/ai-settings/`, `POST /api/v1/staff/ai-settings/test/`, `/disable/` | `apps/web/src/pages/staff/__tests__/AISettings.test.tsx`, `apps/web/e2e/staff-ai-settings.spec.ts` | `docs/security/ai-privacy.md` | `VERIFIED` | Internal | UI test passes; E2E spec present (not run). |

### 5.9 Billing and subscriptions — `BIL`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| BIL-01 | All | Canonical plan catalog: Free, Pro, Family, Business, Enterprise. | `backend/apps/billing/plans.py`, `models.py` (`Plan`) | `GET /api/v1/billing/plans/` | `backend/tests/test_billing.py` | — | `VERIFIED` | All plans | Plan seeding and listing tested. |
| BIL-02 | All | Subscription lifecycle: get, change, cancel-at-period-end, resume. | `backend/apps/billing/views.py`, `models.py` (`Subscription`) | `GET /api/v1/billing/subscription/`, `POST /subscription/change/`, `/cancel/`, `/resume/` | `backend/tests/test_billing.py` | — | `VERIFIED` | All plans | Lifecycle tests pass. |
| BIL-03 | All | Usage counters and plan-limit enforcement. | `backend/apps/billing/models.py` (`UsageCounter`), `backend/common/gating.py` | `GET /api/v1/billing/usage/` | `backend/tests/test_billing.py`, `backend/tests/test_billing_business.py` | — | `VERIFIED` | All plans | Counter and gating tests pass. |
| BIL-04 | Business | Organization usage and seat accounting. | `backend/apps/billing/views.py` (`org_usage`), `plans.py` (`seats_included`, `max_members`) | `GET /api/v1/billing/org-usage/` | `backend/tests/test_billing_business.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Business | Seat aggregation and gating tested. |
| BIL-05 | All | YallaPay payment creation with amount validation and safe failure handling. | `backend/apps/billing/yallapay.py`, `views.py` (`create_payment`), `models.py` (`Payment`) | `POST /api/v1/billing/payments/create/` | `backend/tests/test_billing_yallapay.py` | `docs/payments/yallapay.md` | `VERIFIED` | Pro / Family / Business | Disabled, unknown-plan, minimum, success, and failure tests pass. |
| BIL-06 | All | Webhook HMAC-SHA256 signature verification with 5-minute timestamp freshness. | `backend/apps/billing/yallapay.py` (`verify_webhook_signature`), `views.py` (`yallapay_webhook`) | `POST /api/v1/billing/webhooks/yallapay/` | `backend/tests/test_billing_yallapay.py` | `docs/payments/yallapay.md` | `VERIFIED` | All plans | Valid/invalid/stale signature tests pass; constant-time compare. |
| BIL-07 | All | Idempotent webhook processing and duplicate-delivery protection. | `backend/apps/billing/views.py` (`_apply_successful_payment`) | `POST /api/v1/billing/webhooks/yallapay/` | `backend/tests/test_billing_yallapay.py` (`test_webhook_duplicate_delivery_is_idempotent`) | `docs/payments/yallapay.md` | `VERIFIED` | All plans | Duplicate delivery test passes. |
| BIL-08 | All | Payment provider abstraction. | `backend/apps/billing/yallapay.py` (single concrete provider), `views.py` imports it directly | — | — | — | `REPORTED_COMPLETE` | All plans | Only YallaPay is implemented; no shared provider interface or second gateway. |
| BIL-09 | All | Refund and refund reconciliation. | `backend/apps/billing/` (no refund model or endpoint) | — | — | — | `PLANNED` | All plans | No refund code found; cancellation only sets `cancel_at_period_end`. |
| BIL-10 | All | Payment reconciliation reporting. | `backend/apps/billing/admin.py` (Django admin only) | — | — | — | `PLANNED` | All plans | No reconciliation job or report found. |
| BIL-11 | All | Google Play Billing integration. | — | — | — | — | `PLANNED` | All plans | No Play Billing library, product IDs, or purchase verification found. |
| BIL-12 | Business | Business Starter and Business Professional tiers. | `backend/apps/billing/plans.py` (single `business` plan) | `GET /api/v1/billing/plans/` | `backend/tests/test_billing.py` | — | `PLANNED` | Business | Catalog lists two B2B tiers; code has one `business` plan with "Coming soon" pricing. |
| BIL-13 | All | Commercial pricing validation and market research. | `backend/apps/billing/plans.py` (USD list prices exist in code) | `GET /api/v1/billing/plans/` | — | — | `PLANNED` | All plans | Prices are placeholders; no market/payment-provider approval evidence. |
| BIL-14 | Business | B2B plan metadata and enterprise plan endpoint. | `backend/apps/billing/` (`models.py`, `serializers.py`, `views.py`) | `GET /api/v1/billing/enterprise-plans/` | `backend/tests/test_b2b_commercial.py` | — | `VERIFIED` | Business / Enterprise | Committed in `32e19c9`; enterprise-plans test passes in the full suite. |

### 5.10 Staff and administration — `STF`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| STF-01 | Internal | Four staff roles and permission groups: support, billing_admin, security_admin, super_admin. | `backend/apps/staff/management/commands/create_staff_roles.py` | — | `backend/tests/test_staff.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Internal | Role creation and permission-boundary tests pass. |
| STF-02 | Internal | User administration: create, edit, reset password, block/unblock, soft delete. | `backend/apps/staff/views.py`, `apps/web/src/pages/staff/` | `/api/v1/staff/users/...` | `backend/tests/test_staff_users.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Internal | All actions audited and tested. |
| STF-03 | Internal | Read-only user impersonation with expiry and audit trail. | `backend/apps/staff/impersonation.py`, `views.py` | `POST /api/v1/staff/users/{id}/impersonate/`, `POST /api/v1/staff/impersonate/end/` | `backend/tests/test_advanced_admin.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Internal | Read-only enforcement and audit tests pass. |
| STF-04 | Internal | Subscription administration and plan changes. | `backend/apps/staff/views.py` (`subscriptions_list`, `subscription_change`), `apps/web/src/pages/StaffSubscriptions.tsx` | `GET /api/v1/staff/subscriptions/`, `POST .../{user_id}/change/` | `backend/tests/test_advanced_admin.py`, `apps/web/src/pages/__tests__/StaffSubscriptions.test.tsx` | — | `VERIFIED` | Internal | Change + audit tests pass. |
| STF-05 | Internal | Announcements with preview and send. | `backend/apps/staff/views.py`, `models.py` (`StaffAnnouncement`), `apps/web/src/pages/StaffAnnouncements.tsx` | `GET/POST /api/v1/staff/announcements/`, `GET .../{id}/preview/`, `POST .../{id}/send/` | `backend/tests/test_advanced_admin.py` | — | `VERIFIED` | Internal | Create/preview/send and super-admin-only tests pass. |
| STF-06 | Internal | Admin audit log and metrics. | `backend/apps/staff/models.py` (`AdminActionLog`), `views.py` (`audit_list`, `metrics_list`), `apps/web/src/pages/StaffAudit.tsx`, `StaffMetrics.tsx` | `GET /api/v1/staff/audit/`, `GET /api/v1/staff/metrics/` | `backend/tests/test_staff.py`, `apps/web/src/pages/__tests__/StaffAudit.test.tsx` | — | `VERIFIED` | Internal | Permissions, filters, and secret exclusion tested. |
| STF-07 | Internal | Support tickets with staff/user messages and status workflow. | `backend/apps/staff/models.py` (`SupportTicket`, `SupportTicketMessage`), `views.py` | `GET/POST /api/v1/staff/tickets/`, `GET/PATCH .../{id}/`, `GET/POST .../{id}/messages/` | `backend/tests/test_staff.py` | — | `VERIFIED` | Internal | Visibility and staff-author flag tests pass. |
| STF-08 | Internal | One-time user export request and download. | `backend/apps/staff/views.py` (`user_export_request`, `export_download`), `models.py` (`ExportRequest`) | `POST /api/v1/staff/users/{id}/export/`, `GET /api/v1/staff/exports/{token}/` | `backend/tests/test_advanced_admin.py` | — | `VERIFIED` | Internal | One-time, secret-exclusion, and super-admin-only tests pass. |
| STF-09 | Internal | Blocked-user enforcement across API calls. | `backend/common/middleware.py` (`BlockedUserMiddleware`) | — | `backend/tests/test_staff.py` | `docs/security/p18-security-baseline.md` | `VERIFIED` | Internal | Blocked users are rejected but can still log out; tests pass. |

### 5.11 Platform, operations, and release — `PLT`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| PLT-01 | All | Docker Compose stacks for local, staging, test, and production. | `docker-compose*.yml`, `backend/Dockerfile` | — | — | — | `REPORTED_COMPLETE` | All plans | Files exist; no deployment executed in this audit. |
| PLT-02 | All | Nginx reverse proxy and TLS termination. | `infrastructure/nginx/amanak.conf`, `amanak.local.conf`, `docs/operations/tls-setup.md` | — | — | — | `REPORTED_COMPLETE` | All plans | Config and runbook exist; production TLS not verified here. |
| PLT-03 | All | CI pipeline: backend unit/integration, web and mobile typecheck + unit. | `.github/workflows/ci.yml` | — | — | — | `REPORTED_COMPLETE` | All plans | Workflow config exists; not executed in this audit. |
| PLT-04 | All | Backup and restore scripts with daily/weekly retention. | `infrastructure/scripts/backup.sh`, `restore.sh`, `docs/operations/backup-restore.md` | — | — | `docs/operations/backup-restore.md` | `REPORTED_COMPLETE` | Business / Enterprise | Scripts and runbook exist; restore not exercised in this audit. |
| PLT-05 | All | Incident response plan. | `docs/operations/incident-response.md` | — | — | `docs/operations/incident-response.md` | `REPORTED_COMPLETE` | All plans | Document exists but contact fields are still placeholders. |
| PLT-06 | All | Monitoring overlay (Uptime Kuma) and health endpoint. | `docker-compose.monitoring.yml`, `infrastructure/monitoring/README.md`, `backend/common/views.py` (`healthz`) | `GET /healthz/` | — | — | `REPORTED_COMPLETE` | All plans | Optional overlay; no live monitoring configured. |
| PLT-07 | All | Rate limiting and throttling across auth, scan, AI, billing, and exports. | `backend/config/settings.py` (`DEFAULT_THROTTLE_RATES`), per-app `throttles.py` | All public endpoints | `backend/tests/test_rate_limits.py`, `test_scanner_ratelimit.py`, `test_throttle_cache.py` | `docs/security/security-baseline.md` | `VERIFIED` | All plans | Throttle tests pass. |
| PLT-08 | All | Production security headers, secure cookies, HSTS, and host config guard. | `backend/config/settings.py` (`_production_security_settings`) | — | `backend/tests/test_settings_security.py` | `docs/security/security-baseline.md` | `VERIFIED` | All plans | Production/non-production settings tests pass. |
| PLT-09 | All | Cross-tenant context middleware and blocked-user middleware. | `backend/common/middleware.py`, `context.py` | All endpoints | `backend/tests/test_context.py`, `test_cross_tenant_attacks.py` | `docs/security/cross-tenant-isolation.md` | `VERIFIED` | Business / Enterprise | Context resolution and isolation tests pass. |
| PLT-10 | All | Dependency vulnerability audit and remediation record. | `docs/security/dependency-audit.md`, `docs/security.md`, `package.json` overrides | — | — | `docs/security/dependency-audit.md` | `REPORTED_COMPLETE` | All plans | Audit document exists; `pip-audit`/`npm audit` not re-run in this pass. |
| PLT-11 | All | Secret management. | `backend/config/settings.py` (environment variables), `.env.example` | — | — | `docs/security/security-baseline.md` (requires a secret manager in production) | `NEEDS_SECURITY_REVIEW` | Business / Enterprise | No secret-manager integration found; runtime depends on env files. |
| PLT-12 | Personal | Android release build (APK/AAB artifacts). | `apps/mobile/android/`, `apps/mobile/eas.json`, `apps/mobile/dist/amanak-1.0.0.aab`, `store-listing.md` | — | — | — | `IN_PROGRESS` | All plans | Artifacts exist locally; AAB freshness, signing, and Play Console submission are not verified. |
| PLT-13 | Personal | iOS application. | — | — | — | — | `PLANNED` | All plans | No `ios/` directory; catalog marks iOS as planned. |
| PLT-14 | All | Expo SDK upgrade to a stable baseline. | `apps/mobile/package.json` (`expo ~52.0.0`, `react-native 0.76.9`) | — | — | `docs/security.md` | `IN_PROGRESS` | All plans | SDK 52 baseline present; catalog lists upgrade as P0, still open. |
| PLT-15 | All | Playwright end-to-end suite (web + mobile screenshots). | `apps/web/e2e/*.spec.ts`, `e2e/tests/*.spec.ts`, `apps/web/playwright.config.ts` | — | 25 web specs plus 5 admin specs (not run) | — | `REPORTED_COMPLETE` | All plans | Specs exist; no E2E run recorded in this audit. |
| PLT-16 | All | OpenAPI specification. | `docs/api/openapi.yaml` (1,469 lines) | — | — | — | `REPORTED_COMPLETE` | All plans | Spec exists; not validated against the live router in this audit. |
| PLT-17 | All | Bilingual UI (Arabic/English) with RTL and theme support. | `apps/web/src/design/`, `apps/mobile/src/design/`, i18n files | — | `apps/web/src/design/__tests__/i18n-parity.test.ts`, `i18n.test.ts`, `apps/web/e2e/theme-locale.spec.ts` | — | `VERIFIED` | All plans | Locale parity and theme tests pass. |
| PLT-18 | All | Public production launch. | — | — | — | — | `PLANNED` | All plans | Release notes state "no production deployment yet"; catalog pre-launch checklist is open. |
| PLT-19 | All | Configurable data retention policies (tenant-level). | `backend/apps/family/services.py`, `backend/apps/staff/management/commands/purge_old_admin_logs.py`, `infrastructure/scripts/backup.sh` | — | — | — | `PLANNED` | Enterprise | Retention exists as fixed/CLI values, not tenant-configurable policy. |
| PLT-20 | All | Celery worker and async task infrastructure. | `backend/requirements.txt` only | — | — | — | `PLANNED` | Business / Enterprise | No Celery app, broker config, worker service, or scheduled tasks. |

### 5.12 Professional services — `SRV`

| ID | Product | Feature / Description | Repo paths | API endpoints | Tests | Security review | Status | Plan | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| SRV-01 | Services | Cybersecurity, vulnerability, web, and network assessments. | — | — | — | — | `PLANNED` | Services | Commercial service offering; no scoping/authorization tooling in the repository. |
| SRV-02 | Services | Security architecture review, policy development, consulting, workshops. | — | — | — | — | `PLANNED` | Services | Commercial service offering; no delivery artifacts. |
| SRV-03 | Services | Incident response support for customers. | `docs/operations/incident-response.md` (platform IR plan only) | — | — | — | `PLANNED` | Services | Platform operations plan exists; no customer-facing IR service or retainer tooling. |

---

## 6. Catalog claims that need correction

These are the direct conflicts between the 2027 catalog and the current repository. The catalog
should keep the vision, but every claim below needs a status note or a reword.

| Catalog claim | Reality found | Recommended catalog wording |
|---|---|---|
| Google Play Billing integration | No Play Billing code; only YallaPay | "Planned — Google Play Billing not yet implemented" |
| Asynchronous processing through Celery | Dependency present, no worker/app/config | "Planned — AI and sync jobs are synchronous today" |
| Multi-department management | No model/API/UI | "Planned for Enterprise" |
| Enterprise identity integration | No SSO/SAML/OIDC | "Planned for Enterprise" |
| Configurable retention policies | Fixed 90-day family alerts; CLI purge | "Planned — current retention is fixed" |
| SLA, dedicated support, custom deployment | Legal SLA template only | "Commercial offering — templates exist, operations not yet delivered" |
| Advanced compliance reporting | Committed report type only (`32e19c9`), no framework mapping | "In progress — no framework mapping" |
| AI Phishing/Threat/Incident Analyst, AI reports, AI recommendations | Only guidance, explain-scan, and chat | "AI Phishing Analyst available as deterministic scan + explanation; others planned" |
| Malware indicator analysis | Only Safe Browsing threat types | "Planned — no standalone IoC engine" |
| SSRF protection / safe redirect handling | No user-URL fetching exists | Rephrase to "provider calls use fixed endpoints; no user-URL fetch" |
| URLScan.io integration | Key + status flag only, no scan function | "Configured placeholder — not implemented" |
| Threat history | No dedicated history model/endpoint | "Planned — scan history retains matches" |
| Output validation | No output moderation | "Planned — AI output treated as untrusted text" |
| Business Starter / Business Professional | Single `business` plan | "Single Business plan today; tiers planned" |
| Family security alerts UI / family reports | API + i18n only | "Backend alerts exist; UI and reports planned" |
| Personal security recommendations | No recommendation engine | "Planned" |

---

## 7. Commit history and working-tree state

### 7.1 The B2B commercial work is committed

The legal, reports, B2B plan-metadata, and B2B web UI work is committed. The relevant commits are:

| Commit | Summary |
|---|---|
| `32e19c9` | `feat(b2b): add legal documents, contract acceptance, and reporting engine` — 26 files: `apps/legal/`, `apps/reports/`, billing plan fields + migration, `reportlab`, `test_b2b_commercial.py`, and the `docs/README.ar.md` product section. |
| `755cddd` | `security: apply overrides to close high/critical vulns (SDK 52 baseline)`. |
| `0ae5910` | `docs(product): complete feature registry with all 8 products` — the catalog and the first registry draft. |
| `be33b38` | `feat(web): fix and test B2B reports & legal pages` — `OrgReports.tsx`, `OrgSettings.tsx`, both component tests, routes, nav, i18n keys, and the legal/reports API-client methods. |

### 7.2 Current working tree

`git status --porcelain` is clean at the time of this revision. The web UI that earlier appeared as
uncommitted or in-progress is now committed in `be33b38`:

| Path | What it is | State |
|---|---|---|
| `apps/web/src/pages/OrgReports.tsx` | Organization reports UI at `/org/reports`: generate/list/download the B2B PDF reports. | Committed; component test passes; `tsc --noEmit` passes. |
| `apps/web/src/pages/OrgSettings.tsx` | Organization settings UI at `/org/settings`: view legal documents and accept contracts. | Committed; component test passes; `tsc --noEmit` passes. |
| `apps/web/src/App.tsx` | Adds the two routes above. | Committed. |
| `apps/web/src/design/components/Nav.tsx` | Adds `/org/reports` and `/org/settings` nav items, gated to owner/admin/auditor. | Committed, with `nav.org_reports` / `nav.org_settings` keys in `en.ts`/`ar.ts`. |
| `packages/api-client/index.ts` | Adds `listLegalDocuments`, `getLegalDocument`, `acceptLegalDocument`, `listOrgReports`, `generateOrgReport`. | Committed; typechecks. |
| `docs/product/PRODUCT_FEATURE_REGISTRY.md` | This registry revision. | Docs only. |

Verification for this state:

- `npm run typecheck -w @amanak/web` → passes.
- `npm test -w @amanak/web` → **244 passed / 66 files**.
- `POSTGRES_HOST=127.0.0.1 pytest -q --create-db` from the repository root → **759 passed** (§3.1).

### 7.3 Next steps

1. Add a "Current Implementation Status" section to the catalog linking each vision claim to a
   registry ID (and to §6 where the catalog needs re-wording).
2. Keep new features and status changes flowing through this registry first (§9).
3. Deployment and native validation remain the open release work (`PER-09`, `VLT-06`, `VLT-08`,
   `PLT-11`, `PLT-12`; see §8).

---

## 8. Highest-priority gaps for 2027

| Priority | Gap | Registry rows |
|---|---|---|
| P0 | Native validation: push, biometric, QR, Android release | `PER-09`, `VLT-06`, `VLT-08`, `PLT-12` |
| P0 | Secret management review | `PLT-11` |
| P1 | Google Play Billing and refunds | `BIL-09`, `BIL-11` |
| P1 | Celery worker for async AI/sync | `AI-13`, `PLT-20` |
| P1 | Enterprise SSO, departments, policy management | `ORG-14`, `ORG-17`, `ORG-18` |
| P1 | Real phishing email delivery or explicit "simulation-only" commercial wording | `AWR-06` |
| P2 | Family alerts UI and family reports | `FAM-07`, `FAM-08` |
| P2 | AI output moderation and dedicated analyst workflows | `AI-12`, `AI-14`, `AI-15` |
| P2 | Threat history and malware IoC engine | `TI-08`, `TI-09` |

**Resolved since the first draft:** the B2B commercial work (legal, reports, plan metadata,
tests) is committed in `32e19c9`; see §7. The org reports/settings UI (`ORG-24`, `ORG-25`) is
committed, typechecks cleanly, and has component tests (web suite **244 passed / 66 files**).
The clean-database full-suite result is recorded in §3.1.

---

## 9. Maintenance rules

1. Every new feature adds a row here **before** it is added to the catalog.
2. Every status change includes the date, owner, and evidence in the `Evidence` column.
3. `VERIFIED` requires a passing automated test path in the same change.
4. `REPORTED_COMPLETE` must name the missing validation (native, deployment, E2E, manual).
5. `PLANNED` rows must link the closest existing code or explicitly say "no code found".
6. The full suite is run from the repository root, per `AGENTS.md`.

---

**Owner:** AMANAK Product & Engineering
**Next review:** before the first 2027 release candidate
