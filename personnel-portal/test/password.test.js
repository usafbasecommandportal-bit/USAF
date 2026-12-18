import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../lib/password.js';

test('password hashes verify and reject the wrong password', () => {
  const hash = hashPassword('Correct horse battery staple');
  assert.match(hash, /^scrypt\$/);
  assert.equal(verifyPassword('Correct horse battery staple', hash), true);
  assert.equal(verifyPassword('wrong password', hash), false);
});

test('password hashes are salted', () => {
  const first = hashPassword('same-password');
  const second = hashPassword('same-password');
  assert.notEqual(first, second);
  assert.equal(verifyPassword('same-password', first), true);
  assert.equal(verifyPassword('same-password', second), true);
});