export const COMPONENTS = ['Active Duty', 'Air Force Reserve', 'Air National Guard', 'Civilian'];
export const STATUSES = ['Active', 'Inactive', 'Separated'];
export const ROLES = ['admin', 'officer', 'personnel'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function text(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

function validDate(value) {
  if (!DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function assignmentsToText(assignments) {
  return (assignments || [])
    .map((assignment) => [
      assignment.unit,
      assignment.role,
      assignment.startDate,
      assignment.endDate || ''
    ].join(' | '))
    .join('\n');
}

function parseAssignments(value) {
  const errors = [];
  const assignments = [];
  const lines = String(value || '').split(/\r?\n/);

  lines.forEach((line, index) => {
    const text = line.trim();
    if (!text) return;

    const parts = text.split('|').map((part) => part.trim());
    if (parts.length < 3 || parts.length > 4) {
      errors.push(`Line ${index + 1}: use Unit | Role | Start Date [| End Date].`);
      return;
    }

    const [unit, role, startDate, endDate = ''] = parts;
    if (!unit || !role) {
      errors.push(`Line ${index + 1}: unit and role are required.`);
      return;
    }
    if (!validDate(startDate)) {
      errors.push(`Line ${index + 1}: start date must be YYYY-MM-DD.`);
      return;
    }
    if (endDate && !validDate(endDate)) {
      errors.push(`Line ${index + 1}: end date must be YYYY-MM-DD or blank.`);
      return;
    }
    if (endDate && endDate < startDate) {
      errors.push(`Line ${index + 1}: end date cannot be before the start date.`);
      return;
    }

    assignments.push({
      id: `a${assignments.length + 1}`,
      unit: unit.slice(0, 160),
      role: role.slice(0, 120),
      startDate,
      endDate: endDate || null,
      current: !endDate
    });
  });

  if (assignments.length > 20) errors.push('Use 20 or fewer assignments.');
  return { assignments, errors };
}

export function personFromBody(body, { existingAssignments = null } = {}) {
  const errors = {};
  const data = {
    name: text(body.name, 120),
    rank: text(body.rank, 80),
    branch: text(body.branch, 120) || 'U.S. Air Force',
    component: text(body.component, 80),
    specialty: text(body.specialty, 120),
    unit: text(body.unit, 160),
    base: text(body.base, 160),
    email: text(body.email, 240).toLowerCase(),
    phone: text(body.phone, 40),
    status: text(body.status, 40),
    startDate: text(body.startDate, 20),
    clearance: text(body.clearance, 80),
    bio: text(body.bio, 4000)
  };

  if (!data.name) errors.name = 'Name is required.';
  if (!data.rank) errors.rank = 'Rank is required.';
  if (!COMPONENTS.includes(data.component)) errors.component = 'Choose a component.';
  if (!data.specialty) errors.specialty = 'Specialty is required.';
  if (!STATUSES.includes(data.status)) errors.status = 'Choose a status.';
  if (!validDate(data.startDate)) errors.startDate = 'Use a valid date (YYYY-MM-DD).';
  if (!data.email || !EMAIL_RE.test(data.email)) errors.email = 'Enter a valid demo email address.';

  const rawSkills = Array.isArray(body.skills)
    ? body.skills
    : String(body.skills || '').split(/[\n,]/);
  data.skills = [...new Set(rawSkills.map((entry) => text(entry, 80)).filter(Boolean))].slice(0, 20);

  const assignmentSource = Object.prototype.hasOwnProperty.call(body, 'assignments')
    ? body.assignments
    : assignmentsToText(existingAssignments);
  const parsedAssignments = parseAssignments(assignmentSource);
  data.assignments = parsedAssignments.assignments;
  if (parsedAssignments.errors.length > 0) {
    errors.assignments = parsedAssignments.errors.join(' ');
  }

  return { data, errors };
}

export function userFromBody(body, { creating = false } = {}) {
  const errors = {};
  const data = {
    email: text(body.email, 240).toLowerCase(),
    displayName: text(body.displayName, 120),
    role: text(body.role, 20),
    personnelId: text(body.personnelId, 20) || null,
    password: String(body.password || '')
  };

  if (!data.email || !EMAIL_RE.test(data.email)) errors.email = 'Enter a valid email address.';
  if (!data.displayName) errors.displayName = 'Display name is required.';
  if (!ROLES.includes(data.role)) errors.role = 'Choose a role.';
  if (data.role === 'personnel' && !data.personnelId) errors.personnelId = 'Choose the linked personnel record.';
  if (creating && data.password.length < 10) errors.password = 'Use at least 10 characters.';

  return { data, errors };
}