# AMANAK MASTER PRODUCT CATALOG 2027

**Document:** Master Product & Service Catalog
**Project:** AMANAK — أمانك
**Version:** 1.0
**Year:** 2027
**Status:** Draft — Pending Technical & Commercial Validation
**Product Model:** Independent Commercial Cybersecurity Platform

---

# 1. Executive Overview

AMANAK is an integrated cybersecurity platform designed to provide personal, family, business, and enterprise security services through a unified digital ecosystem.

The platform combines:

- Personal Cybersecurity.
- Family Digital Protection.
- Business Cybersecurity.
- Enterprise Security Management.
- AI-Powered Security Intelligence.
- Threat Detection and Incident Management.
- Cybersecurity Awareness and Training.
- Security Assessment and Consulting.

**Vision:** Make cybersecurity accessible, practical, and manageable for individuals and organizations.

**Mission:** Deliver reliable, privacy-conscious, and scalable cybersecurity products and services.

# 2. Product Portfolio

| Product | Target Audience | Commercial Model |
|---|---|---|
| AMANAK Personal | Individuals | Freemium / Subscription |
| AMANAK Personal Pro | Advanced individual users | Subscription |
| AMANAK Family | Families | Subscription |
| AMANAK Business | Small and medium businesses | Subscription |
| AMANAK Enterprise | Large organizations | Annual Contract |
| AMANAK AI Security | Individuals and organizations | Included / Add-on |
| AMANAK Security Services | Organizations | Service Contracts |

# 3. Product 01 — AMANAK Personal

**Target:** Individual users.

### Core Features

1. Security Dashboard.
2. Account Security Inventory.
3. Password Security Guidance.
4. Phishing and Scam Scanner.
5. Suspicious URL Analysis.
6. Suspicious Message Analysis.
7. Data Breach Monitoring.
8. Device Security Overview.
9. Security Notifications.
10. Security Awareness Center.
11. Security Score.
12. AI Security Assistant.

### Advanced Features

- Encrypted Password Vault.
- TOTP Authenticator.
- Biometric Authentication.
- Security Incident History.
- Personal Security Recommendations.

### Security Requirements

- Explicit consent for breach monitoring.
- Secure authentication.
- Encrypted sensitive data.
- Server-blind vault architecture.
- Rate limiting and abuse protection.
- No transmission of vault secrets to AI providers.

# 4. Product 02 — AMANAK Family

**Target:** Families and household groups.

### Core Features

1. Family Workspace.
2. Family Member Invitations.
3. Family Security Dashboard.
4. Family Device Overview.
5. Shared Security Awareness.
6. Family Security Alerts.
7. Family Protection Reports.
8. Family Security Recommendations.

### Advanced Features

- Age-appropriate awareness content.
- Configurable family protection policies.
- Family security activity overview.
- Optional parental protection controls.

### Privacy Requirements

- Explicit member consent where required.
- Role-based access.
- Separation of personal and family data.
- No unrestricted access to another member's private information.

# 5. Product 03 — AMANAK Business

**Target:** Small and medium businesses.

### Core Features

1. Organization Workspace.
2. Organization Dashboard.
3. Team Member Management.
4. Role-Based Access Control.
5. Organization Security Score.
6. Threat Detection.
7. Phishing Simulation.
8. Security Awareness Campaigns.
9. Incident Management.
10. Security Reports.
11. Audit Logs.
12. Team Invitations.

### Advanced Features

- Security Policy Management.
- Employee Awareness Analytics.
- Threat Intelligence Integration.
- Organization Asset Inventory.
- Incident Assignment and Tracking.
- Security Assessment Reports.

### Commercial Value

AMANAK Business provides organizations with centralized security visibility, employee awareness, threat monitoring, and incident management.

# 6. Product 04 — AMANAK Enterprise

**Target:** Government institutions, universities, healthcare organizations, and large enterprises.

### Core Features

1. Enterprise Security Dashboard.
2. Multi-Department Management.
3. Advanced RBAC.
4. Organization and Tenant Isolation.
5. Security Audit Trail.
6. Centralized Incident Management.
7. Enterprise Threat Intelligence.
8. Security Compliance Reporting.
9. Security Policy Management.
10. Advanced Analytics.

### Enterprise Capabilities

- Custom deployment options.
- Dedicated support agreements.
- Advanced integration APIs.
- Configurable retention policies.
- Enterprise identity integration.
- Custom security assessments.
- Service-level agreements.

### Enterprise Security Requirements

- Strict tenant isolation.
- Backend-enforced authorization.
- Administrative audit trails.
- Secure secrets management.
- Backup and recovery procedures.
- Documented incident response procedures.

# 7. Product 05 — AMANAK AI Security Intelligence

**Target:** Personal, Business, and Enterprise customers.

### AI Services

1. AI Security Assistant.
2. AI Phishing Analyst.
3. AI Threat Analyst.
4. AI Security Advisor.
5. AI Incident Analyst.
6. AI Security Reports.
7. AI Security Recommendations.

### AI Architecture

- Provider-independent AI Gateway.
- Local model support through Ollama.
- Optional cloud AI providers.
- Asynchronous processing through Celery.
- Input validation.
- Output validation.
- Sensitive-data redaction.
- Rate limiting.
- Timeouts and quotas.
- AI usage logging.

### AI Security Principles

- AI Gateway disabled by default.
- AI output is untrusted.
- Deterministic security rules remain authoritative.
- No passwords or vault secrets sent to AI.
- No authentication tokens sent to AI providers.
- Prompt-injection defenses.
- User consent and privacy controls.

# 8. Product 06 — AMANAK Threat Intelligence

### Services

1. URL Reputation Analysis.
2. Phishing Detection.
3. Malware Indicator Analysis.
4. Suspicious Domain Analysis.
5. Threat Intelligence Integration.
6. Data Breach Monitoring.
7. Threat History.
8. Threat Notifications.

### Integrations

- Google Safe Browsing.
- VirusTotal.
- XposedOrNot.
- Additional providers through modular adapters.

### Technical Requirements

- Provider-independent integration architecture.
- API key protection.
- Request throttling.
- Redis caching.
- Provider failure handling.
- SSRF protection.
- Safe redirect handling.
- URL and domain normalization.

# 9. Product 07 — AMANAK Security Awareness

**Target:** Businesses, universities, and enterprises.

### Services

1. Cybersecurity Awareness Programs.
2. Phishing Simulation Campaigns.
3. Security Training Materials.
4. Employee Awareness Assessment.
5. Campaign Analytics.
6. Awareness Reports.
7. Training Completion Tracking.

### Phishing Simulation Requirements

- Authorized campaigns only.
- Test accounts and controlled environments.
- No real email delivery unless explicitly authorized and separately configured.
- Safe landing pages.
- Clear campaign ownership.
- Privacy-conscious reporting.
- No punitive employee monitoring.

# 10. Product 08 — AMANAK Security Services

**Target:** Businesses and institutions.

### Professional Services

1. Cybersecurity Assessment.
2. Vulnerability Assessment.
3. Web Application Security Assessment.
4. Network Security Assessment.
5. Security Architecture Review.
6. Incident Response Support.
7. Digital Security Awareness Training.
8. Security Policy Development.
9. Security Consulting.
10. Cybersecurity Workshops.

All assessment and testing services must operate under documented authorization and agreed scope.

# 11. Mobile Applications

### AMANAK Android

- Personal security dashboard.
- Phishing scanner.
- Security notifications.
- Encrypted local vault.
- TOTP authenticator.
- Biometric access.
- Offline functionality.
- Secure API communication.

### AMANAK iOS

Planned platform expansion using the shared React Native / Expo architecture, subject to platform compatibility and release validation.

# 12. Technology Architecture

| Layer | Technology |
|---|---|
| Web Frontend | React, Vite, TypeScript |
| Mobile | React Native, Expo |
| Backend | Django, Django REST Framework |
| Database | PostgreSQL |
| Cache | Redis |
| Background Jobs | Celery |
| Authentication | JWT |
| AI Gateway | Provider-independent |
| Local AI | Ollama |
| Infrastructure | Docker, Nginx |
| Testing | pytest, Vitest, Playwright |
| CI/CD | GitHub Actions |

# 13. Subscription and Revenue Model

| Plan | Target | Pricing Model |
|---|---|---|
| Free | Individuals | Free |
| Personal Pro | Individuals | Monthly / Annual |
| Family | Families | Monthly / Annual |
| Business Starter | Small businesses | Monthly / Annual |
| Business Professional | Growing businesses | Monthly / Annual |
| Enterprise | Large organizations | Custom Contract |
| Security Services | Organizations | Project / Contract |

**Important:** Prices are pending market research, payment-provider validation, and commercial approval.

### Payment Architecture

- Central Billing Engine.
- Payment Provider Abstraction.
- Transaction Management.
- Webhook Signature Validation.
- Idempotency.
- Replay Protection.
- Refund and Cancellation Management.
- Subscription Lifecycle.
- Payment Reconciliation.
- Google Play Billing integration where required by platform policy.

# 14. Product Status Classification

Every feature must have one of the following statuses:

| Status | Meaning |
|---|---|
| VERIFIED | Implementation and acceptance tests verified |
| REPORTED_COMPLETE | Reported as implemented but not independently verified |
| NEEDS_TESTING | Implementation exists but requires testing |
| NEEDS_SECURITY_REVIEW | Requires security validation |
| IN_PROGRESS | Currently under development |
| PLANNED | Approved for future development |
| BLOCKED | Cannot proceed due to a dependency or unresolved issue |
| DEPRECATED | No longer supported |

**Important:** A feature must not be marked VERIFIED solely because it exists in the codebase or because an implementation agent reported completion.

# 15. Product Acceptance Criteria

Each feature must have:

1. Product description.
2. Target audience.
3. Business value.
4. Functional requirements.
5. Technical implementation reference.
6. Backend authorization requirements.
7. Privacy requirements.
8. Security review.
9. Automated test coverage.
10. Manual acceptance test.
11. Known limitations.
12. Release status.
13. Commercial plan mapping.

# 16. 2027 Strategic Priorities

| Priority | Initiative | Expected Outcome |
|---|---|---|
| P0 | Expo SDK Upgrade | Stable mobile dependencies |
| P0 | Security Assurance | Verified security controls |
| P0 | Android Release Preparation | Google Play readiness |
| P1 | Billing Validation | Commercial payment readiness |
| P1 | Business Product Readiness | B2B launch capability |
| P1 | AI Security Validation | Safe AI functionality |
| P2 | iOS Preparation | Platform expansion |
| P2 | Enterprise Integrations | Enterprise growth |
| P2 | Market Expansion | Regional commercialization |

# 17. Pre-Launch Requirements

Before public launch:

- Complete dependency upgrades.
- Resolve critical and high-risk vulnerabilities.
- Verify authentication and authorization.
- Verify multi-tenant isolation.
- Review payment security.
- Test subscription lifecycle.
- Validate Android production build.
- Validate privacy disclosures.
- Review data retention and deletion.
- Verify backup and recovery.
- Complete incident response documentation.
- Complete release acceptance testing.

# 18. Governance and Maintenance

This catalog is the central product reference for AMANAK.

Updates must be reflected in:

- Product documentation.
- Technical architecture documentation.
- API documentation.
- Security documentation.
- Release notes.
- Commercial plans.
- Test and acceptance records.

Every material update should include:

- Change description.
- Date.
- Responsible owner.
- Affected product.
- Updated status.
- Evidence or reference.

---

**Document Owner:** AMANAK Product & Engineering
**Document Status:** Draft — Pending Review
**Target Year:** 2027
**Next Review:** Before the first 2027 production release.
