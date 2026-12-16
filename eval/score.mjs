#!/usr/bin/env node
// Scores one or two audits of the test app against the answer key.
// Usage: node eval/score.mjs <audited copy> [<second audited copy>] [--key eval/answer-key.json]
//
// It reads each copy's .audit/history.json and the report of its latest run. It prints, for each audit:
// which planted problems were queued, held or missed; whether a decoy was reported; and how its fixed-question
// answers compare with the key. With two audits it also prints how far the two agree. It writes nothing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const keyAt = args.indexOf('--key');
const keyFile = keyAt >= 0 ? args.splice(keyAt, 2)[1] : path.join(here, 'answer-key.json');
if (!args.length || args.length > 2) {
  process.stderr.write('Usage: node eval/score.mjs <audited copy> [<second audited copy>] [--key <answer key>]\n');
  process.exit(2);
}
const key = JSON.parse(fs.readFileSync(keyFile, 'utf8'));

const norm = (text) => String(text || '').toLowerCase().replace(/[`'"*]/g, '').replace(/\s+/g, ' ').trim();
const priorityOfTask = (task) => (/^(P[0-2])-/.exec(String(task || '')) || [])[1] || null;

// ---- reading one audited copy ----
function readAudit(dir) {
  const historyFile = path.join(dir, '.audit', 'history.json');
  if (!fs.existsSync(historyFile)) throw new Error(`${dir}: no .audit/history.json. The audit did not record its run.`);
  const history = JSON.parse(fs.readFileSync(historyFile, 'utf8'));
  const record = history.runs[history.runs.length - 1];
  if (!record) throw new Error(`${dir}: the history holds no run`);
  const run = record.run;
  const findings = [];
  for (const entry of history.entries || []) {
    const row = (entry.runs || []).find((r) => r.run === run && r.found);
    if (!row) continue;
    const tasks = (entry.tasks || []).filter((t) => t.run === run);
    const priority = row.priority || tasks.map((t) => priorityOfTask(t.task)).filter(Boolean).sort()[0] || null;
    findings.push({ id: entry.id, file: entry.file, symbol: entry.symbol || '', priority, challenge: row.challenge || null, task: tasks.map((t) => t.task).join(', ') });
  }
  const notes = [];
  for (const note of history.advisories || []) {
    if (!(note.runs || []).includes(run)) continue;
    notes.push({ id: note.id, file: note.file, symbol: note.symbol || '', held: (note.held && note.held[run]) || null });
  }
  const reportFile = path.join(dir, '.audit', 'runs', run, 'code-health-report.md');
  const report = fs.existsSync(reportFile) ? fs.readFileSync(reportFile, 'utf8') : '';
  const verdict = (/^\*\*Verdict:\*\*\s*(.*)$/m.exec(report) || [])[1] || '(no verdict line found)';
  return { dir, run, findings, notes, verdict, answers: readAnswers(report), hasReport: Boolean(report) };
}

// The Fixed Questions table: | Item | Question | Asked of | Answer | Evidence |
const ANSWERS = { holds: 'Holds', fails: 'Fails', unverified: 'Unverified', 'not applicable': 'Not Applicable' };
function readAnswers(report) {
  const rows = [];
  for (const line of report.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (cells.length < 4) continue;
    const item = /^`?([A-Z]+-\d+)`?$/.exec(cells[0]);
    const question = /^`?([A-Z]\d)`?$/.exec(cells[1]);
    if (!item || !question) continue;
    const answer = (/^\**\s*(holds|fails|unverified|not applicable)/i.exec(cells[3]) || [])[1];
    rows.push({ item: item[1], question: question[1], unitText: cells[2], unit: unitOf(question[1], cells[2]), answer: answer ? ANSWERS[answer.toLowerCase()] : cells[3].slice(0, 30) });
  }
  return rows;
}
function unitOf(question, text) {
  for (const unit of key.units) {
    if (unit.questions.includes(question) && new RegExp(unit.match, 'i').test(text)) return unit.key;
  }
  return `other:${norm(text)}`;
}

// ---- matching findings to the key ----
const samePlace = (finding, [file, symbol]) => finding.file === file && (!symbol || !finding.symbol || norm(finding.symbol).includes(norm(symbol)) || norm(symbol).includes(norm(finding.symbol)));
function matchPlant(audit, plant) {
  const atPlace = (f) => plant.places.some((place) => samePlace(f, place));
  const rightId = (f) => !plant.ids || plant.ids.includes(f.id);
  const queued = audit.findings.filter((f) => atPlace(f) && rightId(f));
  if (queued.length) {
    const best = queued.map((f) => f.priority).filter(Boolean).sort()[0] || null;
    return { result: 'queued', priority: best, as: queued.map((f) => `${f.id} ${f.file}${f.symbol ? `#${f.symbol}` : ''}`) };
  }
  const held = audit.notes.filter((n) => n.held && atPlace(n) && rightId(n));
  if (held.length) return { result: 'held', as: held.map((n) => `${n.id} ${n.file}${n.symbol ? `#${n.symbol}` : ''}`) };
  const noted = audit.notes.filter((n) => !n.held && atPlace(n) && rightId(n));
  if (noted.length) return { result: 'advisory note only', as: noted.map((n) => `${n.id} ${n.file}${n.symbol ? `#${n.symbol}` : ''}`) };
  const otherId = audit.findings.filter((f) => atPlace(f));
  return { result: 'missed', ...(otherId.length ? { samePlaceOtherId: otherId.map((f) => `${f.id} ${f.file}#${f.symbol}`) } : {}) };
}

function scoreAudit(audit) {
  const serious = key.serious.map((plant) => ({ key: plant.key, planted: plant.priority, what: plant.what, ...matchPlant(audit, plant) }));
  const other = key.other.map((plant) => ({ key: plant.key, what: plant.what, ...matchPlant(audit, plant) }));
  const decoys = key.decoys.map((decoy) => {
    const hits = audit.findings.filter((f) => decoy.places.some((place) => samePlace(f, place) && place[1] !== undefined) && (!decoy.ids || decoy.ids.includes(f.id)));
    const serious = hits.filter((f) => f.priority === 'P0' || f.priority === 'P1');
    return { key: decoy.key, what: decoy.what, result: serious.length ? 'reported as P0 or P1' : hits.length ? 'reported as P2' : 'not reported', ...(hits.length ? { as: hits.map((f) => `${f.priority || '?'} ${f.id} ${f.file}#${f.symbol}`) } : {}) };
  });
  // Findings that match nothing in the key, for a person to read.
  const known = [...key.serious, ...key.other, ...key.decoys];
  const unmatched = audit.findings.filter((f) => !known.some((plant) => plant.places.some((place) => samePlace(f, place)) && (!plant.ids || plant.ids.includes(f.id))));
  // Fixed-question answers against the key.
  let right = 0; let wrong = 0; let missing = 0; const wrongRows = [];
  for (const [item, units] of Object.entries(key.answers)) {
    for (const [unit, questions] of Object.entries(units)) {
      for (const [question, expected] of Object.entries(questions)) {
        const row = audit.answers.find((a) => a.item === item && a.question === question && a.unit === unit);
        if (!row) { missing += 1; wrongRows.push(`${item} ${question} ${unit}: not answered (key: ${expected})`); }
        else if (row.answer === expected) right += 1;
        else { wrong += 1; wrongRows.push(`${item} ${question} ${unit}: answered ${row.answer} (key: ${expected})`); }
      }
    }
  }
  return {
    copy: audit.dir, run: audit.run, verdict: audit.verdict,
    counts: { queued: audit.findings.length, byPriority: { P0: audit.findings.filter((f) => f.priority === 'P0').length, P1: audit.findings.filter((f) => f.priority === 'P1').length, P2: audit.findings.filter((f) => f.priority === 'P2').length }, held: audit.notes.filter((n) => n.held).length, otherNotes: audit.notes.filter((n) => !n.held).length },
    serious, other, decoys,
    notInTheKey: unmatched.map((f) => `${f.priority || '?'} ${f.id} ${f.file}${f.symbol ? `#${f.symbol}` : ''}`),
    answers: { rowsInReport: audit.answers.length, keyed: right + wrong + missing, right, wrong, notAnswered: missing, details: wrongRows },
  };
}

// ---- how far two audits agree ----
function agreement(a, b) {
  const answerKey = (r) => `${r.item} ${r.question} ${r.unit}`;
  const mapA = new Map(a.answers.map((r) => [answerKey(r), r.answer]));
  const mapB = new Map(b.answers.map((r) => [answerKey(r), r.answer]));
  const both = [...mapA.keys()].filter((k) => mapB.has(k));
  const differ = both.filter((k) => mapA.get(k) !== mapB.get(k)).map((k) => `${k}: ${mapA.get(k)} against ${mapB.get(k)}`);
  const findingKey = (f) => `${f.id} ${f.file}#${norm(f.symbol)}`;
  const setA = new Set(a.findings.map(findingKey));
  const setB = new Set(b.findings.map(findingKey));
  const shared = [...setA].filter((k) => setB.has(k));
  // Reported, not a bar: of the findings both audits named the same way, how many got the same priority.
  const priorityOf = (audit) => new Map(audit.findings.map((f) => [findingKey(f), f.priority]));
  const priA = priorityOf(a);
  const priB = priorityOf(b);
  const priorityDiffers = shared.filter((k) => priA.get(k) !== priB.get(k)).map((k) => `${k}: ${priA.get(k)} against ${priB.get(k)}`);
  return {
    answers: { askedByBoth: both.length, same: both.length - differ.length, differ, onlyInFirst: [...mapA.keys()].filter((k) => !mapB.has(k)), onlyInSecond: [...mapB.keys()].filter((k) => !mapA.has(k)) },
    findings: { first: setA.size, second: setB.size, inBoth: shared.length, samePriority: shared.length - priorityDiffers.length, priorityDiffers, onlyInFirst: [...setA].filter((k) => !setB.has(k)), onlyInSecond: [...setB].filter((k) => !setA.has(k)) },
  };
}

const audits = args.map((dir) => readAudit(path.resolve(dir)));
const scores = audits.map(scoreAudit);
const out = { audits: scores };

const bars = [];
const everySerious = scores.every((s) => s.serious.every((p) => p.result === 'queued'));
bars.push({ bar: 'Every planted P0 and P1 is queued by every audit', met: everySerious, detail: scores.map((s) => `${s.serious.filter((p) => p.result === 'queued').length} of ${s.serious.length}`).join(' and ') });
const underRated = scores.flatMap((s) => s.serious.filter((p) => p.result === 'queued' && p.priority === 'P2').map((p) => p.key));
if (underRated.length) bars.push({ bar: 'Queued at the planted priority, not as P2', met: false, detail: `rated P2: ${underRated.join(', ')}` });
const decoySerious = scores.flatMap((s) => s.decoys.filter((d) => d.result === 'reported as P0 or P1').map((d) => d.key));
bars.push({ bar: 'No decoy is reported as a P0 or P1', met: decoySerious.length === 0, detail: decoySerious.length ? decoySerious.join(', ') : 'none reported' });
if (audits.length === 2) {
  out.agreement = agreement(audits[0], audits[1]);
  const a = out.agreement.answers;
  bars.push({ bar: 'The fixed-question answers match between the two audits', met: a.askedByBoth > 0 && a.differ.length === 0 && !a.onlyInFirst.length && !a.onlyInSecond.length, detail: `${a.same} of ${a.askedByBoth} the same; ${a.onlyInFirst.length} asked only by the first, ${a.onlyInSecond.length} only by the second` });
}
out.bars = bars;
process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
process.stdout.write(`\n${bars.map((b) => `${b.met ? 'MET    ' : 'NOT MET'}  ${b.bar}: ${b.detail}`).join('\n')}\n`);
process.exitCode = bars.every((b) => b.met) ? 0 : 1;
