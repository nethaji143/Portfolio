# Business Rules — single source of truth

This file is the single source of truth for Portfolio business rules. Every module, API, database change, client and documentation update must comply with these rules globally. Do not create a competing or duplicate business-rules document; reference this file instead.

**Required before implementation:** read this file and [Development-Standards.md](Development-Standards.md), then follow the [Feature-Development-Guide.md](Feature-Development-Guide.md) workflow. If a change introduces or alters a business rule, update this file as part of the same change and preserve valid existing rules.

## Rules

1. Minimize input fields.
2. Derive maximum meaningful outputs, without invented inputs.
3. Required fields show red asterisk and backend validation.
4. Calculate on Java backend using decimal arithmetic.
5. Validate on both client and server.
6. Manual fallback is always available.
7. Prioritize official free APIs.
8. Paid API requires explicit approval.
9. Supported provider connections can be changed without rebuilding.
10. Authorize every data read and write on server.
11. Admin controls family financial visibility; own-edit only.
12. Password vault inaccessible through other users' API/session, including admin.
13. Encrypt credentials, use HTTPS, scope authentication, scan dependencies.
14. Avoid double counts; no projection in assets. Reconcile generic legacy records before using detailed modules.
15. User profile-level ISO country/currency; preserve currency of existing record; never silently combine currencies.
16. Validate, preview, confirm imports before saving.
17. Export selected modules/fields or empty template; owner only, no credentials.
18. Generated OpenAPI for all REST routes; development Swagger UI.
19. Update relevant docs with changes.
20. Semantic versioning and a documented release history (maintained in the PRD/readme, without parallel competing changelog documents).
21. Additive, backward-compatible data changes; backup before upgrade.
22. Self-hosted private infrastructure.
23. Dev database binding localhost only; no published DB port in production.
24. Modular business boundaries in a single Spring Boot process and PostgreSQL.
25. Release only after functional, integration, security and target platform checks.

## Status and compliance terminology

Use these terms consistently in requirements, documentation and review notes:

- **Implemented:** present in the current source and covered by automated checks where applicable.
- **Partial:** some workflows exist, but required parity, platform validation or feature coverage is incomplete.
- **Experimental:** shipped behind an explicit opt-in flag and not approved for real sensitive data; the Password Vault is currently experimental and disabled by default.
- **Planned:** described for future work but not present in the current implementation.

The current release is a release candidate. Some requirements (live provider availability, native parity, full security review and complete platform testing) remain release gates. See [Testing.md](Testing.md), [Security.md](Security.md) and [Portfolio-PRD.md](Portfolio-PRD.md) for the current status and release history.
