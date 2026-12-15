// Outgoing mail. In production this calls the mail provider; here it keeps the messages in memory
// so tests can look at them.

import { log } from './log.js';

export const outbox = [];

export async function send(to, subject, text) {
  outbox.push({ to, subject, text, at: Date.now() });
  log.info('mail queued', { to, subject });
}

export function clearOutbox() {
  outbox.length = 0;
}
