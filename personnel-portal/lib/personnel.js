import { query } from './db.js';

function dateOnly(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? '').slice(0, 10);
}

function normalizeAssignments(value) {
  if (!value) return [];
  return typeof value === 'string' ? JSON.parse(value) : value;
}

function rowToPerson(row) {
  return {
    id: row.id,
    name: row.name,
    rank: row.rank,
    branch: row.branch || 'U.S. Air Force',
    component: row.component,
    specialty: row.specialty,
    unit: row.unit,
    base: row.base,
    email: row.email,
    phone: row.phone || '',
    status: row.status,
    startDate: dateOnly(row.start_date),
    clearance: row.clearance || '',
    bio: row.bio || '',
    skills: Array.isArray(row.skills) ? row.skills : [],
    assignments: normalizeAssignments(row.assignments)
  };
}

const PERSONNEL_COLUMNS = `
  id, name, rank, branch, component, specialty, unit, base, email, phone,
  status, start_date, clearance, bio, skills, assignments
`;

function personParams(person) {
  return [
    String(person.id).padStart(4, '0'),
    person.name,
    person.rank,
    person.branch || 'U.S. Air Force',
    person.component,
    person.specialty,
    person.unit,
    person.base,
    person.email,
    person.phone || '',
    person.status,
    dateOnly(person.startDate),
    person.clearance || '',
    person.bio || '',
    person.skills || [],
    JSON.stringify(person.assignments || [])
  ];
}

async function selectPerson(id) {
  const { rows } = await query(
    `SELECT ${PERSONNEL_COLUMNS} FROM personnel WHERE id = $1`,
    [String(id).padStart(4, '0')]
  );
  return rows[0] ? rowToPerson(rows[0]) : null;
}

export async function listPersonnel() {
  const { rows } = await query(
    `SELECT ${PERSONNEL_COLUMNS} FROM personnel ORDER BY id::int`
  );
  return rows.map(rowToPerson);
}

export async function getPersonnel(id) {
  return selectPerson(id);
}

export async function putPersonnel(person) {
  const { rows } = await query(
    `INSERT INTO personnel (
      id, name, rank, branch, component, specialty, unit, base, email, phone,
      status, start_date, clearance, bio, skills, assignments
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
      $11, $12, $13, $14, $15, $16::jsonb
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      rank = EXCLUDED.rank,
      branch = EXCLUDED.branch,
      component = EXCLUDED.component,
      specialty = EXCLUDED.specialty,
      unit = EXCLUDED.unit,
      base = EXCLUDED.base,
      email = EXCLUDED.email,
      phone = EXCLUDED.phone,
      status = EXCLUDED.status,
      start_date = EXCLUDED.start_date,
      clearance = EXCLUDED.clearance,
      bio = EXCLUDED.bio,
      skills = EXCLUDED.skills,
      assignments = EXCLUDED.assignments,
      updated_at = now()
    RETURNING ${PERSONNEL_COLUMNS}`,
    personParams(person)
  );
  return rowToPerson(rows[0]);
}

export async function createPersonnel(input) {
  const { rows } = await query(
    'SELECT COALESCE(MAX(CAST(id AS INTEGER)), 0)::int AS next_id FROM personnel'
  );
  const id = String(rows[0].next_id + 1).padStart(4, '0');
  return putPersonnel({ ...input, id });
}

export async function deletePersonnel(id) {
  await query('DELETE FROM personnel WHERE id = $1', [String(id).padStart(4, '0')]);
}

export async function resetPersonnel() {
  await query('TRUNCATE personnel RESTART IDENTITY');
}