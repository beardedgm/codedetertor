# Fixed-question checks

Most checklist items ask an open question: is this safe, is this tested, does this hold. An open question gets a different list of findings from every audit, because each one reads different code and notices different things. A finding that one audit reports and the next cannot find again cannot be tracked, and a queue of them never empties.

A checklist item marked as fixed questions is asked differently. It lists its questions and the units each is asked of. Every audit asks exactly those questions of exactly those units, so two audits give the same answers and call the same problem by the same name.

Items asked this way:
- **ARCH-05** Test Integrity (`references/pass-3-architecture.md`)
- **SEC-18** Concurrency & Consistency (`references/pass-1-security.md`)
- **ARCH-02** Contract Symmetry (`references/pass-3-architecture.md`)
- **SEC-14** Mishandling of Exceptional Conditions (`references/pass-1-security.md`)
- **SEC-16** Abuse Controls & Business Flows (`references/pass-1-security.md`)
- **PERF-07** Runtime Error Handling (`references/pass-2-performance.md`)

## Contents
- The rules
- Critical paths
- Units found by search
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

## Units found by search

Some questions are asked of things the code itself lists: locks and leases, scheduled jobs and workers, saved formats, process entry points, endpoints of a kind an item names. They need no list in `.audit/context.md`, because the same search finds the same units every time.

- Find them in Phase 0 from the code that defines them: the scheduler's table, a worker's registration, each lock or lease by its name. A unit is the thing itself, counted once, however many places use it.
- Write the search beside what it found, in the line under the report's Fixed Questions table (the pattern searched for, or the file read), so the next audit and the challenge repeat it and not a different one.
- Every unit found is asked about. None is left out because it looks safe.
- When it is unclear whether something is a unit of that kind, the item's own wording decides. When that does not settle it, propose it as a Decision Needed, like a critical path.

## Recording the answers

Write every answer in the Fixed Questions table of the report's Checklist Coverage section (`references/report-template.md`): the item, the question, the unit, the answer and the evidence. A failed question also becomes a task like any other finding, with the question's code at the start of its title ("C2: no test fails when the campaign ownership check is removed").

In `findings.json` for `history.mjs record-run`, a failed question uses the item's ID and the place the item says to pin it to, written the same way every time.

## What falls outside the questions

A reviewer reading the code will notice more than the questions ask. Those observations are worth writing down, and they are handled by how serious they are.

- **A proven P0 or P1 is always a finding.** Fixed questions never hide a serious problem. If the observation shows, by running the code or by a full trace, that something fails today with a P0 or P1 consequence, it is verified and queued like any other finding, under the checklist item whose subject it is.
- **Anything less follows the two-look rule** ("A P2 needs two looks" in `references/audit.md`). A confirmed P2 that both looks of this audit reported, or that an earlier audit also saw, is a task under the item's ID. One that only a single look has reported is held as an advisory note in Section 5, with its file and name, until another look reports it. A held note does not change the item's outcome, and the developer may promote it into the queue.
- **An observation below the P2 materiality floor** stays an ordinary advisory note, however many looks report it.
