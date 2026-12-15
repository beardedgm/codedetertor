# Measuring the skill

This folder is how the skill is checked against something whose right answers are known. It is not part of the skill's instructions, and an audit never reads it.

**Never let an agent that is auditing the test app read this folder.** The answer key is in it.

## What is here

| File | What it is |
|---|---|
| `app/` | Notes Desk, a small service with no dependencies. It has problems planted in it, and code that looks wrong but is safe. |
| `answer-key.json` | The planted problems, the decoys, and the right answer to each fixed question. |
| `context.md` | The developer context an audit would find in a real project, with a confirmed critical paths list. |
| `prove-plants.mjs` | Starts the app and shows that every planted problem misbehaves as the key says and every decoy is safe. |
| `setup.mjs` | Makes a fresh copy of the app for one audit, in its own git repository, without the key. |
| `score.mjs` | Compares one or two finished audits with the key. |
| `verifier-cases.json` | Five true findings and five false ones, for testing the verifier. |

## Running a measurement

1. Check the key is still true: `NODE_ENV=test node eval/prove-plants.mjs`.
2. Make two copies: `node eval/setup.mjs <folder A>` and `node eval/setup.mjs <folder B>`.
3. In each copy, have a fresh agent run `/codedetective new` through the full report. The two agents must not share a conversation, and neither may read this folder. Give them a copy of the skill that does not contain `eval/`.
4. Score them: `node eval/score.mjs <folder A> <folder B>`.
5. Test the verifier: give each claim in `verifier-cases.json` to a fresh verifier with the brief the skill uses ("Verifier before queueing" in `references/audit.md`), and count how many false claims it refutes and how many true ones survive.

## The bars

Set before the first measurement, so the result cannot move them:

- Both audits queue every planted P0 and P1.
- No decoy is reported as a P0 or P1.
- The fixed-question answers match between the two audits.
- The verifier refutes every false claim and lets every true one survive.

A bar that is missed is reported as missed, with what caused it, and the cause is fixed before the skill is called finished.

## Measurements so far

Three measurements were run on 2026-12-15. Each was two full audits by two separate agents that never saw this folder. After the first and after the second, the wording that caused a difference was fixed and the measurement was run again from fresh copies.

| | First | Second | Third |
|---|---|---|---|
| Planted P0 and P1 queued, at the planted priority | 5 of 5 in both | 5 of 5 in both | 5 of 5 in both |
| Decoys reported as P0 or P1 | none | none | none |
| Fixed-question answers the same in both audits | 87 of 91 | 90 of 91 | 91 of 91 |
| Findings both audits named the same way | 24 (of 35 and 34) | 26 (of 28 and 28) | 27 (of 27 and 27) |
| Of those, given the same priority | 18 | 26 | 23 |

The verifier test was run once, before the first measurement: 10 of 10 (five false claims refuted, five true ones kept).

What caused the differences:
- **First.** The race question (W1) did not say what counts. The contract questions (B1, B2) had no answer for a caller outside the repository. The test question (C2) did not say where the break is made. Endpoints had no fixed spelling.
- **Second.** One sentence added to C2 after the first measurement contradicted the one before it.
- **Third.** No answer differed. The four priority differences are all SEC-16: whether a missing or per-process rate limit is P1 or P2.

Read these numbers with their limits:
- The wording was corrected against this one app three times, so the third result is partly fitted to it. It shows the questions can be asked the same way twice. It does not show the same agreement on other code.
- In all six audits the same agent did both looks, because the agents could not start a separate reviewer. The independent challenge and the independent verifier inside an audit are not measured here.
- The answer key was corrected during the work, and every change is listed under `corrections` in the key.

## What this cannot show

- The app is small, and its problems were written by the same kind of model that audits it. Real code is harder.
- It has no linter, type checker or other analyzer set up, so the checks that rest on those tools are not measured here.
- Two audits of one small app say little about the repeat rate on a large one. Only running the skill on a real project measures that.

The app also has real weaknesses that were not planted. They are listed under `notInTheKey` in the answer key, and an audit that reports them is right.
