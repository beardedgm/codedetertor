# The release answer

The developer is often building something in a language they cannot check themselves, and has one question: is it safe to put this in front of people? A verdict against a standard does not answer it, and neither does a long list. This file does. It turns a finished audit into a plain answer and a short launch list, and it says how the list is finished, so that the answer to "can I release?" is never "run another audit and see".

## Contents
- The three answers
- The launch list
- Things only the developer can check
- Writing it
- The release check
- What the answer never does

## The three answers

| Answer | When |
|---|---|
| **Ready to release** | The audit is complete, the launch list is empty, and every check on the developer's own list is confirmed or accepted. |
| **Ready once these are done** | The audit is complete and the launch list is a known, finite list. This is the usual answer after an audit, and it is good news: it says what the end looks like. |
| **Not yet** | The answer cannot be given: the audit is unfinished; an area that holds people's data, money or sign-in was not examined, or its check is Unverified; or a trouble spot was still giving up serious problems after three rounds (`references/challenge.md`). Say which, and what would change it. |

A project is often released in steps: a few testers, then anyone, then paying customers. When an item only matters from a later step, give the answer for each step: "Ready for free public use. Ready to take payments once items 3 and 4 are done." Read the steps from "Release plans" in `.audit/context.md`. When it is not there, work them out from what the code does (does it take payments, does it have a switch for them), say that you did, and ask once, with the other decisions.

## The launch list

Every confirmed finding, whatever its priority, is asked four questions:

1. **Who is hurt, and how?** It counts when people using the product could lose their work or data, have it seen or changed by someone else, be charged wrongly, or be unable to use the thing they came for; when one person can take the service down for the rest; or when something meant to save the day (a backup, a restore, an alert, a spending limit) says it works and does not.
2. **Can it be undone?** By the person themselves, by the product, or by the developer in reasonable time, without the harm having been done.
3. **How would it happen?** In ordinary use, by someone doing it on purpose, or only when rare things coincide. A phone that locks, a slow connection and two devices open at once are ordinary use.
4. **How much is it?** Large is something people had stored and counted on (files, a page, a record, an account), access to someone else's data, or money that is not given back. Small is the last few moments of work, which the person can do again.

| | Can be undone | Cannot be undone |
|---|---|---|
| Ordinary use, or on purpose | On the list when it stops people working or costs them money; otherwise it can wait | On the list |
| Only when rare things coincide | It can wait | **On the list when it is large:** rare is not never, and there is no second chance. When it is small, it can wait |

**The list and the priorities agree.** A finding that belongs on the list is a P0 or P1. When one is rated P2, its rating was wrong: have the verifier check the harm and the way to it, correct the priority, and say so. An open P0 or P1 that is not on the list (a slow page, a clumsy screen, a race that rarely costs a few seconds of work) is named under "Can wait", with the reason.

**Show it happening.** Before an item goes on the list, try to make it happen: a small script in the run's `scratch/` folder that calls the project's real functions with made-up data, or a test against a local throwaway copy, under the isolation rules in `SKILL.md`. Two reviewers reading the same code often disagree about how serious something is, and a run settles it. If it does not happen, look again at the finding. If it cannot be tried here, the item stays, marked "traced, not reproduced".

**From when.** Each item says when it starts to matter: now, from the first public user, from the first payment, or from a date or a switch. Name the switch.

**A rule the project chose is not an item.** When the code does what its documents or an earlier decision say it should (the last device to save wins, for example), it is a question for the developer when the harm is real, and never an item on the list by itself.

**The list is fixed once the developer has seen it.** Something found later joins only when it passes the four questions above. Everything else goes to the backlog without holding the release. Never add an item to be on the safe side: a list that keeps growing for small reasons is how a finished product never gets released.

## Things only the developer can check

Some of what makes a release safe is not in the code. List each one that applies and that nobody has confirmed, in plain words, with how to check it:
- a backup has been restored, not only made;
- an alert reaches a person when the site is down or errors rise;
- the live settings are the real ones: production secrets, domains, payment mode, spending limits on paid services;
- there is a way to go back to the version before;
- people can reach someone, and the terms and privacy pages say what the product does;
- the licences of content, fonts, images and data allow this use. This is a legal question. Say what the repository shows and that a lawyer answers it. Never give the answer yourself.

Ask about them in the decision step. A confirmed one is recorded as Confirmed by developer. One the developer decides to go ahead without is Accepted, with their reason.

## Writing it

It opens the report, above the verdict, and it opens every stop after the audit. No checklist IDs, no file names and no jargon in it: the person reading it may not know the language the product is written in. Task IDs go in brackets at the end of a line.

```markdown
## Can I release this?

**<Ready to release | Ready once these are done | Not yet>.** <One or two sentences: for whom, and what stands in the way.>

**Before <the step this list is for>:**
| | What could happen to someone | How likely | Can it be undone | Shown or traced | Task |
|---|---|---|---|---|---|
| 1 | <Two people edit the same fight, and a creature comes back from the dead> | <whenever two devices edit at once> | <the GM can fix it by hand> | <shown> | <P1-04> |

**For you to check:** <each item, with how>

**Can wait:** <n> smaller problems are listed below. None of them loses data, exposes anyone or costs anyone money. <Name any open P0 or P1 that is here and why.>

**How sure this is:** <what was read; what was not; that a second reviewer looked independently; the estimate of what is still unfound, in one plain sentence>. No review finds everything. If something was missed, <what would limit the harm: the backups, the alert, the way back, each only when confirmed>.
```

When there is nothing on a list, write "Nothing". Leave out a step that does not apply.

## The release check

Once every item on the launch list is fixed and merged, the next step is the release check, not a new audit. An open P1 that is marked as able to wait does not hold it up. A new audit reads everything again and will find something, because every audit does. The question here is smaller: is the list really done, and did the work on it break anything?

`/codedetective release` runs it. It is read-only and needs a complete run.

1. **Is the audit still a fair picture?** List what changed since the audited commit, `git diff --stat <audited commit> HEAD`. Fixes from this run are expected. When a new feature, a new kind of stored data or a new way in for users was added that the audit never saw, say so and offer a new audit instead: a check of changes cannot vouch for a part nobody examined.
2. **Is every item done?** For each one, read the code as it is at `HEAD` and run its regression test. Do not take the task's word for it.
3. **Do the project's own checks pass?** Run its tests, type check, lint and build at `HEAD`, under the isolation rules.
4. **Did the changes bring in anything serious?** Start a fresh subagent for each part of the code that changed, one that has seen none of the work, with the diff since the audited commit and one question: can any of this lose or expose people's data, charge them wrongly, take the service down or stop them working? Verify what it returns like any finding, and put it through the four questions.
5. **Ask what is still open** on the developer's own list.
6. **Give the answer** and write it to the report with the date and the commit.

Something serious that turns up joins the list, is fixed, and is checked again, looking only at what changed since this check. If two checks in a row each find something serious in the same part of the code, stop: fixing it piece by piece is not working. Say so, and offer to plan a simpler design for that part.

**Ready to release** given by this check says what it rests on: "The whole code was audited at `<commit>`, and every change since then was reviewed at `<commit>`." It does not make the verdict Standard met, which only a fresh audit earns. The developer does not need that to release: offer the new audit as something for later, after a few months of work or before a big change.

Where no subagent can be started, do step 4 yourself as a separate, deliberately adversarial step, and say in the answer that nobody else looked.

## What the answer never does

- It never promises that there are no bugs. "Ready to release" means that nothing known should stop it, and that people looked properly.
- It never softens an item to reach a better answer, and never leaves out one that the developer will not like.
- It never holds a release for polish, and never says "to be safe, run it again".
- It never decides for the developer. They may release with items open. Then record which, with their reason, as Accepted, and say once and plainly what could happen.
