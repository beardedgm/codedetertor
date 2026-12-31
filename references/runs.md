# Runs: legacy files, older reports, stale runs and project tools

Housekeeping that applies before the real work of a session starts. Read this when `.audit/` holds files from before runs existed, when a run's report is missing sections of the current template, when an unfinished run may have gone stale, or when the tool check says a project tool will scan `.audit/`.

## Contents
- Legacy files
- Runs in an older report format
- Stale unfinished runs
- Keeping project tools away from `.audit/`

## Legacy files

Before anything else, if `.audit/` holds files from before runs existed (such as `.audit/code-health-report.md`, `.audit/evidence/`, `.audit/plans/`, or loose scripts), move everything except `context.md`, `false-positives.md`, `accepted.md`, `history.json`, `current-run` and `runs/` into `.audit/runs/<date>-0000-legacy/`, using the date the old report was last modified. Mention the move in one line. A legacy run is history only: never resume it or fix from it, and use it for the "since last audit" comparison only where its findings map cleanly to checklist IDs.

## Runs in an older report format

Before resuming, fixing, planning or reporting status on a run, compare its report with the current structure in `references/report-template.md`. If it is missing sections (for example the verdict line, Decisions Needed, Since Last Audit or Checklist Coverage), add them once, in place, before doing anything else. Do not redo finished passes to do it:
- Fill Checklist Coverage from what the report already records: findings and tasks become Finding, recorded safeguards become Passed, recorded not-applicable items become Not Applicable. Any gated item in a finished pass that the old report never recorded an outcome for becomes Unverified ("not recorded in this run's format"); never guess an outcome. Items in passes not yet run stay empty.
- Create `.audit/accepted.md` if it does not exist, and move into it any decisions or won't-fix choices the developer already made in the old report, with their reasons.
- Add any missing task fields (`CHECK_ID`, `SOURCE`, `PLAN`, `VERIFIER`, `DELIVERY`) from what the task already says, leaving a field as "not recorded" rather than inventing it.
- Passed rows written before proof of pass was required keep their outcome and are marked "proof not recorded"; say in the verdict line how many there are. Never invent the proof afterwards.
- A run that finished before the challenge existed stays complete. Record "Challenge: not run (older version)" and add a `CHALLENGE-all` coverage row marked Unverified, so its verdict is "Standard met, with gaps" at best; the next `new` audit includes the challenge.
- A run that finished before earlier findings were carried forward (its Progress section has no `Carried forward:` line) while an earlier run exists stays complete. Record "Carried forward: not run (older version)" and add a `CARRY-all` coverage row marked Unverified, so its verdict is "Standard met, with gaps" at best; the next `new` audit carries them forward.
- A report written before an item was asked as fixed questions (`references/fixed-questions.md` lists them) keeps the outcome it recorded for that item and gets no rows for it in the Fixed Questions table. The same goes for a question added to an item later: the old report gets no row for it. Do not fill them in from memory or from the old findings; the next `new` audit asks the questions.
- Add the "How far to trust it" block under the verdict line from `scripts/history.mjs trust --run <run-id>` when the run is recorded in `.audit/history.json`. A line the script cannot fill for an older run says "not measured by the version that ran the audit"; never work a number out by hand.
- If the report has no Codebase Coverage section, add one that says coverage was not recorded by the version that ran the audit, with a single `COV-all` row marked Unverified. Do not reconstruct coverage from memory.
- Compute the verdict from the result under the current rules (P0 and P1 decide it, and P2 tasks are the backlog), and record in the Progress section that the report was upgraded, on what date, and how many items were marked Unverified because the old format never recorded them.
Say in one line that the report was upgraded. If the upgrade leaves items Unverified that matter, offer to re-run just the pass that covers them.

## Stale unfinished runs

Before resuming, check whether the unfinished run has gone stale: it started more than 3 days ago, or tracked source files have changed since its recorded commit. If so, ask with the question tool whether to resume it or start a new run, and say what changed. Do not guess.

## Keeping project tools away from `.audit/`

`.audit/` is added to `.git/info/exclude` at the start of every session (see "Before anything else" in `SKILL.md`). Git now ignores it, but the project's own tools may not: Prettier and some linters do not read that file, so a project command such as a format check can fail on the audit's own files. When the tool check says so, tell the developer and ask once, with the other setup questions, whether to add the single line `.audit/` to `.prettierignore`. That edits a tracked file, so never do it unasked: on a yes, make exactly that one-line change and say so; on a no, leave it. Record the answer in `.audit/context.md`.
