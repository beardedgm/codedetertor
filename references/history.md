# History: tracking findings and fixes across runs

`scripts/history.mjs` keeps `.audit/history.json` so later runs tell what came back, what followed a fix, and what is going in circles. Matching runs by rule in that script rather than by eye.

## Contents
- Blind audit rule
- A finding's identity
- After the challenge: recording a run
- Findings added after the run was recorded
- Advisory note recurrence and muting
- Planning: checking history before changing code
- Remediation and delivery: recording each fix
- Decisions: settling circles and updating status
- Recovery from git

## Blind audit rule

Every audit still examines the whole codebase from scratch. Never read `.audit/history.json` or call `history.mjs` before Phase 0, Passes 1 to 4, and the challenge (`references/challenge.md`) are all written. The only time `history.mjs` is read before an audit ends is `lookup` during planning on an already-complete run.

## A finding's identity

A finding has to be written down the same way every time, or a later run cannot recognise it and a fix cannot be tied to it. Three rules, and the script enforces them:

- **One checklist ID per finding.** Never a joined ID such as `PW-03/PW-05`. A task that fixes two checklist items records two findings with the same `task`.
- **`symbol` is a name that is really in the file:** the function, component, route, test title or key the problem sits in, spelled as the code spells it (`takeStored`, `createDocumentSaves.save`, `keeps the newest save`). Never a label made up for the report (`createMapList-deps`, `the save race`, `PasswordForm and EmailForm`). Leave `symbol` out for a finding about a whole file. One finding names one place.
- **`task` is the finding's task ID in this run** (`P2-07`). It is what ties a fix to its finding: `record-fix` looks the finding up by run and task, so the fix reaches it even when the fix is described under another function, another file or another checklist ID.

`record-run` and `add-finding` check every finding before they write anything. If a symbol is not in its file, the file is not in the working tree, an ID is not one checklist ID, or a finding is listed twice, they stop, list every problem and record nothing. Correct the list and run the command again; never change a finding to make it pass, only its `id`, `file` and `symbol` so that they name the real place. `--lenient` turns the refusals into warnings and is only for a finding about a file that no longer exists.

## After the challenge: recording a run

At the end of Stage 1 (once the challenge is written and every confirmed finding in this run is verified on its own), write the open and confirmed findings of this run as a JSON array to `.audit/runs/<run-id>/scratch/findings.json`:

```json
[
  { "id": "QUAL-02", "file": "src/a.js", "symbol": "helper", "task": "P2-07" }
]
```

Then run (adding `--advisories` when Section 5 has advisory notes):

```bash
node "${CLAUDE_SKILL_DIR}/scripts/history.mjs" record-run --run <run-id> --findings .audit/runs/<run-id>/scratch/findings.json [--advisories .audit/runs/<run-id>/scratch/advisories.json]
```

Use its JSON output to write Section 6 ("Since Last Audit") in `code-health-report.md` and handle each label as follows:

| Label | Meaning and action |
|---|---|
| `circle` | Came back a second time, or fixing A caused B and fixing B brought A back. **Do not auto-queue another fix.** Move it to Section 4 (Decisions Needed) with the chain or comeback count and commits since the fix, so the developer decides how to break the loop (fix differently or settle it). |
| `came-back` | Previously fixed, now back again. Flag as regressed in the queue, rank ahead of other tasks of the same priority, and include `fixedBy` and `changedSince`. |
| `follows-fix` | New finding in code created or changed by an earlier fix. Flag in the queue and Section 6, naming the earlier task and commit. |
| `still-open` | Found in an earlier run and still open. Keep in the queue and Section 6. |
| `new` / `first-run` | Not seen in earlier runs (or the first recorded run). |
| `fixed` | Recorded fixed earlier and not found in this run. |
| `settled` / `accepted` | Recorded as settled or accepted in `.audit/history.json`. Still verify against today's code under "Earlier decisions are re-evaluated" in `SKILL.md`; if the reason no longer holds, raise it to Decisions Needed. |
| `gone` / `not-compared` | Previously open, not found this time with no recorded fix (`gone` if the file still exists; `not-compared` if the file disappeared with no git rename). |

## Findings added after the run was recorded

`record-run` runs once per run. A task created later, from an outside review, a decision, a Probable item that was settled, or a problem found while fixing, is recorded when it is queued:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/history.mjs" add-finding --run <run-id> --findings .audit/runs/<run-id>/scratch/added-<date>.json
```

The file has the same shape, with `task` on every finding and, where it helps, `"source": "review" | "decision" | "fix"`. The output gives each one the same labels as `record-run`. Adding a finding that is already recorded for the run changes nothing except tying the task to it, so it is safe to repeat.

A run recorded by an earlier version of the skill has no task links. Tie them once by running `add-finding --lenient` with that run's findings list and each finding's `task`.

## Advisory note recurrence and muting

Pass `--advisories .audit/runs/<run-id>/scratch/advisories.json` (same `{ "id", "file", "symbol" }` array shape) to `record-run` to track how many independent audits have noticed each advisory nit.

- Advisory recurrence lives in its own `advisories` ledger in `.audit/history.json` — it **never** enters `entries`, `comebacks`, `circle`, the remediation queue, or the `Standard met` verdict.
- An advisory nit absent from a later run simply does not appear in that run's Section 5 (no `gone` tracking).
- Sort Section 5 using `advisories` from `record-run` (most-recurring active items first) and show each item's `Seen` indicator (`1st time`, or `<seenCount>× since <firstSeen>`). Collapse any `muted` advisories into a single summary line at the bottom of Section 5.
- If the developer decides a recurring nit is intentional and doesn't want it surfaced in future Section 5 lists, optionally mute (or later unmute) it:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/history.mjs" set-advisory --id <CHECK-ID> --at <file#symbol> --status <muted|active> --note "<reason>"
```

## Planning: checking history before changing code

During Stages 4 and 7 (before writing any single-task, batch, or P2 group plan), inspect prior findings and fixes for each target symbol or file:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/history.mjs" lookup --at <file#symbol>
```

Check for earlier fixes, comebacks, or `follows-fix` links at that location, and record any relevant history in the plan's Interactions or Risk section so the plan does not repeat a failed approach or undo an earlier fix.

## Remediation and delivery: recording each fix

A fix is recorded against its finding by run and task. Do not retype the finding's checklist ID or place: that is how fixes and findings drifted apart.

Before committing a proven fix, generate its commit trailer:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/history.mjs" label --run <run-id> --task <TASK-ID>
```

That emits one line per finding the task covers, `Codedetective-Fix: <run-id>/<TASK-ID> <CHECK-ID> <file#symbol>`. Put the lines at the end of the commit message (`references/delivery.md`).

Immediately after committing (or under `Delivery: ask`, once Proof of done is met, and again with `--commit <short-sha>` once committed), record the fix:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/history.mjs" record-fix --run <run-id> --task <TASK-ID> --commit <short-sha> [--at <file#symbol>] [--created <file#symbol>]... [--changed <file#symbol>]... [--renamed <old#sym=new#sym>]...
```

Pass `--at` when the change was made somewhere other than where the finding was recorded, `--created` for new files or symbols, `--changed` for other files or symbols the fix modified, and `--renamed` whenever the fix moved or renamed a symbol, so later audits still match it. The output says `"linkedBy": "task"` when the fix reached its finding through the task.

If the script answers that no finding is recorded for the task, the task was created after the run was recorded and never added: add it with `add-finding`, then record the fix. Only for a run with no task links at all does `record-fix` fall back to `--id <CHECK-ID> --at <file#symbol>`, matching by place (`"linkedBy": "location"`); it then ties the task to the entry it matched.

## Decisions: settling circles and updating status

Whenever the developer accepts a finding, settles a circle so it stops looping, or reverses an earlier choice during Stage 3 (or at any decision stop), update `.audit/accepted.md` and sync `.audit/history.json`:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/history.mjs" set-status --id <CHECK-ID> --at <file#symbol> --status <open|accepted|settled> --note "<reason>"
```

Use `settled` for circles the developer chose to stop chasing, `accepted` for accepted findings/decisions, and `open` when reversing a decision back into the queue.

## Recovery from git

If `.audit/history.json` is deleted or missing, `history.mjs` automatically recovers recorded fixes from `Codedetective-Fix:` lines in `git log` on the next call.
