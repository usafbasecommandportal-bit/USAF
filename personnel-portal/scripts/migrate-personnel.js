import 'dotenv/config';
import fs from 'node:fs/promises';
import { query, closePool } from '../lib/db.js';
import { listPersonnel } from '../lib/riak.js';
import { putPersonnel } from '../lib/personnel.js';

const schemaPath = new URL('../schema.sql', import.meta.url);

async function main() {
  await query(await fs.readFile(schemaPath, 'utf8'));

  const people = await listPersonnel();
  for (const person of people) await putPersonnel(person);

  const { rows } = await query('SELECT COUNT(*)::int AS total FROM personnel');
  console.log(`Migrated ${people.length} Riak personnel records into PostgreSQL; personnel table now has ${rows[0].total}.`);
}

try {
  await main();
} catch (error) {
  console.error(`Personnel migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closePool();
}