import crypto from 'node:crypto';
import { query } from './db.js';
import config from './config.js';

export const SESSION_COOKIE = 'pp_session';
const SESSION_HOURS = config.sessionHours;

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export async function attachUser(req, res, next) {
  req.user = null;
  req.csrfToken = null;
  req.sessionToken = req.cookies?.[SESSION_COOKIE] || null;

  if (req.sessionToken) {
    const { rows } = await query(
      `SELECT u.id, u.email, u.display_name, u.role, u.personnel_id, u.is_active,
              u.created_at, u.last_login_at, s.csrf_token, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.expires_at > now()
         AND u.is_active = TRUE`,
      [sha256(req.sessionToken)]
    );

    if (rows[0]) {
      req.user = rows[0];
      req.csrfToken = rows[0].csrf_token;
      // Slide the expiry forward while the user is active.
      if (new Date(rows[0].expires_at).getTime() - Date.now() < 60 * 60 * 1000) {
        await query('UPDATE sessions SET expires_at = now() + make_interval(hours => $1) WHERE token_hash = $2', [SESSION_HOURS, sha256(req.sessionToken)]);
      }
    } else if (req.sessionToken) {
      // Drop expired, inactive, or unknown sessions instead of leaving them to expire.
      await destroySession(req.sessionToken);
    }
  }

  res.locals.user = req.user;
  res.locals.csrfToken = req.csrfToken;
  res.locals.path = req.path;
  next();
}

export async function createSession(user, req) {
  const token = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(32).toString('base64url');

  await query(
    `INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at, ip, user_agent)
     VALUES ($1, $2, $3, now() + make_interval(hours => $4), $5, $6)`,
    [sha256(token), user.id, csrfToken, SESSION_HOURS, req.ip || null, (req.get('user-agent') || '').slice(0, 200)]
  );

  return { token, csrfToken };
}

export async function cleanupExpiredSessions() {
  await query('DELETE FROM sessions WHERE expires_at <= now()');
}

export async function revokeUserSessions(userId) {
  const result = await query('DELETE FROM sessions WHERE user_id = $1', [userId]);
  return result.rowCount;
}

export async function destroySession(token) {
  if (!token) return;
  await query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
}

export function setSessionCookie(res, token) {
  const secure = config.cookieSecure;
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: SESSION_HOURS * 60 * 60 * 1000,
    path: '/'
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/'
  });
}

export function csrfProtect(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.path === '/login') return next();

  const token = req.body?._csrf || req.get('X-CSRF-Token');
  if (!req.user || !token || !safeEqual(token, req.user.csrf_token)) {
    return res.status(403).render('error', {
      status: 403,
      title: 'Request blocked',
      message: 'Your session form token is missing or expired. Return to the previous page and try again.'
    });
  }

  return next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.redirect('/login');
  return next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.redirect('/login');
    if (!roles.includes(req.user.role)) {
      return res.status(403).render('error', {
        status: 403,
        title: 'Not available',
        message: 'Your account does not have permission to view that page.'
      });
    }
    return next();
  };
}

export function canAccess(user, person) {
  if (!user || !person) return false;
  if (user.role === 'admin' || user.role === 'officer') return true;
  return user.role === 'personnel' && user.personnel_id === person.id;
}