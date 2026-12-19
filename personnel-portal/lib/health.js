import { query } from './db.js';

export async function getReadiness() {
  const checks = {};
  let ok = true;

  try {
    await query('SELECT 1');
    checks.postgres = 'ok';
  } catch {
    checks.postgres = 'unavailable';
    ok = false;
  }

  return { ok, checks, checkedAt: new Date().toISOString() };
}