// Sessions: a random token the client sends back on every request.

import crypto from 'node:crypto';
import * as store from './store.js';
import { httpError } from './http.js';

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export async function createSession(email, now = Date.now()) {
  const token = crypto.randomBytes(32).toString('hex');
  await store.put('sessions', token, { email, expiresAt: now + SESSION_MS });
  return token;
}

export async function endSession(token) {
  await store.remove('sessions', token);
}

export async function requireUser(req, now = Date.now()) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw httpError(401, 'Sign in first');
  const session = await store.get('sessions', token);
  if (!session || session.expiresAt <= now) throw httpError(401, 'Sign in first');
  const user = await store.get('users', session.email);
  if (!user) throw httpError(401, 'Sign in first');
  return user;
}
