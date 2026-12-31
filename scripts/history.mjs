#!/usr/bin/env node
// codedetective history: remembers every finding and every fix across audit runs, so a later run can tell
// "came back", "follows a fix" and "going in circles" apart from "new".
//
// The history never chooses what an audit examines. It is read only after the four passes are written
// (record-run) and when a fix is being planned (lookup). Matching is done here, by rule, so two runs
// match the same way every time.
//
// It keeps .audit/history.json, which is local and git-ignored. Fix commits made by the skill carry a
// "Codedetective-Fix:" line, so fixes can be recovered from git when that file is lost.
//
// Usage (from the repository root):
//   node history.mjs second-look --run <run-id> --candidates <file.json>
//   node history.mjs record-run --run <run-id> --findings <file.json> [--advisories <file.json>] [--commit <sha>]
//   node history.mjs add-finding --run <run-id> --findings <file.json>
//   node history.mjs carry --run <run-id>
//   node history.mjs resolve-carried --run <run-id> --results <file.json>
//   node history.mjs trust --run <run-id> [--second-look self]
//   node history.mjs record-fix --run <run-id> --task <TASK-ID> [--id <CHECK-ID>] [--at <file#symbol>] [--commit <sha>]
//                               [--created <file#symbol>]... [--changed <file#symbol>]...
//                               [--renamed <old#sym=new#sym>]...
//   node history.mjs set-status --id <CHECK-ID> --at <file#symbol> --status <open|accepted|settled> [--note <text>]
//   node history.mjs set-advisory --id <CHECK-ID> --at <file#symbol> --status <active|muted> [--note <text>]
//   node history.mjs lookup --at <file#symbol>
//   node history.mjs label --run <run-id> --task <TASK-ID> [--id <CHECK-ID> --at <file#symbol>]
//
// <file.json> is an array of { "id": "QUAL-02", "file": "src/a.js", "symbol": "helper", "task": "P2-07" }, one per
// finding (or advisory note) this run verified on its own. Output is JSON on stdout. It reads git and writes only
// .audit/history.json. A finding the challenge reported also carries "challenge": "only" when the first look had
// missed it, or "also" when the first look had found it too. A finding shown by a tool or a local run, which the
// challenge does not repeat, carries "challenge": "out". One that only the repeat search of a trouble spot found
// carries "challenge": "deep".
//
// second-look is run before record-run, on the P2 findings that only one look of this audit reported. For each it
// says whether an earlier audit saw the same thing, as a finding or as an advisory note. One that was seen before
// goes into the findings; one that was not is held as an advisory note ("held": true in the advisories file) until
// another look reports it. It writes nothing.
//
// A finding's identity has to be the same every time it is written down, so two rules are enforced:
//   - "symbol" is a name that is really in the file (a function, route, test title or key), never a label made
//     up for the report. record-run and add-finding refuse a finding whose symbol is not in its file.
//   - "task" ties the finding to its task in this run. record-fix then finds the finding by run and task, so a
//     fix reaches its finding even when it is described with a different name, file or checklist ID.
// --lenient turns the refusals back into warnings. It exists for a finding about a file that is gone, and for tests.
//
// Nothing is dropped. A finding an earlier run reported, that has no recorded fix and that this run's own look
// did not find, is carried: record-run lists it, and the run re-checks it by name and records the result with
// resolve-carried ({ "id", "file", "symbol", "result": "still-there" | "fixed" | "wrong" | "closed", "note",
// "task", "commit", "now": { "file", "symbol" } }). From that the script works out the repeat rate: of the
// known problems still in the code, the share this run found by itself.
//
// trust prints how far a run's result can be trusted, as numbers and as sentences to copy into the report: what
// the first look and the challenge each found and how much they overlapped, the repeat rate, an estimate of what
// is probably still unfound, and the P2 backlog against earlier audits. It writes nothing.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const FILE = path.join(root, '.audit', 'history.json');
const LABEL = 'Codedetective-Fix:';

function fail(message) {
  process.stderr.write(`history: ${message}\n`);
  process.exit(2);
}
function git(args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

// ---- arguments ----
const [command, ...rest] = process.argv.slice(2);
const opts = {};
for (let i = 0; i < rest.length; i += 2) {
  const key = rest[i];
  if (key === '--lenient') { opts.lenient = ['yes']; i -= 1; continue; }
  if (!key || !key.startsWith('--') || rest[i + 1] === undefined) fail(`bad argument near "${key}"`);
  (opts[key.slice(2)] ||= []).push(rest[i + 1]);
}
const one = (name, required = true) => {
  if (!opts[name]) { if (required) fail(`--${name} is required for ${command}`); return undefined; }
  return opts[name][opts[name].length - 1];
};
const many = (name) => opts[name] || [];

// ---- locations ----
const norm = (file) => String(file || '').replace(/\\/g, '/').replace(/^\.\//, '');
function parseLoc(text) {
  const at = String(text).indexOf('#');
  const file = norm(at === -1 ? text : text.slice(0, at));
  const symbol = at === -1 ? undefined : text.slice(at + 1) || undefined;
  if (!file) fail(`"${text}" is not a file or file#symbol`);
  return symbol ? { file, symbol } : { file };
}
const showLoc = (loc) => (loc.symbol ? `${loc.file}#${loc.symbol}` : loc.file);
const sameLoc = (a, b) => a.file === b.file && (a.symbol || '') === (b.symbol || '');
// Does a place a fix worked on cover this finding's place?
function covers(place, loc, created) {
  if (place.file !== loc.file) return false;
  if (!place.symbol) return created || !loc.symbol;
  return place.symbol === loc.symbol;
}

// ---- identity: what a finding has to look like so that it is written the same way every time ----
const CANON_ID = /^[A-Z][A-Z0-9]*-[A-Za-z0-9][A-Za-z0-9._-]*$/;
const PRIORITIES = ['P0', 'P1', 'P2'];
const CHALLENGE_MARKS = ['only', 'also', 'out', 'deep'];
// What a finding carries for one run besides its place: which look found it, and its priority when stated.
const marks = (raw) => ({
  ...(CHALLENGE_MARKS.includes(raw.challenge) ? { challenge: raw.challenge } : {}),
  ...(PRIORITIES.includes(raw.priority) ? { priority: raw.priority } : {}),
});
// Why this place cannot be used as an anchor, or null when it can.
function anchorProblem(loc) {
  const abs = path.join(root, loc.file);
  let stat = null;
  try { stat = fs.statSync(abs); } catch { /* not there */ }
  if (!stat || !stat.isFile()) return 'the file is not in the working tree';
  if (!loc.symbol || loc.symbol === '(file)') return null;
  let text;
  try { text = fs.readFileSync(abs, 'utf8'); } catch { return 'the file could not be read'; }
  if (text.includes(loc.symbol)) return null;
  const parts = loc.symbol.split(/::|[.#>]/).map((part) => part.trim()).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => text.includes(part))) return null;
  // An endpoint is named by its method and path, "POST /password-resets"; the code writes the two apart.
  const route = /^([A-Z]+) (\/\S*)$/.exec(loc.symbol);
  if (route && text.includes(route[2]) && text.toLowerCase().includes(route[1].toLowerCase())) return null;
  return `"${loc.symbol}" is not in the file; use the function, route, test or key name as the code writes it`;
}
function strictProblems(findings) {
  const problems = [];
  const seenKeys = new Set();
  findings.forEach((raw, i) => {
    if (!raw || !raw.id || !raw.file) { problems.push(`item ${i + 1}: needs an "id" and a "file"`); return; }
    const loc = parseLoc(raw.symbol ? `${raw.file}#${raw.symbol}` : raw.file);
    const name = `${raw.id} ${showLoc(loc)}`;
    if (!CANON_ID.test(raw.id)) problems.push(`${name}: "${raw.id}" is not one checklist ID; record one finding per checklist item, each with the same "task"`);
    const key = `${raw.id}\u0000${showLoc(loc)}`;
    if (seenKeys.has(key)) problems.push(`${name}: listed twice`);
    seenKeys.add(key);
    const anchor = anchorProblem(loc);
    if (anchor) problems.push(`${name}: ${anchor}`);
    if (raw.challenge !== undefined && !CHALLENGE_MARKS.includes(raw.challenge)) problems.push(`${name}: "challenge" must be "only" (the first look missed it), "also" (both looks found it), "deep" (only a trouble spot search found it) or "out" (analyzer output, the project's own test runs or a quality item, which the challenge is not asked for); leave it out when the challenge could have reported the finding and did not`);
    if (raw.priority !== undefined && !PRIORITIES.includes(raw.priority)) problems.push(`${name}: "priority" must be P0, P1 or P2`);
  });
  return problems;
}
function refuseUnlessClean(findings, what) {
  if (opts.lenient) return;
  const problems = strictProblems(findings);
  if (!problems.length) return;
  const shown = problems.slice(0, 25).map((line) => `  - ${line}`).join('\n');
  fail(`${problems.length} problem(s) in the ${what}; nothing was recorded. Fix the list and run again.\n${shown}${problems.length > 25 ? `\n  ... and ${problems.length - 25} more` : ''}`);
}
function readArray(file, what) {
  let value;
  try { value = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { fail(`could not read the ${what} file: ${e.message}`); }
  if (!Array.isArray(value)) fail(`the ${what} file must be a JSON array`);
  return value;
}
// Tie a finding to its task in this run, so a fix can find it by run and task.
function linkTask(entry, run, raw, row) {
  if (!run || raw.task === undefined || raw.task === null || raw.task === '') return false;
  const task = String(raw.task);
  entry.tasks ||= [];
  if (!entry.tasks.some((t) => t.run === run && t.task === task)) entry.tasks.push({ run, task, ...(raw.source ? { source: String(raw.source) } : {}) });
  if (row) row.task = task;
  return true;
}
const linkedTo = (data, run, task) => (run ? data.entries.filter((e) => (e.tasks || []).some((t) => t.run === run && t.task === task)) : []);

// ---- the file ----
function load() {
  let data = { version: 1, runs: [], entries: [], fixes: [], advisories: [] };
  if (fs.existsSync(FILE)) {
    try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { fail(`${FILE} is not valid JSON; move it aside and run again`); }
    if (data.version !== 1) fail(`${FILE} has version ${data.version}; this script reads version 1`);
    if (!Array.isArray(data.advisories)) data.advisories = [];
  }
  recoverFromGit(data);
  return data;
}
function save(data) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, `${JSON.stringify(data, null, 2)}\n`);
}
const places = (entry) => [{ file: entry.file, symbol: entry.symbol }, ...(entry.aliases || [])];
const findItem = (list, id, loc) => list.find((e) => e.id === id && places(e).some((p) => sameLoc(p, loc)));
function findEntry(data, id, loc) {
  return findItem(data.entries, id, loc);
}
function addEntry(data, id, loc) {
  const entry = { id, file: loc.file, ...(loc.symbol ? { symbol: loc.symbol } : {}), aliases: [], status: 'open', comebacks: 0, runs: [] };
  data.entries.push(entry);
  return entry;
}
function findAdvisory(data, id, loc) {
  return findItem(data.advisories, id, loc);
}
function addAdvisory(data, id, loc) {
  const adv = { id, file: loc.file, ...(loc.symbol ? { symbol: loc.symbol } : {}), aliases: [], status: 'active', runs: [] };
  data.advisories.push(adv);
  return adv;
}
function moveEntry(entry, to) {
  const from = { file: entry.file, ...(entry.symbol ? { symbol: entry.symbol } : {}) };
  if (sameLoc(from, to)) return;
  if (!entry.aliases.some((a) => sameLoc(a, from))) entry.aliases.push(from);
  entry.file = to.file;
  if (to.symbol) entry.symbol = to.symbol; else delete entry.symbol;
}

// Fix commits carry "Codedetective-Fix: [<run-id>/]<TASK> <CHECK-ID> <file#symbol>". Add any the file does not know.
function recoverFromGit(data) {
  const log = git(['log', '--format=%H%x00%B%x01']);
  if (!log) return;
  for (const chunk of log.split('\x01').reverse()) {
    const [hash, body] = chunk.trim().split('\x00');
    if (!body) continue;
    for (const line of body.split('\n')) {
      if (!line.startsWith(LABEL)) continue;
      const m = line.slice(LABEL.length).trim().match(/^(\S+)\s+(\S+)\s+(.+)$/);
      if (!m) continue;
      const [, rawTask, id, rawWhere] = m;
      const slash = rawTask.indexOf('/');
      const run = slash === -1 ? undefined : rawTask.slice(0, slash) || undefined;
      const task = slash === -1 ? rawTask : rawTask.slice(slash + 1);
      const where = rawWhere.trim();
      if (!task || !id || !where) continue;
      const shortHash = hash.slice(0, 12);
      const loc = parseLoc(where);
      const already = data.fixes.some((f) =>
        // A fix recorded by record-fix is complete, even when it has since been given another place. A recovered
        // one covers only its own line: a task that fixed two findings has a line for each.
        (run && f.run === run && f.task === task && f.id === id && (!f.recovered || sameLoc(f.at, loc)))
        || (f.commit === shortHash && f.task === task && f.id === id && sameLoc(f.at, loc))
      );
      if (already) continue;
      const known = findEntry(data, id, loc);
      const entry = known || addEntry(data, id, loc);
      if (entry.status === 'open') entry.status = 'fixed';
      // Tie it to its task, so recording the fix again reaches every finding of the task.
      if (known || !linkedTo(data, run, task).some((e) => e.runs.length)) linkTask(entry, run, { task });
      data.fixes.push({ ...(run ? { run } : {}), task, id, at: loc, commit: shortHash, created: [], changed: [loc], renamed: [], recovered: true });
    }
  }
}

// Files git saw renamed since a commit: old path -> newest path.
function renamesSince(commit) {
  if (!commit) return new Map();
  // -z: without it git quotes a name that has an accent, and the name no longer matches.
  const out = git(['log', '--diff-filter=R', '-M', '--name-status', '-z', '--format=', '--reverse', `${commit}..HEAD`]);
  const map = new Map();
  if (!out) return map;
  const parts = out.split('\0').map((part) => part.replace(/^\n+/, '')).filter(Boolean);
  for (let i = 0; i + 2 < parts.length; i += 3) {
    const [from, to] = [norm(parts[i + 1]), norm(parts[i + 2])];
    for (const [k, v] of map) if (v === from) map.set(k, to);
    if (!map.has(from)) map.set(from, to);
  }
  return map;
}
function commitsSince(commit, file) {
  if (!commit) return [];
  const out = git(['log', '--format=%h %s', '-5', `${commit}..HEAD`, '--', file]);
  return out ? out.split('\n').filter(Boolean) : [];
}

// ---- commands ----
// What one verified finding is, against everything recorded before it: new, still open, came back, a circle.
function classify(data, raw, previous) {
  const loc = parseLoc(raw.symbol ? `${raw.file}#${raw.symbol}` : raw.file);
  let entry = findEntry(data, raw.id, loc);
  const row = { id: raw.id, at: showLoc(loc) };
  if (!entry) {
    entry = addEntry(data, raw.id, loc);
    const cause = [...data.fixes].reverse().find((f) => f.created.some((p) => covers(p, loc, true)) || f.changed.some((p) => covers(p, loc, false)));
    if (cause) {
      entry.followsFix = cause.task;
      if (cause.run) entry.followsFixRun = cause.run; else delete entry.followsFixRun;
      row.label = 'follows-fix';
      row.fix = { ...(cause.run ? { run: cause.run } : {}), task: cause.task, id: cause.id, commit: cause.commit };
    } else {
      row.label = previous ? 'new' : 'first-run';
    }
  } else if (entry.status === 'fixed') {
    const fix = [...data.fixes].reverse().find((f) => f.id === entry.id && places(entry).some((p) => sameLoc(p, f.at)));
    entry.comebacks += 1;
    entry.status = 'open';
    row.fixedBy = fix ? { ...(fix.run ? { run: fix.run } : {}), task: fix.task, commit: fix.commit } : undefined;
    row.changedSince = fix ? commitsSince(fix.commit, entry.file) : [];
    // A circle: the second comeback, or a fix for a finding that itself followed this one's fix.
    const chain = fix && data.fixes.find((f) => {
      const other = data.entries.find((e) => e.id === f.id && places(e).some((p) => sameLoc(p, f.at)));
      return other && other !== entry && other.followsFix === fix.task
        && (other.followsFixRun || null) === (fix.run || null)
        && [...f.created, ...f.changed].some((p) => places(entry).some((q) => covers(p, q, false) || sameLoc(p, q)));
    });
    if (entry.comebacks >= 2 || chain) {
      row.label = 'circle';
      row.why = chain ? `fixing ${chain.id} (${chain.task}) brought it back, and ${chain.id} followed this finding's own fix` : `came back ${entry.comebacks} times`;
      if (chain) row.chain = [
        { ...(fix.run ? { run: fix.run } : {}), task: fix.task, id: entry.id },
        { ...(chain.run ? { run: chain.run } : {}), task: chain.task, id: chain.id },
      ];
    } else {
      row.label = 'came-back';
    }
  } else if (entry.status === 'settled' || entry.status === 'accepted') {
    row.label = entry.status;
    row.note = entry.note;
  } else if (entry.status === 'refuted' || entry.status === 'closed') {
    // An earlier run re-checked this and judged it wrong, or closed it. Found again, so it is open, and says why it was set aside.
    row.label = entry.status === 'refuted' ? 'refuted-before' : 'closed-before';
    row.note = entry.resolution && entry.resolution.note;
    row.judgedIn = entry.resolution && entry.resolution.run;
    entry.status = 'open';
  } else {
    row.label = entry.runs.some((r) => r.found) ? 'still-open' : 'new';
  }
  if (entry.aliases.length && !sameLoc(loc, { file: entry.file, symbol: entry.symbol })) moveEntry(entry, loc);
  row.comebacks = entry.comebacks;
  return { entry, row };
}

// A P2 that only one look of this audit reported: has an earlier audit seen it too?
function secondLook() {
  const run = one('run');
  const data = load();
  if (data.runs.some((r) => r.run === run)) fail(`run "${run}" is already recorded; second-look is run before record-run`);
  const candidates = readArray(one('candidates'), 'candidates');
  refuseUnlessClean(candidates, 'candidates');
  const previous = data.runs[data.runs.length - 1];
  // Follow files git saw renamed, in memory only: this command writes nothing.
  const renames = renamesSince(previous && previous.commit);
  for (const item of [...data.entries, ...data.advisories]) {
    const to = renames.get(item.file);
    if (to) moveEntry(item, { file: to, symbol: item.symbol });
  }
  const report = candidates.map((raw) => {
    if (!raw || !raw.id || !raw.file) fail('every candidate needs an "id" and a "file"');
    const loc = parseLoc(raw.symbol ? `${raw.file}#${raw.symbol}` : raw.file);
    const entry = findEntry(data, raw.id, loc);
    const adv = findAdvisory(data, raw.id, loc);
    const found = entry ? (entry.runs || []).filter((r) => r.found) : [];
    const row = { id: raw.id, at: showLoc(loc), seenBefore: false };
    if (found.length && entry.status !== 'refuted') {
      row.seenBefore = true;
      row.where = `a finding of run ${found[found.length - 1].run} (${entry.status})`;
    } else if (adv && adv.runs.length && adv.status !== 'muted') {
      row.seenBefore = true;
      row.where = `an advisory note of run ${adv.runs[adv.runs.length - 1]}`;
    }
    if (found.length && entry.status === 'refuted') row.refutedBefore = true;
    if (adv && adv.status === 'muted') row.muted = true;
    return row;
  });
  const queue = report.filter((r) => r.seenBefore).length;
  process.stdout.write(`${JSON.stringify({ run, comparedWith: previous ? previous.run : null, queue, hold: report.length - queue, candidates: report }, null, 2)}\n`);
}

function recordRun() {
  const run = one('run');
  const data = load();
  if (data.runs.some((r) => r.run === run)) fail(`run "${run}" is already recorded; each run is recorded once, after Pass 4`);
  const findings = readArray(one('findings'), 'findings');
  refuseUnlessClean(findings, 'findings');
  const advFile = one('advisories', false);
  let advisoriesInput = null;
  if (advFile) {
    try { advisoriesInput = JSON.parse(fs.readFileSync(advFile, 'utf8')); } catch (e) { fail(`could not read the advisories file: ${e.message}`); }
    if (!Array.isArray(advisoriesInput)) fail('the advisories file must be a JSON array');
  }
  const commit = one('commit', false) || (git(['rev-parse', '--short=12', 'HEAD']) || '').trim() || undefined;
  const previous = data.runs[data.runs.length - 1];
  const renames = renamesSince(previous && previous.commit);
  // Follow files git saw renamed, so a moved file still matches.
  for (const item of [...data.entries, ...data.advisories]) {
    const to = renames.get(item.file);
    if (to) moveEntry(item, { file: to, symbol: item.symbol });
  }

  const seen = new Set();
  const report = [];
  const nonCanonicalIds = new Set();
  for (const raw of findings) {
    if (!raw || !raw.id || !raw.file) fail('every finding needs an "id" and a "file"');
    if (/[\/,\s]/.test(raw.id)) nonCanonicalIds.add(raw.id);
    const { entry, row } = classify(data, raw, previous);
    linkTask(entry, run, raw, row);
    entry.runs.push({ run, found: true, ...marks(raw) });
    seen.add(entry);
    report.push(row);
  }

  // Entries from earlier runs that this run did not find.
  for (const entry of data.entries) {
    if (seen.has(entry)) continue;
    entry.runs.push({ run, found: false });
    if (!entry.runs.some((r) => r.found) && entry.status !== 'open') continue;
    const at = showLoc({ file: entry.file, symbol: entry.symbol });
    if (entry.status === 'fixed') report.push({ id: entry.id, at, label: 'fixed' });
    else if (entry.status === 'open') {
      const present = fs.existsSync(path.join(root, entry.file));
      report.push({ id: entry.id, at, label: present ? 'gone' : 'not-compared', why: present ? 'not found this run, with no recorded fix' : 'the file is no longer there and git shows no rename' });
      entry.status = present ? 'gone' : 'not-compared';
    }
  }
  for (const entry of data.entries) if (seen.has(entry) && (entry.status === 'gone' || entry.status === 'not-compared')) entry.status = 'open';

  let advisoryReport;
  let advisoryCounts;
  if (advisoriesInput) {
    const seenAdv = new Set();
    advisoryReport = [];
    for (const raw of advisoriesInput) {
      if (!raw || !raw.id || !raw.file) fail('every advisory needs an "id" and a "file"');
      if (/[\/,\s]/.test(raw.id)) nonCanonicalIds.add(raw.id);
      const loc = parseLoc(raw.symbol ? `${raw.file}#${raw.symbol}` : raw.file);
      const adv = findAdvisory(data, raw.id, loc) || addAdvisory(data, raw.id, loc);
      if (seenAdv.has(adv)) continue;
      seenAdv.add(adv);
      if (adv.aliases.length && !sameLoc(loc, { file: adv.file, symbol: adv.symbol })) moveEntry(adv, loc);
      if (!adv.runs.includes(run)) adv.runs.push(run);
      // A confirmed P2 that only one look reported is held here until a second look reports it.
      if (raw.held) { adv.held ||= {}; adv.held[run] = raw.challenge === 'only' ? 'challenge' : raw.challenge === 'also' ? 'both' : raw.challenge === 'deep' ? 'deep' : 'first'; }
      advisoryReport.push({
        id: adv.id,
        at: showLoc({ file: adv.file, symbol: adv.symbol }),
        seenCount: adv.runs.length,
        firstSeen: adv.runs[0],
        lastSeen: adv.runs[adv.runs.length - 1],
        status: adv.status || 'active',
        ...(adv.held && adv.held[run] ? { held: adv.held[run] } : {}),
        ...(adv.note ? { note: adv.note } : {}),
      });
    }
    advisoryReport.sort((a, b) => {
      if ((a.status === 'muted') !== (b.status === 'muted')) return a.status === 'muted' ? 1 : -1;
      if (b.seenCount !== a.seenCount) return b.seenCount - a.seenCount;
      return a.id.localeCompare(b.id) || a.at.localeCompare(b.at);
    });
    advisoryCounts = {
      total: advisoryReport.length,
      recurring: advisoryReport.filter((a) => a.status !== 'muted' && a.seenCount >= 2).length,
      firstTime: advisoryReport.filter((a) => a.status !== 'muted' && a.seenCount === 1).length,
      muted: advisoryReport.filter((a) => a.status === 'muted').length,
      held: advisoryReport.filter((a) => a.held).length,
    };
  }

  const count = (label) => report.filter((r) => r.label === label).length;
  const labels = ['circle', 'came-back', 'follows-fix', 'still-open', 'new', 'first-run', 'settled', 'accepted', 'refuted-before', 'closed-before', 'fixed', 'gone', 'not-compared'];
  const carried = carriedEntries(data);
  data.runs.push({ run, commit, findings: findings.length, refound: count('still-open'), carry: { listed: carried.length, stillThere: 0, fixed: 0, wrong: 0, closed: 0 } });
  save(data);
  const warnings = nonCanonicalIds.size
    ? [`non-canonical checklist ID(s): ${[...nonCanonicalIds].join(', ')}: record one canonical ID per finding so cross-run matching works reliably`]
    : [];
  const untasked = report.filter((r) => r.label && !r.task && !['fixed', 'gone', 'not-compared'].includes(r.label)).length;
  if (untasked) warnings.push(`${untasked} finding(s) have no "task": a fix can reach those only by matching their location`);
  process.stdout.write(`${JSON.stringify({ run, commit, comparedWith: previous ? previous.run : null, counts: Object.fromEntries(labels.map((l) => [l, count(l)])), findings: report, carry: { count: carried.length, findings: carried.map(describeCarried) }, ...(advisoryReport ? { advisoryCounts, advisories: advisoryReport } : {}), ...(warnings.length ? { warnings } : {}) }, null, 2)}\n`);
}

// ---- carrying findings forward: nothing an earlier run reported is dropped without a result ----
const CARRY_RESULTS = ['still-there', 'fixed', 'wrong', 'closed'];
const carriedEntries = (data) => data.entries.filter((e) => e.status === 'gone' || e.status === 'not-compared');
function describeCarried(entry) {
  const found = (entry.runs || []).filter((r) => r.found);
  return {
    id: entry.id,
    at: showLoc({ file: entry.file, symbol: entry.symbol }),
    lastFound: found.length ? found[found.length - 1].run : undefined,
    ...(entry.tasks && entry.tasks.length ? { tasks: entry.tasks.map((t) => `${t.run}/${t.task}`) } : {}),
    ...(entry.status === 'not-compared' ? { fileMissing: true } : {}),
  };
}
// Of the known problems still in the code, the share this run found by itself.
function carrySummary(data, record) {
  const carry = record.carry || { listed: 0, stillThere: 0, fixed: 0, wrong: 0, closed: 0 };
  const unresolved = carriedEntries(data);
  const refound = record.refound || 0;
  const known = refound + carry.stillThere;
  return {
    run: record.run,
    carried: { ...carry, unresolved: unresolved.length },
    complete: unresolved.length === 0,
    repeat: { foundAgainByThisRun: refound, missedButStillThere: carry.stillThere, rate: known ? Math.round((refound / known) * 100) / 100 : null },
    ...(unresolved.length ? { unresolved: unresolved.map(describeCarried) } : {}),
  };
}
function runRecord(data, run) {
  const record = data.runs.find((r) => r.run === run);
  if (!record) fail(`run "${run}" is not recorded yet; record it first with record-run, after the challenge`);
  record.carry ||= { listed: 0, stillThere: 0, fixed: 0, wrong: 0, closed: 0 };
  return record;
}
function carry() {
  const data = load();
  process.stdout.write(`${JSON.stringify(carrySummary(data, runRecord(data, one('run'))), null, 2)}\n`);
}
function resolveCarried() {
  const run = one('run');
  const data = load();
  const record = runRecord(data, run);
  const results = readArray(one('results'), 'results');
  // Check everything first, so a bad list records nothing.
  const problems = [];
  const todo = [];
  results.forEach((raw, i) => {
    if (!raw || !raw.id || !raw.file) { problems.push(`item ${i + 1}: needs an "id" and a "file"`); return; }
    const loc = parseLoc(raw.symbol ? `${raw.file}#${raw.symbol}` : raw.file);
    const name = `${raw.id} ${showLoc(loc)}`;
    const entry = findEntry(data, raw.id, loc);
    if (!entry) { problems.push(`${name}: no such finding is recorded`); return; }
    if (entry.resolution && entry.resolution.run === run && entry.status !== 'gone' && entry.status !== 'not-compared') { todo.push({ entry, raw, loc, done: true }); return; }
    if (entry.status !== 'gone' && entry.status !== 'not-compared') { problems.push(`${name}: is not a carried finding (its status is ${entry.status})`); return; }
    if (!CARRY_RESULTS.includes(raw.result)) { problems.push(`${name}: "result" must be one of ${CARRY_RESULTS.join(', ')}`); return; }
    if ((raw.result === 'wrong' || raw.result === 'closed' || raw.result === 'fixed') && !raw.note) problems.push(`${name}: a "${raw.result}" result needs a "note" saying what shows it`);
    if (raw.result === 'still-there') {
      if (!raw.task) problems.push(`${name}: a finding that is still there needs the "task" it becomes in this run`);
      const now = raw.now && raw.now.file ? parseLoc(raw.now.symbol ? `${raw.now.file}#${raw.now.symbol}` : raw.now.file) : loc;
      const anchor = opts.lenient ? null : anchorProblem(now);
      if (anchor) problems.push(`${name}: ${anchor}${raw.now ? '' : '; if it moved, give its place now in "now"'}`);
      todo.push({ entry, raw, loc, now });
    } else {
      todo.push({ entry, raw, loc });
    }
  });
  if (problems.length) fail(`${problems.length} problem(s) in the results; nothing was recorded. Fix the list and run again.\n${problems.slice(0, 25).map((line) => `  - ${line}`).join('\n')}`);
  const report = [];
  for (const { entry, raw, loc, now, done } of todo) {
    const row = { id: raw.id, at: showLoc(loc) };
    if (done) { row.result = 'already-resolved'; report.push(row); continue; }
    entry.resolution = { run, result: raw.result, ...(raw.note ? { note: String(raw.note) } : {}), ...(raw.commit ? { commit: String(raw.commit) } : {}) };
    if (raw.result === 'still-there') {
      if (now && !sameLoc(now, { file: entry.file, symbol: entry.symbol })) moveEntry(entry, now);
      entry.status = 'open';
      const seenInRun = entry.runs.find((r) => r.run === run);
      if (seenInRun) { seenInRun.found = true; seenInRun.carried = true; } else entry.runs.push({ run, found: true, carried: true });
      linkTask(entry, run, { task: raw.task, source: 'carried' }, row);
      row.at = showLoc({ file: entry.file, symbol: entry.symbol });
      record.carry.stillThere += 1;
    } else if (raw.result === 'fixed') {
      entry.status = 'fixed';
      record.carry.fixed += 1;
    } else if (raw.result === 'wrong') {
      entry.status = 'refuted';
      record.carry.wrong += 1;
    } else {
      entry.status = 'closed';
      record.carry.closed += 1;
    }
    row.result = raw.result;
    report.push(row);
  }
  save(data);
  process.stdout.write(`${JSON.stringify({ ...carrySummary(data, record), results: report }, null, 2)}\n`);
}

// ---- how far to trust a run: the two looks, the repeat rate, what is probably unfound, and the P2 backlog ----
const plural = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const priorityOfTask = (task) => (/^(P[0-2])-/.exec(String(task || '')) || [])[1] || null;
// A run's findings: every entry found in it, with the priority stated for it or read from its task ID.
function findingsOf(data, run) {
  const out = [];
  for (const entry of data.entries) {
    const row = (entry.runs || []).find((r) => r.run === run && r.found);
    if (!row) continue;
    const fromTasks = (entry.tasks || []).filter((t) => t.run === run).map((t) => priorityOfTask(t.task)).filter(Boolean).sort();
    out.push({ entry, row, priority: row.priority || fromTasks[0] || null });
  }
  return out;
}
// What each look found among findings both could have found.
function looks(list) {
  const first = list.filter((x) => x.row.challenge !== 'only').length;
  const both = list.filter((x) => x.row.challenge === 'also').length;
  const second = list.filter((x) => x.row.challenge).length;
  return { first, second, both, missedByFirst: second - both };
}
// Two-sample capture-recapture, in Chapman's form: total = (n1 + 1)(n2 + 1) / (m + 1) - 1.
function estimateUnfound({ first, second, both }) {
  const found = first + second - both;
  if (!first || !second) return { basis: 'none', found, why: !first && !second ? 'neither look found a problem' : !second ? 'the second look confirmed no problem' : 'the first look found no problem of this kind' };
  if (!both) return { basis: 'none', found, why: 'the two looks found no problem in common' };
  const total = ((first + 1) * (second + 1)) / (both + 1) - 1;
  const sd = Math.sqrt(((first + 1) * (second + 1) * (first - both) * (second - both)) / ((both + 1) ** 2 * (both + 2)));
  const beyond = (value) => Math.max(0, Math.round(value - found));
  return {
    basis: both >= 7 ? 'fair' : 'weak',
    found,
    total: Math.round(total * 10) / 10,
    unfound: beyond(total),
    low: beyond(total - 1.96 * sd),
    high: beyond(total + 1.96 * sd),
    foundShare: Math.round((found / total) * 100) / 100,
  };
}
function trust() {
  const run = one('run');
  const data = load();
  const record = runRecord(data, run);
  const selfLook = one('second-look', false) === 'self';
  const all = findingsOf(data, run);
  // This run's own look: not carried in by name, and not added after the run was recorded.
  const own = all.filter((x) => !x.row.carried && !x.row.added);
  // Pass 4 quality items rest on tool output and are not part of the challenge, so they stay out of the comparison.
  const comparable = own.filter((x) => x.row.challenge !== 'out' && x.row.challenge !== 'deep' && (x.row.challenge || !x.entry.id.startsWith('QUAL-')));
  const both = looks(comparable);
  // Confirmed P2s that only one look reported are held as advisory notes. They are still things a look found.
  const held = data.advisories.filter((a) => a.held && a.held[run] && !a.id.startsWith('QUAL-'));
  const heldByChallenge = held.filter((a) => a.held[run] === 'challenge').length;
  // After a self-challenge a note both looks reported is still held, because the two looks were one reviewer.
  const heldByBoth = held.filter((a) => a.held[run] === 'both').length;
  // The repeat search of the trouble spots was told what was already known, so it is neither of the two looks.
  const deepFound = own.filter((x) => x.row.challenge === 'deep');
  const heldByDeep = held.filter((a) => a.held[run] === 'deep').length;
  const deep = { found: deepFound.length + heldByDeep, p0p1: deepFound.filter((x) => x.priority === 'P0' || x.priority === 'P1').length };
  both.first += held.length - heldByChallenge - heldByDeep;
  both.second += heldByChallenge + heldByBoth;
  both.both += heldByBoth;
  both.missedByFirst += heldByChallenge;
  both.held = held.length;
  const serious = looks(comparable.filter((x) => x.priority === 'P0' || x.priority === 'P1'));
  // One reviewer looking twice finds the same things twice, so the overlap of a self-challenge estimates nothing.
  const unfound = selfLook ? { basis: 'none', found: both.first + both.second - both.both, why: 'the second look was made by the same agent' } : estimateUnfound(both);
  if (deep.found && unfound.basis !== 'none') for (const key of ['unfound', 'low', 'high']) unfound[key] = Math.max(0, unfound[key] - deep.found);
  const summary = carrySummary(data, record);
  const repeat = summary.repeat;
  const known = repeat.foundAgainByThisRun + repeat.missedButStillThere;
  const count = (list, priority) => list.filter((x) => x.priority === priority).length;
  const byPriority = { P0: count(all, 'P0'), P1: count(all, 'P1'), P2: count(all, 'P2'), notRecorded: count(all, null) };
  const earlier = data.runs.slice(0, data.runs.indexOf(record)).slice(-5).map((r) => {
    const then = findingsOf(data, r.run);
    const known = then.some((x) => x.priority) || !then.length;
    return { run: r.run, p2: known ? count(then, 'P2') : null, p0p1: known ? count(then, 'P0') + count(then, 'P1') : null };
  });

  const lines = [];
  lines.push(`Two looks: the first look found ${plural(both.first, 'problem', 'problems')} of the kind both looks search for. The second look, the challenge, found ${both.second}: ${both.both} that the first look also found, and ${both.missedByFirst} that it had missed.${
    serious.first + serious.second === 0 ? ' Neither look found a P0 or P1.' : ` Of the P0 and P1 problems, the first look found ${serious.first} and the second look found ${serious.second} (${serious.both} the same).`}${
    deep.found ? ` Searching the trouble spots again found ${plural(deep.found, 'more problem', 'more problems')}, ${deep.p0p1 || 'none'} of them P0 or P1.` : ''}${
    held.length ? ` ${held.length} of all these ${held.length === 1 ? 'is' : 'are'} held as advisory notes until a second, separate look reports ${held.length === 1 ? 'it' : 'them'}.` : ''}${
    selfLook ? ' Both looks were made by the same agent.' : ''}`);
  if (!summary.complete) lines.push(`Found again: not final. ${plural(summary.carried.unresolved, 'carried finding still has', 'carried findings still have')} no result.`);
  else if (!known) lines.push('Found again: nothing to measure against. No problem reported by an earlier run was still open in the code.');
  else lines.push(`Found again: this run found ${repeat.foundAgainByThisRun} of ${plural(known, 'known open problem', 'known open problems')} by itself (repeat rate ${Math.round(repeat.rate * 100)}%).${repeat.missedButStillThere ? ` The other ${repeat.missedButStillThere} ${repeat.missedButStillThere === 1 ? 'was' : 'were'} still in the code and ${repeat.missedButStillThere === 1 ? 'was' : 'were'} only found by re-checking by name.` : ''}`);
  if (selfLook) {
    lines.push('Still unfound: no estimate, because the second look was made by the same agent. What one reviewer finds twice says nothing about what it missed both times. An estimate needs a second look by a separate reviewer.');
  } else if (unfound.basis === 'none') {
    lines.push(`Still unfound: no estimate, because ${unfound.why}. An estimate needs problems that both looks found.${unfound.why.includes('in common') ? ' With nothing in common between them, the number still unfound is probably large.' : ''}`);
  } else {
    lines.push(`Still unfound: about ${unfound.unfound} more of that kind (likely between ${unfound.low} and ${unfound.high}). The two looks together found ${unfound.found}, roughly ${Math.round(unfound.foundShare * 100)}% of what is estimated to be there. This is an estimate from how much the two looks overlapped, and it tends to run low.${
      deep.found ? ` What searching the trouble spots again found (${deep.found}) is already taken off.` : ''}${
      unfound.basis === 'weak' ? ` Only ${both.both} ${both.both === 1 ? 'was' : 'were'} found by both looks, so treat it as a rough guide.` : ''}`);
  }
  const last = earlier[earlier.length - 1];
  const compare = (now, key) => !last ? ' There is no earlier audit to compare with.'
    : last[key] === null ? ` The audit before (${last.run}) did not record priorities, so there is nothing to compare with yet.`
      : ` That is ${now === last[key] ? 'the same as' : now < last[key] ? `down from ${last[key]} in` : `up from ${last[key]} in`} the audit before (${last.run}).`;
  const older = earlier.filter((r) => r.p2 !== null);
  lines.push(`P2 backlog: ${plural(byPriority.P2, 'P2 finding', 'P2 findings')} recorded in this audit${held.length ? `, and ${held.length} more held for a second look` : ''}.${compare(byPriority.P2, 'p2')}${older.length > 1 ? ` Earlier audits, oldest first: ${older.map((r) => r.p2).join(', ')}.` : ''}${byPriority.notRecorded ? ` ${plural(byPriority.notRecorded, 'finding has', 'findings have')} no priority recorded.` : ''}`);
  const severe = byPriority.P0 + byPriority.P1;
  lines.push(`Serious problems: ${severe ? plural(severe, 'P0 or P1 finding', 'P0 or P1 findings') : 'no P0 or P1 finding'} recorded in this audit.${compare(severe, 'p0p1')}${older.length > 1 ? ` Earlier audits, oldest first: ${older.map((r) => r.p0p1).join(', ')}.` : ''}`);

  const warnings = [];
  if (own.length && !heldByChallenge && !own.some((x) => x.row.challenge === 'only' || x.row.challenge === 'also')) warnings.push('no finding of this run carries a "challenge" mark; if the challenge confirmed any problem, add the marks with add-finding and run trust again');
  process.stdout.write(`${JSON.stringify({ run, complete: summary.complete, looks: { comparable: both, p0p1: serious, ...(deep.found ? { deep } : {}) }, repeat, unfound, backlog: { byPriority, earlier }, lines, ...(warnings.length ? { warnings } : {}) }, null, 2)}\n`);
}

// Findings confirmed after the run was recorded: from an outside review, a decision, or work on a fix.
function addFindings() {
  const run = one('run');
  const data = load();
  const index = data.runs.findIndex((r) => r.run === run);
  if (index === -1) fail(`run "${run}" is not recorded yet; record it first with record-run, after the challenge`);
  const findings = readArray(one('findings'), 'findings');
  refuseUnlessClean(findings, 'findings');
  const previous = index > 0 ? data.runs[index - 1] : undefined;
  const report = [];
  let added = 0;
  for (const raw of findings) {
    if (!raw || !raw.id || !raw.file) fail('every finding needs an "id" and a "file"');
    const loc = parseLoc(raw.symbol ? `${raw.file}#${raw.symbol}` : raw.file);
    const existing = findEntry(data, raw.id, loc);
    if (existing && existing.runs.some((r) => r.run === run && r.found)) {
      const row = { id: raw.id, at: showLoc(loc), label: 'already-recorded', comebacks: existing.comebacks };
      linkTask(existing, run, raw, row);
      // A mark left off when the run was recorded can be put right here.
      Object.assign(existing.runs.find((r) => r.run === run && r.found), marks(raw));
      report.push(row);
      continue;
    }
    const { entry, row } = classify(data, raw, previous);
    linkTask(entry, run, raw, row);
    const record = entry.runs.find((r) => r.run === run);
    if (record) Object.assign(record, { found: true, added: true }, marks(raw)); else entry.runs.push({ run, found: true, added: true, ...marks(raw) });
    if (entry.status === 'gone' || entry.status === 'not-compared') entry.status = 'open';
    added += 1;
    report.push(row);
  }
  data.runs[index].findings = (data.runs[index].findings || 0) + added;
  save(data);
  const untasked = report.filter((r) => !r.task).length;
  process.stdout.write(`${JSON.stringify({ run, added, findings: report, ...(untasked ? { warnings: [`${untasked} finding(s) have no "task": a fix can reach those only by matching their location`] } : {}) }, null, 2)}\n`);
}

function parseRenamed() {
  return many('renamed').map((text) => {
    const eq = text.indexOf('=');
    if (eq === -1) fail(`--renamed needs old=new, got "${text}"`);
    return { from: parseLoc(text.slice(0, eq)), to: parseLoc(text.slice(eq + 1)) };
  });
}
const trailer = (run, task, id, loc) => `${LABEL} ${run ? `${run}/${task}` : task} ${id} ${showLoc(loc)}`;

// The fix reaches its finding through the task recorded with it, whatever name the fix is described under.
function recordLinkedFix(data, run, task, linked, idArg, atArg) {
  const warnings = [];
  const at = atArg ? parseLoc(atArg) : null;
  if (idArg && !linked.some((e) => e.id === idArg)) warnings.push(`--id ${idArg} is not what was recorded for ${run}/${task} (${[...new Set(linked.map((e) => e.id))].join(', ')}); the recorded finding was kept`);
  const renamed = parseRenamed();
  for (const { from, to } of renamed) {
    for (const e of data.entries) if (sameLoc({ file: e.file, symbol: e.symbol }, from)) moveEntry(e, to);
  }
  const commit = one('commit', false) || (git(['rev-parse', '--short=12', 'HEAD']) || '').trim() || undefined;
  const created = many('created').map(parseLoc);
  const alsoChanged = many('changed').map(parseLoc);
  const recorded = [];
  for (const entry of linked) {
    entry.status = 'fixed';
    const loc = { file: entry.file, ...(entry.symbol ? { symbol: entry.symbol } : {}) };
    const fix = { run, task, id: entry.id, at: loc, commit, created, changed: [loc, ...(at && !sameLoc(at, loc) ? [at] : []), ...alsoChanged], renamed };
    // The commit is usually made first, so its own line may already have been recovered, under the old name.
    data.fixes = data.fixes.filter((f) => !(f.run === run && f.task === task && f.id === entry.id && (f.recovered || sameLoc(f.at, loc))));
    data.fixes.push(fix);
    recorded.push(fix);
  }
  save(data);
  process.stdout.write(`${JSON.stringify({ recorded: recorded[0], ...(recorded.length > 1 ? { alsoRecorded: recorded.slice(1) } : {}), linkedBy: 'task', label: recorded.map((f) => trailer(run, task, f.id, f.at)).join('\n'), ...(warnings.length ? { warnings } : {}) }, null, 2)}\n`);
}

function recordFix() {
  const data = load();
  const run = one('run', false) || (data.runs.length ? data.runs[data.runs.length - 1].run : undefined);
  const task = one('task');
  const linked = linkedTo(data, run, task);
  if (linked.length) return recordLinkedFix(data, run, task, linked, one('id', false), one('at', false));
  if (!opts.id || !opts.at) fail(`no finding is recorded for task ${task} in run ${run || '(no run)'}; pass --id and --at, or record the finding first with add-finding`);
  const id = one('id');
  const at = parseLoc(one('at'));
  const warnings = [];
  if (/[\/,\s]/.test(id)) warnings.push(`non-canonical checklist ID "${id}": use one canonical ID per entry`);
  let matchedOpenEntry;
  let entry = findEntry(data, id, at);
  if (!entry) {
    const openSameFile = data.entries.filter((e) => e.id === id && e.file === at.file && e.status === 'open');
    if (openSameFile.length === 1) {
      entry = openSameFile[0];
      matchedOpenEntry = showLoc({ file: entry.file, symbol: entry.symbol });
      if (at.symbol) {
        moveEntry(entry, at);
      } else {
        const bare = { file: at.file };
        if (!entry.aliases.some((a) => sameLoc(a, bare))) entry.aliases.push(bare);
      }
    } else {
      if (openSameFile.length > 1) {
        const list = openSameFile.map((e) => showLoc({ file: e.file, symbol: e.symbol })).join(', ');
        warnings.push(`multiple open ${id} entries exist in ${at.file} (${list}); recorded a separate entry for ${showLoc(at)} instead of guessing`);
      }
      entry = addEntry(data, id, at);
    }
  }
  const renamed = parseRenamed();
  for (const { from, to } of renamed) {
    for (const e of data.entries) if (sameLoc({ file: e.file, symbol: e.symbol }, from)) moveEntry(e, to);
  }
  entry.status = 'fixed';
  linkTask(entry, run, { task });
  const commit = one('commit', false) || (git(['rev-parse', '--short=12', 'HEAD']) || '').trim() || undefined;
  const fix = { ...(run ? { run } : {}), task, id, at: { file: entry.file, ...(entry.symbol ? { symbol: entry.symbol } : {}) }, commit, created: many('created').map(parseLoc), changed: [at, ...many('changed').map(parseLoc)], renamed };
  data.fixes = data.fixes.filter((f) => !(
    run
      ? (f.run === run && f.task === task && f.id === id)
      : (!f.run && f.task === task && f.id === id && f.commit === commit && sameLoc(f.at, fix.at))
  ));
  data.fixes.push(fix);
  save(data);
  process.stdout.write(`${JSON.stringify({ recorded: fix, linkedBy: 'location', label: trailer(run, task, id, fix.at), ...(matchedOpenEntry ? { matchedOpenEntry } : {}), ...(warnings.length ? { warnings } : {}) }, null, 2)}\n`);
}

function setStatus() {
  const data = load();
  const status = one('status');
  if (!['open', 'accepted', 'settled'].includes(status)) fail('--status must be open, accepted or settled');
  const id = one('id');
  const at = parseLoc(one('at'));
  const entry = findEntry(data, id, at);
  if (!entry) fail(`no recorded finding ${id} at ${showLoc(at)}`);
  entry.status = status;
  const note = one('note', false);
  if (note) entry.note = note; else delete entry.note;
  save(data);
  process.stdout.write(`${JSON.stringify({ id, at: showLoc(at), status, note: entry.note }, null, 2)}\n`);
}

function setAdvisory() {
  const data = load();
  const status = one('status');
  if (!['active', 'muted'].includes(status)) fail('--status must be active or muted');
  const id = one('id');
  const at = parseLoc(one('at'));
  const adv = findAdvisory(data, id, at);
  if (!adv) fail(`no recorded advisory ${id} at ${showLoc(at)}`);
  adv.status = status;
  const note = one('note', false);
  if (note) adv.note = note; else delete adv.note;
  save(data);
  process.stdout.write(`${JSON.stringify({ id, at: showLoc({ file: adv.file, symbol: adv.symbol }), status, seenCount: adv.runs.length, ...(adv.note ? { note: adv.note } : {}) }, null, 2)}\n`);
}

// What has already happened at this place: earlier findings, fixes and recurring advisories.
function lookup() {
  const data = load();
  const at = parseLoc(one('at'));
  const hit = (p, created) => covers(p, at, created) || (!at.symbol && p.file === at.file);
  const findings = data.entries.filter((e) => places(e).some((p) => hit(p, false))).map((e) => ({ id: e.id, at: showLoc({ file: e.file, symbol: e.symbol }), status: e.status, comebacks: e.comebacks, followsFix: e.followsFix, ...(e.followsFixRun ? { followsFixRun: e.followsFixRun } : {}), note: e.note }));
  const fixes = data.fixes.filter((f) => f.created.some((p) => hit(p, true)) || f.changed.some((p) => hit(p, false)) || f.renamed.some((r) => hit(r.to, false) || hit(r.from, false)))
    .map((f) => ({ ...(f.run ? { run: f.run } : {}), task: f.task, id: f.id, commit: f.commit, created: f.created.map(showLoc), changed: f.changed.map(showLoc), renamed: f.renamed.map((r) => `${showLoc(r.from)} -> ${showLoc(r.to)}`) }));
  const advisories = data.advisories.filter((a) => places(a).some((p) => hit(p, false))).map((a) => ({
    id: a.id,
    at: showLoc({ file: a.file, symbol: a.symbol }),
    status: a.status || 'active',
    seenCount: (a.runs || []).length,
    ...(a.runs && a.runs.length ? { firstSeen: a.runs[0], lastSeen: a.runs[a.runs.length - 1] } : {}),
    ...(a.note ? { note: a.note } : {}),
  }));
  process.stdout.write(`${JSON.stringify({ at: showLoc(at), findings, fixes, ...(advisories.length ? { advisories } : {}) }, null, 2)}\n`);
}

if (command === 'record-run') recordRun();
else if (command === 'second-look') secondLook();
else if (command === 'record-fix') recordFix();
else if (command === 'set-status') setStatus();
else if (command === 'set-advisory') setAdvisory();
else if (command === 'lookup') lookup();
else if (command === 'add-finding') addFindings();
else if (command === 'carry') carry();
else if (command === 'resolve-carried') resolveCarried();
else if (command === 'trust') trust();
else if (command === 'label') {
  const run = one('run', false);
  const task = one('task');
  const linked = opts.id && opts.at ? [] : linkedTo(load(), run, task);
  if (linked.length) process.stdout.write(`${linked.map((e) => trailer(run, task, e.id, { file: e.file, symbol: e.symbol })).join('\n')}\n`);
  else process.stdout.write(`${trailer(run, task, one('id'), parseLoc(one('at')))}\n`);
}
else fail('use one of: second-look, record-run, add-finding, carry, resolve-carried, trust, record-fix, set-status, set-advisory, lookup, label');
