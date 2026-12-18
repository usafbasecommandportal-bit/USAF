import { parse } from 'csv-parse/sync';
import { personFromBody } from './validate.js';

const REQUIRED_HEADERS = ['name', 'rank', 'component', 'specialty', 'startDate', 'email'];
const KNOWN_HEADERS = new Set([
  'name',
  'rank',
  'branch',
  'component',
  'specialty',
  'unit',
  'base',
  'email',
  'phone',
  'status',
  'startDate',
  'clearance',
  'bio',
  'skills'
]);

export function parsePersonnelCsv(csv, existingPeople = []) {
  const source = String(csv || '').replace(/^\uFEFF/, '').trim();
  if (!source) return { fatal: 'Paste a CSV export or fill in the template first.' };

  let records;
  try {
    records = parse(source, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: false
    });
  } catch (error) {
    return { fatal: `CSV could not be parsed: ${error.message}` };
  }

  if (records.length === 0) {
    return { fatal: 'The CSV contains a header but no data rows.' };
  }

  const headers = Object.keys(records[0]);
  const missing = REQUIRED_HEADERS.filter((header) => !headers.includes(header));
  if (missing.length > 0) {
    return { fatal: `Missing required column(s): ${missing.join(', ')}` };
  }

  const existingEmails = new Set(
    existingPeople.map((person) => String(person.email || '').toLowerCase())
  );
  const seenEmails = new Map();
  const rows = [];

  records.forEach((record, index) => {
    const line = index + 2;
    const { data, errors } = personFromBody({
      name: record.name,
      rank: record.rank,
      branch: record.branch,
      component: record.component,
      specialty: record.specialty,
      unit: record.unit,
      base: record.base,
      email: record.email,
      phone: record.phone,
      status: record.status,
      startDate: record.startDate,
      clearance: record.clearance,
      bio: record.bio,
      skills: record.skills
    });

    const email = String(data.email || '').toLowerCase();
    if (Object.keys(errors).length === 0 && email) {
      if (existingEmails.has(email)) {
        errors.email = 'Already exists in the directory.';
      } else if (seenEmails.has(email)) {
        errors.email = `Duplicate email in this import (row ${seenEmails.get(email)}).`;
      } else {
        seenEmails.set(email, line);
      }
    }

    if (Object.keys(errors).length === 0) {
      data.assignments = [{
        id: 'import-current',
        unit: data.unit || 'Demo Unit',
        role: data.specialty,
        startDate: data.startDate,
        endDate: null,
        current: true
      }];
    }

    rows.push({ line, data, errors });
  });

  const valid = rows
    .filter((row) => Object.keys(row.errors).length === 0)
    .map((row) => ({ line: row.line, data: row.data }));

  return {
    fatal: null,
    rows,
    valid,
    summary: {
      total: rows.length,
      valid: valid.length,
      invalid: rows.length - valid.length
    }
  };
}