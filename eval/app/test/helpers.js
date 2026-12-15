// Shared by the tests: a clean store before each one, and a signed-up account to work with.

import { resetForTests } from '../server/store.js';
import { resetLimitsForTests } from '../server/limits.js';
import { clearOutbox } from '../server/mailer.js';
import { signUp } from '../server/accounts.js';
import * as store from '../server/store.js';

export function startClean() {
  resetForTests();
  resetLimitsForTests();
  clearOutbox();
}

export async function account(email = 'ada@example.com', password = 'correct horse battery staple') {
  await signUp({ email, password });
  return store.get('users', email);
}

export const noteId = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
