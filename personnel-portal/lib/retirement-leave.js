import { query } from './db.js';

const LEAVE_TYPES = ['annual', 'emergency', 'parental', 'terminal', 'convalescent', 'ptdy'];
const RETIREMENT_SYSTEMS = ['BRS', 'High-36', 'Reserve'];
const RETIREMENT_STATUSES = ['active', 'planning', 'submitted', 'approved', 'retired'];

function estimateRetiredPay(system, serviceYears, basePayMonthly) {
  const years = Math.max(0, Number(serviceYears) || 0);
  const pay = Math.max(0, Number(basePayMonthly) || 0);
  const rate = system === 'High-36' ? 0.025 : 0.02;
  const multiplierPct = Number((rate * years * 100).toFixed(1));
  const monthly = Math.round(pay * rate * years);
  return { multiplierPct, monthly, annual: monthly * 12 };
}

function validateLeaveInput(body) {
  const leaveType = String(body.leave_type || '').trim();
  const startDate = String(body.start_date || '').trim();
  const endDate = String(body.end_date || '').trim();
  const reason = String(body.reason || '').trim().slice(0, 500);
  const errors = [];

  if (!LEAVE_TYPES.includes(leaveType)) errors.push('Choose a valid leave type.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) errors.push('Enter a valid start date.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) errors.push('Enter a valid end date.');

  let daysRequested = 0;
  if (/^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    const start = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);
    if (end < start) {
      errors.push('End date must be on or after the start date.');
    } else {
      daysRequested = Math.floor((end - start) / 86400000) + 1;
      if (daysRequested > 180) errors.push('Single request cannot exceed 180 days.');
    }
  }

  return {
    errors,
    data: { leave_type: leaveType, start_date: startDate, end_date: endDate, days_requested: daysRequested, reason }
  };
}

function validateRetirementInput(body) {
  const system = String(body.system || 'BRS').trim();
  const serviceYears = Number(body.service_years);
  const basePayMonthly = Number(body.base_pay_monthly);
  const tspPercent = Number(body.tsp_percent);
  const targetDate = String(body.target_date || '').trim() || null;
  const status = String(body.status || 'planning').trim();
  const notes = String(body.notes || '').trim().slice(0, 1000);
  const errors = [];

  if (!RETIREMENT_SYSTEMS.includes(system)) errors.push('Choose a valid retirement system.');
  if (!RETIREMENT_STATUSES.includes(status)) errors.push('Choose a valid retirement status.');
  if (!Number.isFinite(serviceYears) || serviceYears < 0 || serviceYears > 50) {
    errors.push('Service years must be between 0 and 50.');
  }
  if (!Number.isFinite(basePayMonthly) || basePayMonthly < 0 || basePayMonthly > 50000) {
    errors.push('Base pay must be between 0 and 50,000.');
  }
  if (!Number.isFinite(tspPercent) || tspPercent < 0 || tspPercent > 100) {
    errors.push('TSP percent must be between 0 and 100.');
  }
  if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    errors.push('Target date must use YYYY-MM-DD format.');
  }

  return {
    errors,
    data: { system, service_years: serviceYears, base_pay_monthly: basePayMonthly, tsp_percent: tspPercent, target_date: targetDate, status, notes }
  };
}

async function listLeaveRequests({ personnelId = null } = {}) {
  if (personnelId) {
    const { rows } = await query(
      `SELECT lr.*, p.name AS personnel_name, p.rank AS personnel_rank, u.display_name AS reviewer_name
       FROM leave_requests lr
       JOIN personnel p ON p.id = lr.personnel_id
       LEFT JOIN users u ON u.id = lr.reviewer_id
       WHERE lr.personnel_id = $1
       ORDER BY lr.created_at DESC`,
      [personnelId]
    );
    return rows;
  }
  const { rows } = await query(
    `SELECT lr.*, p.name AS personnel_name, p.rank AS personnel_rank, u.display_name AS reviewer_name
     FROM leave_requests lr
     JOIN personnel p ON p.id = lr.personnel_id
     LEFT JOIN users u ON u.id = lr.reviewer_id
     ORDER BY CASE WHEN lr.status = 'pending' THEN 0 ELSE 1 END, lr.created_at DESC
     LIMIT 200`
  );
  return rows;
}

async function createLeaveRequest(personnelId, data) {
  const { rows } = await query(
    `INSERT INTO leave_requests (personnel_id, leave_type, start_date, end_date, days_requested, reason)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [personnelId, data.leave_type, data.start_date, data.end_date, data.days_requested, data.reason]
  );
  return rows[0];
}

async function reviewLeaveRequest(id, reviewerId, decision, reviewNote = '') {
  const status = decision === 'approve' ? 'approved' : 'denied';
  const { rows } = await query(
    `UPDATE leave_requests
     SET status = $1, reviewer_id = $2, review_note = $3, updated_at = now()
     WHERE id = $4 AND status = 'pending'
     RETURNING *`,
    [status, reviewerId, String(reviewNote || '').trim().slice(0, 500), id]
  );
  return rows[0] || null;
}

async function cancelLeaveRequest(id, personnelId = null) {
  if (personnelId) {
    const { rows } = await query(
      `UPDATE leave_requests SET status = 'cancelled', updated_at = now()
       WHERE id = $1 AND personnel_id = $2 AND status = 'pending'
       RETURNING *`,
      [id, personnelId]
    );
    return rows[0] || null;
  }
  const { rows } = await query(
    `UPDATE leave_requests SET status = 'cancelled', updated_at = now()
     WHERE id = $1 AND status = 'pending'
     RETURNING *`,
    [id]
  );
  return rows[0] || null;
}

async function listRetirementRecords({ personnelId = null } = {}) {
  if (personnelId) {
    const { rows } = await query(
      `SELECT r.*, p.name AS personnel_name, p.rank AS personnel_rank, p.component
       FROM retirement_records r
       JOIN personnel p ON p.id = r.personnel_id
       WHERE r.personnel_id = $1`,
      [personnelId]
    );
    return rows;
  }
  const { rows } = await query(
    `SELECT r.*, p.name AS personnel_name, p.rank AS personnel_rank, p.component
     FROM retirement_records r
     JOIN personnel p ON p.id = r.personnel_id
     ORDER BY r.updated_at DESC
     LIMIT 200`
  );
  return rows;
}

async function upsertRetirementRecord(personnelId, data) {
  const { rows } = await query(
    `INSERT INTO retirement_records (personnel_id, system, service_years, base_pay_monthly, tsp_percent, target_date, status, notes, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
     ON CONFLICT (personnel_id) DO UPDATE
       SET system = EXCLUDED.system,
           service_years = EXCLUDED.service_years,
           base_pay_monthly = EXCLUDED.base_pay_monthly,
           tsp_percent = EXCLUDED.tsp_percent,
           target_date = EXCLUDED.target_date,
           status = EXCLUDED.status,
           notes = EXCLUDED.notes,
           updated_at = now()
     RETURNING *`,
    [personnelId, data.system, data.service_years, data.base_pay_monthly, data.tsp_percent, data.target_date, data.status, data.notes]
  );
  return rows[0];
}

export {
  LEAVE_TYPES,
  RETIREMENT_SYSTEMS,
  RETIREMENT_STATUSES,
  estimateRetiredPay,
  validateLeaveInput,
  validateRetirementInput,
  listLeaveRequests,
  createLeaveRequest,
  reviewLeaveRequest,
  cancelLeaveRequest,
  listRetirementRecords,
  upsertRetirementRecord
};

