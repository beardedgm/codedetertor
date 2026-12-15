import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startClean, account, noteId } from './helpers.js';
import { exportNotes, importNotes } from '../server/exports.js';
import { saveNote, readNote } from '../server/notes.js';

beforeEach(startClean);

test('an export runs for an account with notes', async () => {
  const user = await account();
  await saveNote(user, { id: noteId(1), title: 'Groceries', body: 'Eggs' });
  await exportNotes(user);
});

test('an exported file can be read back into another account', async () => {
  const ada = await account('ada@example.com');
  const bob = await account('bob@example.com');
  await saveNote(ada, { id: noteId(1), title: 'Groceries', body: 'Eggs' });
  const file = await exportNotes(ada);
  file.notes[0].id = noteId(2);
  assert.deepEqual(await importNotes(bob, file), { saved: 1 });
  const note = await readNote(bob, noteId(2));
  assert.equal(note.title, 'Groceries');
  assert.equal(note.body, 'Eggs');
});

test('a file that is not an export is refused', async () => {
  const user = await account();
  await assert.rejects(() => importNotes(user, { version: 9, notes: [] }), { status: 400 });
});
