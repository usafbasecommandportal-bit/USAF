import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

const isProduction = process.env.NODE_ENV === 'production';

function readSecret(name) {
  const file = process.env[`${name}_FILE`];
  if (file) {
    try {
      return fs.readFileSync(file, 'utf8').trim();
    } catch (error) {
      throw new Error(`Unable to read ${name}_FILE (${file}): ${error.message}`);
    }
  }
  return process.env[name] || '';
}

const databaseUrl = readSecret('DATABASE_URL')
  || (isProduction ? '' : 'postgresql://postgres@127.0.0.1:5432/personnel');
// Legacy Riak settings are retained only for the one-time personnel migration.
// The running application does not use Riak.
const riakUrl = readSecret('RIAK_URL')
  || (isProduction ? '' : 'http://127.0.0.1:8098');

if (isProduction && process.env.SHOW_DEMO_ACCOUNTS === 'true') {
  throw new Error('SHOW_DEMO_ACCOUNTS=true is not allowed in production.');
}

const config = {
  env: process.env.NODE_ENV || 'development',
  isProduction,
  port: Number(process.env.PORT || 3000),
  databaseUrl,
  riakUrl: riakUrl.replace(/\/+$/, ''),
  riakBucket: process.env.RIAK_BUCKET || 'personnel',
  riakMetaBucket: process.env.RIAK_META_BUCKET || 'personnel_meta',
  cookieSecure: isProduction || process.env.COOKIE_SECURE === 'true',
  trustProxy: isProduction || process.env.TRUST_PROXY === 'true',
  showDemoAccounts: process.env.SHOW_DEMO_ACCOUNTS === 'true' && !isProduction,
  bodyLimit: process.env.BODY_LIMIT || '1mb',
  logLevel: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
  backupDir: path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), 'backups')),
  sessionHours: Number(process.env.SESSION_HOURS || 8)
};

if (isProduction && !config.databaseUrl) {
    throw new Error('DATABASE_URL (or DATABASE_URL_FILE) is required in production.');
  }

export default config;