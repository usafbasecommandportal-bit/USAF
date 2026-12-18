import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { query, closePool } from './lib/db.js';
import { hashPassword } from './lib/password.js';
import { resetPersonnel, putPersonnel } from './lib/riak.js';

function person(id, name, rank, component, specialty, unit, base, phone, status, startDate, clearance, skills, bio) {
  return {
    id: String(id).padStart(4, '0'),
    name,
    rank,
    branch: 'U.S. Air Force',
    component,
    specialty,
    unit,
    base,
    email: `person${id}@demo.local`,
    phone,
    status,
    startDate,
    clearance,
    bio,
    skills
  };
}

const PEOPLE = [
  person(1, 'Avery J. Morgan', 'Major', 'Active Duty', 'Logistics', 'Demo Wing, Logistics Group', 'Joint Base Andrews, MD', '555-0101', 'Active', '2018-06-24', 'Confidential', ['Logistics', 'Supply Chain', 'Data Analysis'], 'Fictional demo record for the personnel portal prototype.'),
  person(2, 'Riley S. Chen', 'Captain', 'Active Duty', 'Computer Systems', 'Demo Tech Squadron, Cyberspace Operations', 'Lackland AFB, TX', '555-0102', 'Active', '2020-03-15', 'Secret', ['Cybersecurity', 'Cloud Infrastructure', 'Incident Response'], 'Fictional demo record for the personnel portal prototype.'),
  person(3, 'Jordan M. Blake', 'Lieutenant Colonel', 'Air Force Reserve', 'Operations', 'Reserve Associate Directorate, Operations', 'Scott AFB, IL', '555-0103', 'Active', '2012-09-30', 'Secret', ['Operations Planning', 'Force Generation', 'Policy Integration'], 'Fictional demo record for the personnel portal prototype.'),
  person(4, 'Casey D. Reed', 'Master Sergeant', 'Active Duty', 'Maintenance', 'Demo Maintenance Group', 'Robins AFB, GA', '555-0104', 'Active', '2015-04-20', 'Confidential', ['Aircraft Maintenance', 'Inspections', 'Supply Support'], 'Fictional demo record for the personnel portal prototype.'),
  person(5, 'Morgan T. Ellis', 'Technical Sergeant', 'Air National Guard', 'Communications', '123rd Communications Squadron', 'Hanscom SFB, MA', '555-0105', 'Active', '2019-11-02', 'Public Trust', ['Communications Systems', 'Network Operations', 'Emergency Communications'], 'Fictional demo record for the personnel portal prototype.'),
  person(6, 'Taylor A. Brooks', 'First Lieutenant', 'Active Duty', 'Intelligence', 'Demo Intelligence Squadron', 'Peterson SFB, CO', '555-0106', 'Active', '2021-07-12', 'Secret', ['Intelligence Analysis', 'OSINT', 'Briefing Support'], 'Fictional demo record for the personnel portal prototype.'),
  person(7, 'Jamie L. Foster', 'Sergeant', 'Active Duty', 'Security Forces', 'Demo Security Forces Squadron', 'Minot AFB, ND', '555-0107', 'Active', '2017-02-08', 'Confidential', ['Physical Security', 'Force Protection', 'Incident Response'], 'Fictional demo record for the personnel portal prototype.'),
  person(8, 'Rowan K. Hayes', 'Senior Master Sergeant', 'Air Force Reserve', 'Personnel', 'Reserve Personnel Center', 'Maxwell AFB, AL', '555-0108', 'Active', '2010-05-17', 'Public Trust', ['Personnel Administration', 'Records', 'Training Support'], 'Fictional demo record for the personnel portal prototype.'),
  person(9, 'Quinn P. Ortiz', 'Captain', 'Active Duty', 'Medical', 'Demo Medical Group', 'Walter Reed National Military Medical Center, MD', '555-0109', 'Active', '2016-08-09', 'Confidential', ['Clinical Operations', 'Patient Flow', 'Emergency Care'], 'Fictional demo record for the personnel portal prototype.'),
  person(10, 'Skyler V. Novak', 'Major', 'Air National Guard', 'Logistics', '148th Logistics Flight', 'McGuire AFB, NJ', '555-0110', 'Active', '2018-01-22', 'Confidential', ['Logistics', 'Warehouse Operations', 'Contract Support'], 'Fictional demo record for the personnel portal prototype.'),
  person(11, 'Cameron W. Price', 'Staff Sergeant', 'Active Duty', 'Computer Systems', 'Demo Network Operations Squadron', 'Tyndall AFB, FL', '555-0111', 'Active', '2022-05-03', 'Secret', ['Network Operations', 'Monitoring', 'Automation'], 'Fictional demo record for the personnel portal prototype.'),
  person(12, 'Dakota R. Silva', 'Corporal', 'Active Duty', 'Operations', 'Demo Operations Flight', 'Moody AFB, GA', '555-0112', 'Active', '2023-09-18', 'Confidential', ['Operations', 'Scheduling', 'Coordination'], 'Fictional demo record for the personnel portal prototype.'),
  person(13, 'Emerson C. Ward', 'Lieutenant Colonel', 'Civilian', 'Finance', 'Demo Financial Management Support Squadron', 'Joint Base San Antonio, TX', '555-0113', 'Active', '2011-12-05', 'Public Trust', ['Financial Management', 'Budget Analysis', 'Compliance'], 'Fictional demo record for the personnel portal prototype.'),
  person(14, 'Finley J. Grant', 'Technical Sergeant', 'Air Force Reserve', 'Maintenance', 'Reserve Maintenance Squadron', 'Hill AFB, UT', '555-0114', 'Active', '2014-03-26', 'Confidential', ['Maintenance', 'Tooling', 'Quality Control'], 'Fictional demo record for the personnel portal prototype.'),
  person(15, 'Harper N. Cole', 'Major', 'Active Duty', 'Intelligence', 'Demo Intelligence Support Squadron', 'Beale AFB, CA', '555-0115', 'Active', '2019-08-14', 'Secret', ['Intelligence', 'Reporting', 'Collection Management'], 'Fictional demo record for the personnel portal prototype.'),
  person(16, 'Logan B. Hughes', 'First Sergeant', 'Active Duty', 'Personnel', 'Demo Personnel Support Squadron', 'Lackland AFB, TX', '555-0116', 'Active', '2013-06-11', 'Public Trust', ['Personnel Support', 'Records', 'Troop Contact'], 'Fictional demo record for the personnel portal prototype.'),
  person(17, 'Parker E. Evans', 'Staff Sergeant', 'Air National Guard', 'Communications', '157th Communication Squadron', 'Burlington, VT', '555-0117', 'Active', '2020-10-29', 'Public Trust', ['Communications', 'Radios', 'Field Operations'], 'Fictional demo record for the personnel portal prototype.'),
  person(18, 'Reese G. Palmer', 'Captain', 'Active Duty', 'Medical', 'Demo Aerospace Medical Service Flight', 'Wright-Patterson AFB, OH', '555-0118', 'Active', '2017-11-27', 'Confidential', ['Aerospace Medicine', 'Operations', 'Emergency Care'], 'Fictional demo record for the personnel portal prototype.'),
  person(19, 'Sage M. Webb', 'Master Sergeant', 'Air Force Reserve', 'Logistics', 'Reserve Logistics Flight', 'Tinker AFB, OK', '555-0119', 'Active', '2015-12-01', 'Confidential', ['Logistics', 'Transportation', 'Inventory'], 'Fictional demo record for the personnel portal prototype.'),
  person(20, 'Tatum L. Bennett', 'Specialist', 'Active Duty', 'Computer Systems', 'Demo Cyber Protection Team', 'Lackland AFB, TX', '555-0120', 'Active', '2024-02-12', 'Secret', ['Cybersecurity', 'Malware Analysis', 'Monitoring'], 'Fictional demo record for the personnel portal prototype.'),
  person(21, 'Marlowe J. Kane', 'Senior Master Sergeant', 'Civilian', 'Personnel', 'Demo Civilian Personnel Center', 'Joint Base Andrews, MD', '555-0121', 'Active', '2008-07-21', 'Public Trust', ['Personnel Administration', 'Records', 'Training'], 'Fictional demo record for the personnel portal prototype.'),
  person(22, 'Arlo Q. Mercer', 'Captain', 'Air National Guard', 'Operations', '129th Operations Flight', 'Pease AFB, NH', '555-0122', 'Active', '2016-04-04', 'Confidential', ['Operations', 'Planning', 'Airlift Support'], 'Fictional demo record for the personnel portal prototype.'),
  person(23, 'Eden K. Shaw', 'Sergeant', 'Active Duty', 'Maintenance', 'Demo Fuels Control Squadron', 'Grand Forks AFB, ND', '555-0123', 'Inactive', '2019-03-19', 'Confidential', ['Fuel Systems', 'Safety', 'Inspections'], 'Fictional demo record for the personnel portal prototype.'),
  person(24, 'Caleb R. Monroe', 'Lieutenant', 'Active Duty', 'Intelligence', 'Demo Intelligence Analysis Flight', 'Fort Meade, MD', '555-0124', 'Active', '2021-12-07', 'Secret', ['Intelligence Analysis', 'Reporting', 'Research'], 'Fictional demo record for the personnel portal prototype.'),
  person(25, 'Sydney L. Cooper', 'Staff Sergeant', 'Air Force Reserve', 'Security Forces', 'Reserve Security Forces Squadron', 'Peterson SFB, CO', '555-0125', 'Active', '2018-09-10', 'Confidential', ['Force Protection', 'Physical Security', 'Response'], 'Fictional demo record for the personnel portal prototype.'),
  person(26, 'Miles D. Ford', 'First Lieutenant', 'Active Duty', 'Logistics', 'Demo Transportation Flight', 'Sheppard AFB, TX', '555-0126', 'Active', '2020-06-15', 'Public Trust', ['Transportation', 'Scheduling', 'Supply Chain'], 'Fictional demo record for the personnel portal prototype.'),
  person(27, 'Zoe A. Lang', 'Technical Sergeant', 'Civilian', 'Finance', 'Demo Comptroller Support Squadron', 'Robins AFB, GA', '555-0127', 'Active', '2012-10-16', 'Public Trust', ['Financial Administration', 'Accounting', 'Compliance'], 'Fictional demo record for the personnel portal prototype.'),
  person(28, 'Owen P. Nash', 'Corporal', 'Air National Guard', 'Medical', '115th Medical Group', 'Joint Base Charleston, SC', '555-0128', 'Active', '2022-08-29', 'Confidential', ['Medical Support', 'Patient Care', 'Emergency Response'], 'Fictional demo record for the personnel portal prototype.'),
  person(29, 'Luna M. Pike', 'Major', 'Active Duty', 'Communications', 'Demo Communications Operations Flight', 'Offutt AFB, NE', '555-0129', 'Active', '2015-10-06', 'Secret', ['Communications', 'Network Operations', 'Operations'], 'Fictional demo record for the personnel portal prototype.'),
  person(30, 'Ezra J. Page', 'Specialist', 'Civilian', 'Personnel', 'Demo Recruiting Support Service', 'Maxwell AFB, AL', '555-0130', 'Separated', '2017-01-31', 'Public Trust', ['Recruiting Support', 'Records', 'Scheduling'], 'Fictional demo record for the personnel portal prototype.')
];

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function buildAssignments(person) {
  const start = new Date(`${person.startDate}T00:00:00Z`);
  const priorEnd = new Date(start);
  priorEnd.setUTCFullYear(priorEnd.getUTCFullYear() - 3);
  const priorStart = new Date(priorEnd);
  priorStart.setUTCFullYear(priorStart.getUTCFullYear() - 2);

  return [
    {
      id: `${person.id}-a1`,
      unit: person.unit || 'Demo Support Unit',
      role: 'Junior Specialist',
      startDate: isoDate(priorStart),
      endDate: isoDate(priorEnd),
      current: false
    },
    {
      id: `${person.id}-a2`,
      unit: person.unit || 'Demo Unit',
      role: person.specialty,
      startDate: person.startDate,
      endDate: null,
      current: true
    }
  ];
}

const PEOPLE_WITH_HISTORY = PEOPLE.map((person) => ({
  ...person,
  assignments: buildAssignments(person)
}));

const USERS = [
  { email: 'admin@demo.local', displayName: 'Demo Administrator', role: 'admin', personnelId: null, password: 'Admin!2026', active: true },
  { email: 'officer-one@demo.local', displayName: 'Demo Officer One', role: 'officer', personnelId: null, password: 'Officer!2026', active: true },
  { email: 'officer-two@demo.local', displayName: 'Demo Officer Two', role: 'officer', personnelId: null, password: 'Officer!2026', active: true },
  { email: 'member-one@demo.local', displayName: 'Demo Member One', role: 'personnel', personnelId: '0001', password: 'Member!2026', active: true },
  { email: 'member-two@demo.local', displayName: 'Demo Member Two', role: 'personnel', personnelId: '0002', password: 'Member!2026', active: true },
  { email: 'inactive@demo.local', displayName: 'Demo Inactive User', role: 'officer', personnelId: null, password: 'Inactive!2026', active: false }
];

export async function seed({ reset = false } = {}) {
  const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  await query(schema);

  if (reset) {
    await query('TRUNCATE users, sessions, audit_log RESTART IDENTITY CASCADE');
    await resetPersonnel();
  }

  for (const entry of PEOPLE_WITH_HISTORY) await putPersonnel(entry);

  for (const entry of USERS) {
    await query(
      `INSERT INTO users (email, display_name, role, personnel_id, password_hash, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (email) DO UPDATE
       SET display_name = EXCLUDED.display_name,
           role = EXCLUDED.role,
           personnel_id = EXCLUDED.personnel_id,
           password_hash = EXCLUDED.password_hash,
           is_active = EXCLUDED.is_active`,
      [
        entry.email,
        entry.displayName,
        entry.role,
        entry.personnelId,
        hashPassword(entry.password),
        entry.active
      ]
    );
  }

  return { people: PEOPLE_WITH_HISTORY.length, users: USERS.length };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  try {
    const result = await seed({ reset: process.argv.includes('--reset') });
    console.log(`Seeded ${result.people} fictional personnel records and ${result.users} demo accounts.`);
    console.log('Demo logins: admin@demo.local / Admin!2026; officer-one@demo.local / Officer!2026; member-one@demo.local / Member!2026');
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}