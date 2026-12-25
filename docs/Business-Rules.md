# Common business rules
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
20. Semantic versioning and changelog.
21. Additive, backward-compatible data changes; backup before upgrade.
22. Self-hosted private infrastructure.
23. Dev database binding localhost only; no published DB port in production.
24. Modular business boundaries in a single Spring Boot process and PostgreSQL.
25. Release only after functional, integration, security and target platform checks.

The source is a release candidate. Some requirements (live provider availability, native parity, security scan and full platform testing) remain release gates.
