import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import config from '../lib/config.js';
import { createBackup } from '../lib/backup.js';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const keepIndex = args.indexOf('--keep');
const keep = keepIndex !== -1 ? Number(args[keepIndex + 1]) : 0;
const isDefaultOutput = outIndex === -1;
const output = outIndex !== -1 && args[outIndex + 1]
  ? path.resolve(args[outIndex + 1])
  : path.join(config.backupDir, `backup-${new Date().toISOString().replace(/[:.]/g, '-')}`);

try {
  await fs.access(output);
  process.stderr.write(`Refusing to write into existing backup directory: ${output}\n`);
  process.stderr.write('Use a new directory or a fresh --out path.\n');
  process.exit(1);
} catch {
  // The directory does not exist yet; create it below.
}

const manifest = await createBackup(output);
console.log(JSON.stringify({ ok: true, directory: output, ...manifest }, null, 2));

if (keep > 0 && isDefaultOutput) {
  const entries = await fs.readdir(config.backupDir, { withFileTypes: true });
  const backups = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('backup-'))
      .map(async (entry) => ({ name: entry.name, mtime: await fs.stat(path.join(config.backupDir, entry.name)) }))
  );
  backups.sort((a, b) => b.mtime.mtimeMs - a.mtime.mtimeMs);
  for (const backup of backups.slice(keep)) {
    await fs.rm(path.join(config.backupDir, backup.name), { recursive: true, force: true });
  }
}