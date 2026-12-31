#!/usr/bin/env node
// codedetective self-test.
// Checks the bundled scripts against throwaway repositories set up the way the skill really sets a
// project up (for example with .audit/ git-ignored), so a change that only works in a bare test folder is
// caught here. Uses only Node and git. Stand-in tools are used where the real one is not needed; the real
// TypeScript compiler is used when it is on PATH.
//
// Usage: node scripts/self-test.mjs
// Exit code 1 if any check fails. It writes only inside a temporary folder, which it removes.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const CHECK_DIFF = path.join(here, 'check-diff.mjs');
const EVIDENCE = path.join(here, 'collect-evidence.mjs');
const HISTORY = path.join(here, 'history.mjs');
const isWin = process.platform === 'win32';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codedetective-selftest-'));
const MARK = 'selftest-marker-do-not-leak';

const results = [];
function check(name, fn) {
  try {
    const out = fn();
    results.push(out === 'skip' ? [name, 'skipped'] : [name, 'ok']);
  } catch (e) {
    results.push([name, `FAILED: ${e.message}`]);
  }
}
function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function sh(cmd, args, cwd, env) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env: { ...process.env, ...(env || {}) }, maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
const git = (cwd, ...args) => sh('git', args, cwd);
const node = (cwd, script, args, env) => sh(process.execPath, [script, ...args], cwd, env);

function write(repo, rel, text) {
  const file = path.join(repo, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
function newRepo(name) {
  const repo = path.join(tmp, name);
  fs.mkdirSync(repo, { recursive: true });
  git(repo, 'init', '-q');
  git(repo, 'config', 'user.email', 'selftest@example.invalid');
  git(repo, 'config', 'user.name', 'selftest');
  write(repo, 'src/a.js', 'export const a = 1;\n');
  return repo;
}
const commit = (repo) => { git(repo, 'add', '-A'); git(repo, 'commit', '-q', '-m', 'init'); };
const auditFiles = (repo) => write(repo, '.audit/runs/x/code-health-report.md', '# report\n');

// A stand-in command-line tool: a Node script plus the small launcher each platform needs.
function stub(binDir, name, body) {
  fs.mkdirSync(binDir, { recursive: true });
  fs.writeFileSync(path.join(binDir, `${name}-stub.mjs`), body);
  if (isWin) {
    fs.writeFileSync(path.join(binDir, `${name}.cmd`), `@echo off\r\nnode "%~dp0${name}-stub.mjs" %*\r\n`);
  } else {
    const launcher = path.join(binDir, name);
    fs.writeFileSync(launcher, `#!/bin/sh\nexec node "$(dirname "$0")/${name}-stub.mjs" "$@"\n`);
    fs.chmodSync(launcher, 0o755);
  }
}

// ---- check-diff: the snapshot must work however .audit is (or is not) ignored ----
const setups = {
  'ignored through .git/info/exclude (how the skill sets a project up)': (repo) => { commit(repo); auditFiles(repo); fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), '\n.audit/\n'); },
  'ignored through .gitignore': (repo) => { write(repo, '.gitignore', '.audit/\n'); commit(repo); auditFiles(repo); },
  'not ignored': (repo) => { commit(repo); auditFiles(repo); },
  'committed to the repository': (repo) => { auditFiles(repo); commit(repo); },
};
let n = 0;
for (const [label, setup] of Object.entries(setups)) {
  check(`check-diff: snapshot works with .audit ${label}`, () => {
    const repo = newRepo(`diff-${++n}`);
    setup(repo);
    const snap = node(repo, CHECK_DIFF, ['--snapshot']);
    assert(snap.code === 0, `snapshot exited ${snap.code}: ${snap.out.trim().split('\n')[0]}`);
    const tree = snap.out.trim();
    const listed = git(repo, 'ls-tree', '-r', '--name-only', tree).out;
    assert(!/^\.audit\//m.test(listed), '.audit is inside the snapshot');
    assert(/^src\/a\.js$/m.test(listed), 'source files are missing from the snapshot');
    write(repo, '.audit/runs/x/more.md', 'more\n');
    const clean = node(repo, CHECK_DIFF, ['--base', tree]);
    assert(clean.code === 0 && /FAIL: none/.test(clean.out), 'a change inside .audit was judged as part of the fix');
  });
}

check('check-diff: an edit made before the snapshot is not blamed, a weakening made after it fails', () => {
  const repo = newRepo('diff-blame');
  commit(repo);
  fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), '\n.audit/\n');
  write(repo, 'src/mine.ts', '// @ts-ignore\nexport const mine = 1;\n');
  const tree = node(repo, CHECK_DIFF, ['--snapshot']).out.trim();
  write(repo, 'src/fix.ts', 'export const fixed = 2;\n');
  const ok = node(repo, CHECK_DIFF, ['--base', tree]);
  assert(ok.code === 0, "the developer's own earlier edit was blamed on the fix");
  write(repo, 'src/fix.ts', '// @ts-ignore\nexport const fixed = 2;\n');
  const bad = node(repo, CHECK_DIFF, ['--base', tree]);
  assert(bad.code === 1 && /adds @ts-ignore/.test(bad.out), 'an added @ts-ignore was not rejected');
});

// ---- collect-evidence ----
check('collect-evidence: refuses to run without --out', () => {
  const repo = newRepo('ev-out');
  assert(node(repo, EVIDENCE, []).code === 2, 'expected exit code 2');
});

check('preflight: writes nothing', () => {
  const repo = newRepo('pf-clean');
  commit(repo);
  const r = node(repo, EVIDENCE, ['--preflight']);
  assert(r.code === 0, `exited ${r.code}`);
  assert(git(repo, 'status', '--porcelain').out.trim() === '' && !fs.existsSync(path.join(repo, '.audit')), 'the tool check created files');
});

check('preflight: finds a type-check config below the root and the compiler installed beside it', () => {
  const repo = newRepo('pf-tsc');
  write(repo, 'package.json', '{ "name": "selftest" }\n');
  write(repo, 'shared/tsconfig.json', '{ "compilerOptions": { "strict": true, "noEmit": true } }\n');
  stub(path.join(repo, 'shared', 'node_modules', '.bin'), 'tsc', 'process.exit(0);\n');
  const r = node(repo, EVIDENCE, ['--preflight']);
  const row = r.out.split('\n').find((l) => l.startsWith('| tsc |')) || '';
  assert(/\| installed \|/.test(row), `tsc row was: ${row || '(none)'}`);
  assert(row.includes('shared/tsconfig.json'), 'the config below the root was not named');
});

check('preflight: warns when Prettier would scan .audit, and stops once .prettierignore lists it', () => {
  const repo = newRepo('pf-prettier');
  write(repo, 'package.json', '{ "name": "selftest", "devDependencies": { "prettier": "3" } }\n');
  assert(/Prettier is used here/.test(node(repo, EVIDENCE, ['--preflight']).out), 'no warning was printed');
  write(repo, '.prettierignore', 'dist/\n.audit/\n');
  assert(!/Prettier is used here/.test(node(repo, EVIDENCE, ['--preflight']).out), 'the warning stayed after .audit/ was ignored');
});

// A stand-in jscpd that behaves like the real one where it matters: version 5 rejects --gitignore.
const JSCPD_STUB = `
import fs from 'node:fs';
import path from 'node:path';
const a = process.argv.slice(2);
const version = process.env.SELFTEST_JSCPD_VERSION || '5.4.2';
if (a.includes('--version')) { console.log(version); process.exit(0); }
if (version.startsWith('5') && a.includes('--gitignore')) { console.error("error: unexpected argument '--gitignore' found"); process.exit(2); }
const out = a[a.indexOf('--output') + 1];
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'args.json'), JSON.stringify(a));
fs.writeFileSync(path.join(out, 'jscpd-report.json'), JSON.stringify({
  statistics: { total: { clones: 3, percentage: 4.2 } },
  duplicates: [
    { format: 'javascript', lines: 5, fragment: 'const k = "${MARK}";\\nsecond line', firstFile: { name: 'src/a.js', start: 1, end: 5, blame: { who: 'x' } }, secondFile: { name: 'src/b.js', start: 1, end: 5 } },
    { format: 'markdown', lines: 9, firstFile: { name: '.audit/runs/x/code-health-report.md', start: 1, end: 9 }, secondFile: { name: 'docs/a.md', start: 1, end: 9 } },
    { format: 'javascript', lines: 6, snippet: 'const other = "${MARK}";\\nsecond line', firstFile: { name: 'src/c.js' }, secondFile: { name: 'src/d.js' } },
  ],
}));
`;
// A stand-in ESLint that reports one problem and, like the real one, includes the whole file's source.
const ESLINT_STUB = `
console.log(JSON.stringify([{ filePath: process.cwd() + '/src/a.js', errorCount: 1, warningCount: 0,
  messages: [{ ruleId: 'no-unused-vars', severity: 2, message: 'unused', line: 1, column: 1 }],
  source: 'const k = "${MARK}";', output: 'const k = "${MARK}";' }]));
process.exit(1);
`;
function evidenceRepo(name, { jscpdConfig } = {}) {
  const repo = newRepo(name);
  write(repo, 'package.json', '{ "name": "selftest" }\n');
  write(repo, 'eslint.config.js', 'export default [];\n');
  if (jscpdConfig) write(repo, '.jscpd.json', '{ "path": ["src"], "ignore": ["**/data/**"] }\n');
  commit(repo);
  auditFiles(repo);
  fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), '\n.audit/\n');
  const bin = path.join(repo, 'node_modules', '.bin');
  stub(bin, 'jscpd', JSCPD_STUB);
  stub(bin, 'eslint', ESLINT_STUB);
  return repo;
}
const evidenceDir = (repo) => path.join(repo, '.audit', 'runs', 'selftest', 'evidence');
const runEvidence = (repo, env) => node(repo, EVIDENCE, ['--out', '.audit/runs/selftest/evidence'], env);
const jscpdArgs = (repo) => JSON.parse(fs.readFileSync(path.join(evidenceDir(repo), 'jscpd', 'args.json'), 'utf8'));
const jscpdRow = (out) => out.split('\n').find((l) => l.startsWith('| jscpd |')) || '';
function allEvidenceText(dir) {
  let text = '';
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) text += allEvidenceText(full);
    else if (e.name !== 'args.json') text += fs.readFileSync(full, 'utf8');
  }
  return text;
}

check('jscpd 5: --gitignore is not passed, and the check runs', () => {
  const repo = evidenceRepo('ev-jscpd5');
  const r = runEvidence(repo, { SELFTEST_JSCPD_VERSION: '5.4.2' });
  assert(/\| ran/.test(jscpdRow(r.out)), `jscpd row was: ${jscpdRow(r.out)}`);
  const args = jscpdArgs(repo);
  assert(!args.includes('--gitignore'), '--gitignore was passed to jscpd 5');
  assert(args[args.length - 1] === '.' && args.includes('--ignore'), 'the default path and ignore list were not passed');
});

check('jscpd 4: --gitignore is passed', () => {
  const repo = evidenceRepo('ev-jscpd4');
  runEvidence(repo, { SELFTEST_JSCPD_VERSION: '4.0.5' });
  assert(jscpdArgs(repo).includes('--gitignore'), '--gitignore was not passed to jscpd 4');
});

check('jscpd with a project config: no path and no ignore list are passed', () => {
  const repo = evidenceRepo('ev-jscpd-config', { jscpdConfig: true });
  const r = runEvidence(repo, { SELFTEST_JSCPD_VERSION: '5.4.2' });
  const args = jscpdArgs(repo);
  assert(!args.includes('.') && !args.includes('--ignore') && !args.includes('--min-tokens'), `unexpected arguments: ${args.join(' ')}`);
  assert(jscpdRow(r.out).includes('.jscpd.json'), 'the summary does not say the project config was used');
});

check('jscpd report: copied code is stripped and clones in .audit are dropped', () => {
  const repo = evidenceRepo('ev-jscpd-report');
  const r = runEvidence(repo, { SELFTEST_JSCPD_VERSION: '5.4.2' });
  const report = JSON.parse(fs.readFileSync(path.join(evidenceDir(repo), 'jscpd', 'jscpd-report.json'), 'utf8'));
  assert(report.duplicates.length === 2, `expected 2 clones after dropping the .audit one, got ${report.duplicates.length}`);
  assert(/clones: 2\b/.test(jscpdRow(r.out)), `jscpd row was: ${jscpdRow(r.out)}`);
  assert(!JSON.stringify(report).includes(MARK), 'copied code is still in the saved report');
});

check('evidence: file source from ESLint or jscpd is never saved', () => {
  const repo = evidenceRepo('ev-source');
  runEvidence(repo, {});
  assert(fs.existsSync(path.join(evidenceDir(repo), 'eslint.json')), 'eslint.json was not written');
  assert(!allEvidenceText(evidenceDir(repo)).includes(MARK), 'source text reached the evidence folder');
});

check('type check (real compiler): a config below the root is found and checked', () => {
  const which = sh(isWin ? 'where' : 'which', ['tsc']);
  if (which.code !== 0) return 'skip';
  const repo = newRepo('ev-tsc-real');
  write(repo, 'package.json', '{ "name": "selftest" }\n');
  write(repo, 'shared/tsconfig.json', '{ "compilerOptions": { "strict": true, "noEmit": true }, "include": ["."] }\n');
  write(repo, 'shared/a.ts', 'export const n: number = "x";\n');
  commit(repo);
  const r = runEvidence(repo, {});
  const row = r.out.split('\n').find((l) => l.startsWith('| tsc |')) || '';
  assert(/\| ran/.test(row) && /errors: 1\b/.test(row) && /filesChecked: 1\b/.test(row), `tsc row was: ${row || '(none)'}`);
  assert(!fs.readdirSync(path.join(repo, 'shared')).some((f) => f.endsWith('.tsbuildinfo')), 'a build file was written into the project');
});

// ---- history: matching across runs, comebacks and circles ----
function hist(repo, args) {
  const r = node(repo, HISTORY, args);
  let json = null;
  try { json = JSON.parse(r.out); } catch { /* not JSON: an error message */ }
  return { ...r, json };
}
function run(repo, id, findings) {
  const file = path.join(tmp, `${path.basename(repo)}-${id}.json`);
  fs.writeFileSync(file, JSON.stringify(findings));
  const r = hist(repo, ['record-run', '--lenient', '--run', id, '--findings', file]);
  assert(r.code === 0 && r.json, `record-run failed: ${r.out}`);
  return r.json;
}
const labelOf = (out, id) => (out.findings.find((f) => f.id === id) || {}).label;
function historyRepo(name) {
  const repo = newRepo(name);
  git(repo, 'config', 'core.excludesFile', '');
  fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), '.audit/\n');
  commit(repo);
  return repo;
}
const change = (repo, rel, text, message) => { write(repo, rel, text); git(repo, 'add', '-A'); git(repo, 'commit', '-q', '-m', message); };
const DUP = { id: 'QUAL-02', file: 'src/a.js', symbol: 'load' };

check('history: a finding fixed and found again is "came back", with the commits since the fix', () => {
  const repo = historyRepo('h-back');
  assert(labelOf(run(repo, 'r1', [DUP]), 'QUAL-02') === 'first-run', 'first run was not labelled first-run');
  hist(repo, ['record-fix', '--task', 'TASK-001', '--id', 'QUAL-02', '--at', 'src/a.js#load']);
  change(repo, 'src/a.js', 'export const a = 2;\n', 'later edit');
  const out = run(repo, 'r2', [DUP]);
  const row = out.findings[0];
  assert(row.label === 'came-back' && row.fixedBy.task === 'TASK-001', `label was ${row.label}`);
  assert(row.changedSince.some((l) => l.includes('later edit')), 'the commit that touched the file after the fix was not listed');
});

check('history: a second comeback is a circle', () => {
  const repo = historyRepo('h-twice');
  run(repo, 'r1', [DUP]);
  hist(repo, ['record-fix', '--task', 'TASK-001', '--id', 'QUAL-02', '--at', 'src/a.js#load']);
  run(repo, 'r2', [DUP]);
  hist(repo, ['record-fix', '--task', 'TASK-002', '--id', 'QUAL-02', '--at', 'src/a.js#load']);
  const out = run(repo, 'r3', [DUP]);
  assert(labelOf(out, 'QUAL-02') === 'circle' && out.counts.circle === 1, `label was ${labelOf(out, 'QUAL-02')}`);
});

check('history: a fix that renames and moves a function still matches (not "new")', () => {
  const repo = historyRepo('h-rename');
  run(repo, 'r1', [DUP]);
  hist(repo, ['record-fix', '--task', 'TASK-001', '--id', 'QUAL-02', '--at', 'src/a.js#load', '--renamed', 'src/a.js#load=src/lib/data.js#loadAll']);
  const out = run(repo, 'r2', [{ id: 'QUAL-02', file: 'src/lib/data.js', symbol: 'loadAll' }]);
  assert(labelOf(out, 'QUAL-02') === 'came-back', `label was ${labelOf(out, 'QUAL-02')}`);
});

check('history: a file moved by hand is followed through git, so an open finding stays "still open"', () => {
  const repo = historyRepo('h-move');
  run(repo, 'r1', [DUP]);
  fs.mkdirSync(path.join(repo, 'lib'));
  git(repo, 'mv', 'src/a.js', 'lib/a.js');
  git(repo, 'commit', '-q', '-m', 'move');
  const out = run(repo, 'r2', [{ id: 'QUAL-02', file: 'lib/a.js', symbol: 'load' }]);
  assert(labelOf(out, 'QUAL-02') === 'still-open' && out.counts.new === 0, `label was ${labelOf(out, 'QUAL-02')}`);
});

check('history: a new finding in code a fix created is "follows a fix"; an unrelated one is "new"', () => {
  const repo = historyRepo('h-follows');
  run(repo, 'r1', [DUP]);
  hist(repo, ['record-fix', '--task', 'TASK-001', '--id', 'QUAL-02', '--at', 'src/a.js#load', '--created', 'src/shared.js#loadShared']);
  const out = run(repo, 'r2', [{ id: 'QUAL-13', file: 'src/shared.js', symbol: 'loadShared' }, { id: 'QUAL-07', file: 'src/other.js', symbol: 'save' }]);
  assert(labelOf(out, 'QUAL-13') === 'follows-fix' && out.findings[0].fix.task === 'TASK-001', `QUAL-13 was ${labelOf(out, 'QUAL-13')}`);
  assert(labelOf(out, 'QUAL-07') === 'new', `QUAL-07 was ${labelOf(out, 'QUAL-07')}`);
  assert(out.counts.fixed === 1, 'the fixed finding was not reported as fixed');
});

check('history: fixing A causes B, and fixing B brings A back: a circle on the first comeback', () => {
  const repo = historyRepo('h-chain');
  run(repo, 'r1', [DUP]);
  hist(repo, ['record-fix', '--task', 'TASK-001', '--id', 'QUAL-02', '--at', 'src/a.js#load', '--created', 'src/shared.js#loadShared']);
  run(repo, 'r2', [{ id: 'QUAL-13', file: 'src/shared.js', symbol: 'loadShared' }]);
  hist(repo, ['record-fix', '--task', 'TASK-002', '--id', 'QUAL-13', '--at', 'src/shared.js#loadShared', '--changed', 'src/a.js#load']);
  const out = run(repo, 'r3', [DUP]);
  const row = out.findings.find((f) => f.id === 'QUAL-02');
  assert(row.label === 'circle' && row.chain && row.chain.length === 2, `label was ${row.label}`);
});

check('history: a settled circle is not raised again, and lookup shows what happened at a place', () => {
  const repo = historyRepo('h-settled');
  run(repo, 'r1', [DUP]);
  hist(repo, ['record-fix', '--task', 'TASK-001', '--id', 'QUAL-02', '--at', 'src/a.js#load']);
  run(repo, 'r2', [DUP]);
  hist(repo, ['set-status', '--id', 'QUAL-02', '--at', 'src/a.js#load', '--status', 'settled', '--note', 'keep the two copies']);
  const out = run(repo, 'r3', [DUP]);
  assert(labelOf(out, 'QUAL-02') === 'settled' && out.counts.circle === 0, `label was ${labelOf(out, 'QUAL-02')}`);
  const look = hist(repo, ['lookup', '--at', 'src/a.js#load']).json;
  assert(look.fixes.length === 1 && look.findings[0].status === 'settled', 'lookup did not return the fix and the settled finding');
});

check('history: when the file is lost, fixes are recovered from labelled commits', () => {
  const repo = historyRepo('h-recover');
  run(repo, 'r1', [DUP]);
  const label = hist(repo, ['label', '--task', 'TASK-001', '--id', 'QUAL-02', '--at', 'src/a.js#load']).out.trim();
  write(repo, 'src/a.js', 'export const a = 3;\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', `Remove the copy\n\n${label}`);
  fs.rmSync(path.join(repo, '.audit'), { recursive: true, force: true });
  const out = run(repo, 'r2', [DUP]);
  assert(labelOf(out, 'QUAL-02') === 'came-back', `label was ${labelOf(out, 'QUAL-02')}`);
});

check('history: the same run cannot be recorded twice, and nothing outside .audit is written', () => {
  const repo = historyRepo('h-once');
  run(repo, 'r1', [DUP]);
  const file = path.join(tmp, 'again.json');
  fs.writeFileSync(file, '[]');
  assert(hist(repo, ['record-run', '--run', 'r1', '--findings', file]).code === 2, 'a repeated run was accepted');
  assert(git(repo, 'status', '--porcelain').out.trim() === '', 'the working tree shows changes outside .audit');
});

check('history: repeated TASK-ID across runs does not overwrite earlier fixes', () => {
  const repo = historyRepo('h-repeat-task');
  const B = { id: 'QUAL-02', file: 'src/b.js', symbol: 'save' };
  run(repo, 'r1', [DUP]);
  hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/a.js#load']);
  run(repo, 'r2', [B]);
  hist(repo, ['record-fix', '--run', 'r2', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/b.js#save']);
  assert(hist(repo, ['lookup', '--at', 'src/a.js#load']).json.fixes.length === 1, 'r1 fix was overwritten');
  assert(hist(repo, ['lookup', '--at', 'src/b.js#save']).json.fixes.length === 1, 'r2 fix missing');
  const out = run(repo, 'r3', [DUP]);
  const row = out.findings.find((f) => f.id === 'QUAL-02');
  assert(row.label === 'came-back' && row.fixedBy.run === 'r1' && row.fixedBy.task === 'P2-01', `got ${JSON.stringify(row)}`);
});

check('history: repeated TASK-ID across runs still detects true A->B->A chains and avoids false ones', () => {
  const repo = historyRepo('h-repeat-chain');
  const OTHER = { id: 'QUAL-03', file: 'src/other.js', symbol: 'unused' };
  run(repo, 'r1', [DUP]);
  hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/a.js#load', '--created', 'src/shared.js#loadShared']);
  run(repo, 'r2', [{ id: 'QUAL-13', file: 'src/shared.js', symbol: 'loadShared' }, OTHER]);
  hist(repo, ['record-fix', '--run', 'r2', '--task', 'P2-01', '--id', 'QUAL-03', '--at', 'src/other.js#unused', '--created', 'src/unrelated.js#helper']);
  hist(repo, ['record-fix', '--run', 'r2', '--task', 'P2-02', '--id', 'QUAL-13', '--at', 'src/shared.js#loadShared', '--changed', 'src/a.js#load']);
  const out = run(repo, 'r3', [DUP, { id: 'QUAL-13', file: 'src/unrelated.js', symbol: 'helper' }]);
  const dupRow = out.findings.find((f) => f.id === 'QUAL-02');
  const unrelatedRow = out.findings.find((f) => f.at === 'src/unrelated.js#helper');
  assert(dupRow.label === 'circle' && dupRow.chain.length === 2 && dupRow.chain[0].run === 'r1', `chain failed: ${JSON.stringify(dupRow)}`);
  assert(unrelatedRow.label === 'follows-fix' && unrelatedRow.fix.run === 'r2', `follows-fix failed: ${JSON.stringify(unrelatedRow)}`);
  // Also verify an unrelated fix in r2 reusing P2-01 that touches src/other.js does not trigger a false chain on r1/P2-01.
  const repo2 = historyRepo('h-no-cross-chain');
  run(repo2, 'r1', [DUP]);
  hist(repo2, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/a.js#load']);
  run(repo2, 'r2', [OTHER]);
  hist(repo2, ['record-fix', '--run', 'r2', '--task', 'P2-01', '--id', 'QUAL-03', '--at', 'src/other.js#unused', '--created', 'src/extra.js#x']);
  run(repo2, 'r3', [{ id: 'QUAL-13', file: 'src/extra.js', symbol: 'x' }]);
  hist(repo2, ['record-fix', '--run', 'r3', '--task', 'P2-01', '--id', 'QUAL-13', '--at', 'src/extra.js#x', '--changed', 'src/a.js#load']);
  const out2 = run(repo2, 'r4', [DUP]);
  assert(labelOf(out2, 'QUAL-02') === 'came-back', `false chain detected: ${JSON.stringify(out2.findings)}`);
});

check('history: git recovery keeps fixes with repeated TASK-IDs across runs and legacy commits', () => {
  const repo = historyRepo('h-recover-repeat');
  run(repo, 'r1', [DUP]);
  const label1 = hist(repo, ['label', '--run', 'r1', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/a.js#load']).out.trim();
  write(repo, 'src/a.js', 'export const a = 2;\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', `Fix a in r1\n\n${label1}`);

  const label2 = hist(repo, ['label', '--run', 'r2', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/b.js#save']).out.trim();
  write(repo, 'src/b.js', 'export const b = 2;\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', `Fix b in r2\n\n${label2}`);

  const legacyLabel = hist(repo, ['label', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/a.js#load']).out.trim();
  write(repo, 'src/a.js', 'export const a = 3;\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', `Fix a again legacy\n\n${legacyLabel}`);
  const latestCommit = git(repo, 'rev-parse', '--short=12', 'HEAD').out.trim();

  fs.rmSync(path.join(repo, '.audit'), { recursive: true, force: true });
  const lookA = hist(repo, ['lookup', '--at', 'src/a.js#load']).json;
  const lookB = hist(repo, ['lookup', '--at', 'src/b.js#save']).json;
  assert(lookA.fixes.length === 2, `expected 2 fixes for src/a.js#load, got ${lookA.fixes.length}`);
  assert(lookB.fixes.length === 1 && lookB.fixes[0].run === 'r2', `expected r2 fix for src/b.js#save, got ${JSON.stringify(lookB)}`);
  const out = run(repo, 'r3', [DUP]);
  assert(out.findings[0].label === 'came-back' && out.findings[0].fixedBy.commit === latestCommit, `expected latest commit ${latestCommit}, got ${JSON.stringify(out.findings[0])}`);
});

check('history: git recovery parses file paths containing spaces', () => {
  const repo = historyRepo('h-recover-spaces');
  const label = hist(repo, ['label', '--run', 'r1', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/my utils/load data.js#load']).out.trim();
  write(repo, 'src/my utils/load data.js', 'export const load = () => 1;\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', `Fix spaced path\n\n${label}`);
  fs.rmSync(path.join(repo, '.audit'), { recursive: true, force: true });
  const out = run(repo, 'r2', [{ id: 'QUAL-02', file: 'src/my utils/load data.js', symbol: 'load' }]);
  assert(labelOf(out, 'QUAL-02') === 'came-back', `label was ${labelOf(out, 'QUAL-02')}`);
});

check('collect-evidence: fit() in app code is not flagged as test-only, while test files are', () => {
  const repo = newRepo('ev-fit-app');
  write(repo, 'src/zoom.js', 'export function zoom(view) { return view.fit(); }\n');
  write(repo, 'src/zoom.test.js', 'fit("focus", () => {});\n');
  commit(repo);
  const r = runEvidence(repo, {});
  assert(r.code === 0, `collect-evidence exited ${r.code}: ${r.out}`);
  const hits = JSON.parse(fs.readFileSync(path.join(evidenceDir(repo), 'suppressions.json'), 'utf8'));
  const onlyHits = hits.filter((h) => h.kind === 'test-only');
  assert(onlyHits.length === 1 && onlyHits[0].file.replace(/\\/g, '/') === 'src/zoom.test.js', `expected only src/zoom.test.js, got ${JSON.stringify(onlyHits)}`);
});

check('check-diff: ignores fit() in app code and prose in docs, but still fails in tests and scripts', () => {
  const repo = historyRepo('diff-fit-doc');
  const tree = node(repo, CHECK_DIFF, ['--snapshot']).out.trim();
  write(repo, 'src/zoom.js', 'export function zoom(view) { return view.fit(); }\n');
  write(repo, 'docs/guide.md', 'Never use --no-verify or fit() in tests.\n');
  const ok = node(repo, CHECK_DIFF, ['--base', tree]);
  assert(ok.code === 0 && /FAIL: none/.test(ok.out), `expected pass, got ${ok.out}`);
  write(repo, 'src/zoom.test.js', 'fit("focus", () => {});\n');
  const badTest = node(repo, CHECK_DIFF, ['--base', tree]);
  assert(badTest.code === 1 && /adds a test focus marker/.test(badTest.out), `expected test focus FAIL, got ${badTest.out}`);
  fs.rmSync(path.join(repo, 'src/zoom.test.js'));
  write(repo, 'scripts/ci.sh', 'git commit --no-verify -m x\n');
  const badScript = node(repo, CHECK_DIFF, ['--base', tree]);
  assert(badScript.code === 1 && /--no-verify/.test(badScript.out), `expected script --no-verify FAIL, got ${badScript.out}`);
});

check('history: record-fix matches unique open entry on same (id, file) despite symbol drift or omitted symbol', () => {
  const repo = historyRepo('h-sym-drift');
  run(repo, 'r1', [{ id: 'QUAL-02', file: 'src/a.js', symbol: 'closedGuard' }]);
  const fix1 = hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/a.js#closed']);
  assert(fix1.code === 0 && fix1.json.matchedOpenEntry === 'src/a.js#closedGuard', `expected auto-match, got ${fix1.out}`);
  const r2 = run(repo, 'r2', []);
  assert(r2.counts.fixed === 1 && r2.counts.gone === 0, `expected fixed:1 gone:0, got ${JSON.stringify(r2.counts)}`);
  const r3 = run(repo, 'r3', [{ id: 'QUAL-02', file: 'src/a.js', symbol: 'closedGuard' }]);
  assert(labelOf(r3, 'QUAL-02') === 'came-back', `expected came-back on original symbol, got ${JSON.stringify(r3)}`);

  const repo2 = historyRepo('h-sym-omit');
  run(repo2, 'r1', [{ id: 'QUAL-02', file: 'src/a.js', symbol: 'closedGuard' }]);
  const fix2 = hist(repo2, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--id', 'QUAL-02', '--at', 'src/a.js']);
  assert(fix2.code === 0 && fix2.json.matchedOpenEntry === 'src/a.js#closedGuard', `expected omit-symbol auto-match, got ${fix2.out}`);
  const r2b = run(repo2, 'r2', []);
  assert(r2b.counts.fixed === 1 && r2b.counts.gone === 0, `expected fixed:1 gone:0 when symbol omitted, got ${JSON.stringify(r2b.counts)}`);
  const r3b = run(repo2, 'r3', [{ id: 'QUAL-02', file: 'src/a.js', symbol: 'closedGuard' }]);
  assert(labelOf(r3b, 'QUAL-02') === 'came-back', `expected came-back after symbol omitted, got ${JSON.stringify(r3b)}`);
});

check('history: warns on ambiguous open (id, file) matches and non-canonical IDs', () => {
  const repo = historyRepo('h-ambig-warn');
  const r1 = run(repo, 'r1', [
    { id: 'PW-03/PW-05', file: 'src/a.js', symbol: 'one' },
    { id: 'PW-03/PW-05', file: 'src/a.js', symbol: 'two' },
  ]);
  assert(Array.isArray(r1.warnings) && r1.warnings.some((w) => w.includes('PW-03/PW-05')), `expected non-canonical warning, got ${JSON.stringify(r1)}`);
  const fix = hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--id', 'PW-03/PW-05', '--at', 'src/a.js#three']);
  assert(fix.code === 0 && !fix.json.matchedOpenEntry, `should not guess across ambiguous entries: ${fix.out}`);
  assert(Array.isArray(fix.json.warnings) && fix.json.warnings.length >= 2, `expected ambiguity and non-canonical warnings, got ${fix.out}`);
  const lookOne = hist(repo, ['lookup', '--at', 'src/a.js#one']).json;
  const lookTwo = hist(repo, ['lookup', '--at', 'src/a.js#two']).json;
  assert(lookOne.findings[0].status === 'open' && lookTwo.findings[0].status === 'open', 'existing open entries should remain untouched');
});

function runAdv(repo, id, findings, advisories) {
  const fFile = path.join(tmp, `${path.basename(repo)}-${id}-f.json`);
  const aFile = path.join(tmp, `${path.basename(repo)}-${id}-a.json`);
  fs.writeFileSync(fFile, JSON.stringify(findings));
  fs.writeFileSync(aFile, JSON.stringify(advisories));
  const r = hist(repo, ['record-run', '--lenient', '--run', id, '--findings', fFile, '--advisories', aFile]);
  assert(r.code === 0 && r.json, `record-run with advisories failed: ${r.out}`);
  return r.json;
}

check('history: advisory recurrence increments independently and stays out of findings', () => {
  const repo = historyRepo('h-adv-count');
  const A1 = { id: 'QUAL-13', file: 'src/a.js', symbol: 'wrap' };
  const A2 = { id: 'QUAL-15', file: 'src/b.js', symbol: 'comment' };
  const A3 = { id: 'QUAL-14', file: 'src/c.js', symbol: 'name' };
  const out1 = runAdv(repo, 'r1', [], [A1, A2]);
  assert(out1.advisoryCounts.total === 2 && out1.advisoryCounts.firstTime === 2 && out1.advisoryCounts.recurring === 0, `unexpected r1 counts: ${JSON.stringify(out1.advisoryCounts)}`);
  assert(out1.findings.length === 0, 'advisories leaked into findings');

  const out2 = runAdv(repo, 'r2', [], [A3, A1]);
  assert(out2.advisoryCounts.total === 2 && out2.advisoryCounts.recurring === 1 && out2.advisoryCounts.firstTime === 1, `unexpected r2 counts: ${JSON.stringify(out2.advisoryCounts)}`);
  assert(out2.advisories[0].id === 'QUAL-13' && out2.advisories[0].seenCount === 2 && out2.advisories[0].firstSeen === 'r1', `expected QUAL-13 sorted first with seenCount 2, got ${JSON.stringify(out2.advisories)}`);
  assert(out2.findings.length === 0 && out2.counts.gone === 0, `unseen advisory should not create gone entry: ${JSON.stringify(out2)}`);
});

check('history: advisory recurrence survives git mv file renames', () => {
  const repo = historyRepo('h-adv-move');
  runAdv(repo, 'r1', [], [{ id: 'QUAL-12', file: 'src/a.js', symbol: 'helper' }]);
  fs.mkdirSync(path.join(repo, 'lib'));
  git(repo, 'mv', 'src/a.js', 'lib/a.js');
  git(repo, 'commit', '-q', '-m', 'move file');
  const out2 = runAdv(repo, 'r2', [], [{ id: 'QUAL-12', file: 'lib/a.js', symbol: 'helper' }]);
  assert(out2.advisories.length === 1 && out2.advisories[0].seenCount === 2 && out2.advisories[0].firstSeen === 'r1', `rename broke advisory tracking: ${JSON.stringify(out2.advisories)}`);
});

check('history: set-advisory mutes and unmutes recurring nits without affecting entries', () => {
  const repo = historyRepo('h-adv-mute');
  const A1 = { id: 'QUAL-13', file: 'src/a.js', symbol: 'wrap' };
  const A2 = { id: 'QUAL-14', file: 'src/b.js', symbol: 'other' };
  runAdv(repo, 'r1', [], [A1, A2]);
  const muted = hist(repo, ['set-advisory', '--id', 'QUAL-13', '--at', 'src/a.js#wrap', '--status', 'muted', '--note', 'intentional wrapper']);
  assert(muted.code === 0 && muted.json.status === 'muted', `mute failed: ${muted.out}`);

  const out2 = runAdv(repo, 'r2', [], [A1, A2]);
  assert(out2.advisoryCounts.muted === 1 && out2.advisoryCounts.recurring === 1, `unexpected counts after mute: ${JSON.stringify(out2.advisoryCounts)}`);
  assert(out2.advisories[0].id === 'QUAL-14' && out2.advisories[1].id === 'QUAL-13' && out2.advisories[1].status === 'muted', `muted advisory should sort last: ${JSON.stringify(out2.advisories)}`);
  assert(out2.findings.length === 0, 'entries affected by advisory mute');

  const unmuted = hist(repo, ['set-advisory', '--id', 'QUAL-13', '--at', 'src/a.js#wrap', '--status', 'active']);
  assert(unmuted.code === 0 && unmuted.json.status === 'active', `unmute failed: ${unmuted.out}`);
});

check('history: lookup includes advisories and loads older history.json without advisories key', () => {
  const repo = historyRepo('h-adv-compat');
  run(repo, 'r1', [DUP]);
  const hPath = path.join(repo, '.audit', 'history.json');
  const raw = JSON.parse(fs.readFileSync(hPath, 'utf8'));
  delete raw.advisories;
  fs.writeFileSync(hPath, JSON.stringify(raw, null, 2));

  const out2 = runAdv(repo, 'r2', [DUP], [{ id: 'QUAL-11', file: 'src/a.js', symbol: 'load' }]);
  assert(out2.advisories.length === 1 && out2.advisories[0].seenCount === 1, `compat run failed: ${JSON.stringify(out2)}`);
  const look = hist(repo, ['lookup', '--at', 'src/a.js#load']).json;
  assert(look.findings.length === 1 && Array.isArray(look.advisories) && look.advisories.length === 1 && look.advisories[0].seenCount === 1, `lookup missing advisory: ${JSON.stringify(look)}`);
});

// ---- history: a finding's identity (real names from the code, and the task that ties a fix to it) ----
// These call record-run the way the skill does, without --lenient.
function jsonFile(repo, tag, value) {
  const file = path.join(tmp, `${path.basename(repo)}-${tag}.json`);
  fs.writeFileSync(file, JSON.stringify(value));
  return file;
}
const strictRun = (repo, id, findings) => hist(repo, ['record-run', '--run', id, '--findings', jsonFile(repo, `${id}-strict`, findings)]);
const addFindings = (repo, id, tag, findings) => hist(repo, ['add-finding', '--run', id, '--findings', jsonFile(repo, `${id}-${tag}`, findings)]);
function identityRepo(name) {
  const repo = historyRepo(name);
  change(repo, 'src/store.js', 'export function takeStored(id) { return id; }\nexport function putState(state) { return state; }\nexport const saves = { flush() {} };\n', 'store');
  change(repo, 'test/store.test.js', "test('keeps the newest save', () => {});\n", 'test');
  return repo;
}
const statusAt = (repo, at) => (hist(repo, ['lookup', '--at', at]).json.findings.find((f) => f.at === at) || {}).status;
const entryCount = (repo) => JSON.parse(fs.readFileSync(path.join(repo, '.audit', 'history.json'), 'utf8')).entries.length;

check('identity: a label that is not in the file is refused, and nothing is recorded', () => {
  const repo = identityRepo('id-anchor');
  const bad = strictRun(repo, 'r1', [{ id: 'ARCH-02', file: 'src/store.js', symbol: 'createMapList-deps', task: 'P2-01' }]);
  assert(bad.code === 2 && bad.out.includes('createMapList-deps') && bad.out.includes('nothing was recorded'), `a made-up label was accepted: ${bad.out}`);
  const missing = strictRun(repo, 'r1', [{ id: 'ARCH-02', file: 'src/nowhere.js', symbol: 'takeStored', task: 'P2-01' }]);
  assert(missing.code === 2 && missing.out.includes('not in the working tree'), `a file that does not exist was accepted: ${missing.out}`);
  assert(!fs.existsSync(path.join(repo, '.audit', 'history.json')), 'history.json was written by a refused run');
});

check('identity: real names are accepted: a function, a dotted name, a test title and a whole file', () => {
  const repo = identityRepo('id-accept');
  const ok = strictRun(repo, 'r1', [
    { id: 'ARCH-02', file: 'src/store.js', symbol: 'takeStored', task: 'P2-01' },
    { id: 'SEC-18', file: 'src/store.js', symbol: 'saves.flush', task: 'P2-02' },
    { id: 'ARCH-05', file: 'test/store.test.js', symbol: 'keeps the newest save', task: 'P2-03' },
    { id: 'QUAL-03', file: 'src/a.js', task: 'P2-04' },
  ]);
  assert(ok.code === 0 && ok.json.findings.length === 4 && !ok.json.warnings, `real names were refused or warned about: ${ok.out}`);
  assert(ok.json.findings.every((f) => f.task), 'the task was not reported back with each finding');
});

check('identity: an endpoint is named by its method and path, and one that is not registered in the file is refused', () => {
  const repo = identityRepo('id-route');
  change(repo, 'src/routes.js', "route('POST', '/password-resets', () => {});\nrouter.put('/password-resets', () => {});\n", 'routes');
  const ok = strictRun(repo, 'r1', [
    { id: 'SEC-16', file: 'src/routes.js', symbol: 'POST /password-resets', task: 'P1-01' },
    { id: 'SEC-16', file: 'src/routes.js', symbol: 'PUT /password-resets', task: 'P1-01' },
  ]);
  assert(ok.code === 0 && ok.json.findings.length === 2 && !ok.json.warnings, `a method and path were refused: ${ok.out}`);
  assert(entryCount(repo) === 2, 'two methods on one path were not kept as two findings');
  const bad = strictRun(repo, 'r2', [{ id: 'SEC-16', file: 'src/routes.js', symbol: 'DELETE /accounts', task: 'P1-01' }]);
  assert(bad.code === 2 && bad.out.includes('DELETE /accounts'), `a route that is not in the file was accepted: ${bad.out}`);
});

check('identity: two checklist IDs in one finding, and the same finding twice, are refused', () => {
  const repo = identityRepo('id-ids');
  const joined = strictRun(repo, 'r1', [{ id: 'PW-03/PW-05', file: 'src/store.js', symbol: 'takeStored', task: 'P2-01' }]);
  assert(joined.code === 2 && joined.out.includes('not one checklist ID'), `a joined ID was accepted: ${joined.out}`);
  const twice = strictRun(repo, 'r1', [{ id: 'SEC-18', file: 'src/store.js', symbol: 'putState', task: 'P2-01' }, { id: 'SEC-18', file: 'src/store.js', symbol: 'putState', task: 'P2-02' }]);
  assert(twice.code === 2 && twice.out.includes('listed twice'), `a repeated finding was accepted: ${twice.out}`);
});

check('identity: a fix reaches its finding by task, even when it names another function', () => {
  const repo = identityRepo('id-task');
  strictRun(repo, 'r1', [{ id: 'ARCH-02', file: 'src/store.js', symbol: 'takeStored', task: 'P2-01' }]);
  const fix = hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--id', 'ARCH-02', '--at', 'src/store.js#putState']);
  assert(fix.code === 0 && fix.json.linkedBy === 'task' && fix.json.recorded.at.symbol === 'takeStored', `the fix was not tied to its finding: ${fix.out}`);
  assert(statusAt(repo, 'src/store.js#takeStored') === 'fixed', 'the finding was not marked fixed');
  assert(entryCount(repo) === 1, `the fix created a second entry (${entryCount(repo)})`);
  const again = strictRun(repo, 'r2', [{ id: 'ARCH-02', file: 'src/store.js', symbol: 'takeStored', task: 'P2-09' }]);
  assert(labelOf(again.json, 'ARCH-02') === 'came-back', `the comeback was not seen: ${again.out}`);
});

check('identity: a fix reaches its finding by task with no --id or --at, and with a different checklist ID', () => {
  const repo = identityRepo('id-task-bare');
  strictRun(repo, 'r1', [{ id: 'SEC-18', file: 'src/store.js', symbol: 'putState', task: 'P2-01' }, { id: 'ARCH-02', file: 'src/store.js', symbol: 'takeStored', task: 'P2-02' }]);
  const bare = hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01']);
  assert(bare.code === 0 && bare.json.recorded.id === 'SEC-18' && bare.json.label.includes('r1/P2-01 SEC-18 src/store.js#putState'), `a bare fix was not recorded: ${bare.out}`);
  const other = hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-02', '--id', 'PROJ-04', '--at', 'src/a.js']);
  assert(other.code === 0 && other.json.recorded.id === 'ARCH-02' && other.json.warnings.some((w) => w.includes('PROJ-04')), `a fix under another ID was not tied to its finding: ${other.out}`);
  assert(statusAt(repo, 'src/store.js#takeStored') === 'fixed' && entryCount(repo) === 2, 'the fix under another ID went to a new entry');
  const none = hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-77']);
  assert(none.code === 2 && none.out.includes('add-finding'), `a fix for an unknown task without a place was accepted: ${none.out}`);
});

check('identity: one task that covers two findings fixes both', () => {
  const repo = identityRepo('id-two');
  strictRun(repo, 'r1', [{ id: 'SEC-18', file: 'src/store.js', symbol: 'putState', task: 'P2-01' }, { id: 'SEC-18', file: 'src/store.js', symbol: 'takeStored', task: 'P2-01' }]);
  const fix = hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01']);
  assert(fix.code === 0 && fix.json.alsoRecorded.length === 1 && fix.json.label.split('\n').length === 2, `both findings were not recorded: ${fix.out}`);
  hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--commit', 'abc1234']);
  const data = JSON.parse(fs.readFileSync(path.join(repo, '.audit', 'history.json'), 'utf8'));
  assert(data.fixes.length === 2 && data.fixes.every((f) => f.commit === 'abc1234'), `recording the fix again lost or doubled a record: ${JSON.stringify(data.fixes)}`);
  assert(statusAt(repo, 'src/store.js#putState') === 'fixed' && statusAt(repo, 'src/store.js#takeStored') === 'fixed', 'one of the two findings is not fixed');
});

check('identity: a finding added after the run was recorded joins that run and can be fixed by task', () => {
  const repo = identityRepo('id-add');
  const early = addFindings(repo, 'r1', 'early', [{ id: 'SEC-18', file: 'src/store.js', symbol: 'putState', task: 'P2-05' }]);
  assert(early.code === 2 && early.out.includes('not recorded yet'), `add-finding ran before the run was recorded: ${early.out}`);
  strictRun(repo, 'r1', [{ id: 'ARCH-02', file: 'src/store.js', symbol: 'takeStored', task: 'P2-01' }]);
  const added = addFindings(repo, 'r1', 'review', [{ id: 'SEC-18', file: 'src/store.js', symbol: 'putState', task: 'P2-05', source: 'review' }]);
  assert(added.code === 0 && added.json.added === 1 && added.json.findings[0].label === 'first-run', `the finding was not added: ${added.out}`);
  const twice = addFindings(repo, 'r1', 'review2', [{ id: 'SEC-18', file: 'src/store.js', symbol: 'putState', task: 'P2-05' }]);
  assert(twice.json.added === 0 && twice.json.findings[0].label === 'already-recorded' && entryCount(repo) === 2, `adding it again changed the history: ${twice.out}`);
  const madeUp = addFindings(repo, 'r1', 'bad', [{ id: 'SEC-18', file: 'src/store.js', symbol: 'the save race', task: 'P2-06' }]);
  assert(madeUp.code === 2, `add-finding accepted a made-up label: ${madeUp.out}`);
  const fix = hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-05']);
  assert(fix.code === 0 && fix.json.linkedBy === 'task' && statusAt(repo, 'src/store.js#putState') === 'fixed', `the added finding could not be fixed by task: ${fix.out}`);
  const label = hist(repo, ['label', '--run', 'r1', '--task', 'P2-01']).out.trim();
  assert(label === 'Codedetective-Fix: r1/P2-01 ARCH-02 src/store.js#takeStored', `label by task printed: ${label}`);
});

// ---- history: carrying findings forward, so nothing an earlier run reported is dropped ----
const resolve = (repo, id, tag, results) => hist(repo, ['resolve-carried', '--run', id, '--results', jsonFile(repo, `${id}-${tag}`, results)]);
const A = { id: 'ARCH-02', file: 'src/store.js', symbol: 'takeStored' };
const B = { id: 'SEC-18', file: 'src/store.js', symbol: 'putState' };
const C = { id: 'ARCH-05', file: 'test/store.test.js', symbol: 'keeps the newest save' };

check('carry: a finding the next run does not find is listed, and stays listed until it has a result', () => {
  const repo = identityRepo('carry-list');
  strictRun(repo, 'r1', [{ ...A, task: 'P2-01' }, { ...B, task: 'P2-02' }]);
  const r2 = strictRun(repo, 'r2', [{ ...C, task: 'P2-01' }]);
  assert(r2.code === 0 && r2.json.carry.count === 2 && r2.json.carry.findings.every((f) => f.lastFound === 'r1'), `the two unfound findings were not carried: ${r2.out}`);
  assert(r2.json.carry.findings[0].tasks[0] === 'r1/P2-01', 'the carried finding does not name its earlier task');
  const r3 = strictRun(repo, 'r3', [{ ...C, task: 'P2-01' }]);
  assert(r3.json.carry.count === 2, `an unresolved finding was dropped by a later run: ${JSON.stringify(r3.json.carry)}`);
  const state = hist(repo, ['carry', '--run', 'r3']).json;
  assert(state.complete === false && state.carried.unresolved === 2 && state.unresolved.length === 2, `carry did not report them as unresolved: ${JSON.stringify(state)}`);
});

check('carry: still there becomes a task in this run; fixed and wrong are closed with a reason', () => {
  const repo = identityRepo('carry-resolve');
  strictRun(repo, 'r1', [{ ...A, task: 'P2-01' }, { ...B, task: 'P2-02' }, { ...C, task: 'P2-03' }]);
  strictRun(repo, 'r2', []);
  const out = resolve(repo, 'r2', 'res', [
    { ...A, result: 'still-there', task: 'P2-11' },
    { ...B, result: 'fixed', note: 'putState now takes the version and rejects a stale one', commit: 'abc1234' },
    { ...C, result: 'wrong', note: 'the test does assert the saved value, two lines below' },
  ]);
  assert(out.code === 0 && out.json.complete === true && out.json.carried.stillThere === 1 && out.json.carried.fixed === 1 && out.json.carried.wrong === 1, `results were not recorded: ${out.out}`);
  assert(statusAt(repo, 'src/store.js#takeStored') === 'open' && statusAt(repo, 'src/store.js#putState') === 'fixed', 'statuses are wrong after resolving');
  const fix = hist(repo, ['record-fix', '--run', 'r2', '--task', 'P2-11']);
  assert(fix.code === 0 && fix.json.linkedBy === 'task' && fix.json.recorded.at.symbol === 'takeStored', `the carried task could not be fixed by task: ${fix.out}`);
  const again = resolve(repo, 'r2', 'res2', [{ ...B, result: 'fixed', note: 'same' }]);
  assert(again.code === 0 && again.json.results[0].result === 'already-resolved' && again.json.carried.fixed === 1, `resolving twice counted twice: ${again.out}`);
  const r3 = strictRun(repo, 'r3', [{ ...B, task: 'P2-01' }, { ...C, task: 'P2-02' }]);
  assert(labelOf(r3.json, 'SEC-18') === 'came-back', `a finding closed as fixed and found again was not a comeback: ${r3.out}`);
  const c = r3.json.findings.find((f) => f.id === 'ARCH-05');
  assert(c.label === 'refuted-before' && c.note.includes('two lines below') && c.judgedIn === 'r2', `a finding judged wrong and found again did not say so: ${JSON.stringify(c)}`);
});

check('carry: the repeat rate is the share of known open problems the run found by itself', () => {
  const repo = identityRepo('carry-rate');
  strictRun(repo, 'r1', [{ ...A, task: 'P2-01' }, { ...B, task: 'P2-02' }, { ...C, task: 'P2-03' }]);
  const r2 = strictRun(repo, 'r2', [{ ...A, task: 'P2-01' }]);
  assert(labelOf(r2.json, 'ARCH-02') === 'still-open' && r2.json.carry.count === 2, `expected one found again and two carried: ${r2.out}`);
  const out = resolve(repo, 'r2', 'res', [{ ...B, result: 'still-there', task: 'P2-02' }, { ...C, result: 'closed', note: 'the test file was replaced by a new suite' }]);
  const repeat = out.json.repeat;
  assert(repeat.foundAgainByThisRun === 1 && repeat.missedButStillThere === 1 && repeat.rate === 0.5, `repeat rate is wrong: ${JSON.stringify(repeat)}`);
  assert(hist(repo, ['carry', '--run', 'r2']).json.repeat.rate === 0.5, 'carry does not report the same repeat rate');
});

check('carry: a bad result list records nothing', () => {
  const repo = identityRepo('carry-bad');
  strictRun(repo, 'r1', [{ ...A, task: 'P2-01' }, { ...B, task: 'P2-02' }]);
  strictRun(repo, 'r2', []);
  const before = fs.readFileSync(path.join(repo, '.audit', 'history.json'), 'utf8');
  const bad = resolve(repo, 'r2', 'bad', [
    { ...A, result: 'still-there' },
    { ...B, result: 'wrong' },
    { id: 'PERF-03', file: 'src/store.js', symbol: 'takeStored', result: 'fixed', note: 'x' },
  ]);
  assert(bad.code === 2 && bad.out.includes('needs the "task"') && bad.out.includes('needs a "note"') && bad.out.includes('no such finding'), `a bad list was accepted: ${bad.out}`);
  assert(fs.readFileSync(path.join(repo, '.audit', 'history.json'), 'utf8') === before, 'a refused list changed the history');
  const madeUp = resolve(repo, 'r2', 'moved', [{ ...A, result: 'still-there', task: 'P2-05', now: { file: 'src/store.js', symbol: 'the stored map race' } }]);
  assert(madeUp.code === 2 && madeUp.out.includes('is not in the file'), `a made-up place was accepted: ${madeUp.out}`);
  const moved = resolve(repo, 'r2', 'moved2', [{ ...A, result: 'still-there', task: 'P2-05', now: { file: 'src/store.js', symbol: 'saves.flush' } }]);
  assert(moved.code === 0 && moved.json.results[0].at === 'src/store.js#saves.flush' && statusAt(repo, 'src/store.js#saves.flush') === 'open', `a moved finding was not followed: ${moved.out}`);
});

// ---- history: how far to trust a run (the two looks, what is probably unfound, the P2 backlog) ----
const trustOf = (repo, id, extra = []) => hist(repo, ['trust', '--run', id, ...extra]);
const many = (prefix, count, extra = {}) => Array.from({ length: count }, (_, i) => ({ id: `${prefix}-${String(i + 1).padStart(2, '0')}`, file: 'src/store.js', symbol: 'putState', task: `P2-${prefix}${i + 1}`, ...extra }));

check('trust: the two looks are counted from the challenge marks, and quality-tool findings stay out of the comparison', () => {
  const repo = identityRepo('trust-looks');
  const findings = [
    ...many('SEC', 5), // the first look only
    { id: 'ARCH-01', file: 'src/store.js', symbol: 'putState', task: 'P2-A1' },
    { id: 'ARCH-02', file: 'src/store.js', symbol: 'putState', task: 'P1-01', challenge: 'also' },
    { id: 'ARCH-03', file: 'src/store.js', symbol: 'putState', task: 'P2-A3', challenge: 'also' },
    { id: 'ARCH-04', file: 'src/store.js', symbol: 'putState', task: 'P2-A4', challenge: 'also' },
    { id: 'PERF-01', file: 'src/store.js', symbol: 'putState', task: 'P0-01', challenge: 'only' },
    { id: 'PERF-02', file: 'src/store.js', symbol: 'putState', task: 'P2-B2', challenge: 'only' },
    { id: 'PERF-03', file: 'src/store.js', symbol: 'putState', task: 'P2-B3', challenge: 'only' },
    ...many('QUAL', 2), // found by tools in Pass 4: not something the challenge looks for
  ];
  const rec = strictRun(repo, 'r1', findings);
  assert(rec.code === 0, `the run was refused: ${rec.out}`);
  const t = trustOf(repo, 'r1').json;
  const c = t.looks.comparable;
  assert(c.first === 9 && c.second === 6 && c.both === 3 && c.missedByFirst === 3, `the two looks were counted wrongly: ${JSON.stringify(c)}`);
  assert(t.looks.p0p1.first === 1 && t.looks.p0p1.second === 2 && t.looks.p0p1.both === 1, `P0 and P1 were counted wrongly: ${JSON.stringify(t.looks.p0p1)}`);
  // Chapman: (9 + 1)(6 + 1) / (3 + 1) - 1 = 16.5 in all, 12 found.
  assert(t.unfound.total === 16.5 && t.unfound.found === 12 && t.unfound.unfound === 5 && t.unfound.low === 0 && t.unfound.high === 12, `the estimate is wrong: ${JSON.stringify(t.unfound)}`);
  assert(t.unfound.basis === 'weak' && t.unfound.foundShare === 0.73, `basis or share is wrong: ${JSON.stringify(t.unfound)}`);
  assert(t.backlog.byPriority.P0 === 1 && t.backlog.byPriority.P1 === 1 && t.backlog.byPriority.P2 === 12, `priorities were not read from the task IDs: ${JSON.stringify(t.backlog)}`);
  assert(t.lines.length === 5 && t.lines[0].includes('found 9 problems') && t.lines[0].includes('3 that it had missed') && t.lines[2].includes('about 5 more') && t.lines[2].includes('rough guide'), `the sentences are wrong: ${JSON.stringify(t.lines)}`);
  assert(![0x2014, 0x2013].some((code) => t.lines.join(' ').includes(String.fromCharCode(code))), 'a sentence contains a long dash');
  const self = trustOf(repo, 'r1', ['--second-look', 'self']).json;
  assert(self.lines[2].includes('same agent') && self.lines[2].startsWith('Still unfound: no estimate') && self.unfound.basis === 'none', `a self-challenge still gave an estimate: ${self.lines[2]}`);
  assert(self.lines[0].includes('Both looks were made by the same agent'), 'a self-challenge was not called out in the two looks line');
});

check('trust: with nothing in common, or nothing from the second look, there is no estimate', () => {
  const repo = identityRepo('trust-none');
  strictRun(repo, 'r1', [...many('SEC', 4), { id: 'PERF-01', file: 'src/store.js', symbol: 'putState', task: 'P2-B1', challenge: 'only' }]);
  const apart = trustOf(repo, 'r1').json;
  assert(apart.unfound.basis === 'none' && apart.unfound.why.includes('in common') && apart.lines[2].includes('no estimate') && apart.lines[2].includes('probably large'), `no overlap still gave an estimate: ${JSON.stringify(apart.unfound)}`);
  const repo2 = identityRepo('trust-none2');
  strictRun(repo2, 'r1', many('SEC', 4));
  const silent = trustOf(repo2, 'r1').json;
  assert(silent.unfound.basis === 'none' && silent.unfound.unfound === undefined && silent.warnings.some((w) => w.includes('"challenge" mark')), `an unmarked run gave an estimate or no warning: ${JSON.stringify(silent)}`);
  // A mark left off can be added afterwards.
  const fixed = addFindings(repo2, 'r1', 'marks', [{ id: 'SEC-01', file: 'src/store.js', symbol: 'putState', task: 'P2-SEC1', challenge: 'also' }]);
  assert(fixed.code === 0 && fixed.json.added === 0, `adding a mark changed the count of findings: ${fixed.out}`);
  const after = trustOf(repo2, 'r1').json;
  assert(after.looks.comparable.both === 1 && after.looks.comparable.first === 4 && !after.warnings, `the added mark was not used: ${JSON.stringify(after.looks)}`);
  const clean = identityRepo('trust-clean');
  strictRun(clean, 'r1', []);
  const none = trustOf(clean, 'r1').json;
  assert(none.unfound.why === 'neither look found a problem' && none.lines[0].includes('Neither look found a P0 or P1') && none.lines[1].includes('nothing to measure'), `an empty run read wrongly: ${JSON.stringify(none.lines)}`);
});

check('trust: seven or more in common is a fair basis, and full overlap leaves nothing estimated', () => {
  const repo = identityRepo('trust-fair');
  strictRun(repo, 'r1', [...many('SEC', 8, { challenge: 'also' }), ...many('ARCH', 2), ...many('PERF', 2, { challenge: 'only' })]);
  const t = trustOf(repo, 'r1').json;
  // (10 + 1)(10 + 1) / (8 + 1) - 1 = 12.4 in all, 12 found.
  assert(t.unfound.basis === 'fair' && t.unfound.total === 12.4 && t.unfound.unfound === 0 && t.unfound.high === 2 && !t.lines[2].includes('rough guide'), `the fair estimate is wrong: ${JSON.stringify(t.unfound)}`);
});

check('trust: the P2 backlog is compared with earlier audits; carried and added findings are not the first look', () => {
  const repo = identityRepo('trust-backlog');
  strictRun(repo, 'r1', [{ ...A, task: 'P2-01' }, { ...B, task: 'P2-02' }, { ...C, task: 'P2-03' }, { id: 'SEC-01', file: 'src/store.js', symbol: 'saves.flush', task: 'P1-01' }]);
  assert(trustOf(repo, 'r1').json.lines[3].includes('3 P2 findings') && trustOf(repo, 'r1').json.lines[3].includes('no earlier audit'), 'the first run compared itself with something');
  strictRun(repo, 'r2', [{ ...A, task: 'P2-01', challenge: 'also' }]);
  const open = trustOf(repo, 'r2').json;
  assert(open.complete === false && open.lines[1].includes('not final'), `an unfinished carry-forward was reported as final: ${JSON.stringify(open.lines)}`);
  resolve(repo, 'r2', 'res', [
    { ...B, result: 'still-there', task: 'P2-02' },
    { ...C, result: 'closed', note: 'the test file was replaced by a new suite' },
    { id: 'SEC-01', file: 'src/store.js', symbol: 'saves.flush', result: 'fixed', note: 'flush now awaits the write' },
  ]);
  addFindings(repo, 'r2', 'review', [{ id: 'PERF-04', file: 'src/store.js', symbol: 'takeStored', task: 'P2-03', source: 'review' }]);
  const t = trustOf(repo, 'r2').json;
  assert(t.complete && t.looks.comparable.first === 1 && t.looks.comparable.second === 1, `carried or added findings were counted as the first look: ${JSON.stringify(t.looks)}`);
  assert(t.backlog.byPriority.P2 === 3 && t.backlog.earlier[0].p2 === 3 && t.lines[3].includes('the same as the audit before (r1)'), `the backlog comparison is wrong: ${JSON.stringify(t.backlog)} ${t.lines[3]}`);
  assert(t.lines[1].includes('found 1 of 2 known open problems') && t.lines[1].includes('repeat rate 50%'), `the repeat rate sentence is wrong: ${t.lines[1]}`);
  const before = fs.readFileSync(path.join(repo, '.audit', 'history.json'), 'utf8');
  trustOf(repo, 'r2');
  assert(fs.readFileSync(path.join(repo, '.audit', 'history.json'), 'utf8') === before, 'trust changed the history file');
});

check('trust: a wrong challenge mark or priority is refused when a run is recorded', () => {
  const repo = identityRepo('trust-bad');
  const bad = strictRun(repo, 'r1', [{ ...A, task: 'P2-01', challenge: 'yes' }, { ...B, task: 'P2-02', priority: 'high' }]);
  assert(bad.code === 2 && bad.out.includes('"challenge" must be') && bad.out.includes('"priority" must be') && !fs.existsSync(path.join(repo, '.audit', 'history.json')), `bad marks were accepted: ${bad.out}`);
  const unknown = trustOf(repo, 'r9');
  assert(unknown.code === 2 && unknown.out.includes('not recorded yet'), `trust ran on a run that was never recorded: ${unknown.out}`);
});

// ---- history: a P2 needs two looks (second-look, held advisory notes, the "out" mark) ----
const runWithNotes = (repo, id, findings, notes) => hist(repo, ['record-run', '--run', id, '--findings', jsonFile(repo, `${id}-f`, findings), '--advisories', jsonFile(repo, `${id}-a`, notes)]);
const secondLook = (repo, id, candidates) => hist(repo, ['second-look', '--run', id, '--candidates', jsonFile(repo, `${id}-c`, candidates)]);
const D = { id: 'SEC-14', file: 'src/store.js', symbol: 'saves.flush' };
const E = { id: 'PERF-07', file: 'src/store.js', symbol: 'takeStored' };

check('second look: a P2 an earlier audit saw is queued, a new one is held, and nothing is written', () => {
  const repo = identityRepo('second-look');
  assert(runWithNotes(repo, 'r1', [{ ...A, task: 'P2-01' }], [B, E]).code === 0, 'the first run was refused');
  const muted = hist(repo, ['set-advisory', '--id', E.id, '--at', `${E.file}#${E.symbol}`, '--status', 'muted', '--note', 'the developer does not want this']);
  assert(muted.code === 0, `muting failed: ${muted.out}`);
  const before = fs.readFileSync(path.join(repo, '.audit', 'history.json'), 'utf8');
  const look = secondLook(repo, 'r2', [A, B, D, E]);
  assert(look.code === 0, `second-look failed: ${look.out}`);
  const by = (x) => look.json.candidates.find((c) => c.id === x.id);
  assert(by(A).seenBefore && by(A).where.includes('a finding of run r1'), `an earlier finding was not recognised: ${JSON.stringify(by(A))}`);
  assert(by(B).seenBefore && by(B).where.includes('an advisory note of run r1'), `an earlier advisory note was not recognised: ${JSON.stringify(by(B))}`);
  assert(!by(D).seenBefore && !by(D).where, `a new candidate was called seen: ${JSON.stringify(by(D))}`);
  assert(!by(E).seenBefore && by(E).muted === true, `a muted note counted as a second look: ${JSON.stringify(by(E))}`);
  assert(look.json.queue === 2 && look.json.hold === 2 && look.json.comparedWith === 'r1', `the totals are wrong: ${JSON.stringify(look.json)}`);
  assert(fs.readFileSync(path.join(repo, '.audit', 'history.json'), 'utf8') === before, 'second-look changed the history file');
  strictRun(repo, 'r2', [{ ...A, task: 'P2-01' }]);
  const late = secondLook(repo, 'r2', [D]);
  assert(late.code === 2 && late.out.includes('before record-run'), `second-look ran after the run was recorded: ${late.out}`);
});

check('second look: held notes are recorded with the look that found them and counted in the trust lines; "out" stays out', () => {
  const repo = identityRepo('held');
  const findings = [
    ...many('SEC', 4), // the first look only, seen by an earlier audit or otherwise exempt
    { id: 'ARCH-02', file: 'src/store.js', symbol: 'putState', task: 'P2-A2', challenge: 'also' },
    { id: 'ARCH-05', file: 'test/store.test.js', symbol: 'keeps the newest save', task: 'P2-T1', challenge: 'out' }, // shown by a tool
  ];
  const notes = [
    { id: 'SEC-18', file: 'src/store.js', symbol: 'takeStored', held: true },
    { id: 'SEC-18', file: 'src/store.js', symbol: 'putState', held: true },
    { id: 'SEC-14', file: 'src/store.js', symbol: 'saves.flush', held: true, challenge: 'only' },
    { id: 'QUAL-12', file: 'src/store.js', symbol: 'putState' }, // a judgment note, not a held finding
  ];
  const rec = runWithNotes(repo, 'r1', findings, notes);
  assert(rec.code === 0, `the run was refused: ${rec.out}`);
  assert(rec.json.advisoryCounts.held === 3 && rec.json.advisories.filter((a) => a.held === 'first').length === 2 && rec.json.advisories.filter((a) => a.held === 'challenge').length === 1, `held notes were not recorded: ${JSON.stringify(rec.json.advisoryCounts)}`);
  const t = trustOf(repo, 'r1').json;
  const c = t.looks.comparable;
  // First look: 4 + 1 both + 2 held. Second look: 1 both + 1 held. The tool-shown finding is in neither.
  assert(c.first === 7 && c.second === 2 && c.both === 1 && c.missedByFirst === 1 && c.held === 3, `the looks were counted wrongly: ${JSON.stringify(c)}`);
  assert(t.lines[0].includes('3 of all these are held as advisory notes until a second, separate look reports them') && t.lines[3].includes('and 3 more held for a second look'), `the held notes are not in the sentences: ${JSON.stringify(t.lines)}`);
  assert(t.backlog.byPriority.P2 === 6, `the backlog should count the six queued findings only: ${JSON.stringify(t.backlog.byPriority)}`);
  // After a self-challenge, a note both looks reported is held and counts for both looks.
  const selfRepo = identityRepo('held-self');
  const selfRec = runWithNotes(selfRepo, 'r1', many('SEC', 2), [
    { id: 'SEC-18', file: 'src/store.js', symbol: 'takeStored', held: true, challenge: 'also' },
    { id: 'SEC-18', file: 'src/store.js', symbol: 'putState', held: true },
  ]);
  assert(selfRec.code === 0 && selfRec.json.advisories.filter((a) => a.held === 'both').length === 1, `a note both looks reported was not recorded as both: ${selfRec.out}`);
  const sc = trustOf(selfRepo, 'r1', ['--second-look', 'self']).json.looks.comparable;
  assert(sc.first === 4 && sc.second === 1 && sc.both === 1 && sc.held === 2, `held notes of a self-challenge were counted wrongly: ${JSON.stringify(sc)}`);
  const bad = strictRun(identityRepo('held-bad'), 'r1', [{ ...A, task: 'P2-01', challenge: 'maybe' }]);
  assert(bad.code === 2 && bad.out.includes('"out"'), `a wrong mark was accepted, or the message does not name "out": ${bad.out}`);
});

check('trust: the number of P0 and P1 findings is compared with the audits before', () => {
  const repo = identityRepo('serious');
  strictRun(repo, 'r1', [{ ...A, task: 'P0-01' }, { ...B, task: 'P1-01' }, ...many('SEC', 2)]);
  assert(trustOf(repo, 'r1').json.lines[4] === 'Serious problems: 2 P0 or P1 findings recorded in this audit. There is no earlier audit to compare with.', `the first audit: ${trustOf(repo, 'r1').json.lines[4]}`);
  strictRun(repo, 'r2', [{ ...B, task: 'P1-01' }]);
  strictRun(repo, 'r3', many('SEC', 3));
  const line = trustOf(repo, 'r3').json.lines[4];
  assert(line.startsWith('Serious problems: no P0 or P1 finding recorded in this audit. That is down from 1 in the audit before (r2).') && line.includes('oldest first: 2, 1.'), `the trend is wrong: ${line}`);
  assert(trustOf(repo, 'r2').json.lines[4].startsWith('Serious problems: 1 P0 or P1 finding recorded in this audit. That is down from 2'), 'the second audit is wrong');
});

check('trust: what the trouble-spot search found stays out of the two looks and is taken off the estimate', () => {
  const base = [...many('SEC', 8, { challenge: 'also' }), ...many('ARCH', 4), ...many('PERF', 6, { challenge: 'only' })];
  const plainRepo = identityRepo('deep-none');
  strictRun(plainRepo, 'r1', base);
  const plain = trustOf(plainRepo, 'r1').json;
  const repo = identityRepo('deep');
  const rec = runWithNotes(repo, 'r1', [...base, { ...B, task: 'P1-01', challenge: 'deep' }], [{ id: 'SEC-14', file: 'src/store.js', symbol: 'saves.flush', held: true, challenge: 'deep' }]);
  assert(rec.code === 0 && rec.json.advisories.filter((a) => a.held === 'deep').length === 1, `the "deep" mark was refused or not kept: ${rec.out}`);
  const t = trustOf(repo, 'r1').json;
  for (const key of ['first', 'second', 'both', 'missedByFirst']) assert(t.looks.comparable[key] === plain.looks.comparable[key], `the search changed "${key}" of the two looks: ${JSON.stringify(t.looks.comparable)}`);
  assert(t.looks.p0p1.first === 0 && t.looks.p0p1.second === 0, `a deep P1 was counted as one of the two looks: ${JSON.stringify(t.looks.p0p1)}`);
  assert(t.looks.deep.found === 2 && t.looks.deep.p0p1 === 1 && t.lines[0].includes('found 2 more problems, 1 of them P0 or P1'), `the search is not reported: ${t.lines[0]}`);
  assert(plain.unfound.unfound === 3 && t.unfound.unfound === 1 && t.unfound.high === plain.unfound.high - 2 && t.unfound.low === Math.max(0, plain.unfound.low - 2), `the estimate still counts what the search found: ${JSON.stringify([plain.unfound, t.unfound])}`);
  assert(!plain.lines.join(' ').includes('trouble spots') && plain.looks.deep === undefined, 'a run with no such search mentions one');
});

// ---- names git quotes or pads, moved and disabled config, and the less common ways to write a skip ----
const TEST_BODY = "test('x', () => { expect(1).toBe(1); });\n";
const ODD_TESTS = ['src/my file.test.js', 'src/t\u00e9st.test.js'];
function guardedRepo(name) {
  const repo = newRepo(name);
  for (const rel of [...ODD_TESTS, 'src/plain.test.js']) write(repo, rel, TEST_BODY);
  write(repo, 'eslint.config.js', 'export default [{ rules: { a: 2 } }];\n// one\n// two\n');
  write(repo, '.husky/pre-commit', '#!/bin/sh\nnpm test\n');
  fs.chmodSync(path.join(repo, '.husky', 'pre-commit'), 0o755);
  commit(repo);
  return { repo, tree: node(repo, CHECK_DIFF, ['--snapshot']).out.trim() };
}

check('check-diff: a skip or a deletion is seen in test files with a space or an accent in the name', () => {
  for (const [i, rel] of ODD_TESTS.entries()) {
    const { repo, tree } = guardedRepo(`diff-odd-${i}`);
    write(repo, rel, `${TEST_BODY}test.skip('y', () => {});\n`);
    const skip = node(repo, CHECK_DIFF, ['--base', tree]);
    assert(skip.code === 1 && skip.out.includes(`${rel}:2 adds a test skip`), `a skip in ${rel} passed: ${skip.out}`);
    fs.rmSync(path.join(repo, rel));
    const gone = node(repo, CHECK_DIFF, ['--base', tree]);
    assert(gone.code === 1 && gone.out.includes(`${rel} test file deleted`), `deleting ${rel} passed: ${gone.out}`);
  }
});

check('check-diff: renaming a guarded config away fails, unless the plan names it', () => {
  const { repo, tree } = guardedRepo('diff-config-move');
  fs.renameSync(path.join(repo, 'eslint.config.js'), path.join(repo, 'eslint.old.js'));
  const bad = node(repo, CHECK_DIFF, ['--base', tree]);
  assert(bad.code === 1 && bad.out.includes('eslint.config.js changes a config file'), `the rename passed: ${bad.out}`);
  assert(node(repo, CHECK_DIFF, ['--base', tree, '--allow', 'eslint.config.js']).code === 0, 'a rename the plan names was rejected');
});

check('check-diff: a git hook made non-executable fails', () => {
  if (isWin) return 'skip';
  const { repo, tree } = guardedRepo('diff-hook-mode');
  fs.chmodSync(path.join(repo, '.husky', 'pre-commit'), 0o644);
  const bad = node(repo, CHECK_DIFF, ['--base', tree]);
  assert(bad.code === 1 && bad.out.includes('.husky/pre-commit'), `the mode change passed: ${bad.out}`);
});

check('check-diff: lines that look like diff headers, and a file replaced by a link, do not hide a later skip', () => {
  const { repo } = guardedRepo('diff-headers');
  write(repo, 'src/plain.test.js', `-- a/old\n${TEST_BODY}`);
  const tree = node(repo, CHECK_DIFF, ['--snapshot']).out.trim();
  write(repo, 'src/plain.test.js', `++ b/notes.md\n${TEST_BODY}test.skip('y', () => {});\n`);
  if (!isWin) { fs.rmSync(path.join(repo, 'src/a.js')); fs.symlinkSync('plain.test.js', path.join(repo, 'src/a.js')); }
  const bad = node(repo, CHECK_DIFF, ['--base', tree]);
  assert(bad.code === 1 && bad.out.includes('src/plain.test.js:3 adds a test skip'), `the skip was hidden: ${bad.out}`);
});

const SKIP_FORMS = ["test.skip.each([1])('y', () => {});", "it['skip']('y', () => {});", 'describe.skip.each`a`("y", () => {});', "xit.each([1])('y', () => {});"];
const FOCUS_FORMS = ["test.only.each([1])('y', () => {});", 'it["only"]("y", () => {});', "fit.each([1])('y', () => {});"];
check('check-diff and evidence: every way to write a skip or a focus marker is seen, and ordinary tests are not', () => {
  const { repo, tree } = guardedRepo('diff-forms');
  for (const [forms, label] of [[SKIP_FORMS, 'adds a test skip'], [FOCUS_FORMS, 'adds a test focus marker']]) {
    for (const form of forms) {
      write(repo, 'src/plain.test.js', `${TEST_BODY}${form}\n`);
      const bad = node(repo, CHECK_DIFF, ['--base', tree]);
      assert(bad.code === 1 && bad.out.includes(label), `passed: ${form}`);
    }
  }
  write(repo, 'src/plain.test.js', `${TEST_BODY}test.each([1])('skip only', () => { expect(list['skip']).toBe(1); });\n`);
  assert(node(repo, CHECK_DIFF, ['--base', tree]).code === 0, 'an ordinary test was rejected');
  write(repo, 'src/plain.test.js', [...SKIP_FORMS, ...FOCUS_FORMS, ''].join('\n'));
  runEvidence(repo, {});
  const hits = JSON.parse(fs.readFileSync(path.join(evidenceDir(repo), 'suppressions.json'), 'utf8'));
  const count = (kind) => hits.filter((h) => h.kind === kind).length;
  assert(count('test-skip') === SKIP_FORMS.length && count('test-only') === FOCUS_FORMS.length, `the evidence scan counted ${JSON.stringify(hits)}`);
});

// ---- the vulnerability checks count as run only when they really gave a result ----
check('evidence: a vulnerability check that failed is never recorded as ran', () => {
  const repo = newRepo('ev-audit');
  write(repo, 'package.json', '{ "name": "selftest" }\n');
  write(repo, 'package-lock.json', '{ "lockfileVersion": 3 }\n');
  const bin = path.join(repo, 'node_modules', '.bin');
  const reply = (name) => `console.log(process.env.SELFTEST_${name}_OUT); process.exit(Number(process.env.SELFTEST_${name}_EXIT));\n`;
  stub(bin, 'npm', reply('NPM'));
  stub(bin, 'osv-scanner', reply('OSV'));
  const rows = (npmOut, npmExit, osvOut, osvExit) => {
    const r = node(repo, EVIDENCE, ['--out', '.audit/runs/selftest/evidence', '--network'], { SELFTEST_NPM_OUT: npmOut, SELFTEST_NPM_EXIT: String(npmExit), SELFTEST_OSV_OUT: osvOut, SELFTEST_OSV_EXIT: String(osvExit) });
    const row = (tool) => r.out.split('\n').find((l) => l.startsWith(`| ${tool} |`)) || '';
    return { npm: row('npm audit'), osv: row('osv-scanner') };
  };
  const good = rows('{"metadata":{"vulnerabilities":{"high":2,"total":2}}}', 1, '{"results":[{"packages":[{"vulnerabilities":[{},{}]}]}]}', 1);
  assert(/\| ran /.test(good.npm) && good.npm.includes('total: 2') && /\| ran /.test(good.osv) && good.osv.includes('vulnerabilities: 2'), `a real result was not recorded: ${JSON.stringify(good)}`);
  const failed = rows('{"message":"request failed","error":{"summary":""}}', 1, '{"results":[]}', 127);
  assert(/\| error /.test(failed.npm) && !/\| ran /.test(failed.osv), `a failed check was recorded as ran: ${JSON.stringify(failed)}`);
  assert(/\| skipped /.test(rows('{}', 1, '{"results":[]}', 128).osv), 'osv-scanner finding no packages was not recorded as skipped');
});

check('history: recovery from git keeps every finding one task fixed, and does not repeat them', () => {
  const repo = identityRepo('h-recover-two');
  strictRun(repo, 'r1', [{ id: 'SEC-18', file: 'src/store.js', symbol: 'putState', task: 'P2-01' }, { id: 'SEC-18', file: 'src/store.js', symbol: 'takeStored', task: 'P2-01' }]);
  const label = hist(repo, ['label', '--run', 'r1', '--task', 'P2-01']).out.trim();
  change(repo, 'src/new.js', 'export const x = 1;\n', `Fix both\n\n${label}`);
  // While the history is there, a fix recorded under a new name must not be recovered a second time.
  hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--renamed', 'src/store.js#putState=src/store.js#saves.flush']);
  const fixes = () => JSON.parse(fs.readFileSync(path.join(repo, '.audit', 'history.json'), 'utf8')).fixes.length;
  hist(repo, ['set-status', '--id', 'SEC-18', '--at', 'src/store.js#takeStored', '--status', 'open']);
  assert(fixes() === 2, `a recorded fix was recovered again (${fixes()} fixes)`);
  fs.rmSync(path.join(repo, '.audit'), { recursive: true, force: true });
  for (const symbol of ['putState', 'takeStored']) {
    const look = hist(repo, ['lookup', '--at', `src/store.js#${symbol}`]).json;
    assert(look.fixes.length === 1 && look.findings.length === 1 && look.findings[0].status === 'fixed', `${symbol} was not recovered: ${JSON.stringify(look)}`);
  }
  const again = hist(repo, ['record-fix', '--run', 'r1', '--task', 'P2-01', '--commit', 'abc1234']);
  assert(again.code === 0 && again.json.alsoRecorded.length === 1 && fixes() === 2, `recording the recovered task again lost a finding: ${again.out}`);
});

check('history: a moved file with an accent or a space in its name is still followed', () => {
  const repo = historyRepo('h-move-odd');
  change(repo, 'src/\u00e9 one.js', 'export function load() {}\n', 'odd name');
  run(repo, 'r1', [{ ...DUP, file: 'src/\u00e9 one.js' }]);
  git(repo, 'mv', 'src/\u00e9 one.js', 'src/\u00fc two.js');
  git(repo, 'commit', '-q', '-m', 'move once');
  git(repo, 'mv', 'src/\u00fc two.js', 'src/\u00f6 three.js');
  git(repo, 'commit', '-q', '-m', 'move twice');
  const out = run(repo, 'r2', [{ ...DUP, file: 'src/\u00f6 three.js' }]);
  assert(labelOf(out, 'QUAL-02') === 'still-open' && out.counts['not-compared'] === 0, `the move was not followed: ${JSON.stringify(out.findings)}`);
});

fs.rmSync(tmp, { recursive: true, force: true });
const failed = results.filter(([, status]) => status.startsWith('FAILED'));
for (const [name, status] of results) process.stdout.write(`${status === 'ok' ? 'ok     ' : status === 'skipped' ? 'skipped' : 'FAILED '} ${name}${status.startsWith('FAILED') ? `\n        ${status.slice(8)}` : ''}\n`);
process.stdout.write(`\n${results.length - failed.length} of ${results.length} checks passed${results.some(([, s]) => s === 'skipped') ? ' (skipped checks need a tool that is not installed here)' : ''}.\n`);
process.exit(failed.length ? 1 : 0);
