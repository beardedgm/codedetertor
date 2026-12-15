# Decisions and gaps

Read this before writing the final report, and again at the decision step. It covers what only the developer can settle: facts the code cannot show, suspicions that could not be proven, tasks that cannot pass honestly, and the decisions they made in earlier audits. Sections this file names that it does not hold are in `SKILL.md` (Ground rules, Tiers, Verdict, Delivery, the next-step question) or in the reference file that `SKILL.md` lists under "Where the detail lives".

## Contents
- Gaps the code cannot close
- Probable items
- Blocked tasks
- Earlier decisions
- The decision step

## Gaps the code cannot close

**Closing the gaps that code cannot.** Some items can never be proven from the repository: whether alerts reach a person, whether backups exist, a hosting dashboard setting. List each such Unverified item in the final report under Decisions Needed, saying exactly what would confirm it, and ask about them in one grouped question during the decision step, after the report has been presented. Their answer makes it Confirmed by developer, or a Finding if they say it is missing. Never mark an item Confirmed by developer on your own inference. An Unverified item caused by a missing tool stays Unverified, and the summary names the tool that would check it.

## Probable items

**Settling a Probable item.** A Probable item is not a task and is never fixed on suspicion, but it is never ignored either: a checklist item with a Probable observation against it cannot be Passed. Before the final report, take each Probable item's next step whenever it is read-only and possible here; most end as a Finding (confirmed, so it gets a task) or as Passed (dismissed, with what dismissed it). One that still cannot be settled stays Probable and is listed with its next step and the priority it would have if confirmed. One that could be P0 or P1 holds the verdict at Standard met, with gaps; one that could be P2 at most is listed with the backlog as suspected and does not. In the decision step the developer may run the step themselves, or accept the item with a reason like any other.

## Blocked tasks

**Blocked tasks become decisions.** A task that cannot pass without weakening security or tests is a Decision Needed: the developer either accepts it with a reason, or keeps it open for a different approach.

## Earlier decisions

**Earlier decisions are re-evaluated, never obeyed blindly.** Record every Accepted item in `.audit/accepted.md` (shared across runs; format in `references/report-template.md`) with its checklist ID, file and symbol, decision, reason, a testable premise where the reason has one, and dates. A recorded decision is a record of what the developer chose and why, not an instruction to stay quiet. The goal is the standard; developers forget old choices, and the reasons behind them stop being true.
- **Every audit still checks the item** like any other. A decision changes how a confirmed problem is reported, never whether it is looked at.
- **Test the premise against the code.** If the code now contradicts the recorded reason (the "invite-only beta" has public signup, the "admin-only" endpoint is reachable by users), re-open the item as a Finding or a Decision Needed, with the evidence.
- **Speak up when there is a reason to.** Whenever you have concrete evidence that reversing a decision would better meet the standard (the risk is larger than the reason assumed, a cheaper or cleaner fix now exists, the surrounding code or context changed, or a new advisory or standard applies), raise a **Reconsider** recommendation in Decisions Needed: the decision and its date, what changed, the evidence, the fix and its rough cost. Never hold back a real problem because a decision exists.
- **Do not re-argue without a reason.** A decision with no new evidence against it carries forward quietly, so audits do not go in circles over settled choices.
- **Check decisions against each other.** Read the accepted decisions as a set, together with the developer's context notes and the decisions made in this run. When two of them cannot both be true, or a later decision removes the reason for an earlier one (an item was accepted because "we only ever run one instance", and a later decision added a second), record both as a conflict and ask which is true. Never settle a conflict by guessing which one the developer meant.
- **Review them in the final report, with the evidence.** Do not ask about earlier decisions before the audit: at the start there is nothing yet to show. The final report lists every carried-forward decision under Decisions Needed with its date and reason, what the code says now (the reason still holds, the code contradicts it, or it cannot be told), any conflict with another decision, and a recommendation to keep or reconsider, with Reconsider recommendations and conflicts first. In the decision step the developer keeps, reverses or updates each one; in `.audit/accepted.md`, overwrite `Last reconfirmed:` with the single latest date and run instead of appending a growing line, keep a blank line before every `##` heading, and move reversed or resolved entries out of the active list (to a `## Retired` section or deleted once fixed) so they are never reconfirmed again. A decision they do not answer stays in force, marked "carried forward, not reconfirmed".
- **Show what rests on old decisions.** In the verdict and Checklist Coverage, separate Accepted items reconfirmed this audit from those carried forward unconfirmed.

## The decision step

**The decision step.** After the report is presented and before any planning, the developer decides. Take what they bring in any order, and record each answer in the report (and in `.audit/accepted.md` or `.audit/false-positives.md` where it belongs):
- **Corrections.** A finding they say is wrong, or a fact about the system you got wrong, goes back through the verifier with their information. The finding is then kept, changed, or moved to false positives with the reason.
- **Questions only they can answer** (see "Closing the gaps that code cannot"), asked as one grouped question.
- **Decisions Needed.** Each answer becomes a queued task or an Accepted item with their reason.
- **The critical paths list**, when it is proposed or a change to it is. They confirm it, change it or add to it, and the result is written to `.audit/context.md` with the date.
- **Findings they choose not to fix.** Recorded as Accepted with their reason; the task leaves the queue.
- **Earlier decisions.** For each one the report lists, they keep it, reverse it or update its reason, and say which side of any conflict is true. A reversed decision becomes a queued task, or a Decision Needed if its fix depends on a choice. Update `.audit/accepted.md` with the outcome and today's date.

Recompute the verdict after their answers and say what changed. Sync accepted items, settled circles and reversed decisions in `.audit/history.json` using `scripts/history.mjs set-status` (`references/history.md`). Record any task created after the run was recorded (from a decision, a settled Probable item or an outside review) with `scripts/history.mjs add-finding`, so its fix can be tied to it. Planning covers only what is still in the queue. End the decision step with the next-step question.
