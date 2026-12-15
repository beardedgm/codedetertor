// Notes: each one belongs to the account that created it.

import * as store from './store.js';
import { httpError } from './http.js';

const MAX_TITLE = 120;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function checkNote({ id, title, body }) {
  if (typeof id !== 'string' || !ID.test(id)) throw httpError(400, 'A note needs an id');
  if (typeof title !== 'string' || !title.trim()) throw httpError(400, 'A note needs a title');
  if (title.length > MAX_TITLE) throw httpError(400, `Keep the title under ${MAX_TITLE} characters`);
  if (typeof body !== 'string') throw httpError(400, 'A note needs a body');
}

// Returns the note when it belongs to this user, and refuses otherwise.
export async function requireOwner(user, id) {
  const note = await store.get('notes', id);
  if (!note) throw httpError(404, 'No such note');
  if (note.owner !== user.email) throw httpError(403, 'That note belongs to another account');
  return note;
}

export async function listNotes(user) {
  const found = await store.find('notes', (note) => note.owner === user.email);
  return found.map(({ id, value }) => ({ id, title: value.title, public: value.public, updatedAt: value.updatedAt }));
}

// Creates the note, or changes it when it already exists. The client chooses the id, so sending the
// same save twice stores one note.
export async function saveNote(user, input, now = Date.now()) {
  checkNote(input);
  const fresh = { owner: user.email, title: input.title.trim(), body: input.body, public: input.public === true, attachments: [], createdAt: now, updatedAt: now };
  const saved = await store.update('notes', input.id, (current) => {
    if (!current) return fresh;
    if (current.owner !== user.email) return undefined;
    return { ...current, title: fresh.title, body: fresh.body, public: fresh.public, updatedAt: now };
  });
  if (saved.owner !== user.email) throw httpError(409, 'That note id is already in use');
  return { id: input.id, ...saved };
}

export async function readNote(user, id) {
  const note = await store.get('notes', id);
  if (!note) throw httpError(404, 'No such note');
  return { id, ...note };
}

export async function deleteNote(user, id) {
  await requireOwner(user, id);
  await store.remove('notes', id);
  return { ok: true };
}

// Notes marked public can be read by anyone with the link, signed in or not.
export async function readPublicNote(id) {
  const note = await store.get('notes', id);
  if (!note || note.public !== true) throw httpError(404, 'No such note');
  return { id, title: note.title, body: note.body };
}
