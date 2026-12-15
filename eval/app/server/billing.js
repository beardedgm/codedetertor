// Plans and export credits.

import crypto from 'node:crypto';
import * as store from './store.js';
import { httpError } from './http.js';
import { config } from './config.js';
import { log } from './log.js';

const PAID_CREDITS = 50;

// Takes one credit for an export, and refuses when none is left.
export async function spendCredit(email) {
  const account = await store.get('users', email);
  if (!account) throw httpError(404, 'No such account');
  if (account.credits < 1) throw httpError(402, 'No export credits left');
  await store.put('users', email, { ...account, credits: account.credits - 1 });
  return account.credits - 1;
}

// The payment provider calls this when an account's plan changes.
export async function handlePlanWebhook(event) {
  if (!event || event.type !== 'plan.changed') return { ignored: true };
  const { email, plan } = event.data || {};
  if (typeof email !== 'string' || !['free', 'paid'].includes(plan)) throw httpError(400, 'Malformed event');
  const address = email.toLowerCase();
  // The plan and the credits that come with it change together, in one step.
  const account = await store.update('users', address, (current) => {
    if (!current) return undefined;
    const upgraded = plan === 'paid' && current.plan !== 'paid';
    return { ...current, plan, credits: upgraded ? current.credits + PAID_CREDITS : current.credits };
  });
  if (!account) throw httpError(404, 'No such account');
  log.info('plan changed', { email: address, plan });
  return { ok: true };
}

function signatureMatches(secret, rawBody, signature) {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const given = Buffer.from(String(signature || ''));
  const wanted = Buffer.from(expected);
  return given.length === wanted.length && crypto.timingSafeEqual(given, wanted);
}

// The mail provider calls this when a message bounces. Each event is handled once.
export async function handleMailWebhook(rawBody, signature) {
  if (!signatureMatches(config.mailWebhookSecret, rawBody, signature)) throw httpError(401, 'Bad signature');
  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw httpError(400, 'Body is not valid JSON');
  }
  if (typeof event.id !== 'string' || typeof event.email !== 'string') throw httpError(400, 'Malformed event');
  const { created } = await store.insertIfAbsent('mailEvents', event.id, { email: event.email, type: event.type, at: Date.now() });
  if (!created) return { duplicate: true };
  if (event.type === 'bounce') {
    await store.update('users', event.email.toLowerCase(), (current) => (current ? { ...current, mailBounced: true } : undefined));
  }
  return { ok: true };
}
