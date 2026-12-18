import test from 'node:test';
import assert from 'node:assert/strict';
import { personFromBody, userFromBody } from '../lib/validate.js';

test('personFromBody accepts a complete record and normalizes skills', () => {
  const { data, errors } = personFromBody({
    name: '  Test Person  ',
    rank: 'Captain',
    component: 'Active Duty',
    specialty: 'Testing',
    status: 'Active',
    startDate: '2026-01-01',
    email: 'Test.Person@Demo.local',
    skills: 'Alpha, beta\nAlpha'
  });

  assert.deepEqual(errors, {});
  assert.equal(data.name, 'Test Person');
  assert.equal(data.branch, 'U.S. Air Force');
  assert.equal(data.email, 'test.person@demo.local');
  assert.deepEqual(data.skills, ['Alpha', 'beta']);
});

test('personFromBody parses assignment history', () => {
  const { data, errors } = personFromBody({
    name: 'Test Person',
    rank: 'Captain',
    component: 'Active Duty',
    specialty: 'Testing',
    status: 'Active',
    startDate: '2026-01-01',
    email: 'test@example.com',
    assignments: 'Demo Wing | Logistics | 2022-01-01 |\nDemo Support | Specialist | 2020-01-01 | 2022-01-01'
  });

  assert.deepEqual(errors, {});
  assert.equal(data.assignments.length, 2);
  assert.equal(data.assignments[0].current, true);
  assert.equal(data.assignments[1].current, false);
  assert.equal(data.assignments[1].endDate, '2022-01-01');
});

test('personFromBody preserves assignments when omitted on update', () => {
  const existing = [{
    id: 'a1',
    unit: 'Demo Unit',
    role: 'Pilot',
    startDate: '2020-01-01',
    endDate: null,
    current: true
  }];

  const { data, errors } = personFromBody({
    name: 'Test Person',
    rank: 'Captain',
    component: 'Active Duty',
    specialty: 'Testing',
    status: 'Active',
    startDate: '2026-01-01',
    email: 'test@example.com'
  }, { existingAssignments: existing });

  assert.deepEqual(errors, {});
  assert.deepEqual(data.assignments, existing);
});

test('personFromBody reports malformed assignment lines', () => {
  const { errors } = personFromBody({
    name: 'Test Person',
    rank: 'Captain',
    component: 'Active Duty',
    specialty: 'Testing',
    status: 'Active',
    startDate: '2026-01-01',
    email: 'test@example.com',
    assignments: 'not a valid assignment line'
  });

  assert.ok(errors.assignments);
});

test('personFromBody reports missing required fields', () => {
  const { errors } = personFromBody({});
  assert.ok(errors.name);
  assert.ok(errors.rank);
  assert.ok(errors.component);
  assert.ok(errors.specialty);
  assert.ok(errors.status);
  assert.ok(errors.startDate);
  assert.ok(errors.email);
});

test('userFromBody requires a personnel link for the personnel role', () => {
  const missingLink = userFromBody({
    email: 'new.user@demo.local',
    displayName: 'New User',
    role: 'personnel',
    password: 'LongEnough123'
  }, { creating: true });

  assert.ok(missingLink.errors.personnelId);
  assert.deepEqual(missingLink.errors.email, undefined);

  const complete = userFromBody({
    email: 'new.user@demo.local',
    displayName: 'New User',
    role: 'personnel',
    personnelId: '0001',
    password: 'LongEnough123'
  }, { creating: true });

  assert.deepEqual(complete.errors, {});
  assert.equal(complete.data.personnelId, '0001');
});

test('userFromBody rejects short passwords on creation', () => {
  const { errors } = userFromBody({
    email: 'short@demo.local',
    displayName: 'Short',
    role: 'officer',
    password: 'short'
  }, { creating: true });

  assert.ok(errors.password);
});