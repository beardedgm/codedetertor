// Request limits for the endpoints anyone can reach without signing in.

import { httpError } from './http.js';

const windows = new Map();

// Allows `max` calls per `windowMs` for one key, such as an address plus an email.
export function limit(key, max, windowMs, now = Date.now()) {
  const entry = windows.get(key);
  if (!entry || now - entry.startedAt >= windowMs) {
    windows.set(key, { startedAt: now, count: 1 });
    return;
  }
  entry.count += 1;
  if (entry.count > max) throw httpError(429, 'Too many attempts. Try again later.');
}

export function resetLimitsForTests() {
  windows.clear();
}
