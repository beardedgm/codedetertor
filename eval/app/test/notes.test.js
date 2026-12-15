import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startClean, account, noteId } from './helpers.js';
import { saveNote, readNote, listNotes, deleteNote, readPublicNote } from '../server/notes.js';

beforeEach(startClean);

test('a saved note comes back with its title and body, under its owner', async () => {
  const user = await account();
  await saveNote(user, { id: noteId(1), title: 'Groceries', body: 'Eggs, flour' });
  const note = await readNote(user, noteId(1));
  assert.equal(note.title, 'Groceries');
  assert.equal(note.body, 'Eggs, flour');
  assert.equal(note.owner, 'ada@example.com');
});

test('saving the same note twice keeps one note', async () => {
  const user = await account();
  await saveNote(user, { id: noteId(1), title: 'Groceries', body: 'Eggs' });
  await saveNote(user, { id: noteId(1), title: 'Groceries', body: 'Eggs' });
  assert.equal((await listNotes(user)).length, 1);
});

test('a note needs a title', async () => {
  const user = await account();
  await assert.rejects(() => saveNote(user, { id: noteId(1), title: '  ', body: 'Eggs' }), { status: 400 });
});

test('the owner can change and delete a note', async () => {
  const user = await account();
  await saveNote(user, { id: noteId(1), title: 'Groceries', body: 'Eggs' });
  await saveNote(user, { id: noteId(1), title: 'Groceries', body: 'Eggs, milk' });
  assert.equal((await readNote(user, noteId(1))).body, 'Eggs, milk');
  await deleteNote(user, noteId(1));
  await assert.rejects(() => readNote(user, noteId(1)), { status: 404 });
});

test('a note id that another account uses cannot be taken over', async () => {
  const ada = await account('ada@example.com');
  const bob = await account('bob@example.com');
  await saveNote(ada, { id: noteId(1), title: 'Groceries', body: 'Eggs' });
  await assert.rejects(() => saveNote(bob, { id: noteId(1), title: 'Mine now', body: '' }), { status: 409 });
});

test('a public note can be read without signing in, a private one cannot', async () => {
  const user = await account();
  await saveNote(user, { id: noteId(1), title: 'Open', body: 'Hello', public: true });
  await saveNote(user, { id: noteId(2), title: 'Closed', body: 'Secret' });
  assert.equal((await readPublicNote(noteId(1))).body, 'Hello');
  await assert.rejects(() => readPublicNote(noteId(2)), { status: 404 });
});
