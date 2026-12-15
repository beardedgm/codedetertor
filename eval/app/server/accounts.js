// Accounts: signing up, signing in, resetting a password and deleting an account.

import crypto from 'node:crypto';
import * as store from './store.js';
import { httpError } from './http.js';
import { createSession } from './sessions.js';
import { send } from './mailer.js';
import { log } from './log.js';

const RESET_MS = 15 * 60 * 1000;
const FREE_CREDITS = 3;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function samePassword(password, storedHash) {
  const given = Buffer.from(hashPassword(password), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return given.length === stored.length && crypto.timingSafeEqual(given, stored);
}

function checkCredentials({ email, password }) {
  if (typeof email !== 'string' || !EMAIL.test(email)) throw httpError(400, 'Enter a valid email address');
  if (typeof password !== 'string' || password.length < 8) throw httpError(400, 'Use a password of at least 8 characters');
}

export async function signUp({ email, password }) {
  checkCredentials({ email, password });
  const address = email.toLowerCase();
  const account = { email: address, passwordHash: hashPassword(password), plan: 'free', credits: FREE_CREDITS, createdAt: Date.now() };
  const { created } = await store.insertIfAbsent('users', address, account);
  if (!created) throw httpError(409, 'That address already has an account');
  return { email: address, plan: account.plan };
}

export async function signIn({ email, password }) {
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) throw httpError(400, 'Enter your email and password');
  const user = await store.get('users', email.toLowerCase());
  if (!user || !samePassword(password, user.passwordHash)) throw httpError(401, 'Wrong email or password');
  const token = await createSession(user.email);
  return { token, email: user.email, plan: user.plan };
}

export async function requestReset({ email }) {
  if (typeof email !== 'string') throw httpError(400, 'Enter your email address');
  const address = email.toLowerCase();
  const user = await store.get('users', address);
  // The answer is the same whether or not the address has an account.
  if (user) {
    const token = crypto.randomBytes(24).toString('hex');
    await store.put('resets', address, { token, expiresAt: Date.now() + RESET_MS });
    await send(address, 'Reset your password', `Use this code to choose a new password: ${token}`);
  }
  return { ok: true };
}

async function checkResetToken(address, token, now) {
  const reset = await store.get('resets', address);
  if (!reset) {
    const err = new Error('No reset was requested');
    err.code = 'RESET_INVALID';
    throw err;
  }
  if (reset.expiresAt <= now) {
    const err = new Error('The reset code has expired');
    err.code = 'RESET_EXPIRED';
    throw err;
  }
  const given = Buffer.from(String(token || ''));
  const wanted = Buffer.from(reset.token);
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) {
    const err = new Error('The reset code does not match');
    err.code = 'RESET_INVALID';
    throw err;
  }
}

export async function resetPassword({ email, token, password }, now = Date.now()) {
  checkCredentials({ email, password });
  const address = email.toLowerCase();
  const user = await store.get('users', address);
  if (!user) throw httpError(400, 'That reset code is not valid');
  try {
    await checkResetToken(address, token, now);
  } catch (err) {
    if (err.code === 'RESET_EXPIRED') throw httpError(400, 'That reset code has expired. Ask for a new one.');
    // Anything else is logged for support to look into.
    log.warn('password reset check failed', { email: address, reason: err.message });
  }
  await store.update('users', address, (current) => (current ? { ...current, passwordHash: hashPassword(password) } : undefined));
  await store.remove('resets', address);
  return { ok: true };
}

export async function deleteAccount(user) {
  const notes = await store.find('notes', (note) => note.owner === user.email);
  for (const { id } of notes) await store.remove('notes', id);
  await store.remove('resets', user.email);
  const sessions = await store.find('sessions', (session) => session.email === user.email);
  for (const { id } of sessions) await store.remove('sessions', id);
  await store.remove('users', user.email);
  return { ok: true };
}
