# Portfolio — Environment configuration

Version referenced: 0.5.0 | 30 December 2026

All credentials below are fictional placeholders. Never commit the actual `.env` file.

## 1. Prepare the local environment

From the Portfolio repository root, create `.env` from `.env.example` only if it does not already exist:

```bash
[ -f .env ] || cp .env.example .env
chmod 600 .env
nano .env
```

Preserve existing database and administrator passwords. For a new installation only, generate unique secrets with `openssl rand -base64 32`.

## 2. Gmail SMTP and email OTP

1. Create a dedicated Gmail account for Portfolio notifications.
2. Open https://myaccount.google.com/security and enable 2-Step Verification.
3. Open https://myaccount.google.com/apppasswords using that account.
4. Enter `Portfolio` as the app name and select Create.
5. Store the generated 16-character app password securely.
6. Add or uncomment these entries in the actual `.env` file:

```dotenv
PORTFOLIO_FROM=abc@gmail.com
SPRING_MAIL_HOST=smtp.gmail.com
SPRING_MAIL_PORT=587
SPRING_MAIL_USERNAME=abc@gmail.com
SPRING_MAIL_PASSWORD=REPLACE_WITH_APP_PASSWORD
```

Use your actual full email address and generated app password (without display spaces), not your normal Google password. Do not duplicate keys. SMTP should use authenticated STARTTLS on port 587; verify the application configuration if delivery fails.

7. Save and run `bash scripts/run.sh` from the repository root.
8. Open http://127.0.0.1:8080/ and select Create Account.
9. Enter test account details, receive the OTP, verify it, and check the new user in the admin dashboard. Log out and sign in again.

**Reported result:** All these registration and login tests passed on the user's local installation.

## 3. Google OAuth — Continue with Google (pending)

1. Open https://console.cloud.google.com/ and create or select a project named Portfolio.
2. Open Google Auth Platform and configure Branding (app name, support email and developer contact).
3. Under Audience, select External for ordinary Gmail users and keep the app in testing initially. Add the Gmail accounts that will test sign-in.
4. Under Data Access, use only the identity scopes required by the application (typically openid, email and profile).
5. Under Clients, create an OAuth client of type Web application.
6. Verify the actual callback route in the Portfolio backend before entering an Authorized redirect URI. Search the local repository with:

```bash
git grep -n -E 'GOOGLE_REDIRECT_URI|google.*callback|callback.*google'
```

The URI must exactly match the application's redirect URI, including scheme, host, port and path. Do not guess the callback. Google generally allows HTTP loopback redirect URIs for local development, but Portfolio may enforce HTTPS; verify its validation before proceeding. Use HTTPS for production.

7. Copy the generated client ID and client secret into the local `.env`:

```dotenv
GOOGLE_CLIENT_ID=EXAMPLE_CLIENT_ID.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=REPLACE_WITH_GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI=REPLACE_WITH_VERIFIED_CALLBACK_URL
```

8. Save and run `bash scripts/run.sh`. Open the local application and test Continue with Google using an authorized test account.
9. Confirm successful login, correct user creation or linking, logout and repeat login. Test cancellation and unauthorized access. Confirm that a matching email cannot result in unsafe account linking.

**Pending:** Exact callback path, local HTTPS requirement, and end-to-end Google login have not been verified. Do not treat the sample values as working credentials.

## 4. Production configuration

Use separate production OAuth credentials and the exact public HTTPS callback URI. Configure the SMTP and OAuth variables in a protected server environment file or hosting provider's secret/environment settings (for example Render). Do not upload `.env` to GitHub. Commit only documentation and `.env.example` with placeholders.

For a self-hosted deployment using the supplied script, `bash scripts/run.sh --prod` selects production Compose settings; this is not by itself a public HTTPS deployment. Configure TLS and access controls separately.

Before public release, resolve the previously reported PostgreSQL security storage, Maven dependency security and container vulnerability scan failures, and verify authentication in production.

## 5. Troubleshooting and safe verification

```bash
docker compose ps
docker exec portfolio-app-1 sh -c 'for k in PORTFOLIO_FROM SPRING_MAIL_HOST SPRING_MAIL_PORT SPRING_MAIL_USERNAME SPRING_MAIL_PASSWORD GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GOOGLE_REDIRECT_URI; do if [ -n "$(printenv "$k")" ]; then echo "$k configured"; else echo "$k missing"; fi; done'
```

- Missing Create Account: verify SMTP settings and provider availability.
- OTP not delivered: check spam, app password, SMTP authentication and STARTTLS.
- Missing Google button: check all OAuth variables and provider availability.
- Redirect URI mismatch: compare the exact URI in Google Cloud and `.env`.
- Access denied: verify OAuth audience and test-user membership.
- Healthy containers do not prove authentication works; perform the functional tests above.
- Never paste secrets or unredacted logs into chat. Revoke and replace exposed credentials.
- The supplied run script preserves the database volume; back up important data before changes and never use `docker compose down -v` unless intentionally deleting the database.

## 6. Completion checklist

- [x] Gmail account and app password created (user reported).
- [x] SMTP, OTP, account creation, admin visibility and repeat login tested (user reported).
- [ ] Verify Google callback and local scheme requirements.
- [ ] Create OAuth client and configure `.env`.
- [ ] Test Google login and account linking.
- [ ] Resolve security QA failures before public release.
- [ ] Configure and test production credentials separately.
