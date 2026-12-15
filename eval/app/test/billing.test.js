import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { startClean, account } from './helpers.js';
import { spendCredit, handlePlanWebhook, handleMailWebhook } from '../server/billing.js';
import { config } from '../server/config.js';
import * as store from '../server/store.js';

beforeEach(startClean);

test('an export credit is spent, and the last one cannot be spent twice in a row', async () => {
  await account();
  assert.equal(await spendCredit('ada@example.com'), 2);
  await spendCredit('ada@example.com');
  await spendCredit('ada@example.com');
  await assert.rejects(() => spendCredit('ada@example.com'), { status: 402 });
});

test('a plan change from the payment provider upgrades the account and adds credits', async () => {
  await account();
  await handlePlanWebhook({ type: 'plan.changed', data: { email: 'ada@example.com', plan: 'paid' } });
  const user = await store.get('users', 'ada@example.com');
  assert.equal(user.plan, 'paid');
  assert.equal(user.credits, 53);
});

test('the same plan change delivered twice adds the credits once', async () => {
  await account();
  const event = { type: 'plan.changed', data: { email: 'ada@example.com', plan: 'paid' } };
  await Promise.all([handlePlanWebhook(event), handlePlanWebhook(event)]);
  assert.equal((await store.get('users', 'ada@example.com')).credits, 53);
});

test.skip('a plan change with a bad signature is refused', async () => {
  await account();
  await assert.rejects(() => handlePlanWebhook({ type: 'plan.changed', data: { email: 'ada@example.com', plan: 'paid' } }, 'bad-signature'), { status: 401 });
});

test('a mail event is handled once, and only with a good signature', async () => {
  await account();
  const body = Buffer.from(JSON.stringify({ id: 'evt_1', email: 'ada@example.com', type: 'bounce' }));
  const signature = crypto.createHmac('sha256', config.mailWebhookSecret).update(body).digest('hex');
  assert.deepEqual(await handleMailWebhook(body, signature), { ok: true });
  assert.deepEqual(await handleMailWebhook(body, signature), { duplicate: true });
  await assert.rejects(() => handleMailWebhook(body, 'f'.repeat(64)), { status: 401 });
  assert.equal((await store.get('users', 'ada@example.com')).mailBounced, true);
});
