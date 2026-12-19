// Legacy Riak reader used only by scripts/migrate-personnel.js.
// The running app and backups do not use Riak; personnel data is in PostgreSQL.
import config from './config.js';

const RIAK_URL = config.riakUrl;
const BUCKET = config.riakBucket;
const META_BUCKET = config.riakMetaBucket;
const INDEX_KEY = 'index';

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${RIAK_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {})
      }
    });

    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Riak request failed: ${response.status} ${response.statusText}`);
    if (options.method === 'DELETE' || response.status === 204) return null;

    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  } finally {
    clearTimeout(timer);
  }
}

async function readIndex() {
  const index = await request(`/buckets/${META_BUCKET}/keys/${INDEX_KEY}`);
  return index && Array.isArray(index.ids) ? index.ids : [];
}

async function writeIndex(ids) {
  await request(`/buckets/${META_BUCKET}/keys/${INDEX_KEY}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: 1, ids: [...new Set(ids)].sort() })
  });
}

function normalize(value) {
  if (!value) return null;
  const person = typeof value === 'string' ? JSON.parse(value) : value;
  return {
    ...person,
    id: String(person.id),
    skills: Array.isArray(person.skills) ? person.skills : [],
    assignments: Array.isArray(person.assignments) ? person.assignments : []
  };
}

export async function listPersonnel() {
  const ids = await readIndex();
  const people = (await Promise.all(ids.map((id) => request(`/buckets/${BUCKET}/keys/${encodeURIComponent(id)}`))))
    .map(normalize)
    .filter(Boolean);

  const valid = people.map((person) => person.id);
  if (valid.length !== ids.length) await writeIndex(valid);

  return people.sort((a, b) => a.id.localeCompare(b.id));
}

export async function getPersonnel(id) {
  return normalize(await request(`/buckets/${BUCKET}/keys/${encodeURIComponent(String(id))}`));
}

export async function putPersonnel(person) {
  const id = String(person.id).padStart(4, '0');
  const record = {
    ...person,
    id,
    updatedAt: new Date().toISOString()
  };

  await request(`/buckets/${BUCKET}/keys/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record)
  });

  const ids = await readIndex();
  if (!ids.includes(id)) {
    ids.push(id);
    await writeIndex(ids);
  }

  return record;
}

export async function createPersonnel(input) {
  const people = await listPersonnel();
  const numeric = people
    .map((person) => Number.parseInt(person.id, 10))
    .filter(Number.isFinite);
  const next = (numeric.length ? Math.max(...numeric) : 0) + 1;
  return putPersonnel({ ...input, id: String(next).padStart(4, '0') });
}

export async function deletePersonnel(id) {
  await request(`/buckets/${BUCKET}/keys/${encodeURIComponent(String(id))}`, { method: 'DELETE' });
  const ids = (await readIndex()).filter((entry) => entry !== String(id));
  await writeIndex(ids);
}

export async function resetPersonnel() {
  const ids = await readIndex();
  await Promise.all(ids.map((id) => request(`/buckets/${BUCKET}/keys/${encodeURIComponent(id)}`, { method: 'DELETE' })));
  await writeIndex([]);
}

export async function pingRiak() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2_000);
  try {
    const response = await fetch(`${RIAK_URL}/ping`, { signal: controller.signal });
    if (!response.ok) throw new Error(`Riak ping failed: ${response.status} ${response.statusText}`);
  } finally {
    clearTimeout(timer);
  }
}

export async function replacePersonnel(people) {
  await resetPersonnel();
  for (const person of people) await putPersonnel(person);
}