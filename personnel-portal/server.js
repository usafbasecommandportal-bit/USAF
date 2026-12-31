import 'dotenv/config';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import config from './lib/config.js';
import { PostgresRateLimitStore } from './lib/rate-limit-store.js';
import { logError, logInfo, logWarn } from './lib/logger.js';
import { getReadiness } from './lib/health.js';
import { query, closePool } from './lib/db.js';
import {
  attachUser,
  cleanupExpiredSessions,
  createSession,
  destroySession,
  revokeUserSessions,
  setSessionCookie,
  clearSessionCookie,
  csrfProtect,
  requireAuth,
  requireRole,
  canAccess
} from './lib/auth.js';
import { verifyPassword, hashPassword } from './lib/password.js';
import {
  listPersonnel,
  getPersonnel,
  createPersonnel,
  putPersonnel,
  deletePersonnel
} from './lib/personnel.js';
import { personFromBody, userFromBody, COMPONENTS, STATUSES, ROLES } from './lib/validate.js';
import { parsePersonnelCsv } from './lib/import.js';
import { LEAVE_TYPES, RETIREMENT_SYSTEMS, RETIREMENT_STATUSES, estimateRetiredPay, validateLeaveInput, validateRetirementInput, listLeaveRequests, createLeaveRequest, reviewLeaveRequest, cancelLeaveRequest, listRetirementRecords, upsertRetirementRecord } from './lib/retirement-leave.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = config.port;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', 1);
app.locals.mode = config.isProduction ? 'Production' : 'Demo';
app.locals.showDemoAccounts = config.showDemoAccounts;

app.use((req, res, next) => {
  req.id = req.get('x-request-id') || randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
});

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      fontSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      scriptSrcAttr: ["'none'"]
    }
  },
  referrerPolicy: { policy: 'no-referrer' },
  hsts: process.env.NODE_ENV === 'production' ? { maxAge: 31_536_000, includeSubDomains: true } : false
}));

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', etag: true }));
app.use(express.urlencoded({ extended: false, limit: config.bodyLimit }));
app.use(cookieParser());
app.use(attachUser);
app.use(csrfProtect);
app.use((req, res, next) => {
  if (!res.locals.title) res.locals.title = 'Personnel Portal';
  next();
});

const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

app.use((req, res, next) => {
  const started = Date.now();
  res.on('finish', () => {
    if (req.path === '/healthz' || req.path === '/readyz') return;
    const status = res.statusCode;
    const data = {
      requestId: req.id,
      method: req.method,
      path: req.path,
      status,
      durationMs: Date.now() - started,
      ip: req.ip
    };
    if (status >= 500) logError('request_failed', data);
    else if (status >= 400) logWarn('request_rejected', data);
    else logInfo('request_completed', data);
  });
  next();
});

const rateLimitHandler = (req, res) => {
  logWarn('login_rate_limited', { requestId: req.id, ip: req.ip });
  res.status(429).render('error', {
    status: 429,
    title: 'Too many attempts',
    message: 'Too many sign-in attempts. Try again later.'
  });
};

const loginIpRateLimitStore = new PostgresRateLimitStore({
  prefix: 'login:ip:',
  windowMs: 15 * 60 * 1000
});

const loginAccountRateLimitStore = new PostgresRateLimitStore({
  prefix: 'login:account:',
  windowMs: 15 * 60 * 1000
});

const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  store: loginIpRateLimitStore,
  handler: rateLimitHandler
});

const loginAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  store: loginAccountRateLimitStore,
  keyGenerator: (req) => `${req.ip}:${String(req.body?.email || '').trim().toLowerCase()}`,
  handler: rateLimitHandler
});

function sameOrigin(req) {
  const value = req.get('origin') || req.get('referer');
  if (!value) return true;
  try {
    return new URL(value).host === req.get('host');
  } catch {
    return false;
  }
}

async function logAudit(req, { action, entityType, entityId = null, details = {} }) {
  try {
    await query(
      `INSERT INTO audit_log (actor_id, action, entity_type, entity_id, details, ip)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [req.user?.id ?? null, action, entityType, entityId, JSON.stringify(details), req.ip || null]
    );
  } catch (error) {
    console.error('Audit write failed:', error.message);
  }
}

const emptyPerson = {
  name: '',
  rank: '',
  branch: 'U.S. Air Force',
  component: 'Active Duty',
  specialty: '',
  unit: '',
  base: '',
  email: '',
  phone: '',
  status: 'Active',
  startDate: '',
  clearance: '',
  bio: '',
  skills: []
};

async function renderPersonnelForm(res, { person, errors = {}, isEdit }) {
  return res.status(Object.keys(errors).length ? 400 : 200).render('personnel-form', {
    person: { ...emptyPerson, ...person },
    errors,
    isEdit
  });
}

async function loadUsers() {
  const { rows } = await query('SELECT * FROM users ORDER BY role, email');
  return rows;
}

async function loadPersonnelOptions() {
  return listPersonnel();
}

async function renderLogin(req, res, { error = null, message = null, status = 200 } = {}) {
  const { rows } = await query(
    'SELECT email, display_name, role, personnel_id FROM users WHERE is_active = TRUE ORDER BY role, email'
  );
  res.status(status).render('login', {
    demoAccounts: config.showDemoAccounts ? rows : [],
    showDemoAccounts: config.showDemoAccounts,
    error,
    message
  });
}

app.get('/healthz', (req, res) => {
  res.json({ ok: true, uptimeSeconds: Math.floor(process.uptime()) });
});

app.get('/readyz', asyncHandler(async (req, res) => {
  const status = await getReadiness();
  res.status(status.ok ? 200 : 503).json(status);
}));

app.get('/', (req, res) => {
  res.redirect(req.user ? '/dashboard' : '/login');
});

app.get('/login', asyncHandler(async (req, res) => {
  if (req.user) return res.redirect('/dashboard');
  const message = req.query.password_changed ? 'Password updated. Sign in with your new password.' : null;
  await renderLogin(req, res, { message });
}));

app.post('/login', loginIpLimiter, loginAccountLimiter, asyncHandler(async (req, res) => {
  if (!sameOrigin(req)) {
    return res.status(403).render('error', {
      status: 403,
      title: 'Request blocked',
      message: 'The login request did not come from this site.'
    });
  }

  await cleanupExpiredSessions();

  const { rows } = await query('SELECT * FROM users WHERE email = $1', [String(req.body.email || '').trim().toLowerCase()]);
  const user = rows[0];
  const valid = Boolean(user) && user.is_active && verifyPassword(String(req.body.password || ''), user.password_hash);

  if (!valid) {
    await logAudit(req, {
      action: 'login.failure',
      entityType: 'user',
      entityId: String(req.body.email || '').trim().toLowerCase(),
      details: { note: 'Invalid credentials or inactive account.' }
    });
    return renderLogin(req, res, {
      error: 'Invalid email or password.',
      status: 401
    });
  }

  const { token } = await createSession(user, req);
  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
  await logAudit(req, {
    action: 'login.success',
    entityType: 'user',
    entityId: String(user.id),
    details: { role: user.role }
  });
  setSessionCookie(res, token);
  res.redirect('/dashboard');
}));

app.post('/logout', asyncHandler(async (req, res) => {
  await destroySession(req.sessionToken);
  await logAudit(req, {
    action: 'logout',
    entityType: 'session',
    entityId: req.user ? String(req.user.id) : null
  });
  clearSessionCookie(res);
  res.redirect('/login');
}));

app.get('/dashboard', requireAuth, asyncHandler(async (req, res) => {
  let people;
  try {
    people = await listPersonnel();
  } catch (error) {
    console.error(error.message);
    return res.status(503).render('error', {
      status: 503,
      title: 'Personnel service unavailable',
      message: 'The personnel records are temporarily unavailable. Please try again shortly.'
    });
  }

  if (req.user.role === 'personnel') {
    const me = people.find((person) => person.id === req.user.personnel_id);
    if (!me) {
      return res.status(403).render('error', {
        status: 403,
        title: 'Profile not linked',
        message: 'Your account is not linked to a personnel record. Contact an administrator.'
      });
    }
    return res.render('dashboard', {
      person: me,
      stats: {
        total: people.length,
        active: people.filter((entry) => entry.status === 'Active').length
      }
    });
  }

  const stats = {
    total: people.length,
    active: people.filter((entry) => entry.status === 'Active').length,
    byComponent: Object.fromEntries(COMPONENTS.map((component) => [
      component,
      people.filter((entry) => entry.component === component).length
    ]))
  };
  const auditRows = req.user.role === 'admin'
    ? (await query(
        `SELECT a.*, u.display_name AS actor_name
         FROM audit_log a
         LEFT JOIN users u ON u.id = a.actor_id
         ORDER BY a.created_at DESC
         LIMIT 8`
      )).rows
    : [];

  res.render('dashboard', { stats, auditRows, people });
}));

app.get('/roster', requireAuth, requireRole('admin', 'officer'), asyncHandler(async (req, res) => {
  const people = await listPersonnel();
  const q = String(req.query.q || '').trim().toLowerCase();
  const component = COMPONENTS.includes(req.query.component) ? req.query.component : '';
  const status = STATUSES.includes(req.query.status) ? req.query.status : '';

  const filtered = people.filter((person) => {
    const matchesQ = !q
      || [person.name, person.rank, person.specialty, person.unit, person.base, person.email]
        .join(' ')
        .toLowerCase()
        .includes(q);
    return matchesQ
      && (!component || person.component === component)
      && (!status || person.status === status);
  });

  res.render('roster', {
    people: filtered,
    total: people.length,
    q: String(req.query.q || ''),
    component,
    status
  });
}));

app.get('/personnel/new', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  await renderPersonnelForm(res, { person: emptyPerson, errors: {}, isEdit: false });
}));

app.post('/personnel', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const { data, errors } = personFromBody(req.body);
  if (Object.keys(errors).length > 0) {
    return renderPersonnelForm(res, { person: data, errors, isEdit: false });
  }

  try {
    const created = await createPersonnel(data);
    await logAudit(req, {
      action: 'personnel.create',
      entityType: 'personnel',
      entityId: created.id,
      details: { name: created.name }
    });
    res.redirect(`/personnel/${created.id}?created=1`);
  } catch (error) {
    console.error(error.message);
    await renderPersonnelForm(res, {
      person: data,
      errors: { general: 'The record could not be saved. Check the personnel service and try again.' },
      isEdit: false
    });
  }
}));

app.get('/personnel/:id', requireAuth, asyncHandler(async (req, res) => {
  const person = await getPersonnel(req.params.id);
  if (!person) {
    return res.status(404).render('error', {
      status: 404,
      title: 'Record not found',
      message: 'No personnel record matches that identifier.'
    });
  }
  if (!canAccess(req.user, person)) {
    return res.status(403).render('error', {
      status: 403,
      title: 'Not available',
      message: 'Your account does not have access to that personnel record.'
    });
  }

  res.render('personnel', {
    person,
    canEdit: req.user.role === 'admin',
    isOwner: req.user.role === 'personnel' && req.user.personnel_id === person.id,
    message: req.query.created ? 'Record created.' : req.query.updated ? 'Record updated.' : null
  });
}));

app.get('/personnel/:id/edit', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const person = await getPersonnel(req.params.id);
  if (!person) {
    return res.status(404).render('error', {
      status: 404,
      title: 'Record not found',
      message: 'No personnel record matches that identifier.'
    });
  }
  await renderPersonnelForm(res, { person, errors: {}, isEdit: true });
}));

app.post('/personnel/:id', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const person = await getPersonnel(req.params.id);
  if (!person) {
    return res.status(404).render('error', {
      status: 404,
      title: 'Record not found',
      message: 'No personnel record matches that identifier.'
    });
  }

  const { data, errors } = personFromBody(req.body, { existingAssignments: person.assignments });
  if (Object.keys(errors).length > 0) {
    return renderPersonnelForm(res, { person: { ...person, ...data }, errors, isEdit: true });
  }

  try {
    const updated = await putPersonnel({ ...data, id: person.id });
    await logAudit(req, {
      action: 'personnel.update',
      entityType: 'personnel',
      entityId: updated.id,
      details: { name: updated.name }
    });
    res.redirect(`/personnel/${updated.id}?updated=1`);
  } catch (error) {
    console.error(error.message);
    await renderPersonnelForm(res, {
      person: { ...person, ...data },
      errors: { general: 'The record could not be saved. Check the personnel service and try again.' },
      isEdit: true
    });
  }
}));

app.post('/personnel/:id/delete', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const person = await getPersonnel(req.params.id);
  if (!person) {
    return res.status(404).render('error', {
      status: 404,
      title: 'Record not found',
      message: 'No personnel record matches that identifier.'
    });
  }

  await deletePersonnel(person.id);
  await logAudit(req, {
    action: 'personnel.delete',
    entityType: 'personnel',
    entityId: person.id,
    details: { name: person.name }
  });
  res.redirect('/admin/personnel?deleted=1');
}));

app.get('/admin', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const [userCount, people, recentAudit] = await Promise.all([
    query('SELECT COUNT(*)::int AS total FROM users WHERE is_active = TRUE'),
    listPersonnel(),
    query(
      `SELECT a.*, u.display_name AS actor_name
       FROM audit_log a
       LEFT JOIN users u ON u.id = a.actor_id
       ORDER BY a.created_at DESC
       LIMIT 10`
    )
  ]);

  res.render('admin', {
    userCount: userCount.rows[0].total,
    personCount: people.length,
    recentAudit: recentAudit.rows
  });
}));

app.get('/admin/users', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const users = await loadUsers();
  const personnelOptions = await loadPersonnelOptions();
  res.render('admin-users', {
    users,
    personnelOptions,
    form: null,
    errors: {},
    message: req.query.created
      ? 'User created.'
      : req.query.updated
        ? 'User updated.'
        : req.query.revoked
          ? `${req.query.revoked} session(s) revoked.`
          : null
  });
}));

app.post('/admin/users', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const { data, errors } = userFromBody(req.body, { creating: true });
  const personnelOptions = await loadPersonnelOptions();

  if (Object.keys(errors).length === 0) {
    const duplicate = await query('SELECT id FROM users WHERE email = $1', [data.email]);
    if (duplicate.rowCount > 0) errors.email = 'That email is already registered.';
    if (data.personnelId) {
      const person = await getPersonnel(data.personnelId);
      if (!person) errors.personnelId = 'Choose a valid personnel record.';
      else {
        const linked = await query('SELECT id FROM users WHERE personnel_id = $1 AND id <> COALESCE($2, -1)', [data.personnelId, -1]);
        if (linked.rowCount > 0) errors.personnelId = 'That personnel record already has an account.';
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).render('admin-users', {
      users: await loadUsers(),
      personnelOptions,
      form: data,
      errors,
      message: null
    });
  }

  try {
    const { rows } = await query(
      `INSERT INTO users (email, display_name, role, personnel_id, password_hash, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id`,
      [data.email, data.displayName, data.role, data.personnelId, hashPassword(data.password)]
    );
    await logAudit(req, {
      action: 'user.create',
      entityType: 'user',
      entityId: String(rows[0].id),
      details: { email: data.email, role: data.role, personnelId: data.personnelId }
    });
    res.redirect('/admin/users?created=1');
  } catch (error) {
    console.error(error.message);
    res.status(500).render('admin-users', {
      users: await loadUsers(),
      personnelOptions,
      form: data,
      errors: { general: 'The user could not be created.' },
      message: null
    });
  }
}));

app.get('/admin/users/:id', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT * FROM users WHERE id = $1', [req.params.id]);
  if (rows.length === 0) {
    return res.status(404).render('error', {
      status: 404,
      title: 'User not found',
      message: 'No account matches that identifier.'
    });
  }
  res.render('admin-user-form', {
    user: rows[0],
    personnelOptions: await loadPersonnelOptions(),
    errors: {}
  });
}));

app.post('/admin/users/:id', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT * FROM users WHERE id = $1', [req.params.id]);
  if (rows.length === 0) {
    return res.status(404).render('error', {
      status: 404,
      title: 'User not found',
      message: 'No account matches that identifier.'
    });
  }

  const current = rows[0];
  const errors = {};
  const displayName = String(req.body.displayName || '').trim().slice(0, 120);
  const role = String(req.body.role || '');
  const personnelId = String(req.body.personnelId || '') || null;
  const password = String(req.body.password || '');
  const isActive = req.body.isActive !== 'off' && req.body.isActive !== 'false';

  if (!displayName) errors.displayName = 'Display name is required.';
  if (!ROLES.includes(role)) errors.role = 'Choose a role.';
  if (role === 'personnel' && !personnelId) errors.personnelId = 'Choose the linked personnel record.';
  if (password && password.length < 10) errors.password = 'Use at least 10 characters, or leave it blank to keep the current password.';
  if (current.id === req.user.id && (role !== current.role || isActive !== current.is_active)) {
    errors.general = 'You cannot change your own role or active status.';
  }

  if (personnelId) {
    const person = await getPersonnel(personnelId);
    if (!person) errors.personnelId = 'Choose a valid personnel record.';
    else {
      const linked = await query('SELECT id FROM users WHERE personnel_id = $1 AND id <> $2', [personnelId, current.id]);
      if (linked.rowCount > 0) errors.personnelId = 'That personnel record already has an account.';
    }
  }

  if (Object.keys(errors).length > 0) {
    const { rows: allUsers } = await query('SELECT * FROM users ORDER BY role, email');
    return res.status(400).render('admin-user-form', {
      user: { ...current, display_name: displayName, role, personnel_id: personnelId, is_active: isActive },
      personnelOptions: await loadPersonnelOptions(),
      errors,
      form: { displayName, role, personnelId, password: '', isActive }
    });
  }

  const personnelLinkChanged = String(personnelId || '') !== String(current.personnel_id || '');
  const credentialsOrAccessChanged = Boolean(password)
   || role !== current.role
   || isActive !== current.is_active
   || personnelLinkChanged;

  const sets = ['display_name = $1', 'role = $2', 'personnel_id = $3', 'is_active = $4'];
  const values = [displayName, role, personnelId, isActive];
  if (password) {
    values.push(hashPassword(password));
    sets.push('password_hash = $5');
  }
  values.push(current.id);
  const whereId = values.length;

  try {
    await query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${whereId}`, values);

    if (credentialsOrAccessChanged) {
      const revokedSessions = await revokeUserSessions(current.id);
      const details = {
        email: current.email,
        role,
        personnelId,
        isActive,
        passwordChanged: Boolean(password),
        personnelLinkChanged,
        revokedSessions
      };

      if (current.id === req.user.id) {
        await logAudit(req, { action: 'user.update', entityType: 'user', entityId: String(current.id), details });
        clearSessionCookie(res);
        return res.redirect('/login?password_changed=1');
      }

      await logAudit(req, {
        action: 'user.sessions_revoked',
        entityType: 'user',
        entityId: String(current.id),
        details: { email: current.email, revokedSessions }
      });
      await logAudit(req, { action: 'user.update', entityType: 'user', entityId: String(current.id), details });
      return res.redirect(`/admin/users?updated=1&revoked=${revokedSessions}`);
    }

    await logAudit(req, {
      action: 'user.update',
      entityType: 'user',
      entityId: String(current.id),
      details: { email: current.email, role, personnelId, isActive }
    });
    res.redirect('/admin/users?updated=1');
  } catch (error) {
    logError('user_update_failed', { message: error.message, userId: current.id });
    res.status(500).render('admin-user-form', {
      user: current,
      personnelOptions: await loadPersonnelOptions(),
      errors: { general: 'The user could not be updated.' }
    });
  }
}));

app.post('/admin/users/:id/revoke-sessions', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT id, email FROM users WHERE id = $1', [req.params.id]);
  if (rows.length === 0) {
    return res.status(404).render('error', {
      status: 404,
      title: 'User not found',
      message: 'No account matches that identifier.'
    });
  }

  const revokedSessions = await revokeUserSessions(rows[0].id);
  await logAudit(req, {
    action: 'user.sessions_revoked',
    entityType: 'user',
    entityId: String(rows[0].id),
    details: { email: rows[0].email, revokedSessions, requested: true }
  });
  res.redirect(`/admin/users?revoked=${revokedSessions}`);
}));

app.get('/admin/personnel', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const people = await listPersonnel();
  res.render('admin-personnel', {
    people,
    message: req.query.deleted ? 'Record deleted.' : req.query.created ? 'Record created.' : req.query.updated ? 'Record updated.' : null
  });
}));

app.get('/admin/import', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const message = req.query.imported ? `Imported ${req.query.imported} records.` : null;
  res.render('admin-import', {
    csv: '',
    rows: [],
    valid: [],
    summary: null,
    fatal: null,
    message
  });
}));

app.get('/admin/import/template', requireAuth, requireRole('admin'), (req, res) => {
  const csv = 'name,rank,component,specialty,unit,base,email,phone,status,startDate,clearance,bio,skills\n';
  res.type('text/csv').send(csv);
});

app.post('/admin/import', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const csv = String(req.body.csv || '');
  const commit = req.body.commit === 'yes' || req.body.commit === 'true';
  const parsed = parsePersonnelCsv(csv, await listPersonnel());

  if (parsed.fatal) {
    return res.status(400).render('admin-import', {
      csv,
      rows: [],
      valid: [],
      summary: null,
      fatal: parsed.fatal,
      message: null
    });
  }

  if (commit) {
    if (parsed.rows.some((row) => Object.keys(row.errors).length > 0)) {
      return res.status(400).render('admin-import', {
        csv,
        rows: parsed.rows,
        valid: parsed.valid,
        summary: parsed.summary,
        fatal: null,
        message: 'Fix the highlighted rows before committing.'
      });
    }

    if (parsed.valid.length === 0) {
      return res.status(400).render('admin-import', {
        csv,
        rows: parsed.rows,
        valid: parsed.valid,
        summary: parsed.summary,
        fatal: null,
        message: 'No valid records to import.'
      });
    }

    try {
      for (const item of parsed.valid) {
        const created = await createPersonnel(item.data);
        await logAudit(req, {
          action: 'personnel.create',
          entityType: 'personnel',
          entityId: created.id,
          details: { name: created.name, import: true, row: item.line }
        });
      }
      await logAudit(req, {
        action: 'personnel.import',
        entityType: 'import',
        entityId: null,
        details: { count: parsed.valid.length }
      });
      res.redirect(`/admin/import?imported=${parsed.valid.length}`);
    } catch (error) {
      console.error(error.message);
      res.status(500).render('admin-import', {
        csv,
        rows: parsed.rows,
        valid: parsed.valid,
        summary: parsed.summary,
        fatal: null,
        message: 'The import stopped partway through. Check the directory and the log before retrying.'
      });
    }
    return;
  }

  res.render('admin-import', {
    csv,
    rows: parsed.rows,
    valid: parsed.valid,
    summary: parsed.summary,
    fatal: null,
    message: null
  });
}));

app.get('/admin/reports', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const people = await listPersonnel();
  const countBy = (key) => {
    const counts = new Map();
    for (const person of people) {
      const value = person[key] || '—';
      counts.set(value, (counts.get(value) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };

  res.render('admin-reports', {
    peopleCount: people.length,
    activeCount: people.filter((person) => person.status === 'Active').length,
    byComponent: Object.fromEntries(COMPONENTS.map((component) => [
      component,
      people.filter((person) => person.component === component).length
    ])),
    byStatus: Object.fromEntries(STATUSES.map((status) => [
      status,
      people.filter((person) => person.status === status).length
    ])),
    byBranch: Object.fromEntries(countBy('branch')),
    topUnits: countBy('unit').slice(0, 10).map(([name, count]) => ({ name, count })),
    dataQuality: {
      total: people.length,
      missingEmail: people.filter((person) => !person.email).length,
      missingPhone: people.filter((person) => !person.phone).length,
      missingUnit: people.filter((person) => !person.unit).length,
      noAssignments: people.filter((person) => !person.assignments || person.assignments.length === 0).length
    }
  });
}));

app.get('/admin/audit', requireAuth, requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT a.*, u.display_name AS actor_name
     FROM audit_log a
     LEFT JOIN users u ON u.id = a.actor_id
     ORDER BY a.created_at DESC
     LIMIT 500`
  );
  res.render('admin-audit', { entries: rows });
}));

app.get('/retirement-leave', requireAuth, asyncHandler(async (req, res) => {
  const isStaff = req.user.role !== 'personnel';
  const personnelId = isStaff ? null : req.user.personnel_id;
  const [leaveRequests, retirementRecords, people] = await Promise.all([
    listLeaveRequests({ personnelId }),
    listRetirementRecords({ personnelId }),
    isStaff ? listPersonnel() : Promise.resolve([])
  ]);
  res.render('retirement-leave', {
    leaveRequests,
    retirementRecords,
    people,
    leaveTypes: LEAVE_TYPES,
    retirementSystems: RETIREMENT_SYSTEMS,
    retirementStatuses: RETIREMENT_STATUSES,
    estimateRetiredPay,
    message: req.query.msg ? String(req.query.msg) : null,
    errors: []
  });
}));

app.post('/leave-requests', requireAuth, asyncHandler(async (req, res) => {
  const isStaff = req.user.role !== 'personnel';
  const personnelId = isStaff ? String(req.body.personnel_id || '').trim() : req.user.personnel_id;
  const { errors, data } = validateLeaveInput(req.body);
  if (!personnelId) errors.push('No personnel record linked to this account.');
  if (errors.length) {
    const [leaveRequests, retirementRecords, people] = await Promise.all([
      listLeaveRequests({ personnelId: isStaff ? null : req.user.personnel_id }),
      listRetirementRecords({ personnelId: isStaff ? null : req.user.personnel_id }),
      isStaff ? listPersonnel() : Promise.resolve([])
    ]);
    return res.status(400).render('retirement-leave', {
      leaveRequests,
      retirementRecords,
      people,
      leaveTypes: LEAVE_TYPES,
      retirementSystems: RETIREMENT_SYSTEMS,
      retirementStatuses: RETIREMENT_STATUSES,
      estimateRetiredPay,
      message: null,
      errors
    });
  }
  const created = await createLeaveRequest(personnelId, data);
  await logAudit(req, {
    action: 'leave_request.create',
    entityType: 'leave_request',
    entityId: String(created.id),
    details: { personnelId, leave_type: data.leave_type, days_requested: data.days_requested }
  });
  res.redirect('/retirement-leave?msg=Leave+request+submitted');
}));

app.post('/leave-requests/:id/review', requireAuth, requireRole('admin', 'officer'), asyncHandler(async (req, res) => {
  const decision = req.body.decision === 'approve' ? 'approve' : 'deny';
  const updated = await reviewLeaveRequest(req.params.id, req.user.id, decision, req.body.review_note || '');
  if (!updated) return res.redirect('/retirement-leave?msg=Request+not+pending+or+not+found');
  await logAudit(req, {
    action: `leave_request.${updated.status}`,
    entityType: 'leave_request',
    entityId: String(updated.id),
    details: { personnelId: updated.personnel_id }
  });
  res.redirect('/retirement-leave?msg=Leave+request+' + updated.status);
}));

app.post('/leave-requests/:id/cancel', requireAuth, asyncHandler(async (req, res) => {
  const personnelId = req.user.role === 'personnel' ? req.user.personnel_id : null;
  const updated = await cancelLeaveRequest(req.params.id, personnelId);
  if (!updated) return res.redirect('/retirement-leave?msg=Cannot+cancel+request');
  await logAudit(req, {
    action: 'leave_request.cancel',
    entityType: 'leave_request',
    entityId: String(updated.id),
    details: { personnelId: updated.personnel_id }
  });
  res.redirect('/retirement-leave?msg=Leave+request+cancelled');
}));

app.post('/retirement', requireAuth, asyncHandler(async (req, res) => {
  const isStaff = req.user.role !== 'personnel';
  const personnelId = isStaff ? String(req.body.personnel_id || '').trim() : req.user.personnel_id;
  const { errors, data } = validateRetirementInput(req.body);
  if (!personnelId) errors.push('No personnel record linked to this account.');
  if (errors.length) {
    const [leaveRequests, retirementRecords, people] = await Promise.all([
      listLeaveRequests({ personnelId: isStaff ? null : req.user.personnel_id }),
      listRetirementRecords({ personnelId: isStaff ? null : req.user.personnel_id }),
      isStaff ? listPersonnel() : Promise.resolve([])
    ]);
    return res.status(400).render('retirement-leave', {
      leaveRequests,
      retirementRecords,
      people,
      leaveTypes: LEAVE_TYPES,
      retirementSystems: RETIREMENT_SYSTEMS,
      retirementStatuses: RETIREMENT_STATUSES,
      estimateRetiredPay,
      message: null,
      errors
    });
  }
  await upsertRetirementRecord(personnelId, data);
  await logAudit(req, {
    action: 'retirement_record.upsert',
    entityType: 'retirement_record',
    entityId: personnelId,
    details: { system: data.system, status: data.status }
  });
  res.redirect('/retirement-leave?msg=Retirement+plan+saved');
}));

app.use((req, res) => {
  res.status(404).render('error', {
    status: 404,
    title: 'Page not found',
    message: 'The page you requested does not exist.'
  });
});

app.use((error, req, res, next) => {
  const status = Number(error.status) || 500;
  const requestId = req.id || 'unknown';

  if (status >= 500) {
    logError('request_error', {
      requestId,
      method: req.method,
      path: req.path,
      status,
      message: error.message,
      stack: config.isProduction ? undefined : error.stack
    });
  }

  if (res.headersSent) return next(error);

  res.status(status).render('error', {
    status,
    title: status === 404 ? 'Page not found' : status === 429 ? 'Too many attempts' : 'Server error',
    message: status === 404
      ? 'The page you requested does not exist.'
      : status === 429
        ? 'Too many requests. Try again later.'
        : 'Something went wrong. Please try again.',
    errorId: status >= 500 ? requestId : null
  });
});

const server = app.listen(PORT, () => {
  logInfo('server_started', {
    port: PORT,
    env: config.env,
    trustProxy: config.trustProxy,
    showDemoAccounts: config.showDemoAccounts
  });
});

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logInfo('shutdown_start', { signal });

  const forceExit = setTimeout(() => {
    logError('shutdown_timeout');
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close(async () => {
    try {
      await closePool();
      logInfo('shutdown_complete');
      process.exit(0);
    } catch (error) {
      logError('shutdown_failed', { message: error.message });
      process.exit(1);
    }
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    void shutdown(signal);
  });
}

process.on('unhandledRejection', (error) => {
  logError('unhandled_rejection', { message: error?.message, stack: error?.stack });
});

process.on('uncaughtException', (error) => {
  logError('uncaught_exception', { message: error?.message, stack: error?.stack });
  void shutdown('uncaughtException');
});
