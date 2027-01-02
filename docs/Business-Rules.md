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
11. Private by default. The application admin may see aggregate counts, feature usage and database health only. Never expose member lists, personal records, audit targets, exports or credentials through administrative authority. Legacy family flags confer no access.
12. Password vault inaccessible through other users' API/session, including admin.
13. Encrypt credentials, use HTTPS, scope authentication, scan dependencies. Persist only hashes of random bearer tokens and their member/time metadata in PostgreSQL, with a fixed eight-hour expiry. Revoke on logout, block, password reset and account deletion; all sessions from restored backups must be invalidated before use.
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
26. Only a signed-in non-admin owner may invite a specified non-admin account to read selected sections. Invitations expire after ten minutes and work once. Access is one-way, revocable and read-only. Sharing all sections excludes credentials, vault and integration secrets.
27. Verified email registration and Google sign-in create ordinary accounts only. Keep verified identities separate from editable profile fields. Use one server identity across clients. Never use a sharing code for authentication.
28. Preserve the existing interface and maintain these rules here only. Link affected guides to this document.
29. Ordinary members may permanently delete only their own account after fresh password or same-identity Google verification and typed `DELETE` confirmation. Offer owner-only non-secret export first. Delete the ownership graph atomically; block inconsistent cross-owner links, unhandled member foreign keys and all administrator self-service deletions. Revoke all sessions and related grants/invitations after successful deletion. Record only one anonymous deletion audit event. No promise of immediate backup erasure; deletion requires a durable off-server UUID journal, transactional tombstones, fail-closed restore and a 30-day expiry target for managed backup copies. A destination without a completed backup from the last 48 hours fails expiry visibly and retains its existing copies. Local encrypted backup capture continues even if the journal or off-site storage fails; this is not restore authorization. Checkpoint repair is manual, narrowly scoped and requires owner approval and authoritative live evidence. Disaster recovery needs independently verified completeness and explicit owner approval; public launch requires verified deployment and expiry.

## Compliance and change control

These apply to every person and AI agent working on Portfolio. They add to the numbered rules above and do not replace them.

- Every implemented feature must comply with the rules in this file. The rules apply to all modules, APIs, clients and database changes.
- Read this file and [Development-Standards.md](Development-Standards.md) before starting any implementation.
- Do not introduce behaviour that silently conflicts with a rule.
- If a request or an existing behaviour conflicts with a rule, **stop and ask the product owner for explicit approval** before changing anything. Describe the rule, the conflict and the proposed change.
- After approval, update this file and the other affected documents in the same change.
- Do not copy rules into another document. Link to this file.

## Status and compliance terminology

Use these terms consistently in requirements, documentation and review notes:

- **Implemented:** present in the current source and covered by automated checks where applicable.
- **Partial:** some workflows exist, but required parity, platform validation or feature coverage is incomplete.
- **Experimental:** shipped behind an explicit opt-in flag and not approved for real sensitive data; the Password Vault is currently experimental and disabled by default.
- **Planned:** described for future work but not present in the current implementation.

The current release is a release candidate. Some requirements (live provider availability, native parity, full security review and complete platform testing) remain release gates. See [Testing.md](Testing.md), [Security.md](Security.md) and [Portfolio-PRD.md](Portfolio-PRD.md) for the current status and release history.
