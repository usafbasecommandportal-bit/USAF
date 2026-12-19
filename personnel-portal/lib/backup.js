import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { query } from './db.js';
import config from './config.js';

const execFileAsync = promisify(execFile);

async function ensureDir(directory) {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  await secureAcl(directory, true);
}

async function secureAcl(target, directory) {
  if (process.platform !== 'win32') {
    await fs.chmod(target, directory ? 0o700 : 0o600);
    return;
  }

  const user = process.env.USERNAME;
  if (!user) throw new Error('USERNAME is required to restrict backup permissions on Windows.');
  const rights = directory ? '(OI)(CI)F' : 'F';
  await execFileAsync(
    'icacls',
    [target, '/inheritance:r', '/grant:r', `${user}:${rights}`, `SYSTEM:${rights}`, `BUILTIN\\Administrators:${rights}`],
    { stdio: 'pipe' }
  );
}

async function writePrivate(file, contents) {
  await fs.writeFile(file, contents, { encoding: 'utf8', mode: 0o600 });
  await secureAcl(file, false);
}

export async function backupDatabase(directory) {
  const dumpPath = path.join(directory, 'database.dump');
  await execFileAsync(
    'pg_dump',
    ['--format=custom', '--no-owner', '--no-acl', '--file', dumpPath, config.databaseUrl],
    { maxBuffer: 10 * 1024 * 1024, env: { ...process.env, PGCONNECT_TIMEOUT: '5' } }
  );
  await secureAcl(dumpPath, false);
  return dumpPath;
}

export async function createBackup(directory) {
  await ensureDir(directory);

  const [userCount, auditCount, sessionCount, personnelCount] = await Promise.all([
    query('SELECT COUNT(*)::int AS total FROM users'),
    query('SELECT COUNT(*)::int AS total FROM audit_log'),
    query('SELECT COUNT(*)::int AS total FROM sessions'),
    query('SELECT COUNT(*)::int AS total FROM personnel')
  ]);

  await backupDatabase(directory);

  const manifest = {
    version: 1,
    createdAt: new Date().toISOString(),
    storage: 'postgres',
    personnelCount: personnelCount.rows[0].total,
    userCount: userCount.rows[0].total,
    auditCount: auditCount.rows[0].total,
    sessionCount: sessionCount.rows[0].total,
    files: {
      database: 'database.dump'
    }
  };

  await writePrivate(path.join(directory, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

export async function readBackup(directory) {
  const manifest = JSON.parse(await fs.readFile(path.join(directory, 'manifest.json'), 'utf8'));
  const personnelDir = manifest.files?.personnelDir;
  let people = [];

  if (personnelDir) {
    const files = (await fs.readdir(path.join(directory, personnelDir)))
      .filter((file) => file.endsWith('.json'))
      .sort();
    people = [];
    for (const file of files) {
      people.push(JSON.parse(await fs.readFile(path.join(directory, personnelDir, file), 'utf8')));
    }
    if (people.length !== manifest.personnelCount) {
      throw new Error(`Backup count mismatch: found ${people.length} personnel records, manifest says ${manifest.personnelCount}.`);
    }
  }

  return { manifest, people };
}