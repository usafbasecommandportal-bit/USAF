import { query } from './db.js';

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const CLEANUP_RETENTION_MS = 60 * 60 * 1000;
let lastCleanup = 0;

async function cleanupExpiredWindows() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  try {
    await query('DELETE FROM rate_limits WHERE reset_at < now() - interval \'1 hour\'');
  } catch {
    // Cleanup is best-effort; expired rows are still handled by the upsert logic.
  }
}

export class PostgresRateLimitStore {
  constructor({ prefix = 'rl:', windowMs = 15 * 60 * 1000 } = {}) {
    this.prefix = prefix;
    this.windowMs = windowMs;
    this.localKeys = false;
  }

  async increment(key) {
    await cleanupExpiredWindows();
    const fullKey = `${this.prefix}${key}`;
    const { rows } = await query(
      `INSERT INTO rate_limits (key, count, reset_at)
       VALUES ($1, 1, now() + ($2::int * interval '1 millisecond'))
       ON CONFLICT (key) DO UPDATE
       SET count = CASE
             WHEN rate_limits.reset_at <= now() THEN 1
             ELSE rate_limits.count + 1
           END,
           reset_at = CASE
             WHEN rate_limits.reset_at <= now()
               THEN now() + ($2::int * interval '1 millisecond')
             ELSE rate_limits.reset_at
           END
       RETURNING count, reset_at`,
      [fullKey, this.windowMs]
    );
    return {
      totalHits: Number(rows[0].count),
      resetTime: rows[0].reset_at
    };
  }

  async decrement(key) {
    const fullKey = `${this.prefix}${key}`;
    const { rows } = await query(
      `UPDATE rate_limits
       SET count = count - 1
       WHERE key = $1 AND count > 0 AND reset_at > now()
       RETURNING count`,
      [fullKey]
    );

    if (rows.length === 0) {
      await query(
        'DELETE FROM rate_limits WHERE key = $1 AND (count <= 0 OR reset_at <= now())',
        [fullKey]
      );
      return;
    }

    if (Number(rows[0].count) === 0) {
      await query('DELETE FROM rate_limits WHERE key = $1', [fullKey]);
    }
  }

  async resetKey(key) {
    await query('DELETE FROM rate_limits WHERE key = $1', [`${this.prefix}${key}`]);
  }

  async resetAll() {
    await query('DELETE FROM rate_limits');
  }
}