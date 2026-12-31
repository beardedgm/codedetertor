# The flow: stages, stops and what comes next

A run moves through the stages below, in this order. This file is the one place that says where the skill stops, what it asks there, and what each answer leads to. Read it at every stop, on `resume`, and whenever you are unsure what comes next. Never invent a transition: if a situation is not covered here, stop, say where the run stands, and ask.

## Contents
- Stages
- Progress banner and stage reports
- How to ask
- The closing question (after the full report)
- The next-step question (every other stop)
- P2 re-check and groups
- Resume

## Stages

Record the current stage in the report's Progress section (`Stage:`) and update it at every stop, so a later session picks up in the right place.

| Stage | What happens in it | It ends when | Then |
|---|---|---|---|
| 1. Audit | Phase 0, Passes 1 to 4, the challenge (`references/challenge.md`), `history.mjs record-run`, the carry-forward re-check of earlier findings and `history.mjs trust` (`references/history.md`), straight through, emitting a 1-line progress pulse after Phase 0, each pass, and the challenge. Read-only. | The challenge, the history comparison, the carried results and the trust lines are written | Stage 2, without asking |
| 2. Report | The full report is shown in the conversation. | It has been shown | Stop: the closing question |
| 3. Decisions | The decision step: the developer corrects, answers and accepts. Optional, and they may come back to it at any stop. | They have answered what they want to | Stop: the next-step question |
| 4. Plan P0 and P1 | One plan covering every open P0 and P1 task, P0 first, written as a list of pull requests. Read-only. | The plan is approved | Stop: the next-step question |
| 5. Fix P0 and P1 | The planned tasks, one at a time, in the plan's order. Each is delivered as its own pull request the moment it is proven (`references/delivery.md`), and the next one starts without waiting for the merge. | No P0 or P1 task is open | Stop: present the P0/P1 Milestone Report (`references/report-template.md`), then the next-step question, which offers the release check. The verdict is now "All P0 and P1 findings fixed" |
| 6. P2 re-check | The backlog, entered only when the developer chooses it. Every open P2 task is checked again against the code as it now stands, and the ones that remain are sorted into groups. Read-only. | The groups are written | Stage 7, without asking (open the P2 plan with the P2 Re-check Delta) |
| 7. Plan P2 | One plan listing every group as a pull request. Read-only. | The plan is approved | Stop: the next-step question |
| 8. Fix P2 | The groups, one at a time, in the plan's order. Each group is delivered as one pull request the moment it is proven, and the next one starts without waiting for the merge. | No task is open | Stage 9 once every pull request is merged (if pull requests are still open, stop with the progress banner, list them, and ask whether to wait/check or stop) |
| 9. Finished | Nothing is left in the queue, the backlog included: every finding is fixed, accepted or settled, and every pull request of the run is merged. | | Prune throwaway `scratch/` files and intermediate `evidence/after-*` raw dumps (keep the report, `plans/`, `external/`, and baseline `evidence/summary.*`), append `## 13. Run Closeout` to the report, present the Run Closeout Report with any qualifying Optional Section 5 Advisory Spotlight (`references/report-template.md`), then stop with the next-step question |

Rules that hold across stages:
- **P0 and P1 come first, P2 comes last.** P0 and P1 fixes change the code that P2 plans would be written against, so P2 waits. If the developer asks to plan or fix a P2 task while a P0 or P1 task is open, say this in one line and ask whether to go ahead anyway; it is their choice.
- **The verdict is decided by P0 and P1; P2 is the backlog.** Stages 1 to 5 lead to the verdict. Stages 6 to 8 work off the P2 backlog and are the developer's choice: a run does not have to enter them, and a new audit may be started from the end of stage 5 onward. P2 tasks left open are not lost: the next audit carries each one forward and re-checks it by name (`references/history.md`).
- **A stage with nothing in it is skipped.** When the audit finds no P0 or P1 task, stages 4 and 5 are skipped: the verdict is Standard met (or Standard met, with gaps, listing the gaps) straight from the report, and the closing question offers the backlog. With no open task at all, the run goes from the report to stage 9.
- **The main path leads to the release answer first.** While a P0 or P1 task is open, the main path is planning and fixing it. Once they are all fixed and merged, or the ones left are marked as able to wait on the launch list and the developer wants to release first, it is the release check (`/codedetective release`, `references/release.md`), which answers whether the product can be released. After that answer, it is the backlog. A confirming audit (`/codedetective new`) is what earns Standard met, and it is offered as something for later: never as what stands between the developer and a release, unless the release check says that the code has changed too much for the audit to speak for it.
- **A task that appears later goes to the stage its priority belongs to.** An outside review, a reversed decision or a finding that came back (`came-back`) can add a task at any time. Findings flagged as `circle` by `history.mjs` are routed to stage 3 (Decisions Needed) rather than auto-queued, and settled circles (`set-status --status settled`) stay closed unless the code changes. If a P0 or P1 task appears during stages 6 to 8, finish the task in hand, say what appeared, and return to stage 4.
- **Nothing is left behind.** A proven fix is delivered before anything else happens (`references/delivery.md`). Never start the next unit, and never offer the next stage, over a proven fix that is still sitting undelivered in the working tree.
- **Stops inside stages 5 and 8 depend on what was asked.** `fix all` runs through every approved unit and stops only at a problem, at something that needs the developer, or when the stage is done. `fix <TASK-ID>` and `fix batch <name>` deliver their one unit and then stop. With `Delivery: ask`, every unit stops for review, as `references/delivery.md` describes.
- **Reading never needs permission; changing always does.** Stages 1, 2, 4, 6 and 7 change no code. No code changes without an approved plan, and only `fix` builds one.

## Progress banner and stage reports

Keep the developer oriented throughout the whole lifecycle so remediation never feels disconnected from the audit:

- **Stage Progress Banner (at every stop in Stages 2 to 9, and on `resume` or `status`).** Open the message with the 2-line banner (`[✓]` done or skipped, `[●]` current with running tally when applicable, `[○]` upcoming):
  ```text
  Run <run-id> · Stage <N> of 9 (<Stage Name>)
  [✓ Audit] → [✓ Report] → [✓ Decisions] → [✓ Plan P0/P1] → [● Fix P0/P1 (2/3)] → [○ P2 Re-check] → [○ Plan P2] → [○ Fix P2] → [○ Closeout]
  ```
- **Non-blocking progress pulses during work.**
  - During **Stage 1 (Audit)**: emit a single non-blocking 1-line pulse after Phase 0, each of Passes 1 to 4, and the Challenge (for example `[Stage 1/9 · Audit] Pass 2 ✓ (184 files examined, 1 P1, 3 P2 so far)`), without pausing or asking for input.
  - During **Stages 5 and 8 (`fix all` / `fix batch`)**: prefix each unit's 1 to 2 line completion update with the stage and running count (for example `[Stage 5/9 · Fix P0/P1 · 2/3 done]` or `[Stage 8/9 · Fix P2 · Group 2/4 done]`).
- **Structured stage reports (`references/report-template.md`).**
  - **Stage 5 end: P0/P1 Milestone Report.** Confirm all P0/P1 tasks are done, give the verdict as it now stands ("All P0 and P1 findings fixed"), say that the release check comes next, list P0/P1 PRs (open or merged), show baseline-to-current analyzer delta, name what still stands between the run and Standard met, and give the size of the P2 backlog (calling out any multi-run `still-open` items) plus open Decisions.
  - **Stage 6 → 7 transition: P2 Re-check Delta.** Open the P2 group plan with exact re-check counts (`still valid`, `changed`, `resolved by earlier work`, `no longer applies`) and flag any P2s carried `still-open` across multiple runs.
  - **Stage 9: Run Closeout Report + Optional Section 5 Advisory Spotlight.** Append `## 13. Run Closeout` to the report file and present the Run Closeout Report (before-vs-after scorecard, merged PR ledger, remaining gaps between here and `Standard met`, and why `/codedetective new` confirms the standard). Include an **Optional Section 5 Advisory Spotlight** showing up to **3 to 5 unmuted advisories** that qualify via cross-run recurrence (`Seen ≥ 2×`) or concrete new leverage revealed by this run's fixes. **Zero minimum:** never pad a quota or invent items; if none qualify, state that cleanly. Spotlight items never auto-queue; the developer chooses in the Stage 9 question whether to confirm with `/codedetective new`, promote picked items into P2 (returning to Stage 7 to plan them) or mute intentional ones via `history.mjs set-advisory --status muted`, or stop.

## How to ask

Every question in this skill that offers choices is asked with the agent's question tool, the one that shows the developer a box of choices to pick from (`AskUserQuestion` in Claude Code). Never write the choices as a numbered list in the message when that tool exists. This covers the closing question, the next-step question, the setup question, the stale-run question and any decision that is a choice between options.

- **Message first, then the tool.** Say where the run stands in the message, then call the tool. Do not repeat the options as text, and do not end the message with "What next?" followed by a list.
- **Two to four options.** That is what the tool takes. Put the option that continues the main path first and Stop last. When more than four apply, keep the main path, "Go through the decisions" if any are waiting, and Stop, and name the others in one line of the message; the developer can always type a different answer.
- **Short labels.** A label is a few words ("Build group 1", "Plan the P0 and P1 fixes", "Stop here"). The option's description is one short line that names the command and says what will happen. Anything longer, such as what a group contains or which pull request is still open, belongs in the message above, not in the option.
- **A short header**, such as "Next step".
- **Several questions at once** (the grouped decision questions) go in one call when the tool allows it. A question that needs a typed answer, not a choice, is asked in the message.
- **No such tool, or the call fails:** write the same choices as a short numbered list, each with its command. This is the fallback, never the default.

## The closing question (after the full report)

Say the release answer first, then the verdict, with the lines on how far to trust it, then ask one question with the question tool (see How to ask). The options depend on the verdict, in this order:

**Fixes remaining** (a P0 or P1 task is open):
1. **Plan the P0 and P1 fixes** (`/codedetective plan`), the launch list first. Say how many there are and that planning changes no code.
2. **Go through the decisions**, when any question, Decision Needed or earlier decision is waiting. Say how many.
3. **Stop here so I can read it.** Say that everything is saved and that `/codedetective resume` picks up at this point.

**Standard met, with gaps** (no P0 or P1 task is open, and gaps remain):
1. **Go through the decisions**, first because closing the gaps is what stands between this and Standard met. Say how many gaps there are and which of them an answer can close.
2. **Work on the P2 backlog** (`/codedetective plan P2`), when any P2 task is open. Say how many, and that it re-checks and groups them and changes no code.
3. **Stop here so I can read it.**

**Standard met:**
1. **Work on the P2 backlog** (`/codedetective plan P2`), when any P2 task is open. Say how many, and that the verdict does not depend on it.
2. **Review the advisory notes**, when there are any.
3. **Stop here.** With no backlog and no advisory notes, say that there is nothing to do and stop without a question.

Say in one line that they can also reply with corrections. Choosing an option counts as invoking it. Anything else, including silence, means stop. Do not start planning or fixing before they choose, and never offer fixing here.

## The next-step question (every other stop)

Every stop after the closing question ends the same way, so the developer is never left to work out how to continue.

First open the message with the Stage Progress Banner, then say where the run stands: the stage, how many tasks are open at each priority, and which of them have an approved plan. If a priority level, a plan or a group was just finished, say so plainly and present the Stage 5 P0/P1 Milestone Report or Stage 9 Run Closeout Report (`references/report-template.md`) as appropriate.

Then ask one question with the question tool (see How to ask), naming the command in each option's description so it can be chosen now or typed in a later session. Build the options from the state of the run:

| State of the run | Offer |
|---|---|
| Open P0 or P1 tasks, none with an approved plan | **Plan the P0 and P1 fixes** (`/codedetective plan`), and **Plan and fix only the next task** (`/codedetective fix`) |
| P0 or P1 tasks with an approved plan are waiting | **Fix them all, one pull request each** (`/codedetective fix all`), saying how many, and **Fix only the next task** (`/codedetective fix <TASK-ID>`), naming it |
| A task was interrupted part-way through its fix | **Continue that task** (`/codedetective fix <TASK-ID>`), saying what had been done |
| No launch list item is open, a fix has merged or is waiting to merge since the audit, and no release check has covered it | **Check that it is ready to release** (`/codedetective release`), saying that it checks the fixes and what changed, that it waits for this run's open pull requests first, and that it is not another audit |
| The release check has given its answer, or the developer asks about Standard met | After the options above, **Confirm with a new audit** (`/codedetective new`), saying that it is what earns Standard met, that a release does not wait for it, and that open P2 tasks are carried into it |
| No P0 or P1 task is open, P2 tasks are open and not yet grouped | **Work on the P2 backlog** (`/codedetective plan P2`), saying how many and that it re-checks and groups them |
| The P2 groups are approved and groups are waiting | **Build every group, one pull request each** (`/codedetective fix all`), saying how many, and **Build only the next group** (`/codedetective fix batch <name>`), naming it |
| A proven fix has not been delivered (only under `Delivery: ask`) | **Commit it, open a pull request and merge when its checks pass**, before any other option |
| Questions, Decisions Needed or earlier decisions are waiting | **Go through the decisions** |
| Stage 9 (the queue is empty and all run PRs are merged) | **Check that it is ready to release** (`/codedetective release`), when any fix has merged since the audited commit or the last release check; otherwise **Confirm with a new audit** (`/codedetective new`), as something for later (if pull requests of this run are still open, list them first and ask whether to wait/check before declaring Stage 9) |
| Stage 9, when Optional Section 5 Advisory Spotlight items qualify | **Promote or mute Section 5 spotlight items** (promote selected items to P2 and enter Stage 7 planning, or mute intentional ones via `history.mjs set-advisory`) |
| Always | **Stop** (`/codedetective resume` picks up here) |

Put the option that continues the main path first (see "The main path leads to the release answer first" under Stages), "Go through the decisions" after it, and Stop last. When both the confirming audit and the backlog are offered, say in one line what the choice costs: a confirming audit now gives the verdict soonest; backlog fixes change code, so an audit run before them does not cover them. Planning comes before fixing: never offer to build a task that has no approved plan. Before asking, run a delivery check point and say in one line which pull requests of this run are still open and how they will merge. With `Delivery: ask`, `fix all` is not offered. Choosing an option counts as invoking that command. Anything else, including silence, means stop.

## P2 re-check and groups

`/codedetective plan P2` (and `plan` with no target, once no P0 or P1 task is open) runs stage 6 and then stage 7 in one go.

**Re-check.** The P2 tasks were written before the P0 and P1 fixes changed the code. Re-read the targets of every open P2 task, rerun the tool evidence that backs it where there is any, and give each task one result:

| Result | What to do |
|---|---|
| Still valid | Leave it as it is. |
| Changed | The problem is still there but its place or size moved. Update the task's targets and evidence. |
| Resolved by earlier work | It is no longer present. Set its progress to `Resolved: no longer present after <TASK-ID or commit>`, with the evidence. It is closed, like Done. |
| No longer applies | The code it was about is gone or replaced. Set its progress to `Resolved: <reason>`. |

This is a re-check of the listed tasks, not a new pass. Do not go looking for new findings; a new audit does that. Also check Section 6 ("Since Last Audit") for any P2 tasks flagged `still-open` across multiple runs and call them out clearly so the developer can either include them in the upcoming batch or explicitly accept them in `.audit/accepted.md`. Recompute the verdict afterwards.

**Groups.** Sort the tasks that remain into groups. A group is a pull request: it is built back to back and delivered as one, so it must be small enough to review and to revert on its own:
- One group holds one kind of change (one checklist item) in one area of the codebase, using the areas from the file inventory.
- At most about ten tasks or fifteen files. Split a larger one by sub-area.
- Tasks that touch the same file or symbol go in the same group, in the order they must be built, even when their checklist items differ.
- Formatting-only changes are their own group, never mixed with a change in behavior.
- A task that adds or upgrades a dependency, or that needs something from the developer (a key, a manual check), goes in a group of its own, so it cannot hold up the tasks beside it.
- A large mechanical change, such as converting many tests to a new pattern, is its own group even when it shares an area with small fixes.
- Order the groups by prerequisites first, then by how often the code is changed or read, hot areas first.
- Name each group `p2-<kind>-<area>`, for example `p2-dead-code-server`. Its branch is `<prefix><group name>`, using `Branch prefix:` from `.audit/context.md` (default `codedetective/`).

**The plan.** Open the plan presentation with the **P2 Re-check Delta** (`references/report-template.md`) summarizing what changed before asking for approval. Write one plan that lists every group as a pull request (format in `references/report-template.md`): what the re-check found, how many pull requests there will be, the table of them (order, branch, title, tasks, what each depends on, what each needs from the developer), and for each group a batch plan with a short plan per task and its interactions. One approval covers all the groups. Save the overview as `plans/p2-groups.md` and each group as `plans/batch-<name>.md`. Each group is then built with `/codedetective fix batch <name>`, and the drift check still runs before every task, because earlier groups change the code later ones were planned against.

## Resume

`/codedetective resume` picks the current run up at the stage it stopped in. Read `Stage:` from the Progress section. If the line is missing (a run from an earlier version), work the stage out from the pass lines, the "Full report presented" line and the tasks' progress, and write it in.

| Where the run stopped | What resume does |
|---|---|
| Stage 1, the audit is unfinished | Run the stale-run check, then continue with the next unfinished pass, with the challenge if all four passes are written, or with the carry-forward if `history.mjs carry` still lists findings without a result. This counts as approval to continue the audit and nothing else. |
| Stage 2, the report has not been shown | Show the full report, then the closing question. |
| Stage 2, the report was shown and nothing was chosen | Give the release answer, the verdict and the counts in a line or two (the whole report again only if asked), then the closing question. |
| Stage 3 | List what is still waiting on the developer and carry on with the decision step. |
| Stages 4, 5, 7 or 8 | Run a delivery check point, so merged pull requests are recorded and a failed check is dealt with. Then say where the queue stands, including any task interrupted part-way and any pull request still open, and ask the next-step question. Resume never starts a fix on its own. |
| Stage 6, the re-check was not finished | Run a delivery check point, then the re-check again from the start (it is read-only), then go on to stage 7. |
| Stage 9, or there is no run to pick up | Say "Nothing to resume" and why: there are no runs, the last run finished with everything fixed on a given date, or the last run was abandoned. Name `/codedetective new`. Never start an audit from `resume`. |

`/codedetective` with no argument behaves like `resume`, with one difference: when there are no runs, or the current run is finished with nothing left to fix, it starts a new run.
