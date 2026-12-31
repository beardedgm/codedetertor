#!/usr/bin/env node
// codedetective anti-gaming diff check.
// Compares the working tree now against a snapshot taken before the fix started, and flags changes that
// make checks pass by weakening them. Only the fix's own changes are judged: edits the developer had
// already made, and earlier fixes, are part of the snapshot and never blamed on this fix.
//
// Usage (from the repository root):
//   node <skill-dir>/scripts/check-diff.mjs --snapshot
//       Prints a snapshot ID of the whole working tree (tracked and untracked files, minus ignored files
//       and .audit/). Take it before writing any code for a task and record it in the task.
//   node <skill-dir>/scripts/check-diff.mjs --base <snapshot ID or git ref> [--allow <path>]...
//       Judges every change since the snapshot. --allow names a config file the approved plan says will
//       change; config changes not named this way fail.
//
// Read-only for your files: it never touches the working tree, the real index, branches or stashes. It uses
// a temporary index and writes only ordinary git objects. Exit code 1 if any FAIL item is found; REVIEW
// items need a written justification in the task.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = process.cwd();
const args = process.argv.slice(2);
const valueOf = (flag) => {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : null;
};
const allowed = new Set(args.flatMap((a, i) => (a === '--allow' && args[i + 1] ? [args[i + 1].replace(/\\/g, '/').replace(/^\.\//, '')] : [])));

function git(gitArgs, env) {
  const r = spawnSync('git', gitArgs, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: env || process.env });
  if (r.status !== 0) {
    process.stderr.write(`git ${gitArgs.join(' ')} failed: ${(r.stderr || '').trim()}\n`);
    process.exit(2);
  }
  return r.stdout;
}

// Tree object of the working tree as it is now, built in a throwaway index.
function snapshotTree() {
  const index = path.join(os.tmpdir(), `codedetective-index-${process.pid}-${Date.now()}`);
  const env = { ...process.env, GIT_INDEX_FILE: index };
  try {
    const hasHead = spawnSync('git', ['rev-parse', '--verify', '-q', 'HEAD'], { cwd: root }).status === 0;
    git(hasHead ? ['read-tree', 'HEAD'] : ['read-tree', '--empty'], env);
    // Add everything git would track, then drop .audit from this throwaway index. Never name .audit in
    // an exclude pathspec on `git add`: when .audit is git-ignored, which is how the skill sets a project
    // up, git refuses with "paths are ignored by one of your .gitignore files". Ignored files are skipped
    // by `git add` anyway; the `git rm --cached` covers a .audit that is not ignored or was committed.
    // --cached only touches the index, and this index is the temporary one, so no file is deleted.
    git(['add', '-A', '--', '.'], env);
    git(['rm', '-r', '-q', '-f', '--cached', '--ignore-unmatch', '--', '.audit'], env);
    return git(['write-tree'], env).trim();
  } finally {
    fs.rmSync(index, { force: true });
  }
}

if (args.includes('--snapshot')) {
  process.stdout.write(snapshotTree() + '\n');
  process.exit(0);
}

const baseArg = valueOf('--base');
const baseTree = git(['rev-parse', '--verify', `${baseArg || 'HEAD'}^{tree}`]).trim();
const currentTree = snapshotTree();

const norm = (f) => f.replace(/\\/g, '/');
const isTestFile = (f) =>
  /(^|\/)(__tests__|e2e|tests?|spec)\//i.test(f) ||
  /[._-](test|spec)\.[cm]?[jt]sx?$/i.test(f) ||
  /(^|\/)test_[^/]*\.py$|_test\.(py|go)$/i.test(f);
const isDocFile = (f) => /\.(?:md|mdx|txt|rst)$/i.test(f);
const ignoredPath = (f) => f.startsWith('.audit/') || f.includes('node_modules/');

// Config files that can switch checks off. Changing one fails unless the approved plan names it (--allow).
const GUARDED_CONFIG = [
  /(^|\/)[tj]sconfig[^/]*\.json$/,
  /(^|\/)eslint\.config\.[cm]?[jt]s$/, /(^|\/)\.eslintrc[^/]*$/, /(^|\/)\.eslintignore$/,
  /(^|\/)(vitest|vite|jest|playwright|cypress|karma)\.config\.[^/]+$/, /(^|\/)\.mocharc[^/]*$/, /(^|\/)jest\.config[^/]*$/,
  /(^|\/)(pytest\.ini|setup\.cfg|tox\.ini|\.coveragerc|mypy\.ini|\.flake8|ruff\.toml|\.ruff\.toml)$/,
  /(^|\/)\.golangci\.[^/]+$/, /(^|\/)clippy\.toml$/,
  /(^|\/)\.github\/workflows\/[^/]+$/, /(^|\/)\.husky\//, /(^|\/)\.pre-commit-config\.yaml$/,
];
// Manifests mix dependencies with check settings, so changes are flagged for review rather than failed.
const REVIEW_CONFIG = [/(^|\/)package\.json$/, /(^|\/)pyproject\.toml$/, /(^|\/)Cargo\.toml$/, /(^|\/)go\.mod$/];

// Suppressions: always fail without a written reason; with one they are flagged for review.
// The capture group is whatever follows the marker, where a reason would be written.
const SUPPRESSIONS = [
  ['@ts-ignore', /@ts-ignore\b(.*)$/, 'never'],
  ['@ts-nocheck', /@ts-nocheck\b(.*)$/, 'never'],
  ['@ts-expect-error', /@ts-expect-error\b(.*)$/, 'reason'],
  ['eslint-disable', /eslint-disable(?:-next-line|-line)?\b(.*)$/, 'reason', (s) => (s.includes('--') ? s.slice(s.indexOf('--') + 2) : '')],
  ['# noqa', /#\s*noqa\b[:\s\w,]*(?:#(.*))?$/, 'reason'],
  ['# type: ignore', /#\s*type:\s*ignore\b(?:\[[^\]]*\])?(?:\s*#(.*))?$/, 'reason'],
  ['//nolint', /\/\/\s*nolint\b(?::[\w,]+)?(?:\s*\/\/(.*))?$/, 'reason'],
  ['#[allow(...)]', /#!?\[allow\([^)]*\)\](.*)$/, 'reason'],
];
const hasReason = (text) => (text || '').replace(/[^\w\s]/g, ' ').trim().split(/\s+/).filter((w) => w.length > 1).length >= 3;

// Skip and focus markers as test runners accept them: test.skip(, test.skip.each([...])(, it['skip'](, xit.each`...`(.
// The same patterns are in collect-evidence.mjs; change both together.
const CHAIN = String.raw`(?:\.\w+|\[\s*['"]\w+['"]\s*\])*`;
const marker = (names, aliases) => new RegExp(String.raw`\b(?:it|test|describe|context|suite)${CHAIN}(?:\.(?:${names})|\[\s*['"](?:${names})['"]\s*\])${CHAIN}\s*[(\x60]|\b(?:${aliases})${CHAIN}\s*[(\x60]`);
const TEST_SKIP = marker('skip|skipIf|runIf|fixme|todo', 'xit|xdescribe|xtest');
const TEST_FOCUS = marker('only', 'fit|fdescribe');
const FAIL_PATTERNS = [
  ['adds a test skip', TEST_SKIP, true],
  ['adds a test focus marker', TEST_FOCUS, true],
  ['adds a Python test skip', /@pytest\.mark\.(?:skip|skipif|xfail)\b|\bpytest\.skip\s*\(|@unittest\.skip/, true],
  ['adds a Go test skip', /\bt\.Skip(?:Now|f)?\s*\(/, true],
  ['adds a Rust #[ignore]', /#\[ignore\]/, false],
  ['disables TLS verification', /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED|verify\s*=\s*False|InsecureSkipVerify\s*:\s*true/, false],
  ['adds --no-verify or --passWithNoTests', /--no-verify\b|--passWithNoTests\b/, false],
];
const REVIEW_PATTERNS = [['adds an empty catch block', /catch\s*(?:\([^)]*\))?\s*\{\s*\}|except[^:\n]*:\s*pass\s*$/]];
const ASSERTION = /\bexpect\s*\(|\bassert(?:\.\w+|Equal|True|False|Raises)?\s*\(|^\s*assert\s|\.should\b|\bt\.(?:is|true|false|deepEqual|throws|Error|Fatal)\w*\s*\(/g;

const fails = [];
const reviews = [];
const assertionDelta = {};

function scanAdded(file, lineNo, text) {
  if (isDocFile(file)) return;
  for (const [label, re, mode, reasonOf] of SUPPRESSIONS) {
    const m = text.match(re);
    if (!m) continue;
    const reason = reasonOf ? reasonOf(m[1] || '') : m[1];
    if (mode === 'never') fails.push(`${file}:${lineNo} adds ${label} (never allowed; use a typed fix or a reasoned @ts-expect-error)`);
    else if (hasReason(reason)) reviews.push(`${file}:${lineNo} adds ${label} with a written reason; confirm the reason holds`);
    else fails.push(`${file}:${lineNo} adds ${label} without a written reason`);
  }
  for (const [label, re, testOnly] of FAIL_PATTERNS) if ((!testOnly || isTestFile(file)) && re.test(text)) fails.push(`${file}:${lineNo} ${label}`);
  for (const [label, re] of REVIEW_PATTERNS) if (re.test(text)) reviews.push(`${file}:${lineNo} ${label}`);
  if (isTestFile(file)) assertionDelta[file] = (assertionDelta[file] || 0) + (text.match(ASSERTION) || []).length;
}
function scanRemoved(file, text) {
  if (isTestFile(file)) assertionDelta[file] = (assertionDelta[file] || 0) - (text.match(ASSERTION) || []).length;
}
function checkConfig(file) {
  if (allowed.has(file)) return;
  if (GUARDED_CONFIG.some((re) => re.test(file))) fails.push(`${file} changes a config file that can switch checks off; not named in the plan (--allow)`);
  else if (REVIEW_CONFIG.some((re) => re.test(file))) reviews.push(`${file} changes a manifest; confirm no check, script or threshold was weakened`);
}

// The names, modes and kinds of change come from git's NUL-separated list, never from the patch's headers:
// a patch quotes a name with an accent and pads one with a space, and says nothing of a mode change or a
// 100% rename beyond its headers. Each entry of the list is one section of the patch, in the same order
// (two when a file changed type, such as a file replaced by a link).
const DIFF = ['diff', '--no-ext-diff', '-M'];
const sections = [];
const touched = new Set();
const raw = git([...DIFF, '--raw', '-z', baseTree, currentTree]).split('\0');
for (let i = 0; i < raw.length && raw[i].startsWith(':');) {
  const kind = raw[i].split(' ')[4][0];
  const from = norm(raw[i + 1]);
  const moved = kind === 'R' || kind === 'C';
  const to = moved ? norm(raw[i + 2]) : from;
  i += moved ? 3 : 2;
  const file = ignoredPath(to) ? null : to;
  sections.push(file);
  if (kind === 'T') sections.push(file);
  for (const f of [from, to]) if (!ignoredPath(f)) touched.add(f);
  if (kind === 'D' && file && isTestFile(file)) fails.push(`${file} test file deleted`);
  if (kind === 'R' && isTestFile(from) && !isTestFile(to)) fails.push(`${from} -> ${to} moves a test file out of the test paths`);
}

const diff = git([...DIFF, '--unified=0', '--no-color', '--submodule=short', baseTree, currentTree]);
let section = -1;
let current = null;
let inHunk = false;
let newLine = 0;
for (const line of diff.split('\n')) {
  // Lines of a file always start with +, -, a space or a backslash, so this can only be a header.
  if (line.startsWith('diff --git ')) { section += 1; current = sections[section] ?? null; inHunk = false; continue; }
  const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
  if (hunk) { newLine = Number(hunk[1]); inHunk = true; continue; }
  if (!inHunk) continue;
  if (line.startsWith('+')) { if (current) scanAdded(current, newLine, line.slice(1)); newLine++; }
  else if (line.startsWith('-')) { if (current) scanRemoved(current, line.slice(1)); }
  else if (line.startsWith(' ')) newLine++;
}
if (section + 1 !== sections.length) {
  // Never judge a change this script could not read in full.
  process.stderr.write(`could not match the patch to its files (${section + 1} sections, ${sections.length} expected); nothing was judged\n`);
  process.exit(2);
}
for (const f of touched) checkConfig(f);
for (const [file, delta] of Object.entries(assertionDelta)) {
  if (delta < 0) reviews.push(`${file} net assertions removed: ${-delta}; justify each or restore it`);
}

const out = [`Diff check against ${baseArg ? `snapshot ${baseArg}` : 'HEAD (no snapshot given: changes made before this fix are included)'}`];
out.push(fails.length ? `FAIL (${fails.length}):` : 'FAIL: none');
fails.forEach((f) => out.push(`  - ${f}`));
out.push(reviews.length ? `REVIEW (${reviews.length}), each needs a stated justification in the task:` : 'REVIEW: none');
reviews.forEach((r) => out.push(`  - ${r}`));
process.stdout.write(out.join('\n') + '\n');
process.exit(fails.length ? 1 : 0);
