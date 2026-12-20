import 'dotenv/config';
import config from '../lib/config.js';
import { query, closePool } from '../lib/db.js';

const allowNonProduction = process.argv.includes('--allow-non-production');

async function main() {
  if (!allowNonProduction && !config.isProduction) {
    throw new Error('Refusing to run preflight outside NODE_ENV=production. Use --allow-non-production only for a local smoke check.');
  }
  if (process.env.SHOW_DEMO_ACCOUNTS === 'true') {
    throw new Error('SHOW_DEMO_ACCOUNTS must not be true in production.');
  }
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL (or DATABASE_URL_FILE) is not configured.');
  }
  if (!config.cookieSecure) {
    throw new Error('COOKIE_SECURE must be enabled in production.');
  }
  if (!config.trustProxy) {
    throw new Error('TRUST_PROXY must be enabled in production.');
  }
  if (!Number.isFinite(config.sessionHours) || config.sessionHours <= 0 || config.sessionHours > 24) {
      throw new Error('SESSION_HOURS must be a number between 0 and 24.');
    }

    const rateLimitTable = await query("SELECT to_regclass('public.rate_limits') AS table_name");
    if (!rateLimitTable.rows[0].table_name) {
      throw new Error('rate_limits table is missing; apply schema.sql before start.');
    }

    const [personnel, users, sessions, audit, orphanLinks] = await Promise.all([
      query('SELECT COUNT(*)::int AS total FROM personnel'),
      query('SELECT COUNT(*)::int AS total FROM users'),
      query('SELECT COUNT(*)::int AS total FROM sessions'),
      query('SELECT COUNT(*)::int AS total FROM audit_log'),
      query(
        `SELECT COUNT(*)::int AS total
         FROM users u
         LEFT JOIN personnel p ON p.id = u.personnel_id
         WHERE u.personnel_id IS NOT NULL AND p.id IS NULL`
      )
    ]);

  if (personnel.rows[0].total === 0) {
    throw new Error('Personnel table is empty; run the migration or seed before cutover.');
  }
  if (orphanLinks.rows[0].total !== 0) {
    throw new Error(`Found ${orphanLinks.rows[0].total} user link(s) to missing personnel records.`);
  }

  console.log(JSON.stringify({
    ok: true,
    env: config.env,
    sessionHours: config.sessionHours,
    personnel: personnel.rows[0].total,
    users: users.rows[0].total,
    sessions: sessions.rows[0].total,
    audit: audit.rows[0].total,
    orphanLinks: orphanLinks.rows[0].total
  }, null, 2));
}

try {
  await main();
} catch (error) {
  console.error(`Production preflight failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closePool();
}