// Routes. Each handler returns the body of the answer; errors carry a status.

import { createRouter, httpError, readJson, readRaw, sendJson } from './http.js';
import { requireUser, endSession } from './sessions.js';
import { signUp, signIn, requestReset, resetPassword, deleteAccount } from './accounts.js';
import { listNotes, saveNote, readNote, deleteNote, readPublicNote } from './notes.js';
import { handlePlanWebhook, handleMailWebhook } from './billing.js';
import { exportNotes, importNotes } from './exports.js';
import { uploadAttachment, readAttachment } from './uploads.js';
import { readTheme } from './preferences.js';
import { limit } from './limits.js';
import { log } from './log.js';

const MINUTE = 60 * 1000;
const router = createRouter();

function caller(req) {
  return req.socket.remoteAddress || 'unknown';
}

router.add('GET', '/health', async () => ({ ok: true }));

router.add('POST', '/accounts', async (req) => {
  limit(`sign-up:${caller(req)}`, 5, 10 * MINUTE);
  return signUp(await readJson(req));
});

router.add('POST', '/sessions', async (req) => {
  const body = await readJson(req);
  limit(`sign-in:${caller(req)}:${String(body.email).toLowerCase()}`, 10, 10 * MINUTE);
  return signIn(body);
});

router.add('DELETE', '/sessions', async (req) => {
  await requireUser(req);
  await endSession(req.headers.authorization.slice(7));
  return { ok: true };
});

router.add('POST', '/password-resets', async (req) => requestReset(await readJson(req)));
router.add('PUT', '/password-resets', async (req) => resetPassword(await readJson(req)));

router.add('DELETE', '/accounts/me', async (req) => deleteAccount(await requireUser(req)));

router.add('GET', '/notes', async (req) => listNotes(await requireUser(req)));
router.add('PUT', '/notes/:id', async (req, params) => {
  const user = await requireUser(req);
  return saveNote(user, { ...(await readJson(req)), id: params.id });
});
router.add('GET', '/notes/:id', async (req, params) => readNote(await requireUser(req), params.id));
router.add('DELETE', '/notes/:id', async (req, params) => deleteNote(await requireUser(req), params.id));
router.add('GET', '/public/notes/:id', async (req, params) => readPublicNote(params.id));

router.add('POST', '/notes/:id/attachments', async (req, params) => uploadAttachment(await requireUser(req), params.id, req));
router.add('GET', '/attachments/:id', async (req, params) => {
  const attachment = await readAttachment(await requireUser(req), params.id);
  return { id: params.id, name: attachment.name, type: attachment.type, size: attachment.size, data: attachment.data };
});

router.add('POST', '/exports', async (req) => exportNotes(await requireUser(req)));
router.add('POST', '/imports', async (req) => {
  const user = await requireUser(req);
  return importNotes(user, await readJson(req));
});

router.add('POST', '/webhooks/payments', async (req) => handlePlanWebhook(await readJson(req)));
router.add('POST', '/webhooks/mail', async (req) => handleMailWebhook(await readRaw(req), req.headers['x-signature']));

router.add('GET', '/preferences', async (req) => {
  const cookie = /(?:^|;\s*)prefs=([^;]*)/.exec(req.headers.cookie || '');
  return readTheme(cookie ? cookie[1] : '');
});

export async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const found = router.match(req.method, url.pathname);
  try {
    if (!found) throw httpError(404, 'Not found');
    const body = await found.handler(req, found.params);
    sendJson(res, 200, body);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) log.error('request failed', { path: url.pathname, reason: err.message });
    sendJson(res, status, { error: status >= 500 ? 'Something went wrong' : err.message });
  }
}
