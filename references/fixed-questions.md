# Fixed-question checks

Most checklist items ask an open question: is this safe, is this tested, does this hold. An open question gets a different list of findings from every audit, because each one reads different code and notices different things. A finding that one audit reports and the next cannot find again cannot be tracked, and a queue of them never empties.

A checklist item marked as fixed questions is asked differently. It lists its questions and the units each is asked of. Every audit asks exactly those questions of exactly those units, so two audits give the same answers and call the same problem by the same name.

Items asked this way so far: **ARCH-05** (`references/pass-3-architecture.md`).

## Contents
- The rules
- Critical paths
- Recording the answers
- What falls outside the questions

## The rules

- **Ask every listed question of every listed unit.** No unit is skipped because an earlier audit passed it, and none is added because it looks interesting.
- **Give each question one answer:** Holds, Fails or Unverified. Holds names the evidence (a tool's output, a run, or a file and line). Fails becomes a finding. Unverified says what stopped the check.
- **Answer the way the item says.** Where it names a tool or a run, use it; an answer by eye in its place is Unverified, never Holds.
- **Pin each failure where the item says.** The same problem written at a test in one audit and at the source in the next looks like two problems, and its fix never finds it. The place is part of the question.
- **Use the item's own ID.** When a stack reference item covers the same thing, report the failure once, under the fixed-question item, and name the stack item in the task.
- **Work out the item's outcome from the answers:** a Finding (or Backlog, for P2) when any question fails; otherwise Unverified when any answer is; otherwise Passed.

## Critical paths

Several questions are asked of the project's critical paths: the code that protects the assets named in the Threat Model. Typical ones are signing in and keeping a session, each kind of access or ownership check, payment and entitlement changes, each path that writes, deletes or exports primary data, and anything that spends a paid API.

They are kept as a list in `.audit/context.md`, shared by every run (format in `references/report-template.md`). The list is what makes the questions the same each time, so it changes only when the developer says so.

- **One row per guard or write path, not per route.** Forty routes behind one ownership check are one path.
- Each row has a stable ID (`CP-01`, `CP-02`), a plain name, where the path starts (`file#symbol`, written as it appears in the code), and what "broken" means for it in one phrase ("another account's campaign can be read").
- IDs are never reused or renumbered. A path that is removed keeps its number, marked retired.

**When there is no list yet.** Draft it in Phase 0 from the Threat Model, mark it "proposed", and use it for this audit. Put one Decision Needed in the report asking the developer to confirm it, change it or add to it. Write their answer to `.audit/context.md` with the date. Until they answer, the list stays proposed and the decision stays open.

**When a list exists.** Use it as it is.
- Never add a path, drop one or renumber during an audit.
- If a path's starting point has moved or been renamed, find where it went, update the row, and note the old place beside it.
- If you believe a path is missing, or that a listed one no longer exists, propose the change as a Decision Needed. It takes effect when the developer agrees. A proposed path is not asked about until then.

## Recording the answers

Write every answer in the Fixed Questions table of the report's Checklist Coverage section (`references/report-template.md`): the item, the question, the unit, the answer and the evidence. A failed question also becomes a task like any other finding, with the question's code at the start of its title ("C2: no test fails when the campaign ownership check is removed").

In `findings.json` for `history.mjs record-run`, a failed question uses the item's ID and the place the item says to pin it to, written the same way every time.

## What falls outside the questions

A reviewer reading the code will notice more than the questions ask. Those observations are worth writing down, and they are not findings against a fixed-question item.

- Record each as an advisory note in Section 5 under the item's ID, with its file and name, so the history counts how many audits have seen it (`references/history.md`). The developer may promote any of them into the queue.
- It is never a task by itself, and it never changes the item's outcome.
- The exception is something broken today: if the observation shows that the code under test fails right now, shown by running it or by a full trace, that failure is a finding against the checklist item the code fails, at that failure's priority.
