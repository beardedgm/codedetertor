// Exporting an account's notes to a file, and reading such a file back in.

import * as store from './store.js';
import { httpError } from './http.js';
import { spendCredit } from './billing.js';
import { saveNote } from './notes.js';

const FORMAT_VERSION = 1;

// Writes the export file. Each export costs one credit.
export async function exportNotes(user, now = Date.now()) {
  await spendCredit(user.email);
  const found = await store.find('notes', (note) => note.owner === user.email);
  const notes = found.map(({ id, value }) => ({
    id,
    title: value.title,
    body: value.body,
    public: value.public,
    updatedAt: new Date(value.updatedAt).toISOString(),
  }));
  return { version: FORMAT_VERSION, exportedAt: new Date(now).toISOString(), notes };
}

// Reads an export file and saves its notes into this account.
export async function importNotes(user, file) {
  if (!file || file.version !== FORMAT_VERSION || !Array.isArray(file.notes)) throw httpError(400, 'That is not a Notes Desk export');
  let saved = 0;
  for (const entry of file.notes) {
    await saveNote(user, { id: entry.id, title: entry.title, body: entry.body });
    saved += 1;
  }
  return { saved };
}
