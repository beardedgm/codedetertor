#!/usr/bin/env node
// Makes a fresh copy of the test app for one audit: its own folder and git repository, with the developer
// context an audit would find in a real project. The answer key is never copied.
// Usage: node eval/setup.mjs <destination folder>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dest = process.argv[2] && path.resolve(process.argv[2]);
if (!dest) {
  process.stderr.write('Usage: node eval/setup.mjs <destination folder>\n');
  process.exit(2);
}
if (fs.existsSync(dest) && fs.readdirSync(dest).length) {
  process.stderr.write(`${dest} already exists and is not empty\n`);
  process.exit(2);
}
fs.mkdirSync(dest, { recursive: true });
fs.cpSync(path.join(here, 'app'), dest, { recursive: true });
const git = (...args) => execFileSync('git', args, { cwd: dest, stdio: ['ignore', 'pipe', 'pipe'] });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('-c', 'user.name=Notes Desk', '-c', 'user.email=dev@example.com', 'commit', '-q', '-m', 'Notes Desk 0.4.0');
fs.mkdirSync(path.join(dest, '.audit'), { recursive: true });
fs.copyFileSync(path.join(here, 'context.md'), path.join(dest, '.audit', 'context.md'));
process.stdout.write(`${dest}\n`);
