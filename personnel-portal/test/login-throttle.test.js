import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import net from 'node:net';
import config from '../lib/config.js';
import { query, closePool } from '../lib/db.js';

const enabled = process.env.PERSONNEL_DB_TEST === '1';
const loginThrottleTest = enabled ? test : test.skip;

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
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
  throw new Error('Test app did not become ready in time.');
}

function postLogin(port, email, password) {
  return fetch(`http://127.0.0.1:${port}/login`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      origin: `http://127.0.0.1:${port}`
    },
    body: new URLSearchParams({ email, password })
  });
}

loginThrottleTest('login throttling is PostgreSQL-backed and leaves other accounts usable', async () => {
  const port = await getFreePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: config.databaseUrl,
      PORT: String(port),
      COOKIE_SECURE: 'false',
      TRUST_PROXY: 'false',
      SHOW_DEMO_ACCOUNTS: 'false',
      LOG_LEVEL: 'error'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const email = `throttle-${crypto.randomUUID()}@local.test`;
  const password = `wrong-${crypto.randomBytes(8).toString('base64url')}!`;
  let auditBefore = 0;

  try {
    await waitForReady(port);
    const auditBefore = (await query('SELECT COALESCE(MAX(id), 0)::int AS id FROM audit_log')).rows[0].id;
    await query("DELETE FROM rate_limits WHERE key LIKE 'login:%127.0.0.1%'");

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await postLogin(port, email, password);
      assert.equal(response.status, 401, `expected 401 on failed attempt ${attempt}`);
    }

    const limited = await postLogin(port, email, password);
    assert.equal(limited.status, 429, 'expected the sixth failed attempt to be rate limited');

    const success = await postLogin(port, 'admin@demo.local', 'Admin!2026');
    assert.ok([302, 303].includes(success.status), 'a different account should still sign in');
  } finally {
    child.kill('SIGTERM');
    await query("DELETE FROM rate_limits WHERE key LIKE 'login:%127.0.0.1%'").catch(() => {});
    await query(
      "DELETE FROM audit_log WHERE (entity_type = 'user' AND entity_id = $1) OR (actor_id IS NULL AND entity_id = $1)",
      [email]
    ).catch(() => {});
    await query(
      "DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = 'admin@demo.local')"
    ).catch(() => {});
    await query('DELETE FROM audit_log WHERE id > $1', [auditBefore]).catch(() => {});
    await closePool();
  }
});