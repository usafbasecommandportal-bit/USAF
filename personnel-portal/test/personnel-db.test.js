import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closePool } from '../lib/db.js';
import { createPersonnel, deletePersonnel, getPersonnel, listPersonnel, putPersonnel } from '../lib/personnel.js';

const enabled = process.env.PERSONNEL_DB_TEST === '1';
const personnelDbTest = enabled ? test : test.skip;

personnelDbTest('personnel CRUD roundtrip', async () => {
  const suffix = `${Date.now()}${Math.random().toString(16).slice(2, 8)}`;
  const created = await createPersonnel({
    name: 'Integration Test Person',
    rank: 'Lieutenant',
    component: 'Test',
    specialty: 'Testing',
    unit: 'Test Unit',
    base: 'Test Base',
    email: `personnel-test-${suffix}@example.test`,
    phone: '',
    status: 'active',
    startDate: '2026-01-01',
    clearance: '',
    bio: '',
    skills: ['test'],
    assignments: []
  });

  try {
    const fetched = await getPersonnel(created.id);
    assert.equal(fetched?.name, 'Integration Test Person');
    assert.deepEqual(fetched.skills, ['test']);

    const updated = await putPersonnel({ ...created, bio: 'updated', status: 'inactive' });
    assert.equal(updated.bio, 'updated');
    assert.equal(updated.status, 'inactive');

    const listed = await listPersonnel();
    assert.equal(listed.some((person) => person.id === created.id), true);
  } finally {
    await deletePersonnel(created.id);
  }
});

test.after(async () => {
  if (enabled) await closePool();
});