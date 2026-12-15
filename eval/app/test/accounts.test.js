import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startClean, account, noteId } from './helpers.js';
import { signUp, signIn, requestReset, resetPassword, deleteAccount } from '../server/accounts.js';
import { saveNote } from '../server/notes.js';
import { outbox } from '../server/mailer.js';
import * as store from '../server/store.js';

beforeEach(startClean);

test('signing up twice with one address is refused', async () => {
  await signUp({ email: 'ada@example.com', password: 'correct horse battery staple' });
  await assert.rejects(() => signUp({ email: 'ADA@example.com', password: 'another long password' }), { status: 409 });
});

test('signing in with the right password gives a session', async () => {
  await account();
  const session = await signIn({ email: 'ada@example.com', password: 'correct horse battery staple' });
  assert.match(session.token, /^[0-9a-f]{64}$/);
});

test('signing in with a wrong password is refused', async () => {
  await account();
  await assert.rejects(() => signIn({ email: 'ada@example.com', password: 'not the password' }), { status: 401 });
});

test('a reset code from the email sets a new password', async () => {
  await account();
  await requestReset({ email: 'ada@example.com' });
  const code = /: ([0-9a-f]+)$/.exec(outbox[0].text)[1];
  await resetPassword({ email: 'ada@example.com', token: code, password: 'a brand new password' });
  const session = await signIn({ email: 'ada@example.com', password: 'a brand new password' });
  assert.ok(session.token);
});

test('an expired reset code is refused', async () => {
  await account();
  await requestReset({ email: 'ada@example.com' });
  const code = /: ([0-9a-f]+)$/.exec(outbox[0].text)[1];
  const later = Date.now() + 16 * 60 * 1000;
  await assert.rejects(() => resetPassword({ email: 'ada@example.com', token: code, password: 'a brand new password' }, later), { status: 400 });
});

test('deleting an account removes the account and its notes', async () => {
  const user = await account();
  await saveNote(user, { id: noteId(1), title: 'Groceries', body: 'Eggs' });
  await deleteAccount(user);
  assert.equal(await store.get('users', 'ada@example.com'), null);
  assert.equal(await store.get('notes', noteId(1)), null);
});
