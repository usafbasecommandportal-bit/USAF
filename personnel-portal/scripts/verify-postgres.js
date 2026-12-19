import 'dotenv/config';
import { query, closePool } from '../lib/db.js';

async function main() {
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
  console.error(`PostgreSQL verification failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closePool();
}