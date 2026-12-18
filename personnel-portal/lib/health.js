import { query } from './db.js';
import { pingRiak } from './riak.js';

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

  try {
    await pingRiak();
    checks.riak = 'ok';
  } catch {
    checks.riak = 'unavailable';
    ok = false;
  }

  return { ok, checks, checkedAt: new Date().toISOString() };
}