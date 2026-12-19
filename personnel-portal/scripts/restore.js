import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import config from '../lib/config.js';
import { query, closePool } from '../lib/db.js';
import { readBackup } from '../lib/backup.js';
import { putPersonnel, listPersonnel } from '../lib/personnel.js';

const execFileAsync = promisify(execFile);
const args = process.argv.slice(2);
const fromIndex = args.indexOf('--from');
const source = fromIndex !== -1 && args[fromIndex + 1] ? path.resolve(args[fromIndex + 1]) : null;

if (!source || !args.includes('--yes')) {
  console.error('Usage: node scripts/restore.js --from <backup-directory> --yes');
  console.error('Target database comes from DATABASE_URL.');
  process.exit(1);
}

try {
  const { manifest, people } = await readBackup(source);
  const sourceLabel = people.length
    ? `${people.length} personnel records and the database dump`
    : 'the database dump';
  console.log(`Restoring ${sourceLabel} into ${config.databaseUrl}.`);

  await execFileAsync(
    'pg_restore',
    ['--clean', '--if-exists', '--no-owner', '--no-acl', '--dbname', config.databaseUrl, path.join(source, 'database.dump')],
    { stdio: 'inherit', env: { ...process.env, PGCONNECT_TIMEOUT: '5' } }
  );

  const schema = await fs.readFile(new URL('../schema.sql', import.meta.url), 'utf8');
  await query(schema);

  for (const person of people) await putPersonnel(person);

  const [users, audit, sessions] = await Promise.all([
    query('SELECT COUNT(*)::int AS total FROM users'),
    query('SELECT COUNT(*)::int AS total FROM audit_log'),
    query('SELECT COUNT(*)::int AS total FROM sessions')
  ]);

  const restoredPersonnel = await listPersonnel();

  if (users.rows[0].total !== manifest.userCount) {
    throw new Error(`User count mismatch: restored ${users.rows[0].total}, backup says ${manifest.userCount}.`);
  }
  if (audit.rows[0].total !== manifest.auditCount) {
    throw new Error(`Audit count mismatch: restored ${audit.rows[0].total}, backup says ${manifest.auditCount}.`);
  }
  if (manifest.sessionCount !== undefined && sessions.rows[0].total !== manifest.sessionCount) {
    throw new Error(`Session count mismatch: restored ${sessions.rows[0].total}, backup says ${manifest.sessionCount}.`);
  }
  if (restoredPersonnel.length !== manifest.personnelCount) {
    throw new Error(`Personnel count mismatch: restored ${restoredPersonnel.length}, backup says ${manifest.personnelCount}.`);
  }

  console.log(JSON.stringify({
    ok: true,
    personnel: restoredPersonnel.length,
    users: users.rows[0].total,
    audit: audit.rows[0].total,
    sessions: sessions.rows[0].total
  }, null, 2));
} catch (error) {
  console.error(`Restore failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closePool();
}