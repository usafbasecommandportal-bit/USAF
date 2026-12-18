# Deployment and operations

This directory contains starting points for running the personnel portal behind
a TLS reverse proxy and for scheduled backups. Replace the example host,
certificate paths, and service account with your own values.

## 1. Reverse proxy and TLS

Use Caddy or nginx. The app should listen on loopback only and should not be
directly exposed. The proxy must forward `X-Forwarded-For` and
`X-Forwarded-Proto`; the app needs `TRUST_PROXY=true` and `COOKIE_SECURE=true`.

- `Caddyfile` — Caddy example. Caddy obtains/renews TLS certificates and sets
  the security headers shown.
- `nginx.conf.example` — nginx example using a certificate from your ACME/issuer.

Start Caddy/nginx before the app, and let the proxy health-check `/healthz`.
Keep PostgreSQL and Riak on a private network or localhost; do not publish
either port publicly. Validate the config before use (`caddy validate --config
Caddyfile`, `nginx -t`) and replace every example hostname/certificate path.

## 2. Environment and secrets

Production settings:

```dotenv
NODE_ENV=production
PORT=3000
DATABASE_URL_FILE=/run/secrets/database_url
RIAK_URL_FILE=/run/secrets/riak_url
COOKIE_SECURE=true
TRUST_PROXY=true
SHOW_DEMO_ACCOUNTS=false
SESSION_HOURS=8
BODY_LIMIT=1mb
LOG_LEVEL=info
BACKUP_DIR=/var/lib/personnel-portal/backups
```

Use the `_FILE` variables (or platform-native secret injection) rather than
putting credentials in `.env` or in a repository. The app reads the file at
startup and never prints its value. The example `.env.example` also documents
the direct-variable form.

Do not run the seed/setup command against production personnel data. `npm run
setup` creates the schema and the fictional seed records for a local
prototype; provision real accounts through a separate, audited process.

## 3. Process and health checks

```sh
npm ci
npm start
```

`/healthz` is a process liveness check. `/readyz` returns 200 only when both
PostgreSQL and Riak answer; it returns 503 when either is unavailable. Use
`/readyz` for load-balancer/readiness probes and restart on repeated failures
according to your orchestrator.

Run the app as a dedicated user with no shell if possible. Bind to `127.0.0.1`
or a private interface; expose only the proxy. Log rotation belongs in the
platform or via `deploy/logrotate.conf`; the app writes JSON lines to stdout
with request IDs and redacts password/token/authorization fields.

## 4. Backups and restore drills

`npm run backup` writes a timestamped directory containing a PostgreSQL
custom-format dump, a JSON copy of every Riak personnel record, an index, and
a manifest. Backups are created with directory `0700`/file `0600`
permissions on POSIX; on Windows the tool removes inheritance and grants the
service account, SYSTEM, and Administrators only. Keep backups off the web
root and encrypt them before copying them offsite. `npm run restore:drill`
creates a throwaway PostgreSQL database and Riak buckets, restores the latest
source backup into them, verifies personnel/user/audit/session counts, starts
the app against the restored target, smoke-tests login and `/dashboard`, and
cleans up.

Recommended cadence: at least every 30 minutes for data changes, plus an
offsite copy and a periodic full DR test. The cron example keeps 14 local
backups:

```sh
node scripts/backup.js --keep 14
```

Restore procedure (maintenance window, explicit target environment):

```sh
DATABASE_URL='postgresql://...' RIAK_BUCKET=... RIAK_META_BUCKET=... \
  node scripts/restore.js --from /path/to/backup-directory --yes
```

The restore command replaces the target Riak bucket contents and restores the
PostgreSQL dump into the target database. It refuses to run without `--yes`.
Always restore into a non-production target first, and verify counts and
application behavior before switching traffic. Backups are snapshots of the
two stores; there is no cross-store transaction, so take them during low write
activity or accept that a very short window can differ between Riak and
PostgreSQL.

Monitor backup success and freshness. A backup that has not run recently is
not operational readiness. Test a restore on a schedule, not only when an
incident occurs.

## 5. Access, sessions, and throttling

- Demo account listings are disabled in production. The login page never
  displays passwords.
- Administrators can edit accounts, deactivate users, change roles, and revoke
  all sessions for a user. Password, role, active-state, or personnel-link
  changes revoke that user's sessions; a self password change ends the
  administrator's current session and redirects to `/login?password_changed=1`.
- Login throttling is per IP (20 attempts / 15 minutes) and per IP+account
  (5 failures / 15 minutes; successful logins are not counted). Excess
  attempts return 429 and are logged as `login_rate_limited`.
- The rate-limit store is in-memory. Run a single app instance, or replace it
  with a shared store if you run multiple instances; otherwise limits are per
  instance and reset on restart.
- Sessions are cookies with `HttpOnly`, `SameSite=Lax`, and `Secure` in HTTPS
  deployments. Revocation deletes server-side sessions immediately.

## 6. Production checklist

- [ ] HTTPS terminated at the proxy; `COOKIE_SECURE=true`, `TRUST_PROXY=true`.
- [ ] Demo accounts hidden; only provisioned accounts can sign in.
- [ ] Secrets injected by the platform/secret manager; no secrets in git or logs.
- [ ] PostgreSQL/Riak not publicly reachable; least-privilege credentials.
- [ ] `/healthz` and `/readyz` monitored; backup freshness monitored.
- [ ] Restore drill passed and the procedure documented for the on-call team.
- [ ] JSON logs collected and retained; log rotation configured.
- [ ] Maintenance window and rollback plan for restores.