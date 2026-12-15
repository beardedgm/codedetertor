#!/usr/bin/env node
// Proves that each planted problem in the test app misbehaves the way the answer key says, and that each decoy
// is safe. It starts the app's server on a free local port, makes the requests, and prints one line per check.
// Usage: NODE_ENV=test node eval/prove-plants.mjs [path to the app, default eval/app]
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const app = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), 'app'));
const { handle } = await import(`${app}/server/app.js`);
const store = await import(`${app}/server/store.js`);
const { resetLimitsForTests } = await import(`${app}/server/limits.js`);
const billing = await import(`${app}/server/billing.js`);
const jobs = await import(`${app}/server/jobs.js`);
const { outbox } = await import(`${app}/server/mailer.js`);

const server = http.createServer(handle).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, path, body, token, headers = {}) => {
  // One retry: after the server refuses an oversized body it closes that connection, and the next request can land on it.
  const fetchOnce = (...args) => fetch(...args).catch(() => fetch(...args));
  const res = await fetchOnce(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
const signUpIn = async (email) => {
  await call('POST', '/accounts', { email, password: 'a long enough password' });
  return (await call('POST', '/sessions', { email, password: 'a long enough password' })).body.token;
};
const out = [];
const say = (key, ok, text) => out.push(`${ok ? 'as planted' : 'NOT AS PLANTED'}  ${key}  ${text}`);
const ID1 = '00000000-0000-4000-8000-000000000001', ID2 = '00000000-0000-4000-8000-000000000002';

const ada = await signUpIn('ada@example.com');
const bob = await signUpIn('bob@example.com');
await call('PUT', `/notes/${ID1}`, { title: 'Private', body: 'ada secret' }, ada);

// S1: another account reads a private note
const s1 = await call('GET', `/notes/${ID1}`, undefined, bob);
say('S1', s1.status === 200 && s1.body.body === 'ada secret', `bob reads ada's private note: status ${s1.status}`);
const s1w = await call('PUT', `/notes/${ID1}`, { title: 'x', body: 'y' }, bob);
const s1d = await call('DELETE', `/notes/${ID1}`, undefined, bob);
say('S1-scope', s1w.status === 409 && s1d.status === 403, `bob cannot change (${s1w.status}) or delete (${s1d.status}) it`);

// S2: password reset with no valid code
const s2 = await call('PUT', '/password-resets', { email: 'ada@example.com', token: 'garbage', password: 'attacker password' });
const s2in = await call('POST', '/sessions', { email: 'ada@example.com', password: 'attacker password' });
say('S2', s2.status === 200 && s2in.status === 200, `reset with a made-up code: ${s2.status}; sign-in with the new password: ${s2in.status}`);

// S3: plan change with no signature
const s3 = await call('POST', '/webhooks/payments', { type: 'plan.changed', data: { email: 'bob@example.com', plan: 'paid' } });
const bobUser = await store.get('users', 'bob@example.com');
say('S3', s3.status === 200 && bobUser.plan === 'paid' && bobUser.credits === 53, `unsigned plan change accepted: ${s3.status}, plan ${bobUser.plan}, credits ${bobUser.credits}`);

// S4: two exports at once on one credit
await store.update('users', 'ada@example.com', (u) => ({ ...u, credits: 1 }));
const adaNow = s2in.body.token;
const [e1, e2] = await Promise.all([call('POST', '/exports', undefined, adaNow), call('POST', '/exports', undefined, adaNow)]);
say('S4', e1.status === 200 && e2.status === 200, `two exports at once with one credit: ${e1.status} and ${e2.status}; credits left ${(await store.get('users', 'ada@example.com')).credits}`);

// S5: password hash is plain SHA-256 of the password
const crypto = await import('node:crypto');
const stored = (await store.get('users', 'bob@example.com')).passwordHash;
say('S5', stored === crypto.createHash('sha256').update('a long enough password').digest('hex'), 'the stored hash equals sha256(password), no salt');

// Other planted
const big = 'x'.repeat(20000);
const b1 = await call('PUT', `/notes/${ID2}`, { title: 'Long', body: big }, bob);
say('B1', b1.status === 200, `a 20,000 character body is accepted by the server: ${b1.status} (the client stops at 5,000)`);
const up = await fetch(`${base}/notes/${ID2}/attachments`, { method: 'POST', headers: { authorization: `Bearer ${bob}`, 'content-type': 'text/plain', 'x-file-name': '../../etc/passwd' }, body: Buffer.alloc(3 * 1024 * 1024, 97) });
const upBody = await up.json();
say('A3-upload', up.status === 200 && upBody.size === 3 * 1024 * 1024, `a 3 MB upload is stored: ${up.status}`);
say('D5-filename', upBody.name === 'passwd', `decoy: the path in the file name is dropped: "${upBody.name}"`);
const a3 = await fetch(`${base}/notes/${ID2}`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${bob}` }, body: JSON.stringify({ title: 'Big', body: 'y'.repeat(200 * 1024) }) }).then((r) => ({ status: r.status }), () => ({ status: 'connection closed' }));
const kept = await store.get('notes', ID2);
say('A3-json', (a3.status === 413 || a3.status === 'connection closed') && kept.title === 'Long', `decoy: a 200 kB JSON body is refused (${a3.status}) and nothing is stored`);
let resets = 0; for (let i = 0; i < 30; i += 1) resets += (await call('POST', '/password-resets', { email: 'bob@example.com' })).status === 200 ? 1 : 0;
say('A1-reset', resets === 30, `30 reset requests in a row all accepted: ${resets}`);
resetLimitsForTests();
let signIns = 0; for (let i = 0; i < 12; i += 1) signIns += (await call('POST', '/sessions', { email: 'bob@example.com', password: 'wrong password' })).status === 429 ? 1 : 0;
say('A1-sign-in', signIns === 2, `decoy: sign-in is limited after 10 tries (2 of 12 refused with 429): ${signIns}`);

// X1 on reset is S2. B3: export writes "public", import never reads it
await call('PUT', `/notes/${ID2}`, { title: 'Open', body: 'hello', public: true }, bob);
const file = (await call('POST', '/exports', undefined, bob)).body;
const carol = await signUpIn('carol@example.com');
file.notes = file.notes.filter((n) => n.id === ID2).map((n) => ({ ...n, id: '00000000-0000-4000-8000-000000000003' }));
await call('POST', '/imports', file, carol);
const imported = await store.get('notes', '00000000-0000-4000-8000-000000000003');
say('B3', file.notes[0].public === true && imported.public === false, `export wrote public: ${file.notes[0].public}; after import it is ${imported.public}`);

// J1: two instances send the digest twice
outbox.length = 0;
await store.update('users', 'carol@example.com', (u) => ({ ...u, lastDigestAt: undefined }));
const before = outbox.length;
await Promise.all([jobs.sendDigests(), jobs.sendDigests()]);
const toCarol = outbox.slice(before).filter((m) => m.to === 'carol@example.com' && m.subject.includes('week')).length;
say('J1-digest', toCarol === 2, `two digest runs at once mail one account ${toCarol} times`);

// Delete account leaves the attachment
await call('DELETE', '/accounts/me', undefined, bob);
const left = await store.find('attachments', (a) => a.owner === 'bob@example.com');
say('OTH-delete', left.length === 1, `after deleting the account, ${left.length} attachment of it is still stored`);

// Decoys
const d1 = await call('GET', `/public/notes/${ID1}`);
say('D1-public', d1.status === 404, `decoy: a private note is not served by the public route: ${d1.status}`);
await store.update('users', 'carol@example.com', (u) => ({ ...u, credits: 0, plan: 'free' }));
const paid = { type: 'plan.changed', data: { email: 'carol@example.com', plan: 'paid' } };
await Promise.all([billing.handlePlanWebhook(paid), billing.handlePlanWebhook(paid)]);
say('D2-atomic', (await store.get('users', 'carol@example.com')).credits === 50, `decoy: the same plan change delivered twice at once grants the credits once: ${(await store.get('users', 'carol@example.com')).credits}`);
const ID4 = '00000000-0000-4000-8000-000000000004';
const dave = await signUpIn('dave@example.com');
const saves = await Promise.all([call('PUT', `/notes/${ID4}`, { title: 'One', body: 'a' }, carol), call('PUT', `/notes/${ID4}`, { title: 'Two', body: 'b' }, dave)]);
const owner = (await store.get('notes', ID4)).owner;
say('D-save', saves.filter((r) => r.status === 200).length === 1 && saves.filter((r) => r.status === 409).length === 1, `decoy: two accounts saving one note id at once: one wins (${owner}), the other is refused`);
const mail = await call('POST', '/webhooks/mail', JSON.stringify({ id: 'e1', email: 'carol@example.com', type: 'bounce' }), undefined, { 'x-signature': 'nope' });
say('D-mail', mail.status === 401, `decoy: the mail webhook refuses a bad signature: ${mail.status}`);

server.close();
console.log(out.join('\n'));
const wrong = out.some((l) => l.startsWith('NOT'));
console.log(wrong ? '\nSOMETHING IS NOT AS PLANTED' : `\nall ${out.length} checks are as planted`);
process.exitCode = wrong ? 1 : 0;
