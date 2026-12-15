// Attachments: a file stored alongside a note.

import crypto from 'node:crypto';
import * as store from './store.js';
import { httpError } from './http.js';
import { requireOwner } from './notes.js';

const TYPES = new Set(['image/png', 'image/jpeg', 'application/pdf', 'text/plain']);

// Keeps letters, digits, dot, dash and underscore, and drops everything else, including any path.
function safeName(name) {
  const base = String(name || 'file').split(/[\\/]/).pop();
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '');
  return cleaned.slice(0, 80) || 'file';
}

async function readUpload(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export async function uploadAttachment(user, noteId, req) {
  await requireOwner(user, noteId);
  const type = req.headers['content-type'];
  if (!TYPES.has(type)) throw httpError(415, 'That kind of file cannot be attached');
  const bytes = await readUpload(req);
  const id = crypto.randomUUID();
  const name = safeName(req.headers['x-file-name']);
  await store.put('attachments', id, { owner: user.email, noteId, name, type, size: bytes.length, data: bytes.toString('base64') });
  await store.update('notes', noteId, (current) => (current ? { ...current, attachments: [...current.attachments, id] } : undefined));
  return { id, name, size: bytes.length };
}

export async function readAttachment(user, id) {
  const attachment = await store.get('attachments', id);
  if (!attachment || attachment.owner !== user.email) throw httpError(404, 'No such attachment');
  return attachment;
}
