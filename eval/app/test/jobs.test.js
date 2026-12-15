import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startClean, account } from './helpers.js';
import { cleanUp, sendDigests } from '../server/jobs.js';
import { createSession } from '../server/sessions.js';
import { outbox } from '../server/mailer.js';
import * as store from '../server/store.js';

beforeEach(startClean);

test('cleaning up removes expired sessions and keeps live ones', async () => {
  await account();
  const old = await createSession('ada@example.com', Date.now() - 8 * 24 * 60 * 60 * 1000);
  const live = await createSession('ada@example.com');
  assert.deepEqual(await cleanUp(), { sessions: 1, resets: 0 });
  assert.equal(await store.get('sessions', old), null);
  assert.ok(await store.get('sessions', live));
});

test('a digest goes to each account once a week', async () => {
  await account();
  assert.deepEqual(await sendDigests(), { sent: 1 });
  assert.deepEqual(await sendDigests(), { sent: 0 });
  assert.equal(outbox.length, 1);
});
