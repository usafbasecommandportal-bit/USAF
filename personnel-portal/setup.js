import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';
import { query, closePool } from './lib/db.js';
import config from './lib/config.js';
import { seed } from './seed.js';

const connectionString = config.databaseUrl;
const url = new URL(connectionString);
const database = url.database || 'personnel';

const adminClient = new pg.Client({
  hostname: url.hostname || '127.0.0.1',
  port: Number(url.port || 5432),
  user: decodeURIComponent(url.username || 'postgres'),
  password: url.password ? decodeURIComponent(url.password) : undefined,
  database: 'postgres'
});

try {
  await adminClient.connect();
  const { rows } = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
  if (rows.length === 0) {
    await adminClient.query(`CREATE DATABASE "${database.replace(/"/g, '""')}"`);
    console.log(`Created database ${database}.`);
  }
} finally {
  await adminClient.end();
}

await query(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const result = await seed({ reset: process.argv.includes('--reset') });
console.log(`Setup complete: ${result.people} personnel records and ${result.users} demo accounts.`);
await closePool();