import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateRetiredPay,
  validateLeaveInput,
  validateRetirementInput
} from '../lib/retirement-leave.js';

test('estimateRetiredPay computes BRS and High-36 accurately', () => {
  const brs = estimateRetiredPay('BRS', 20, 5000);
  assert.equal(brs.multiplierPct, 40);
  assert.equal(brs.monthly, 2000);
  assert.equal(brs.annual, 24000);

  const high36 = estimateRetiredPay('High-36', 20, 5000);
  assert.equal(high36.multiplierPct, 50);
  assert.equal(high36.monthly, 2500);
});

test('validateLeaveInput accepts valid dates and counts inclusive days', () => {
  const res = validateLeaveInput({
    leave_type: 'annual',
    start_date: '2027-01-10',
    end_date: '2027-01-14',
    reason: 'Family trip'
  });
  assert.equal(res.errors.length, 0);
  assert.equal(res.data.days_requested, 5);
});

test('validateLeaveInput rejects inverted dates and invalid types', () => {
  const res = validateLeaveInput({
    leave_type: 'invalid',
    start_date: '2027-02-10',
    end_date: '2027-02-01'
  });
  assert.ok(res.errors.length >= 2);
});

test('validateRetirementInput validates range bounds', () => {
  const ok = validateRetirementInput({
    system: 'BRS',
    service_years: 22,
    base_pay_monthly: 6200,
    tsp_percent: 5,
    status: 'planning',
    target_date: '2030-09-01'
  });
  assert.equal(ok.errors.length, 0);

  const bad = validateRetirementInput({
    system: 'Other',
    service_years: 90,
    base_pay_monthly: -10,
    tsp_percent: 120,
    status: 'bad'
  });
  assert.ok(bad.errors.length >= 4);
});


