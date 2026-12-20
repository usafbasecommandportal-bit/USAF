import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { query, closePool } from '../lib/db.js';
import { PostgresRateLimitStore } from '../lib/rate-limit-store.js';

const enabled = process.env.PERSONNEL_DB_TEST === '1';
const rateLimitStoreTest = enabled ? test : test.skip;

rateLimitStoreTest('PostgreSQL rate limit store increments, decrements, and resets windows', async () => {
  const store = new PostgresRateLimitStore({ prefix: 'test-rate-limit:', windowMs: 60_000 });
  const key = `key-${crypto.randomUUID()}`;
  const fullKey = `test-rate-limit:${key}`;

  try {
    const first = await store.increment(key);
    assert.equal(first.totalHits, 1);
    assert.ok(first.resetTime instanceof Date);

    for (let hit = 2; hit <= 5; hit += 1) {
      assert.equal((await store.increment(key)).totalHits, hit);
    }

    await store.decrement(key);
    assert.equal((await store.increment(key)).totalHits, 5);

    await query(
      "UPDATE rate_limits SET reset_at = now() - interval '1 second' WHERE key = $1",
      [fullKey]
    );
    assert.equal((await store.increment(key)).totalHits, 1);

    await store.resetKey(key);
    const rows = await query(
      'SELECT COUNT(*)::int AS total FROM rate_limits WHERE key = $1',
      [fullKey]
    );
    assert.equal(rows.rows[0].total, 0);
  } finally {
    await query('DELETE FROM rate_limits WHERE key = $1', [fullKey]).catch(() => {});
    await closePool();
  }
});