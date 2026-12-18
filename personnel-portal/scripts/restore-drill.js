import 'dotenv/config';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Client } from 'pg';
import { spawnSync } from 'node:child_process';
import config from '../lib/config.js';

const DRILL_DB = 'personnel_restore_drill';
const DRILL_BUCKET = 'personnel_restore_drill';
const DRILL_META = 'personnel_meta_restore_drill';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with exit code ${result.status}.`);
  }
}

async function deleteBucket(name) {
  const response = await fetch(`${config.riakUrl}/buckets/${name}`, { method: 'DELETE' });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Could not delete Riak bucket ${name}: ${response.status} ${response.statusText}.`);
  }
}

async function main() {
  if (!config.databaseUrl) throw new Error('DATABASE_URL is required for the restore drill.');

  const sourceUrl = new URL(config.databaseUrl);
  const adminUrl = new URL(sourceUrl);
  adminUrl.pathname = '/postgres';
  const targetUrl = new URL(sourceUrl);
  targetUrl.pathname = `/${DRILL_DB}`;

  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'personnel-restore-drill-'));
  const backupDir = path.join(temp, 'backup');
  const adminClient = new Client({ connectionString: adminUrl.toString() });

  await adminClient.connect();
  await adminClient.query(`DROP DATABASE IF EXISTS "${DRILL_DB}" WITH (FORCE)`);
  await adminClient.query(`CREATE DATABASE "${DRILL_DB}"`);
  await adminClient.end();

  try {
    run(process.execPath, ['scripts/backup.js', '--out', backupDir], { cwd: process.cwd(), env: process.env });
    const manifest = JSON.parse(await fs.readFile(path.join(backupDir, 'manifest.json'), 'utf8'));

    const restore = spawnSync(
      process.execPath,
      ['scripts/restore.js', '--from', backupDir, '--yes'],
      {
        cwd: process.cwd(),
        stdio: 'inherit',
        env: {
          ...process.env,
          DATABASE_URL: targetUrl.toString(),
          RIAK_BUCKET: DRILL_BUCKET,
          RIAK_META_BUCKET: DRILL_META
        }
      }
    );

    if (restore.status !== 0) throw new Error('Restore command failed.');

    const db = new Client({ connectionString: targetUrl.toString() });
    await db.connect();
    const { rows } = await db.query(
      'SELECT (SELECT COUNT(*)::int FROM users) AS users, (SELECT COUNT(*)::int FROM audit_log) AS audit'
    );
    await db.end();

    const indexResponse = await fetch(`${config.riakUrl}/buckets/${DRILL_META}/keys/index`);
    if (!indexResponse.ok) throw new Error(`Riak index returned ${indexResponse.status}.`);
    const index = await indexResponse.json();

    if (rows[0].users !== manifest.userCount) {
      throw new Error(`User count mismatch: ${rows[0].users} restored, backup says ${manifest.userCount}.`);
    }
    if (rows[0].audit !== manifest.auditCount) {
      throw new Error(`Audit count mismatch: ${rows[0].audit} restored, backup says ${manifest.auditCount}.`);
    }
    if ((index.ids || []).length !== manifest.personnelCount) {
      throw new Error(`Personnel count mismatch: ${(index.ids || []).length} restored, backup says ${manifest.personnelCount}.`);
    }

    console.log(`RESTORE DRILL PASSED: ${manifest.personnelCount} personnel, ${manifest.userCount} users, ${manifest.auditCount} audit rows.`);
  } finally {
    try {
      const cleanup = new Client({ connectionString: adminUrl.toString() });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS "${DRILL_DB}" WITH (FORCE)`);
      await cleanup.end();
    } catch (error) {
      console.warn(`Cleanup warning: database drop failed: ${error.message}`);
    }

    for (const bucket of [DRILL_BUCKET, DRILL_META]) {
      try {
        await deleteBucket(bucket);
      } catch (error) {
        console.warn(`Cleanup warning: ${error.message}`);
      }
    }

    await fs.rm(temp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`RESTORE DRILL FAILED: ${error.message}`);
  process.exit(1);
});