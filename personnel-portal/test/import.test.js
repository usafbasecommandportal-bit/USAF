import assert from 'node:assert/strict';
import test from 'node:test';

import { parsePersonnelCsv } from '../lib/import.js';

const header = 'name,rank,component,specialty,unit,base,email,phone,status,startDate,clearance,bio,skills';

const csv = [
  header,
  'Avery J. Morgan,Major,Active Duty,Logistics,Demo Wing,Joint Base Andrews,avery@example.com,555-0101,Active,2018-06-24,Confidential,Fictional demo record,"Logistics, Supply Chain"',
  'Jordan Lee,Colonel,Active Duty,Aviation,Demo Wing,Joint Base Andrews,jordan@example.com,555-0102,Active,2015-03-01,Senior,Fictional demo record,"Aviation, Command"',
  'Sam Duplicate,Lieutenant,Active Duty,Logistics,Demo Wing,Joint Base Andrews,existing@demo.local,555-0103,Active,2020-01-01,Confidential,Fictional demo record,Logistics'
].join('\n');

test('parsePersonnelCsv validates rows and rejects existing emails', () => {
  const result = parsePersonnelCsv(csv, [{ email: 'existing@demo.local' }]);

  assert.equal(result.fatal, null);
  assert.equal(result.summary.total, 3);
  assert.equal(result.summary.valid, 2);
  assert.equal(result.summary.invalid, 1);

  const duplicate = result.rows.find((row) => row.line === 4);
  assert.match(duplicate.errors.email, /Already exists/);

  const valid = result.valid[0];
  assert.equal(valid.data.name, 'Avery J. Morgan');
  assert.equal(valid.data.assignments.length, 1);
  assert.equal(valid.data.assignments[0].current, true);
  assert.equal(valid.data.assignments[0].role, 'Logistics');
});

test('parsePersonnelCsv rejects duplicate emails inside the CSV', () => {
  const result = parsePersonnelCsv([
    header,
    'One Person,Captain,Active Duty,Logistics,Demo Unit,Base One,one@example.com,555-0100,Active,2021-01-01,Confidential,Fictional demo,Logistics',
    'Two Person,First Lieutenant,Active Duty,Logistics,Demo Unit,Base One,one@example.com,555-0101,Active,2022-01-01,Confidential,Fictional demo,Logistics'
  ].join('\n'));

  assert.equal(result.summary.valid, 1);
  assert.equal(result.summary.invalid, 1);
  assert.match(result.rows[1].errors.email, /Duplicate email in this import \(row 2\)/);
});

test('parsePersonnelCsv rejects missing required headers', () => {
  const result = parsePersonnelCsv('name,rank,component,specialty,startDate\nAvery,Major,Active Duty,Logistics,2020-01-01');
  assert.match(result.fatal, /Missing required column\(s\): email/);
});

test('parsePersonnelCsv rejects malformed CSV', () => {
  const result = parsePersonnelCsv('name,rank,component,specialty,startDate,email\n"Unclosed,Active Duty,Logistics,2020-01-01,avery@example.com');
  assert.ok(result.fatal);
});

test('parsePersonnelCsv rejects empty input', () => {
  const result = parsePersonnelCsv('', []);
  assert.match(result.fatal, /Paste a CSV export/);
});