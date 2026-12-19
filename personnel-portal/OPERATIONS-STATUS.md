# Personnel Portal — Operational Status

Last updated: 2026-12-19
Repo: `usafbasecommandportal-bit/USAF`  
Status: local prototype with operational hardening implemented and verified; not yet production-deployed.

## Current state

- Personnel migration is merged to `main`; production cutover and Riak decommission remain.
- Local app: `http://localhost:3000`
- `/healthz` and `/readyz` return 200 when PostgreSQL is available.
- Data: 30 fictional personnel records, 6 accounts, 0 sessions, 0 audit rows.
- All personnel data is fictional demo data. No real personnel data is used.
- Personnel records, accounts, sessions, and audit are all in PostgreSQL. Legacy Riak is retained only for the one-time migration reader.

## Implemented

- Express/EJS server-rendered app; no frontend build step.
- Personnel records, accounts, sessions, and audit log in PostgreSQL.
- Role-based access: admin, officer, and personnel (own record only).
- Email/password login with scrypt hashing, server-side sessions, CSRF protection, and same-origin login checks.
- Session revocation on password, role, active-state, or personnel-link changes; explicit admin revoke action; self password change clears the current session.
- Login throttling: 20 attempts/15 minutes per IP and 5 failures/15 minutes per IP+account, backed by PostgreSQL `rate_limits` so state is shared across app instances; successful logins excluded; 429 responses.
- `/healthz` liveness and `/readyz` PostgreSQL readiness with 503 on dependency failure.
- Structured JSON logs with request IDs, redaction of password/token/authorization fields, and safe shutdown handling.
- Admin CSV import with dry-run/commit validation, duplicate detection, and audit events.
- Admin reports with component/status/branch/unit breakdowns, top units, active count, and data-quality checks.
- Timestamped PostgreSQL backups with manifests, retention, restricted permissions, and a restore drill into throwaway storage.
- Deployment examples for Caddy/nginx, backup cron, and logrotate.
- Production-config preflight gate checking env, cookie/proxy settings, session window, counts, and orphan user links.
- GitHub Actions workflow running `npm ci`, `npm test`, and a PostgreSQL 18 restore-drill job (seeding, CRUD smoke, restore, verifier, app smoke) on changes, weekly schedule, and manual dispatch.

## Verification evidence

- `npm test`: 14/14 passing without a seeded DB; with `PERSONNEL_DB_TEST=1`, 17/17 passing (PostgreSQL CRUD, rate-limit store, and login throttle tests included).
- `npm audit`: 0 vulnerabilities.
- Backup/restore drill passed with 30 personnel, 6 users, 0 audit rows, and 0 sessions; restored-app login and `/dashboard` smoke passed.
- Changing a user's password or deactivating an account revoked existing sessions; the old cookie redirected to `/login`, and new credentials worked.
- A display-only edit did not revoke the session.
- Login throttling returned five 401 responses followed by 429 for one account; a different account could still sign in. The PostgreSQL-backed limiter, window reset, decrement/cleanup, and multi-account behavior are covered by `npm run test:rate-limit` and `npm run test:login-throttle`.
- `/readyz` returned 503 with PostgreSQL unavailable and 200 after recovery.
- PostgreSQL verification: 30 personnel, 6 users, 0 audit rows, 0 sessions, 0 orphan user links; restore drill runs the same verifier on the restored target.
- GitHub Actions test and restore-drill jobs passed before merge; the restore job also passes `npm run test:personnel-db` after seeding.
- `npm run test:personnel-db` passed locally against the seeded PostgreSQL database (create/read/update/list/delete, cleanup verified).
- Production-config preflight passes against the seeded database with `NODE_ENV=production` (30 personnel, 6 users, 0 sessions, 0 audit rows, 0 orphan links).
- Final local database counts: 6 users, 0 sessions, 0 audit rows, 30 personnel.

## Not verified / production gaps

- No real TLS reverse proxy or external secrets manager has been deployed. Caddy/nginx examples and `_FILE` secret support are included, but the HTTPS path was not exercised end to end.
- Backups are local. Offsite/encrypted copies and backup-freshness monitoring/alerting are not implemented. CI runs a fresh-seed restore drill weekly and on manual dispatch, but it does not exercise production backup artifacts or a scheduled production restore.
- The restore drill verifies personnel/user/audit/session counts and performs an app-level login and `/dashboard` smoke against the restored target.
- Login counters are PostgreSQL-backed and shared across app instances; expired rows are cleaned periodically. Verify cleanup/query performance and alerting at production volume.
- Real account provisioning, password reset, MFA, and account lifecycle are not implemented. The seed remains fictional demo data; do not run `npm run setup`/`seed` in production with real data.
- The Caddy/nginx configs have not been validated with those binaries because they are not installed here.

## Next priorities

1. Deploy behind a real TLS proxy with `NODE_ENV=production`, `TRUST_PROXY=true`, `COOKIE_SECURE=true`, and `SHOW_DEMO_ACCOUNTS=false`; inject secrets via the platform or `_FILE` variables.
2. Add encrypted offsite backups, retention/freshness monitoring, alerts, and a scheduled restore drill.
3. Review rate-limit table growth/cleanup at production volume and add alerting if needed.
4. Add audited provisioning/password reset and consider MFA for real personnel data.
5. Add broader end-to-end smoke tests for revocation/readiness and production-like restores; throttle coverage is in place.
6. Run the production cutover: back up, migrate if needed, run `npm run verify:postgres`, switch traffic, and only after a rollback window decommission Riak.

## Run locally

```bash
cd personnel-portal
npm ci
npm run setup    # local demo only: creates schema and fictional seed data
npm start
```

Open `http://localhost:3000`.

Tests:

```bash
npm test
```

The PostgreSQL CRUD smoke test needs a seeded database; CI sets `PERSONNEL_DB_TEST=1` after `npm run setup`:

```bash
PERSONNEL_DB_TEST=1 npm run test:personnel-db
```

The shared rate-limit and login throttle tests use the same seeded database:

```bash
PERSONNEL_DB_TEST=1 npm run test:rate-limit
PERSONNEL_DB_TEST=1 npm run test:login-throttle
```

The production deploy gate checks configuration, counts, and orphan links. Run it with demo accounts disabled:

```bash
SHOW_DEMO_ACCOUNTS=false NODE_ENV=production npm run preflight:production
```

Backups and restore drill:

```bash
npm run backup
npm run restore:drill
```

Manual restore requires an explicit target environment and `--yes`:

```bash
DATABASE_URL='...' npm run restore -- --from /path/to/backup-directory --yes
```

Use `.env.example` as the template. The local `.env` is ignored by git and is not committed. Demo accounts are local-only; the login page no longer displays passwords.

## Repository state

- Main is clean and in sync with `origin/main`.
- The personnel portal and CI workflow are on `main`.
- `.env`, `node_modules/`, `backups/`, and `_test/` are excluded from git.