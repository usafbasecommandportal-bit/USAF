# USAFBC Personnel Portal (Demo)

A login-protected personnel directory for the **USAFBC (USAF Base Command portal)** demonstration, using fictional Air Force personnel. Officers can browse and search the roster; personnel can view their own record; administrators can manage accounts, create/edit/delete records, import CSVs in bulk, view reports, and review audit activity.

Personnel records, accounts, session tokens, and the audit log are stored in **PostgreSQL**. The UI is server-rendered EJS with a small static CSS/JS bundle; there is no frontend build step.

> **Demo only.** Every person, rank, unit, base, email, and phone number in the seed data is fictional. This is not a real military record system and must not be used for actual personnel or sensitive data.

## Features

- Email/password login with scrypt password hashing, server-side sessions, and rotating session expiry.
- CSRF protection on state-changing forms, same-origin login check, login rate limiting, and security headers via Helmet.
- Server-side session revocation: password/role/active/personnel-link changes revoke a user's sessions, with an explicit admin revoke action and self-logout on password change.
- Login throttling per IP and per IP+account, backed by PostgreSQL `rate_limits` for shared state across instances, with 429 responses and structured audit/logging.
- `/healthz` liveness and `/readyz` readiness checks that verify PostgreSQL.
- Automated PostgreSQL backups, timestamped archives, and an automated restore drill that restores into throwaway storage, verifies counts, and smoke-tests the restored app.
- Structured JSON request/error logging with redaction, request IDs, and safe shutdown handling.
- Role-based access:
  - **admin** — create/edit/delete personnel records, manage users, view audit log.
  - **officer** — browse/search roster and open personnel records; no management.
  - **personnel** — view only the personnel record linked to their account.
- Roster with text search and component/status filters.
- Personnel detail pages with biography, assignment/command history, skills, contact details, clearance, status, and last-updated time.
- Admin screens for users, personnel records, bulk CSV import, reports, and audit entries.
- Delete flow with client confirmation and server-side authorization.
- Responsive layout with keyboard-visible focus and reduced-motion support.
- Automated validation/password tests and a smoke-tested server flow.

## Requirements

- Node.js 20+ (tested with Node 24).
- PostgreSQL 14+ (the local demo uses PostgreSQL 18).
- Optional Riak KV only for a one-time migration from the legacy Riak layout; the running app does not use it.
- Optional: `curl`/a browser for smoke testing.

## Quick start

```bash
cd personnel-portal
npm install
npm run setup
npm start
```

Open <http://localhost:3000>.

`npm run setup` creates the `personnel` database if needed, applies `schema.sql`, seeds 30 fictional personnel records into PostgreSQL, and upserts the demo accounts. It is safe to re-run; use `npm run reset` for a clean reseed.

Optional environment: copy `.env.example` to `.env` and adjust. The app loads `.env` through `dotenv`. Defaults work for a local PostgreSQL setup:

```ini
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://postgres@127.0.0.1:5432/personnel
COOKIE_SECURE=false
TRUST_PROXY=false
SHOW_DEMO_ACCOUNTS=true
SESSION_HOURS=8
BODY_LIMIT=1mb
LOG_LEVEL=info
BACKUP_DIR=./backups
```

Set `COOKIE_SECURE=true` and `TRUST_PROXY=true` (behind a TLS proxy) in production. Keep
`SHOW_DEMO_ACCOUNTS=false` there. For a different database, update `DATABASE_URL`.
The app supports `DATABASE_URL_FILE` for secrets-manager injection. Legacy Riak
variables are only needed by `npm run migrate:personnel` when moving data out of
the old Riak layout.

### One-time migration from legacy Riak

If existing personnel records are still in Riak:

1. Start the legacy Riak instance and confirm `curl http://127.0.0.1:8098/ping` returns 200.
2. Set the legacy Riak variables in the environment or `.env` for the migration only.
3. Run `npm run migrate:personnel`. It applies the schema and upserts every Riak personnel record into PostgreSQL.
4. Run `npm run verify:postgres`. It checks the personnel count and that every non-null user `personnel_id` link resolves to a personnel row.
5. Start the app against PostgreSQL. The running app no longer reads Riak; legacy Riak variables can be removed after verification.

The migration only moves personnel records. It does not create user accounts or change existing `users.personnel_id` links.

## Demo accounts

These demo credentials are for the local prototype only. The login page lists accounts but does not display passwords; set `SHOW_DEMO_ACCOUNTS=false` (the production default) and provision real accounts before any real use. Change every password before deployment.

| Email | Password | Role | Linked record |
|---|---|---|---|
| `admin@demo.local` | `Admin!2026` | admin | — |
| `officer-one@demo.local` | `Officer!2026` | officer | — |
| `officer-two@demo.local` | `Officer!2026` | officer | — |
| `member-one@demo.local` | `Member!2026` | personnel | `0001` |
| `member-two@demo.local` | `Member!2026` | personnel | `0002` |

`inactive@demo.local` / `Inactive!2026` exists in the seed but is deactivated and cannot sign in.

## Routes

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/login` | public | Sign in and demo account list |
| POST | `/login` | public | Authenticate (same-origin, rate-limited) |
| POST | `/logout` | authenticated | Destroy session |
| GET | `/dashboard` | authenticated | Role-specific dashboard |
| GET | `/roster` | admin/officer | Search/filtered roster |
| GET | `/personnel/new` | admin | Add-record form |
| POST | `/personnel` | admin | Create record |
| GET | `/personnel/:id` | admin/officer/owner | Personnel detail |
| GET | `/personnel/:id/edit` | admin | Edit form |
| POST | `/personnel/:id` | admin | Update record |
| POST | `/personnel/:id/delete` | admin | Delete record |
| GET | `/admin` | admin | Admin overview |
| GET | `/admin/users` | admin | User list/create form |
| POST | `/admin/users` | admin | Create user |
| GET | `/admin/users/:id` | admin | Edit-user form |
| POST | `/admin/users/:id` | admin | Update user (revokes sessions on credential/access changes) |
POST | `/admin/users/:id/revoke-sessions` | admin | Revoke all sessions for a user |
| GET | `/admin/personnel` | admin | Record management list |
| GET | `/admin/import` | admin | Bulk import form and last preview |
| POST | `/admin/import` | admin | Dry-run or commit a CSV import |
| GET | `/admin/import/template` | admin | Download the CSV header template |
| GET | `/admin/reports` | admin | Directory totals and data-quality reports |
| GET | `/admin/audit` | admin | Audit log |
| GET | `/healthz` | public | Liveness check (process uptime) |
GET | `/readyz` | public | Readiness check (PostgreSQL; 503 if unavailable) |

IDs are zero-padded four-digit strings (`0001`–`0030` in the seed). New records get the next numeric ID.

## Data model

### PostgreSQL

- `personnel`: one row per person with `id`, name, rank, branch, component, specialty, unit, base, email, phone, status, `start_date`, clearance, bio, `skills` (text array), `assignments` (JSONB history), and `updated_at`. Admins edit assignments in the personnel form using one line per assignment: `Unit | Role | Start Date | End Date` (blank end date means current).
- `users`: email, display name, role, optional linked `personnel_id`, scrypt password hash, active flag, timestamps. A partial unique index prevents two accounts from linking the same personnel record.
- `sessions`: hashed session token, CSRF token, user, expiry, IP, user agent.
- `audit_log`: actor, action, entity type/id, JSON details, IP, timestamp.
- `rate_limits`: per-key login attempt counters with window reset timestamps, used for shared throttling across app instances.

Personnel IDs are zero-padded four-digit strings (`0001`–`0030` in the seed). New records get the next numeric ID. `lib/personnel.js` is the PostgreSQL read/write layer. `lib/riak.js` is a legacy reader used only by `npm run migrate:personnel`.

Audit events include login success/failure, logout, personnel create/update/delete, user create/update, and bulk imports.

## Bulk import

Administrators can paste a CSV export into `/admin/import` and run a dry run. Required columns are `name`, `rank`, `component`, `specialty`, `startDate`, and `email`; optional columns are `branch`, `unit`, `base`, `phone`, `status`, `clearance`, `bio`, and `skills`. Quote fields containing commas or newlines.

The dry run validates every row and reports row numbers, valid/invalid counts, and issues. It writes nothing. Committing requires a clean preview and an explicit confirmation. Email must be unique against the directory and within the CSV; duplicates and invalid rows block the commit. Each valid row becomes a new personnel record with one current assignment built from its unit, specialty, and start date. Imported records and a summary are written to the audit log.

This build accepts pasted CSV rather than multipart file uploads.

## Security notes

- Passwords are hashed with scrypt (64-byte key, random salt); plain passwords are never stored.
- Session tokens are random, stored only as SHA-256 hashes, HttpOnly, SameSite=Lax, and Secure when `COOKIE_SECURE=true`/production.
- CSRF tokens are per-session and required for all POSTs except `/login`; the login form also checks same-origin.
- All SQL is parameterized; EJS output is HTML-escaped.
- Helmet sets CSP, anti-clickjacking, referrer policy, and other headers.
- Login attempts are limited per IP (20/15 minutes) and per IP+account (5 failures/15 minutes; successful logins are not counted). Excess attempts return 429.
- Session revocation is immediate server-side: password, role, active-state, or personnel-link changes revoke the account's sessions, and the admin UI has a direct revoke action. A self password change clears the current session.
- Sessions expire after eight hours and idle/sliding expiry is applied. Login counters live in PostgreSQL `rate_limits`, so limits are shared across app instances and survive restarts; expired rows are cleaned up periodically.
- `/healthz` checks process liveness; `/readyz` checks PostgreSQL and returns 503 when unavailable.
- `npm run backup` writes a timestamped PostgreSQL dump and manifest; `npm run restore:drill` restores into a throwaway database, verifies counts and user links, and smoke-tests the restored app. Backups are single-store snapshots; take them during low write activity or accept a short consistency window.
- This prototype uses local development credentials and demo seed data. Do not use `npm run setup`/`seed` in production with real personnel. Use a secrets manager or `_FILE` injection, TLS, a hardened PostgreSQL network, tested backups, and real authentication. Do not expose the raw database publicly.

## Tests and smoke verification

Run the unit tests:

```bash
npm test
```

The project was also exercised with a live server:

- login as admin/officer/personnel; inactive account rejected;
- dashboard, roster, filters, and personnel detail rendering;
- member access to own record allowed and another record/roster denied (403);
- officer roster allowed and admin area denied (403);
- create, update, and delete a personnel record; deletion removed it from the admin list;
- update assignment history and verify the chronological detail view; malformed assignment lines return a validation error;
- CSV dry run with an in-file duplicate and a commit blocked while errors exist; clean commit created two records and reported `imported=2`;
- admin reports page rendered 30 seed records (32 after the two test imports) with component/status/branch/unit breakdowns and data-quality checks;
- missing CSRF returned 403; validation returned 400;
- admin user update changed the password and the new password worked; restoring the original password also worked;
- changing a user's password revoked that user's existing sessions, and an explicit revoke-sessions action did the same; a self password change ended the current session and redirected to `/login?password_changed=1`;
- login throttling returned 401 for the first five failures and 429 for the sixth, while a different account could still sign in; the PostgreSQL-backed limiter and its cleanup/reset behavior are covered by `npm run test:rate-limit` and `npm run test:login-throttle`;
- `/healthz` returned JSON OK and `/readyz` returned 503 with PostgreSQL unavailable, then 200 after recovery;
- `npm run backup` produced timestamped PostgreSQL dumps and manifests, and `npm run restore:drill` restored into a throwaway database, passed count/session/user-link verification, and smoke-tested login and `/dashboard` against the restored app.

## Project layout

```text
personnel-portal/
  server.js             Express app, routes, auth/CSRF wiring, audit logging
  seed.js               30 fictional records + demo accounts
  setup.js              creates DB, applies schema, runs seed
  schema.sql            PostgreSQL tables/indexes
  lib/
      auth.js             sessions, CSRF, role/access helpers
      backup.js           PostgreSQL archive creation and manifest
      config.js           environment config, secrets via _FILE, limits
      db.js               PostgreSQL pool/query helpers
      health.js           PostgreSQL readiness check
      import.js           CSV parsing and per-row validation
      logger.js           JSON-lines logging with redaction
      password.js         scrypt hash/verify
            personnel.js        PostgreSQL personnel read/write layer
            rate-limit-store.js PostgreSQL-backed shared login limiter
            riak.js             legacy Riak reader for one-time migration
            validate.js         input normalization/validation
        scripts/
          backup.js           create timestamped archives and manifest
          restore.js          restore into an explicit target environment
          restore-drill.js    restore into throwaway storage, verify counts, and smoke-test the app
          migrate-personnel.js  one-time Riak to PostgreSQL personnel migration
          verify-postgres.js    verify personnel counts and user links
  views/
    admin-import.ejs     bulk import preview/commit form
    admin-reports.ejs    reports dashboard
  deploy/
    Caddyfile, nginx.conf.example, backup.cron, logrotate.conf, README.md
  public/
      css/app.css
      js/app.js
      favicon.svg
      usafbc-logo.svg
      usafbc-seal.png
  test/
    import.test.js       CSV validation and duplicate tests
    password.test.js
    validation.test.js
```

## Operations

Run the backup and restore drill on a schedule; a backup that has not been
tested is not operational readiness.

```bash
# Create a timestamped backup under BACKUP_DIR (default ./backups)
npm run backup

# Create a backup and keep the newest 14
node scripts/backup.js --keep 14

# Restore into a throwaway PostgreSQL database and verify counts
npm run restore:drill

# Manual restore into an explicit target (maintenance window, --yes required)
DATABASE_URL='postgresql://...' npm run restore -- --from /path/to/backup-directory --yes
```

`npm run backup` writes a manifest with personnel/user/audit/session counts and
a single PostgreSQL custom-format dump. `npm run restore:drill` creates a
throwaway PostgreSQL database, restores the backup into it, starts the app
against the restored target, smoke-tests login and `/dashboard`, and cleans up.
See `deploy/README.md` for reverse-proxy, TLS, secrets-injection, cron/logrotate,
and production checklist details.

Health endpoints: `/healthz` is liveness; `/readyz` returns 503 when PostgreSQL
is unavailable. Login throttling is PostgreSQL-backed (20 attempts/15 minutes
per IP and 5 failures/15 minutes per IP+account), so counters are shared
across app instances and survive restarts. Admin actions revoke sessions immediately
on password/role/active/personnel-link changes.

## Reset / reseed

```bash
npm run reset
```

This truncates users, sessions, audit history, and personnel, then reseeds the
demo data. It is destructive; run it only when you want a clean prototype.

## Troubleshooting

- **EADDRINUSE**: another process is on port 3000; stop it or change `PORT`.
- **Database errors**: run `npm run setup`; confirm `DATABASE_URL` and that PostgreSQL is running.
- **Login redirected back**: check `COOKIE_SECURE` (it must be false for plain HTTP local use) and that you are not in a production HTTPS context while testing over HTTP.
- **Empty roster after seed**: rerun `npm run reset`; if migrating from Riak, run `npm run migrate:personnel` and verify the PostgreSQL count.