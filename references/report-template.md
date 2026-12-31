# Report Template & Task Schema

## Contents
- Optional developer context file (`.audit/context.md`)
- False positives file (`.audit/false-positives.md`)
- Accepted items file (`.audit/accepted.md`)
- Plan files (`plans/` in the run folder)
- Report structure (`code-health-report.md` in the run folder)
- Since last audit
- External review (findings handed in from outside the audit)
- Challenge (the second, independent look that ends every audit)
- Final report presentation (what is shown in the conversation when the audit ends)
- Milestone and closeout presentations (Stage 5, Stage 6 delta, Stage 9)
- Task schema
- Progress tracking

---

## Optional developer context file

The developer can drop this at `.audit/context.md` to sharpen the investigation. Offer it once if it is missing, then carry on without it. Treat everything in it as a claim to verify.

```markdown
# Project Context
- Project name and purpose:
- Stack (languages, frameworks, database, storage, hosting):
- Repository layout:
- Claimed invariants to verify:
- Known concerns or recent incidents:
- Production services that must never be touched:
- Areas out of scope:
- Release plans (who gets it first, when it opens to everyone, when it takes payments, and any switch that turns these on):
- Network tools allowed (public vulnerability databases): <yes | no>
- Audit without these tools (the developer's choice, with the date): <tool names, or "none">
- `.audit/` added to `.prettierignore` (asked once, only when the project uses Prettier): <yes | no | not needed>
- Delivery: <automatic | ask> (automatic unless the developer said otherwise; told once, before the first fix, on <date>)
- Branch prefix: <codedetective/ | repo convention such as claude/>
- Delivery check (<date>): GitHub and `gh` <yes | no>; default branch <name>; merge method <merge | squash>; auto-merge allowed <yes | no>; required checks <names | none>; checks on pull requests <yes | none>; merging is done by <GitHub's auto-merge | the skill at check points | the developer>

## Critical paths
<Proposed by the audit on <date>, not yet confirmed | Confirmed by the developer on <date>>. Every audit asks the same questions about each one (`references/fixed-questions.md`).

| ID | Path | Starts at | Broken means |
|---|---|---|---|
| CP-01 | <Sign-in> | <server/src/auth/routes.js#login> | <a wrong password is accepted> |
| CP-02 | <Campaign ownership check> | <server/src/campaigns/guard.js#requireOwner> | <another account's campaign can be read or changed> |
```

The skill writes the Critical paths section itself: it drafts the list on the first audit and records the developer's answer. The rows above only show the format; never copy them.

---

## False positives file

Persistent exclusions, read at the start of every invocation. Add an entry whenever a finding is refuted for a reason that will recur. Remove or revise an entry if the code changes so its reason no longer holds.

```markdown
# False Positives
## <Short name>
- Checklist ID: <e.g. QUAL-03>
- Pattern: <what the finding looked like, e.g. "dead export flagged in server/routes/*.js">
- Reason: <why it is not a real issue, e.g. "routes are loaded dynamically by the router index">
- Added: <date>, during <pass or task ID>
```

---

## Accepted items file

Items the developer decided on: an answered Decision Needed, a finding they chose not to fix, or a blocked task they accepted. Read at the start of every invocation and carried across runs, but re-evaluated, never obeyed blindly (see "Earlier decisions are re-evaluated" in `references/decisions.md`): each audit still checks the item, tests its premise against the code, compares the decisions with each other, and raises a Reconsider recommendation when there is evidence that reversing one would better meet the standard. The developer reviews them in the final report, not before the audit. Facts the developer confirmed (Confirmed by developer) are recorded in the run's report, not here, because they can change between audits and are asked again each time.

To prevent formatting drift, overwrite `Last reconfirmed:` with only the single latest date and run instead of appending a growing line, always leave a blank line before every `##` heading, and move reversed or resolved entries to a `## Retired` section (or remove them once fixed) so they are never reconfirmed again.

```markdown
# Accepted

## <Checklist ID>: <short name>
- Where: <path :: symbol>
- Decision: <what the developer chose, in their words>
- Reason: <why>
- Premise to check: <a condition the code can confirm, e.g. "signup requires an invite code", or "none">
- Accepted: <date>, during <run-id> <task or section>
- Last reconfirmed: <date, run-id, or "not yet">
```

---

## Plan files

Approved plans are saved in the current run's `plans/` folder after plan mode, because plan mode's own file does not survive sessions. One file per single-task plan, one per batch.

```markdown
# Plan: <TASK-ID> | batch-<name>
- Approved: <date>
- Against commit: <short hash>
- Tasks (batch only): <ordered TASK-IDs, noting any prerequisites pulled in>
- Pull requests: <how many this plan opens>

| PR | Branch | Title | Tasks | Depends on | Needs from you |
|---|---|---|---|---|---|
| 1 | codedetective/p0-01-invoice-owner | P0-01: check the owner before returning an invoice | P0-01 | none | nothing |
| 2 | codedetective/p1-02-login-rate-limit | P1-02: rate limit login attempts | P1-02 | none | nothing |

## Interactions (batch only)
<shared files or symbols, required order, one fix changing what another must do, combined risk>

## <TASK-ID>: <title>
- Files and symbols: <path :: symbol, per change>
- Changes: <what changes in each>
- Regression test: <file and what it asserts, or how the fix is verified when no test is feasible>
- Verification: <commands>
- Risk: <blast radius and containment>
- Differs from report task: <anything the current code forced to change, or "nothing">
```

The P2 group plan has an overview file, `plans/p2-groups.md`, and one batch file per group in the format above:

```markdown
# Plan: p2-groups
- Approved: <date>
- Against commit: <short hash>
- Re-check: <n still valid, n changed, n resolved by earlier work, n no longer apply>
- Pull requests: <how many this plan opens; one per group>

| PR | Group and branch (`codedetective/<group>`) | Title | Area | Tasks | Files | Depends on | Needs from you |
|---|---|---|---|---|---|---|---|
| 1 | p2-dead-code-server | Remove dead code in the server | server | P2-04, P2-05, P2-09 | 6 | none | nothing |
| 2 | p2-duplication-client | Share the duplicated form logic | client/src/features | P2-01, P2-07 | 4 | PR 1 | nothing |
| 3 | p2-deps-genai | Upgrade the AI client package | server | P2-11 | 2 | none | your approval of the version, and one check with a real key |
```

---

## Report structure

Write `code-health-report.md` in the current run's folder (`.audit/runs/<run-id>/`) with exactly these sections. Append each pass as you finish it, and keep the verdict and sections 7 to 10 current as findings accumulate.

```markdown
# <Project Name>: Code Health & Self-Remediation Plan

## Can I release this?
<The release answer, in the format and by the rules of `references/release.md`. Until the audit is complete: "Not yet: the audit is not finished." Under it, one line for each release check: date, commit, answer.>

**Verdict:** <Audit in progress (Pass N of 4, Challenge, or Carry-forward) | Standard met | Standard met, with gaps | Fixes remaining>: <one line with the evidence and always the P2 backlog, e.g. "no P0 or P1 after a fresh audit and its challenge; 31 of 48 gated items passed, 7 with P2 backlog only, 7 not applicable, 2 confirmed by developer (SEC-15, ARCH-06), 1 accepted and reconfirmed today (SEC-16); P2 backlog 12 open (19 at the last audit); at commit abc123 on 2026-11-06", or open task counts by priority, or "All P0 and P1 findings fixed through commit def456; P2 backlog 12 open; run /codedetective new to confirm the standard is met">

**How far to trust it** (the five lines printed by `history.mjs trust` once the audit is complete, copied as printed; see `references/history.md`):
- Two looks: <what the first look and the challenge each found, and how much they overlapped>
- Found again: <the repeat rate>
- Still unfound: <the estimate, or why there is none>
- P2 backlog: <P2 findings in this audit, against earlier audits>
- Serious problems: <P0 and P1 findings in this audit, against earlier audits>

The verdict line counts tasks and these lines count findings. One task can fix several findings, so the two numbers may differ; where both are shown, say so once.

## 0. Progress
- Run: <run-id>, started <date and time> against commit <short hash>
- Status: <unfinished | complete | abandoned>
- Stage: <1 audit | 2 report | 3 decisions | 4 plan P0 and P1 | 5 fix P0 and P1 | 6 P2 re-check | 7 plan P2 | 8 fix P2 | 9 finished> (stages are defined in `references/flow.md`; update at every stop)
- Previous run: <run-id, or "none">
- Phase 0: <done | in progress | not started>
- Pass 1: <...>
- Pass 2: <...>
- Pass 3: <...>
- Pass 4: <...>
- Challenge: <not started | in progress, areas done: <list> | done on <date>: n areas, n claims, n missed by the first look | self-challenge on <date> (no separate reviewer available) | not run (older version)>
- Trouble spots: <not decided yet | none | <area>: <n> rounds, <n> more P0 or P1, finished; one entry for each | <area>: still finding serious problems after three rounds | not run (no separate reviewer available)>
- Full report presented: <date, or "not yet">
- Decisions: <n waiting on the developer | all answered on date>
- External reviews: <none | date, name, n claims: n confirmed (n missed by the audit), n already in the report, n refuted, n not settled>
- Carried forward: <none | n listed: n still there (now tasks), n fixed, n wrong, n closed, n without a result yet; repeat rate n of m known open problems found by this run itself (x%)>
- Remediation: <n of m tasks done; open tasks by priority (P0 n, P1 n, P2 n); next eligible task ID; the next step and its command>
- Active batch plan: <plans/batch-<name>.md, tasks remaining | none>
- Open pull requests: <none | #n (task or group; checks running, green, or failing), ...>

## 1. Codebase Familiarization & Baseline
- **Git State:** commit hash, working tree status, pre-existing changes.
- **Stack Profile:** exact versions of runtime, frameworks, ODM or driver, build tool, test runner.
- **Architecture Summary:** entry points, module boundaries, main data flows, external services.
- **File Inventory:** every source file in scope, counted by area, taken from the repository itself, and what was left out (generated output, vendored code, lockfiles, binary assets). Section 10 tracks what has been examined.
- **Threat Model:** trust boundaries (where untrusted data enters) and assets (what is worth stealing or breaking).
- **Context Verification:** each developer-supplied claim marked verified, false, or unverifiable.
- **Applicability Map:** items that apply, items Not Applicable (with reasons, by ID), conditional sections that apply, project-specific hypotheses added, stack reference files loaded.
- **Evidence Baseline:** the evidence script summary (tools run, tools missing, tools skipped and why, key counts). Each tool that is not installed is listed with the checklist items it leaves unproven and how to get it, plus whether the developer chose to audit without it; never install one during reconnaissance.
- **Baseline Checks:** build, type check, lint and test commands that were safe to run, with results. Separate pre-existing failures from audit limitations, and list commands skipped for isolation reasons.

## 2. Verified Safeguards
Existing defenses confirmed working, with file locations and the checklist ID each satisfies.

## 3. Probable & Unverified Findings
For each:
- **Checklist ID, Topic & File Location:**
- **Tier:** Probable | Unverified
- **Would be:** for a Probable item, the priority it would have if confirmed (P0, P1 or P2).
- **Observed Indicator:** why it was flagged.
- **Next Step:** the specific command, trace or environment that would confirm or dismiss it.

Both tiers are recorded as Probable or Unverified in Checklist Coverage. An Unverified item, and a Probable item that could be P0 or P1, count against the verdict: the best it can be is Standard met, with gaps, until the item is settled. A Probable item that could be P2 at most is listed with the P2 backlog as suspected and does not hold the verdict.

## 4. Decisions Needed
**New decisions.** Questions only the developer can answer: a business choice the right fix depends on, a blocked task, or a fact the code cannot show. For each: the checklist ID, what was found, the choice or fact needed, and the options with their trade-offs. Once answered, record the outcome here and in Checklist Coverage: a task, Accepted (and an entry in `.audit/accepted.md`), Confirmed by developer, or a Finding if the developer says something is missing.

**Earlier decisions.** Every decision carried forward in `.audit/accepted.md`, reviewed against today's code and against each other. List **Reconsider** recommendations and conflicts first; a Reconsider also gives what changed, the evidence, and the fix and its rough cost. The rows below are format examples only:

| ID | Decision and date | Reason given | What the code says now | Conflicts with | Recommendation |
|---|---|---|---|---|---|
| SEC-16 | No signup rate limit, 2026-08-02 | Invite-only beta | Contradicted: public signup route added in server/routes/auth.js | none | Reconsider: add the limit (small, one middleware) |
| PERF-08 | No graceful shutdown, 2026-09-10 | "We only ever run one instance" | Cannot tell from the code | ARCH-04 decision of 2026-10-20 added a second instance | Conflict: which is true? |
| QUAL-02 | Keep the two export helpers, 2026-07-15 | They change for different reasons | Still holds | none | Keep |

Record the developer's answer for each (kept, reversed, or updated) with the date, here and in `.audit/accepted.md`. One they do not answer stays in force, marked "carried forward, not reconfirmed".

## 5. Advisory Notes
First, under **Held for a second look**, every confirmed P2 that only one look has reported so far (`references/audit.md`): the checklist ID, location, which look reported it, the evidence, and `Seen`. Say plainly that these are confirmed problems waiting for a second look, not opinions, and that the developer may promote any of them.

Then the judgment findings from Pass 4, plus sub-bar or `Partial` observations from Passes 1 to 3 or the Challenge. Order active notes by `Seen` count descending (from `history.mjs record-run --advisories`), then hot files first. For each: the checklist ID, location, `Seen` (`1st time`, or `<n>× since <first-run>`), the issue, the concrete simpler alternative, and its rough diff size. Collapse any `muted` notes into one summary line at the bottom (`<n> muted recurring notes; unmute with history.mjs set-advisory`). These never count against the verdict; the developer may promote any into the queue as P2.

## 6. Since Last Audit
Only when there is a previous run; on a first run keep the heading and write "No earlier run." After the challenge finishes, run `scripts/history.mjs record-run` (`references/history.md`) so runs match deterministically by checklist ID, symbol, git renames and recorded fix renames (never by line numbers). Summarize its output:
- **Circle:** came back a second time, or fixing A caused B and fixing B brought A back. Route to Section 4 (Decisions Needed) with the chain or comeback count and commits instead of queuing another fix.
- **Came back (Regressed):** recorded fixed in an earlier run, found again now (`fixedBy` and `changedSince`). Flag in the queue and rank ahead of other tasks of the same priority.
- **Follows a fix:** new finding in code created or changed by an earlier fix (name the task and commit).
- **Still open:** found in both runs.
- **New:** found now, not in earlier runs.
- **Fixed:** recorded fixed earlier, not found now.
- **Settled / Accepted:** carried status from `.audit/history.json`, re-verified against today's code.
- **Judged before:** an earlier run re-checked it by name and judged it wrong or closed it, and this run found it again (`refuted-before`, `closed-before`). Say what the earlier reason was and whether it still holds.
- **Carried forward:** reported by an earlier run, no fix recorded, and not found by this run's own look. Each is re-checked by name and listed with its result (`references/history.md`):

| Finding | From | Result | Task now, or what shows it |
|---|---|---|---|
| SEC-18 src/store.js#putState | 2026-12-02-0713/P2-14 | Still there | P2-31 (not found by this run's own look) |
| ARCH-02 src/store.js#takeStored | 2026-12-02-0713/P2-09 | Fixed | takeStored now checks the version (abc1234) |

- **Repeat rate:** one line from `resolve-carried`: "This run found 6 of 60 known open problems by itself (repeat rate 10%)." Never leave it out, and never soften a low one.

## 7. Top Systemic Risks
Up to five highest-impact Confirmed risks. If fewer than five meet the bar, list only those.

## 8. Ordered Remediation Queue
Tasks in the schema below: P0, then P1, then the P2 backlog. P0 and P1 decide the verdict; the P2 backlog is counted in it and never holds it back.

## 9. Checklist Coverage
One line per gated item (every checklist item except `QUAL-11` to `QUAL-16`, plus loaded stack items, `GAP` rows and `COV` rows), plus any `PROJ-NN` findings, so the verdict can be checked. The rows below are format examples only:

| ID | Outcome | What was examined and what it showed, or why |
|---|---|---|
| SEC-01 | Passed | Verified Safeguard. Read server/auth.js and all 3 `res.cookie` calls in the server: the session cookie is set HttpOnly, Secure, SameSite=Lax in each |
| SEC-20 | Not Applicable | No LLM features |
| SEC-03 | Finding | P0-01 |
| QUAL-06 | Backlog | P2-04, P2-05 |
| SEC-15 | Confirmed by developer | Developer, 2026-11-06: "Sentry alerts page me on auth error spikes" |
| SEC-16 | Accepted, reconfirmed 2026-11-06 | No signup rate limit: invite-only beta; premise checked, signup still requires an invite code |
| MONGO-02 | Passed | Read all 14 files in server/routes: every query filter is built from picked fields, and none passes `req.body` or `req.query` through |
| QUAL-04 | Passed | Circular import check ran (status `ran`): 0 cycles, in the evidence folder |
| GAP-Supabase | Unverified | No stack reference; checked against the general checklists only |

Rows cover every gated checklist item, every non-advisory item of each loaded stack reference, one `GAP-<technology>` row per detected technology with no stack reference, one `COV-<area>` row per area or file left unexamined (section 10), and a `CHALLENGE-<area>` row for any area the challenge did not cover (section 12). Outcomes: Passed (a Verified Safeguard or nothing found by a check the row describes), Not Applicable, Confirmed by developer (with what they said and the date), Accepted (with the reason), Backlog (only P2 tasks, or confirmed P2s held for a second look, are open against the item, with their IDs), Finding (an open P0 or P1 task, with task or section reference), Probable (with the next step that would settle it and the priority it would have), Unverified (with the blocker), Decision Needed. An item with both a P2 task and a P0 or P1 task is a Finding. When more than one outcome fits an item, the first of these that fits is its outcome: Finding, Unverified, Probable, Decision Needed, Backlog. An item whose only open problem is a note held for a second look (section 5) is Backlog, and its row says so ("Backlog; 1 held note"). The verdict counts come from this table.

**Fixed Questions.** Under the coverage table, one row for every question of every fixed-question item, for every unit it is asked of (`references/fixed-questions.md`). The item's row in the coverage table is worked out from these.

| Item | Question | Asked of | Answer | Evidence |
|---|---|---|---|---|
| ARCH-05 | T1 | server tests (`npm test`) | Holds | `evidence/suppressions.json`: no skip or focus marker |
| ARCH-05 | T3 | browser tests (`npm run e2e`) | Unverified | needs a running API; not run here |
| ARCH-05 | C2 | CP-02 Campaign ownership check | Fails | P2-07: no test fails when the check is removed |
| SEC-18 | W1 | CP-05 Save a campaign | Holds | conditional write on `version` (`server/src/campaigns/service.js` L88) |
| SEC-18 | J1 | job: nightly storage recount (`server/src/jobs/recount.js#run`) | Fails | P1-03: no lease; two instances both run it |
| SEC-18 | E1 | saver: board autosave (`client/src/board/autosave.js#flush`) | Fails | P1-05: nothing is kept while the save is on its way |
| SEC-16 | A1 | endpoint: POST /password-resets (`server/src/routes/auth.js`) | Fails | P1-04: no limiter before the mail is sent |
| SEC-16 | A2 | endpoint: POST /password-resets (`server/src/routes/auth.js`) | Fails | P1-04: follows A1 |
| ARCH-02 | B1 | CP-04 Plan change by webhook | Not Applicable | the caller is the payment provider; its code is not in the repository |

Answers are Holds, Fails, Unverified, or Not Applicable where the item names the case. Several failed questions of one item that are pinned to the same place share one task.

Under the table, one line for each kind of unit found by search, with the search and the count, for example "Locks and leases: each lock name passed to `withLease` (`server/src/lib/lease.js`): 4 found".

A Passed row is a claim someone may try to break, so it carries its proof of pass: what was examined (the files or areas read, or the tool and its result) and the fact that makes the item pass. A row that says only "checked" or "nothing found" is not a pass; record it as Unverified with the reason.

## 10. Codebase Coverage
Shows that the audit examined the whole repository, so "we looked at everything" can be checked. Update it as each pass finishes. The rows below are format examples only:

- Inventory: <n> source files in scope across <m> areas, from `git ls-files` at commit <short hash>. Left out: <generated output, vendored code, lockfiles, binary assets, with paths>.
- Examined: <n of n> files read in this run.

| Area | Files | Read | Passes that examined it | Not examined, and why |
|---|---|---|---|---|
| server/routes | 24 | 24 | 1, 2, 3, 4 | - |
| client/src/legacy | 40 | 0 | none | Session ended before it was reached; COV-client-legacy is Unverified |

Every file in the inventory is read at least once, and every pass considers every area. Anything left unexamined when the run ends is listed here with the reason and gets a `COV-<area>` row in section 9 marked Unverified.
## 11. External Review
Only when the developer has handed in findings from outside (`/codedetective review`). One block per review: its name, date, where the saved copy is, and counts by result.

| EXT | Claim, in one line | Checklist ID | Result | Missed by the audit | Task or reason |
|---|---|---|---|---|---|
| EXT-01 | Password reset tokens never expire | SEC-01 | Confirmed | Yes: Pass 1, SEC-01 | P1-07 |
| EXT-02 | No rate limit on login | SEC-16 | Already in the report | No | P1-02 |
| EXT-03 | SQL injection in search | SEC-07 | Refuted | No | The query is parameterized: server/routes/search.js, line 41 |

A claim is checked against the code before it gets a result; the outside reviewer's word is never the evidence.

## 12. Challenge
The second, independent look that ends every audit (`references/challenge.md`). First one row per area:

| Area | Files read | Reviewer | Claims | Missed by the first look | Already in the report | Refuted | Advisory only | Not settled |
|---|---|---|---|---|---|---|---|---|
| server/routes | 14 of 14 | separate | 5 | 1 | 2 | 2 | 0 | 0 |
| client/src | 96 of 96 | separate | 2 | 0 | 1 | 1 | 0 | 0 |

When there were trouble spots, one row per area and round:

| Trouble spot | Round | New P0 or P1 | Other results | Next |
|---|---|---|---|---|
| client/src/saving | 1 | 2 (CH-31, CH-33) | 1 refuted | another round |
| client/src/saving | 2 | 0 | 1 held P2 | finished |

Then every claim:

| CH | Claim, in one line | Checklist ID | Result | Task or reason |
|---|---|---|---|---|
| CH-01 | The export route returns any user's invoices by ID | SEC-03 | Confirmed, missed by the first look (Pass 1, SEC-03) | P0-02 |
| CH-02 | Search query built by string concatenation | SEC-07 | Refuted | The query is parameterized: server/routes/search.js, line 41 |

"Reviewer" is "separate" for a fresh subagent that never saw the audit, or "same agent" for a self-challenge. A claim is verified against the code before it gets a result; the challenger's word is never the evidence.

## 13. Run Closeout
Written when the run reaches Stage 9 (Finished), once every queued fix is resolved or accepted and all run pull requests are merged:
- **Completed:** <date>, through commit `<short hash>` (after merging all run PRs).
- **Scorecard:** P0 (<n> opened -> <n> fixed, <n> accepted/settled); P1 (<n> -> ...); P2 (<n> -> <n> fixed, <n> resolved during P2 re-check, <n> accepted/settled).
- **Analyzer baseline vs. final:** key tool counts from baseline `evidence/summary.*` vs. the final `after-*` check.
- **Pull requests merged:** `#<n>` (<branch>, <tasks/group>, merge `<short hash>`), ...
- **Remaining gaps toward `Standard met`:** <none, or Unverified tools / Probable items / open Decisions>.
- **Section 5 Advisory Spotlight:** <none qualified, or list of items shown with developer choice: promoted to P2 / muted / skipped>.
```

---

## Final report presentation

When the audit is complete, show this in the conversation, in this order. It is the whole picture the developer decides from, so list every queued task and never cut it down to highlights. Keep each row short; the full traces and tool excerpts stay in the report file.

1. **Can I release this?** The release answer with its launch list, as written in the report (`references/release.md`). It comes first because it is what the developer came to find out.
2. **Verdict:** the verdict line, then **How far to trust it**: the five lines from `history.mjs trust`, as printed, each on its own line. Never drop one, and never reword a poor number into a better-sounding one.
3. **At a glance:** task counts by priority (P0, P1, and the P2 backlog), how many confirmed P2s are held for a second look, what the challenge did (areas challenged, claims returned, and how many proven problems the first look had missed), how many items are Probable or Unverified, how many decisions are waiting on the developer, how many advisory notes there are (naming how many recurred if `advisoryCounts.recurring > 0`, e.g. "12 advisory notes, 3 recurring"), and what was examined: the four passes, the stack references loaded, and how many source files were read out of the inventory (for example "412 of 412 files").
4. **P0 Critical**, then **P1 High**, then **P2 backlog:** one table for each, with every task in queue order. A priority with no tasks says "None". Above the P2 table, say in one line that these are real and worth fixing but do not hold the verdict.

   | Task | What is wrong | Where | Evidence |
   |---|---|---|---|
   | P0-01 (SEC-03) | Any signed-in user can read another tenant's invoices | server/routes/invoices.js :: getInvoice | Trace: the request's ID reaches `Invoice.findById` with no owner check. Verifier could not refute it. |

   The row above is a format example only. Mark a task that came from the challenge with "(challenge)" after its ID. "What is wrong" is one plain sentence a developer outside the project would understand. "Evidence" names the kind of proof and its key fact: the tool and what it reported, the trace's source and sink, the failing test, or the measurement.
5. **Not proven yet:** every Probable and Unverified item, with its ID, what was seen, and the step that would settle it.
6. **Waiting on you:** every Decision Needed and every question only the developer can answer, each with the choice or fact needed. Then **your earlier decisions**, as the table from section 4: each one with what the code says now, any conflict with another decision, and a keep or reconsider recommendation, Reconsider and conflicts first.
7. **Not checked:** any files or areas that were not examined and why; each tool that was missing or skipped, with the checklist items it left unproven and how to get it (from the evidence summary); checks that did not happen; and technologies checked only against the general checklists.
8. **Where the full report is:** the path to `code-health-report.md`, and one line saying that nothing has been changed and nothing will be planned or fixed until they ask.

Record the date in the Progress section ("Full report presented"). If the conversation ends before the developer has seen it, present it again when they next run `/codedetective` or `/codedetective resume`.

---

## Milestone and closeout presentations

Use these concise formats alongside the next-step question (`references/flow.md`) so the developer always sees where the run stands and gets explicit confirmation when a tier or the full run finishes.

### Stage Progress Banner
Shown at the top of every stop (Stages 2 to 9) and on `resume` or `status` (`✓` done or skipped, `●` current with running tally when relevant, `○` upcoming):

```text
Run <run-id> · Stage <N> of 9 (<Stage Name>)
[✓ Audit] → [✓ Report] → [✓ Decisions] → [✓ Plan P0/P1] → [● Fix P0/P1 (2/3)] → [○ P2 Re-check] → [○ Plan P2] → [○ Fix P2] → [○ Closeout]
```

### Stage 5: P0/P1 Milestone Report
Shown once every P0 and P1 task is resolved or accepted (or skipped straight to P2 if none existed):

1. **Stage Progress Banner** (`Stage 5 of 9 · P0/P1 Complete`).
2. **P0/P1 Milestone:** plain confirmation ("All `<n>` P0 and `<m>` P1 findings from run `<run-id>` are fixed and proved"), with a compact PR table (`Task | PR | Status (merged / open + checks) | Commit`).
3. **The verdict now:** "All P0 and P1 findings fixed through commit `<short hash>`; P2 backlog `<n>` open; run `/codedetective new` to confirm the standard is met", with one sentence on why only a fresh audit earns Standard met: the fixes changed code the audit never saw.
4. **Next, the release check:** the launch list is done, so `/codedetective release` checks the fixes and everything that changed, and gives the release answer. Then what still stands between this run and Standard met, which a release does not wait for: any Unverified tools, Probable items that could be P0 or P1, open Decisions, or self-challenge limits; or "Nothing but the confirming audit."
5. **Baseline-to-current analyzer delta:** key tool counts from `evidence/summary.*` vs. latest `evidence/after-*` run.
6. **P2 backlog:** count of open P2 tasks, explicitly flagging any multi-run `still-open` P2s from Section 6, and one line saying they do not hold the verdict and are carried into the next audit if left.
7. **Open Decisions (if any):** items still waiting in Section 4, followed by the next-step question (`Check that it is ready to release` via `/codedetective release`, `Work on the P2 backlog` via `/codedetective plan P2`, `Decisions`, or `Stop`).

### Stage 6 → 7: P2 Re-check Delta
Placed right above the P2 group PR table when presenting `plans/p2-groups.md`:

> **P2 Re-check Delta:** `<n>` P2 tasks re-checked against post-P0/P1 code: `<n>` still valid, `<n>` updated, `<n>` already resolved by earlier work (`<TASK-IDs>`), `<n>` no longer apply; grouped into `<k>` pull requests. Multi-run `still-open` P2s: `<none, or IDs (seen across N runs; fix in this batch or accept)>`.

### Stage 9: Run Closeout Report
Shown once every queued finding is resolved or accepted and all run pull requests are merged, and persisted under `## 13. Run Closeout` in `code-health-report.md`:

1. **Stage Progress Banner** (`Stage 9 of 9 · Finished`).
2. **Remediation Complete:** plain confirmation ("Run `<run-id>` remediation complete through commit `<short hash>`; every queued finding is fixed or settled and all run PRs are merged") and one sentence explaining why `/codedetective new` confirms **`Standard met`** against the newly merged codebase.
3. **Scorecard (Baseline → Finish):**

   | Category | Opened | Fixed | Resolved at re-check | Accepted / Settled | Remaining |
   |---|---|---|---|---|---|
   | P0 Critical | `<n>` | `<n>` | `-` | `<n>` | `0` |
   | P1 High Drag | `<n>` | `<n>` | `-` | `<n>` | `0` |
   | P2 Hygiene | `<n>` | `<n>` | `<n>` | `<n>` | `0` |

   Include one line of baseline vs. final analyzer counts.
4. **Merged PR Ledger:** every PR of the run (`PR # | Target (Task / Group) | Merge commit`).
5. **Remaining Gaps Toward `Standard met`:** any Unverified tools, Probable items, open Decisions, or self-challenge limits; or `"None: ready for confirming audit."`
6. **Optional Section 5 Advisory Spotlight (opt-in, zero minimum):** show at most **3 to 5 unmuted advisory notes** that either recurred across runs (`Seen ≥ 2×`) or gained concrete new leverage from this run's fixes. Never invent or pad items; if none qualify, state `"No recurring or newly actionable advisory notes."`

   | ID | Location | Seen | Why reconsider now | Rough diff |
   |---|---|---|---|---|
   | `<QUAL-NN>` | `<file :: symbol>` | `<3× since 2026-11-18>` | `<Recurring across 3 audits / adjacent file refactored in PR #N>` | `<~15 lines>` |

7. **Report path & next-step choices:** path to `code-health-report.md`, then the Stage 9 question (`Check that it is ready to release` via `/codedetective release`, or `Confirm with a new audit` via `/codedetective new` when that is done, `Promote or mute Section 5 spotlight items` when rows are listed, or `Stop`).

---

## Task schema

Order tasks topologically: prerequisites (shared contracts, security boundaries) before the changes that depend on them. Keep each task to one reviewable diff, roughly a handful of files; split anything bigger. Formatting or style changes are always their own task.

Priorities, by reachable consequence:
- **P0 Critical:** demonstrated security boundary failure, proven data loss or corruption in ordinary use, severe service failure.
- **P1 High Drag:** substantial usability degradation, measured performance bottleneck, a confirmed race condition whose result is lost or doubled data, money or access, a security control that is missing or weak where an attacker needs one more thing to turn it into a breach (a stolen database, many guesses, a second fault).
- **P2 Hygiene & Architecture:** type strictness, contract parity, dead code, duplication, modernization, preventive maintenance.

**Rare does not make permanent harm small.** A confirmed way to destroy for good what people had stored, let someone into another person's data, or take money that is not given back is never below P1, however unlikely the timing. Say how unlikely in the scenario. Rarity lowers a priority only when the harm can be undone, or is no more than the last few moments of someone's work. A fault in what should save the day (a backup that is reported good and is not) is judged by what it would fail to save. The launch list is decided the same way (`references/release.md`), so a finding that belongs on it is at least P1.

The block below is a format template only. Do not report it, and do not assume any file, function or bug it implies exists. Always keep each task block in this multi-line format (never squash fields onto single pipe-delimited lines, so status tracking and automated parsing stay intact).

```task
[TASK-ID]: <P0-01 | P1-01 | P2-01>
TITLE: <Concise, action-oriented title describing the remediation>
STATUS: <Confirmed | Preventive>
PRIORITY: <P0 | P1 | P2>
PROGRESS: <Queued | Planned | In progress | Done | Resolved: reason | Blocked: reason>
PLAN: <plans/<file>.md in the run folder once a plan is approved, or "none">
DELIVERY: <not delivered | branch <name>, commit <short hash> | PR #<n> open, merges by <GitHub auto-merge | the skill | the developer> | PR #<n> merged <short hash> | PR #<n> blocked: <reason>>
CHECK_ID: <Checklist ID, e.g. SEC-03, or PROJ-NN for a project-specific finding>
SOURCE: <"audit" | challenge (<area>, CH-NN) | trouble spot search (<area>, round <n>, CH-NN) | fix (found while planning or fixing <TASK-ID>) | carried (from <run-id>/<TASK-ID>) | external review (<name>, <date>, EXT-NN); in every case the evidence below is what the audit gathered itself>
SUBSYSTEM: <Comma-separated list of affected areas>
STANDARD: <Security: OWASP Top 10:2025 category and ASVS 5.0 chapter. Others: the source tag on the checklist item (a CWE ID or named practice from sources.md). PROJ-NN: the closest source, or "none">
TARGET_SYMBOLS:
  - <path/to/file :: functionOrClassSymbol (Lstart-Lend)>
EVIDENCE:
  <File and line, plus tool output (exact command and short excerpt), a complete source-to-sink trace, a failing test, or a recorded measurement>
VERIFIER:
  <Verdict from the refutation step and why the finding survived, or "n/a" for tool-backed P2 hygiene>
SAME WEAKNESS:
  <P0 and P1, filled in when planned ("Fix the whole problem" in references/fixing.md): the rule that was broken, in one sentence; the search; each place that has to keep it, with Holds or Fails and the line; or "no other place". "n/a" for a P2>
FAILURE SCENARIO:
  <Triggering condition/input -> reachable execution path -> observed failure consequence>
COMPATIBILITY & DATA IMPACT:
  <Migrations, saved data format impacts, API breaking changes, or "None">
PREREQUISITES: <None | Comma-separated list of prerequisite TASK-IDs>
ACTION PLAN:
  1. <Specific implementation step>
  2. <Defensive edge case or cleanup step>
IMPLEMENTATION RISK & CONTAINMENT:
  <Potential blast radius and regression mitigation strategy>
VERIFICATION COMMANDS:
  - Planned: <Specific test command for this change>
  - Planned: <Type check, lint, or build command>
DONE CRITERIA:
  <Unambiguous, verifiable condition confirming the fix without regression>
FIX REVIEW:
  <Filled in before delivery: "No objection", with what the reviewer checked; or each objection and whether it held; or "Reviewed by the agent that wrote the fix" when no separate reviewer could be started>
VERIFICATION RESULTS:
  <Filled in when done: each command run after the last edit and its outcome, the regression test's result before and after the fix, the diff check result, the evidence change before and after, and how the done criteria were met>
```

---

## Progress tracking

When a plan is approved, set each covered task's `PROGRESS` to Planned and fill in `PLAN`. When a task is proven done (see "Proof of done" in `references/fixing.md`), immediately set its `PROGRESS` to Done (never leave merged tasks as `Planned` or `Built`), fill in `VERIFICATION RESULTS`, and update section 0. A task whose checks failed or could not be run is never Done. `Resolved: <reason>` is set only by the P2 re-check (see `references/flow.md`), for a task that is no longer present after earlier fixes, with the evidence; it is closed, like Done. When the user asks for a commit, pull request or merge, record it in `DELIVERY` for each task it covers. When a task is blocked (for example it cannot pass without weakening security or tests, or it needs a dependency the user has not approved), set `PROGRESS` to `Blocked: <reason>`, add it to Decisions Needed, and stop. The next eligible task is the first in queue order that is Queued or Planned and whose prerequisites are all Done; while a batch plan is active, take its next task in the batch's order. When the full report has been shown, record the date under "Full report presented", and keep the "Decisions" and "Stage" lines current at every stop.
