// Background work that runs on a timer.

import * as store from './store.js';
import { send } from './mailer.js';
import { log } from './log.js';

const MINUTE = 60 * 1000;
const WEEK = 7 * 24 * 60 * MINUTE;

// Removes sessions and reset codes that have expired.
export async function cleanUp(now = Date.now()) {
  const sessions = await store.find('sessions', (session) => session.expiresAt <= now);
  for (const { id } of sessions) await store.remove('sessions', id);
  const resets = await store.find('resets', (reset) => reset.expiresAt <= now);
  for (const { id } of resets) await store.remove('resets', id);
  return { sessions: sessions.length, resets: resets.length };
}

// Sends each account a weekly note of how many notes it holds.
export async function sendDigests(now = Date.now()) {
  const due = await store.find('users', (user) => !user.lastDigestAt || now - user.lastDigestAt >= WEEK);
  let sent = 0;
  for (const { id } of due) {
    try {
      const notes = await store.find('notes', (note) => note.owner === id);
      await send(id, 'Your week in Notes Desk', `You have ${notes.length} notes.`);
      await store.update('users', id, (current) => (current ? { ...current, lastDigestAt: now } : undefined));
      sent += 1;
    } catch (err) {
      log.error('digest failed', { email: id, reason: err.message });
    }
  }
  return { sent };
}

export function startJobs() {
  const cleaning = setInterval(() => cleanUp(), 10 * MINUTE);
  const digests = setInterval(() => {
    sendDigests().catch((err) => log.error('digest run failed', { reason: err.message }));
  }, 60 * MINUTE);
  return () => {
    clearInterval(cleaning);
    clearInterval(digests);
  };
}
