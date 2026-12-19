# Production cutover runbook

This is a starting point for cutting the personnel portal over to PostgreSQL. It
does not contain credentials, a host, or a domain; fill those from your platform
and secret manager before use.

## 1. Preconditions

- [ ] Current PostgreSQL backup completed and verified with `npm run verify:postgres`.
- [ ] Production preflight passes with demo accounts disabled and the target `DATABASE_URL`.
- [ ] Riak is retained read-only/offline as a rollback source until the rollback window closes.
- [ ] DNS, TLS, and the reverse proxy are ready; only the proxy is public.
- [ ] Application secrets are injected via `_FILE` variables or the platform secret store.
- [ ] Maintenance window and rollback owner are agreed.

## 2. Pre-cutover checks

```sh
SHOW_DEMO_ACCOUNTS=false NODE_ENV=production npm run preflight:production
```

Expected output includes `ok: true`, personnel/users counts, zero sessions, zero
audit rows, and zero orphan links. If this fails, stop; do not switch traffic.

Back up the current database immediately before the switch:

```sh
npm run backup
```

Record the backup directory and manifest counts. Confirm the backup is off the
web root and has the intended retention/permissions.

## 3. Deploy and switch

1. Deploy the application with `NODE_ENV=production`, the target `DATABASE_URL`,
   `TRUST_PROXY=true`, `COOKIE_SECURE=true`, and `SHOW_DEMO_ACCOUNTS=false`.
2. Apply the schema only if the target does not already have it. Do not run
   `npm run setup`/`seed` against production; those create fictional demo data.
3. Start the app and check `/healthz` (liveness) and `/readyz` (PostgreSQL).
4. Switch the proxy to the new app instance.
5. Run the smoke checks below with a provisioned admin account and a dedicated
   test personnel record. Remove the test record afterward.

Smoke checks:

- `GET /healthz` returns 200.
- `GET /readyz` returns 200 and reports PostgreSQL available.
- Login with a provisioned admin returns a session redirect.
- `/dashboard` and `/roster` return 200 and show expected data.
- Create, update, and delete a dedicated test personnel record; confirm the
  audit log contains the actions and the record disappears.
- Change a test user's password or deactivate the account; confirm the old
  session is revoked and new credentials work.
- Trigger repeated failed logins for one account; confirm throttling returns 429
  and a different account can still sign in.
- Confirm the old Riak path is not required by the app or its health checks.

## 4. Rollback

If smoke checks fail:

1. Stop the new app and switch the proxy back to the previous target.
2. Restore the pre-cutover backup into the target database:
   ```sh
   DATABASE_URL='postgresql://[REDACTED]' node scripts/restore.js --from /path/to/backup-directory --yes
   ```
3. Verify counts and run `/readyz`; confirm the previous app is serving.
4. Keep the failed deployment and logs for investigation; do not delete Riak.

If the failure is data corruption rather than deployment, restore to a new
database, verify, and switch only after the on-call owner approves.

## 5. Post-cutover

- Watch `/readyz`, login failures, 429s, audit writes, and backup freshness.
- Keep the pre-cutover backup and Riak rollback source for the agreed window.
- Run the restore drill against a production-like target before decommissioning
  Riak. Only after that should Riak be removed from backups/runtime documentation.
- Add offsite/encrypted copies and freshness alerts before relying on local backups alone.

## 6. Not verified here

This runbook was not executed against a real host, domain, TLS proxy, or secret
manager. The Caddy/nginx examples, `_FILE` secret support, PostgreSQL-only app,
and CI restore/preflight gates have been tested locally/in CI, but live HTTPS,
scheduled production backups, and offsite copies remain unverified.