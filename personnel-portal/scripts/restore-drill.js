import 'dotenv/config';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Client } from 'pg';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import net from 'node:net';
import config from '../lib/config.js';
import { hashPassword } from '../lib/password.js';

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

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

async function waitForReady(port, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/readyz`);
      if (response.ok) return;
    } catch {
      // The app may still be starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Restored app did not become ready in time.');
}

async function smokeRestoredApp(targetUrl, bucket, metaBucket) {
  const smokeDb = new Client({ connectionString: targetUrl.toString() });
  await smokeDb.connect();
  const email = `restore-smoke-${Date.now()}@local.test`;
  const password = `smoke-${crypto.randomBytes(12).toString('base64url')}!`;
  await smokeDb.query(
    'INSERT INTO users (email, display_name, role, password_hash, is_active) VALUES ($1, $2, $3, $4, true)',
    [email, 'Restore Smoke', 'admin', hashPassword(password)]
  );
  await smokeDb.end();

  const port = await getFreePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: targetUrl.toString(),
      RIAK_BUCKET: bucket,
      RIAK_META_BUCKET: metaBucket,
      PORT: String(port),
      COOKIE_SECURE: 'false',
      TRUST_PROXY: 'false',
      SHOW_DEMO_ACCOUNTS: 'false',
      LOG_LEVEL: 'error'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });

  try {
    await waitForReady(port);

    const login = await fetch(`http://127.0.0.1:${port}/login`, {
          method: 'POST',
          redirect: 'manual',
          headers: {
        'content-type': 'application/x-www-form-urlencoded',
        origin: `http://127.0.0.1:${port}`
      },
      body: new URLSearchParams({ email, password })
    });

    if (![302, 303].includes(login.status)) {
          const body = await login.text();
          const match = body.match(/<div class="alert[^>]*>([\s\S]*?)<\/div>/);
          const detail = match ? match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
          throw new Error(`Restored app login returned ${login.status}${detail ? `: ${detail}` : ''}${output ? `\n${output}` : ''}`);
        }

    const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
    if (!cookie) throw new Error('Restored app login did not return a session cookie.');

    const dashboard = await fetch(`http://127.0.0.1:${port}/dashboard`, { headers: { cookie } });
    if (dashboard.status !== 200) {
      throw new Error(`Restored app /dashboard returned ${dashboard.status}.${output ? `\n${output}` : ''}`);
    }

    console.log('RESTORE DRILL APP SMOKE PASSED: login and /dashboard returned 200.');
  } finally {
    child.kill('SIGTERM');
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
          'SELECT (SELECT COUNT(*)::int FROM users) AS users, (SELECT COUNT(*)::int FROM audit_log) AS audit, (SELECT COUNT(*)::int FROM sessions) AS sessions'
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
        if (manifest.sessionCount !== undefined && rows[0].sessions !== manifest.sessionCount) {
          throw new Error(`Session count mismatch: ${rows[0].sessions} restored, backup says ${manifest.sessionCount}.`);
        }
        if ((index.ids || []).length !== manifest.personnelCount) {
          throw new Error(`Personnel count mismatch: ${(index.ids || []).length} restored, backup says ${manifest.personnelCount}.`);
        }

        await smokeRestoredApp(targetUrl, DRILL_BUCKET, DRILL_META);

        console.log(
          `RESTORE DRILL PASSED: ${manifest.personnelCount} personnel, ${manifest.userCount} users, ${manifest.auditCount} audit rows, ${rows[0].sessions} sessions.`
        );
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