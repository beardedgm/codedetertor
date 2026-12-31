# codedetective

**Find out whether your app is safe to release, and fix what isn't.**

codedetective is a skill for Claude Code and other AI coding agents. It reads your whole codebase, proves the problems it finds, and tells you in plain words whether you can release. Then, if you want, it fixes them one at a time, with your approval.

It is made for people who build with AI and can't check every line themselves. You don't need to be able to read the code to use it.

**What you get:**

- **A straight answer** to "can I release this?", at the top of every report.
- **A short launch list:** what has to be fixed first, and what could happen to someone if it isn't.
- **Proof, not opinions.** Each problem is checked against the code before it is reported, and measured against published standards, not an AI's taste.
- **Fixes you control.** It changes nothing until you approve a plan.

**Works best on** JavaScript and TypeScript web apps, especially Node, Express, React, Vite and MongoDB. It works on other projects too, with less depth, and the report says where.

**Not the right tool for** fixing one bug you already know about, or reviewing a single change. It is a full inspection of a whole project.

## Contents

**Using it**
- [Install](#install)
- [Your first audit](#your-first-audit)
- [Reading the report](#reading-the-report)
- [Fixing what it found](#fixing-what-it-found)
- [Commands](#commands)
- [What it will and won't do](#what-it-will-and-wont-do)
- [Common questions](#common-questions)
- [Using it in other agents](#using-it-in-other-agents)
- [License](#license)

**[Technical details](#technical-details)**, for when you want to know how it works inside

## Install

You need:

- **A coding agent that uses skills.** It is built and tested in Claude Code.
- **Node.js** 22.20 or later for the install command below.
- **Git**, with your project in a git repository.
- **The GitHub command line tool** (`gh`), signed in, if you want fixes sent as pull requests. Optional.

**For Claude Code**, run this in a terminal:

```bash
npx skills add beardedgm/codedetertor -g -a claude-code
```

(The repository is spelled `codedetertor`. The skill it installs is `codedetective`.)

Then start a new Claude Code session and type `/codedetective`. If it appears in the list, you're ready.

**For another agent**, use this shorter command. It asks which agents to install for:

```bash
npx skills add beardedgm/codedetertor -g
```

`-g` makes the skill available in all your projects. To install it for one project only, run the command inside that project without `-g`.

**To update it:**

```bash
npx skills update codedetective
```

Update between audits, not while one is running.

To install without Node.js, or to see where each agent keeps its skills, see [Other ways to install](#other-ways-to-install).

## Your first audit

**1. Open your project** in Claude Code and run:

```
/codedetective
```

**2. Answer the setup questions.** It shows which free code-checking tools your project has and which are missing. You can stop and install them, or carry on without them. It never installs anything itself. With them, it can prove more. For a JavaScript project, this installs most of them:

```bash
npm install --save-dev typescript eslint knip madge jscpd
```

Some of them also need a settings file in your project. If that is new to you, ask your agent to set them up before the audit. The [full list](#the-code-checking-tools) says what each one is for.

**3. Let it work.** It reads every source file, then a second reviewer looks again without being told what the first one found. On a large project this takes a while and uses a lot of your AI plan's allowance. It changes none of your code, and it only interrupts you for a question it can't continue without. If it gets cut off, `/codedetective resume` carries on from where it stopped.

**4. Read the report.** It appears in the conversation, and a copy is saved in your project under `.audit/`.

**Optional, but it helps:** before you start, tell it about your project in a file called `.audit/context.md`. A few lines are enough:

```markdown
# Project Context
- Project name and purpose: a booking app for small gyms
- Stack: React, Express, MongoDB, hosted on Render
- Known concerns: members sometimes say a booking disappeared
- Production services that must never be touched: the live database, Stripe
- Release plans: ten testers now, open to everyone in March, paid plans in April
```

## Reading the report

**Start at the top.** The first thing in the report is one of three answers:

| Answer | What it means |
|---|---|
| **Ready to release** | Nothing known should stop you, and the whole project was looked at properly. |
| **Ready once these are done** | There is a short, fixed list. Finish it and you can release. This is the usual answer after a first audit. |
| **Not yet** | It can't say, for example because the part that handles payments couldn't be checked. It tells you what would change that. |

**Then read the launch list.** It says what could happen to a real person, not which rule was broken. For example (made up):

> **Ready once these are done.** The app works, but two problems could cost people their work or their privacy.
>
> | | What could happen to someone | How likely | Can it be undone |
> |---|---|---|---|
> | 1 | Someone who changes the number in a web address can see another member's bookings | Anyone who tries it | No |
> | 2 | Editing a booking on a phone and a laptop at once deletes it | Whenever two devices are open | No |
>
> **Can wait:** 14 smaller problems.

A problem is on this list only if it could cost people their work, privacy or money, stop them using your app, or quietly break something meant to protect you, such as a backup. Once you've seen the list, only something just as serious can be added to it.

The answer can also depend on the step you're taking, such as "ready for free use, but not for taking payments until these two are done".

**Everything it found has a priority:**

| Priority | Meaning | When to fix it |
|---|---|---|
| **P0** | Critical: a proven security hole, lost data, or a serious risk of the app going down | First |
| **P1** | High: serious harm that is less certain or less severe | Next. The launch list says which ones can wait until after release |
| **P2** | Cleanup: worth doing, but not holding you up | Whenever you like. Never needed to release |

**Then talk back to it.** Do this before you plan any fixes:

1. **Check one finding yourself.** Pick the scariest one and ask it to show you, in plain words, how it would happen.
2. **Correct anything it got wrong** about how your app is meant to work. It checks again and updates the report.
3. **Answer what only you know,** such as whether you have ever restored a backup, or whether an alert reaches you when the site goes down.
4. **Say what you're choosing not to fix,** and why. It writes that down.

## Fixing what it found

| Step | You type | What happens |
|---|---|---|
| 1 | `/codedetective plan` | It plans the P0 and P1 fixes and shows you the plan. No code changes. |
| 2 | *(approve the plan)* | Nothing is built until you do. |
| 3 | `/codedetective fix all` | It builds the fixes one at a time. Each one is tested, checked by a fresh reviewer, and sent as its own pull request. |
| 4 | `/codedetective release` | Once those are merged, it checks the fixes and everything else that changed, and tells you whether you can release. |

> [!IMPORTANT]
> **By default, fixes merge themselves once your project's checks pass.** If merging to your main branch puts your site live, a fix can go live that way. It tells you this before the first fix and lets you choose to be asked each time instead (then you build fixes one at a time with `/codedetective fix`). If your project has no automatic checks, it asks you first.

**You don't need another full audit to release.** Every full audit finds something, so waiting for a perfect one means never releasing. The release check looks only at what changed.

**After you release,** work through the P2 cleanup whenever you like, with `/codedetective plan P2`.

## Commands

**If you remember only one, make it `/codedetective resume`.** It shows where things stand and gives you the choices for what to do next. It never starts a fix or a new audit by itself.

**The ones you'll use most:**

| Command | What it does |
|---|---|
| `/codedetective new` | Starts a fresh audit of the whole project. |
| `/codedetective plan` | Plans the P0 and P1 fixes for you to approve. |
| `/codedetective fix all` | Builds every fix you've approved. |
| `/codedetective release` | Answers "can I release this?". Shows what is left on the launch list or, once it is all fixed, checks the fixes. |
| `/codedetective resume` | Picks up where you left off and asks what's next. |

**The rest, for when you need them:**

| Command | What it does |
|---|---|
| `/codedetective` | Same as `resume`, except that it starts a new audit if there isn't one yet, or if nothing is left to fix. `/codedetective start` does the same. |
| `/codedetective status` | Shows the release answer, your progress and your past audits. Changes nothing. |
| `/codedetective review <file>` | Checks someone else's review of your code, such as another AI's, and adds what turns out to be true. You can also paste the review in. With no file, it writes instructions you can hand to an outside reviewer. |
| `/codedetective plan P2` | Re-checks the P2 cleanup and plans it in small groups. |
| `/codedetective plan P0` or `plan P0-01 P1-03` | Plans one priority, or only the problems you name. |
| `/codedetective fix` | Plans the next fix, waits for your approval, builds it, then stops. `/codedetective next` does the same. |
| `/codedetective fix P1-03` | The same, for the one you name. |
| `/codedetective fix batch <name>` | Builds one approved group of P2 cleanup. |
| `/codedetective pass <1-4>` | Runs one part of the audit again: 1 security, 2 performance, 3 architecture, 4 code quality. |

Only the `fix` commands change your code, and only after you approve a plan. `plan`, `fix`, `review` and `release` need a finished audit.

## What it will and won't do

- **It won't change your code during an audit.** It writes only to the `.audit/` folder, which it keeps out of git.
- **It won't fix anything without a plan you approved.**
- **It won't touch your live site or data.** It runs tests only when it can confirm they use local or fake services. If it can't confirm that, it skips them and says so.
- **It won't deploy, push straight to your main branch, or merge over a failed check.** Merging a fix may still trigger your own automatic deploy.
- **It won't commit your own unfinished work.**
- **It won't cheat to make a check pass,** for example by deleting a test or switching off a warning. If a fix can't pass honestly, it stops and tells you.
- **It won't show your secrets.** It reports where a leaked password or key is, never what it is.
- **It won't promise there are no bugs.** Nothing can. It tells you what was checked, what wasn't, and how sure it is.

## Common questions

**Why did a second audit find new problems?**
Because no single look finds everything, and two looks at the same code never match exactly. That is why the launch list is fixed once you've seen it, and why you finish with `/codedetective release` instead of another audit. When it can work it out, the report also estimates how much was missed.

**What is "Standard met"? Do I need it to release?**
No. It is a separate, stricter result for the project as a whole: a fresh full audit found no P0 or P1 problems and left nothing unchecked. It is a good long-term goal. The release answer is the one to use for deciding whether to launch.

**Do I have to fix the P2s?**
Not to release. They are counted and remembered, so you can come back to them later.

**Another reviewer says I'm not ready. What do I do?**
Give it their review with `/codedetective review <file>`. It checks each claim against your code and tells you which are true, which it already had, and which are wrong.

**When should I run another full audit?**
After a few months of work, or before or after a big change such as adding payments.

**Can I stop partway and come back later?**
Yes, at any point, even days later. Use `/codedetective resume`.

**Can it tell me whether I'm allowed to use my images, fonts or content?**
No. It can point out what it sees, but that is a question for a lawyer.

**How do I remove it?**
Run `npx skills remove codedetective -g`, or leave off `-g` if you installed it for one project. The reports stay in each project's `.audit/` folder until you delete it.

## Using it in other agents

It installs in other agents that use skills, such as OpenAI Codex, Google Antigravity, Gemini CLI, Cursor and GitHub Copilot, but it has only been tested in Claude Code.

If `/codedetective` doesn't work as a command there, ask in words:

| In Claude Code | In another agent |
|---|---|
| `/codedetective new` | "Use the codedetective skill to run a new audit." |
| `/codedetective plan` | "Use the codedetective skill to plan the P0 and P1 fixes." |
| `/codedetective fix P0-01` | "Use the codedetective skill to fix P0-01." |
| `/codedetective release` | "Use the codedetective skill: can I release this?" |
| `/codedetective status` | "Use the codedetective skill: status." |

A few things work differently there. See [Differences in other agents](#differences-in-other-agents).

## License

[MIT](LICENSE). You can use, change and share this skill, including in paid work, as long as you keep the copyright and license notice with it.

---

## Technical details

You don't need any of this to use the skill. Open a section to read it.

- [Other ways to install](#other-ways-to-install)
- [The code-checking tools](#the-code-checking-tools)
- [How an audit runs](#how-an-audit-runs)
- [How findings are judged](#how-findings-are-judged)
- [How the release answer is decided](#how-the-release-answer-is-decided)
- [The verdict: reaching the standard](#the-verdict-reaching-the-standard)
- [The flow, stage by stage](#the-flow-stage-by-stage)
- [What the report contains](#what-the-report-contains)
- [How planning works](#how-planning-works)
- [How fixes work](#how-fixes-work)
- [Safety guarantees in full](#safety-guarantees-in-full)
- [Audit history](#audit-history)
- [Files it creates in your project](#files-it-creates-in-your-project)
- [How the analyzers behave](#how-the-analyzers-behave)
- [Differences in other agents](#differences-in-other-agents)
- [Repository layout](#repository-layout)
- [How the skill itself is checked](#how-the-skill-itself-is-checked)

The thinking behind the skill is in [INTENT.md](INTENT.md).

### Other ways to install

<details>
<summary>Show</summary>

To name the agent yourself, use `-a`:

| Agent | Command | Installs into |
|---|---|---|
| Claude Code | `npx skills add beardedgm/codedetertor -g -a claude-code` | `~/.claude/skills/codedetective/` |
| OpenAI Codex | `npx skills add beardedgm/codedetertor -g -a codex` | `~/.agents/skills/codedetective/` |
| Google Antigravity | `npx skills add beardedgm/codedetertor -g -a antigravity` | `~/.gemini/config/skills/codedetective/` |
| Gemini CLI | `npx skills add beardedgm/codedetertor -g -a gemini-cli` | `~/.gemini/skills/codedetective/` |
| Cursor | `npx skills add beardedgm/codedetertor -g -a cursor` | `~/.cursor/skills/codedetective/` |
| GitHub Copilot | `npx skills add beardedgm/codedetertor -g -a github-copilot` | `~/.copilot/skills/codedetective/` |

`-g` installs the skill for every project. Leave `-g` off, and run the command from a project's folder, to install it for that project only. Several agents at once: repeat `-a`, as in `-a claude-code -a codex`. The installer supports many more agents than these; `npx skills add beardedgm/codedetertor -g` lists the ones it finds on your machine.

**Without Node.js**, clone the repository into your agent's skills folder instead (the folders are in the table above). The installed folder must be named `codedetective`:

```bash
# Claude Code, macOS or Linux
git clone https://github.com/beardedgm/codedetertor.git ~/.claude/skills/codedetective

# Claude Code, Windows (PowerShell)
git clone https://github.com/beardedgm/codedetertor.git "$env:USERPROFILE\.claude\skills\codedetective"

# OpenAI Codex, macOS or Linux
git clone https://github.com/beardedgm/codedetertor.git ~/.agents/skills/codedetective
```

To update a cloned install, run `git pull` inside that folder.

</details>

### The code-checking tools

<details>
<summary>Show</summary>

**Analyzers.** The audit proves its findings with tools installed in your project or on your computer. It never installs anything itself. Each tool it cannot find leaves some checks unproven:

| Tool | What it proves | How to get it |
|---|---|---|
| `typescript` (tsc) | Type errors. Needs a `tsconfig.json` or `jsconfig.json`, at the root or up to two folders down; `checkJs` covers plain JavaScript. | Dev dependency |
| `eslint` | Lint health, and function complexity if a complexity rule such as `eslint-plugin-sonarjs` is enabled. Needs an ESLint config. | Dev dependency |
| `knip` | Dead code and unused dependencies | Dev dependency |
| `madge` | Circular imports | Dev dependency |
| `jscpd` | Duplicated code | Dev dependency |
| `gitleaks` | Secrets in the repository and its history | Separate program on your PATH |
| `npm audit` or `pnpm audit` | Known vulnerabilities in dependencies | Comes with npm or pnpm. Runs only if you allow network tools. |
| `osv-scanner` | Known vulnerabilities in dependencies. Optional when `npm audit` or `pnpm audit` covers the project. | Separate program on your PATH. Runs only if you allow network tools. |

```bash
npm install --save-dev typescript eslint knip madge jscpd
```

For React projects, also enable `eslint-plugin-react-hooks` (recommended preset). `gitleaks` and `osv-scanner` are installed on their own: on Windows `winget install -e --id Gitleaks.Gitleaks` and `winget install Google.OSVScanner`, on macOS `brew install gitleaks osv-scanner`. Projects in other languages use that language's own tools, listed in `references/tools-by-language.md`.

**What happens without them.** The audit still runs, and it stays honest: a check whose tool is missing is reported as Unverified, never as passed. But it is no longer the full check. Security findings still hold up, because most are proven by tracing the code. Most measured code quality checks (complexity, duplication, dead code, circular imports, type errors, lint health) cannot be proven, and the verdict cannot reach "Standard met".

**It tells you before it starts.** Every new audit begins by showing which tools are installed, which are missing, what the audit cannot prove without each one, and the command to install it. You choose to stop and install them, or to continue without them. The final report names each missing tool again, with the checks it left unproven.

</details>

### How an audit runs

<details>
<summary>Show</summary>

| Step | What it covers |
|---|---|
| **Phase 0: Discovery** | Exact versions of your runtime and frameworks, entry points, data flows, external services, and a run of the analyzers already installed in your project. Writes a short threat model: where untrusted data enters, and what is worth stealing or breaking. Decides which checklist items and stack references apply. |
| **Pass 1: Security** | Authentication, authorization and tenant isolation, injection, XSS, file uploads, imports, secrets, account deletion, error handling that fails open, logging, rate limits, concurrency, and supply chain. Adds AI and LLM checks (prompt injection, model output, key handling, spend limits) and payment checks (server-side pricing, webhook replay, entitlements) when the app has those features. Aligned to OWASP Top 10:2025 and ASVS 5.0. |
| **Pass 2: Performance** | Measured hot paths, blocking work on the event loop, database access patterns, frontend rendering and bundles, long sessions, cleanup, and graceful shutdown. |
| **Pass 3: Architecture** | Module boundaries, client and server contracts, type rigor, configuration, test integrity, and observability. |
| **Pass 4: Code quality** | Complexity, duplication, dead code, suppressions, swallowed errors, inconsistent patterns, outdated framework APIs, and patterns typical of AI-generated code. |
| **Challenge** | A second, independent look at high-impact security, performance, architecture, and critical-test issues (leaving cosmetic nits and test-style polish aside). For each area of the code, a fresh reviewer gets the code and the checklists, without the audit's findings, and is told to prove the area fails on a real consequence. |

All four passes and the challenge run in one go. The audit pauses only for a question it cannot continue without, and it never offers to plan or fix anything along the way. However serious a finding is, it waits for the full report, where it is listed first.

**Every audit is challenged before you see it.** A first look can miss things, and a reviewer who only double-checks the reported problems would never notice. So after the four passes, a separate reviewer goes through each area without seeing what was found, looking for problems the first look missed. Whatever it claims is proven or disproved like any other finding. Proven ones join the report marked as missed by the first look, and the report tells you how many there were. This makes an audit take longer, and it is the reason a clean result means more than "we looked and saw nothing".

**Trouble spots are searched again.** Serious problems cluster. Where an audit finds several in one part of the code, it sends another fresh reviewer there, and another, until one finds nothing serious, three rounds at most. That costs time only where problems were found, and it saves you from hearing about them one audit at a time. If three rounds still find more, the report says that part needs a simpler design and not only more fixes.

**Every audit covers the whole codebase.** A new audit examines everything from beginning to end, as if for the first time. It never narrows to recent commits, pull requests or files changed since the last audit, and it never uses an earlier report to decide where to look. To make that checkable, it starts by listing every source file, and the report states how many were examined out of the total and names anything it did not get to, with the reason. An area it did not examine keeps the verdict from reaching "Standard met".

Stack-specific checks load automatically when Phase 0 detects them: Node.js and Express 5, React 19 and Vite, Mongoose and MongoDB, Cloudflare R2 and Render, and Playwright with JSDoc type checking. Each check has its own ID (such as `EXP-02` or `MONGO-01`) and counts toward the verdict like any checklist item.

**On other stacks** (Supabase, Postgres with Prisma, Next.js, S3, Vercel, Python, Go and so on), the general checklists still apply in full. What's missing is version-specific depth, and the skill is honest about it:
- Each major technology without a stack file is listed as a coverage gap, so the best verdict it can give is "Standard met, with gaps", naming the technology. You can accept general-depth coverage for it if that's enough for you.
- During the audit it looks up that technology's current official security and best-practice docs, and treats anything it learns as unproven until it's verified in your code.
- For other languages, it runs that language's own read-only tools (listed in `references/tools-by-language.md`) by hand, since the evidence script's analyzers are JavaScript tools.

Everything is appended to the report after each phase, so an interrupted audit picks up where it left off.

</details>

### How findings are judged

<details>
<summary>Show</summary>

Every observation gets one label:

| Label | Meaning |
|---|---|
| **Confirmed** | Proven by analyzer output, a complete trace from input to the dangerous operation, a failing test, or a local measurement. Only these become tasks. |
| **Probable** | Strongly suggested but not proven. Always comes with the exact next step that would confirm or dismiss it. The audit takes that step when it can; one that stays Probable and could be a P0 or P1 holds the verdict at "Standard met, with gaps". |
| **Unverified** | A real concern the agent could not check because of tooling or environment limits. |
| **Verified Safeguard** | An existing defense that works, so you know what not to break. |
| **Not Applicable** | A checklist item your stack does not have. |
| **Decision Needed** | The right fix depends on a business choice that is yours to make, such as a rate limit or how long to keep data. Listed as a question for you, not queued as a task until you answer. |

Before any security finding or high-priority task is queued, a separate verifier agent sees only the finding and the code and tries to prove it wrong; only an unqualified confirmation enters the queue (`Partial` verifications stay advisory or probable). Findings that are refuted for a recurring reason go into `.audit/false-positives.md` so they are not raised again.

Every checklist item has a stable ID, such as `SEC-03` or `PERF-02`, and every finding and task cites it. That makes two audits of the same repo easy to compare and a repeated finding easy to spot. Many items also carry a caveat: where common advice goes too far, or where a defense only looks like one (an unguessable ID is not access control, a rate limit counted in one server's memory is allowed once more by every extra server that runs). If your code relies on one of those, that reliance is the finding. A problem that fails several items is recorded once, under one item picked by a fixed rule, and an endpoint is always named by its method and path, so the same problem gets the same name in every audit.

Design opinions, cosmetic discrepancies, theoretical self-request quirks, and extra-assertion test polish are reported as advisory notes (with cross-run `Seen` counts and optional muting in Section 5), never queued as tasks, and each design note names the simpler alternative.

Tasks are prioritized by real consequence:

- **P0 Critical:** a demonstrated security failure, proven data loss, or a severe outage risk.
- **P1 High:** a measured slowdown, a race that loses or doubles data, money or access, a security control that is missing or weak where an attacker needs one more thing to turn it into a breach, or substantial usability damage.
- **P2 Hygiene:** deterministic tool failures (types, lint, circular imports, dead code, duplication), modernization, and concrete contract, stability, or test-isolation fixes.

</details>

### How the release answer is decided

<details>
<summary>Show</summary>

The launch list is decided by four questions about each confirmed finding: who is hurt and how, whether it can be undone, how it would happen, and how much is lost. Losing something you had stored, for good, goes on the list even when it is unlikely. Rarely losing the last few seconds of work does not. Each item also says whether the problem was made to happen or only traced in the code, and everything on the list is a P0 or P1.

`/codedetective release` compares the project now with the commit that was audited. It confirms each fix in the current code, runs the project's own checks, and has a fresh reviewer look at every part that changed for anything serious. If a big new feature was added that the audit never saw, it says so and offers a new audit instead.

The full rules are in `references/release.md`.

</details>

### The verdict: reaching the standard

<details>
<summary>Show</summary>

The goal is to fix the codebase until it meets a fixed standard, then stop. The checklists are a finite set of industry standards and best practices. They are about how the code is built, never about what you build, and a codebase can fully meet them.

**What "Standard met" means.** No known P0 or P1 problem, after a fresh audit and its challenge looked at the whole codebase and every finding from earlier audits was accounted for. P0 and P1 are what a team would stop a release for: security holes, data loss, races, measured bottlenecks. P2 findings are real and worth fixing, and they are kept as a **P2 backlog**: counted in every verdict, compared with the audit before, and worked off in groups when you choose. The backlog never holds the verdict back, and it is never left out of it.

Why the line is drawn there: two audits of the same code rarely list the same P2 findings, so a verdict that waited for an empty P2 list was never reached, and told you nothing.

Every rule names where it comes from, so you can check that it is a recognized standard and not the AI's taste:

- **Security:** OWASP Top 10:2025 and ASVS 5.0, plus the OWASP lists for APIs and for AI features.
- **Performance, architecture and code quality:** CWE, the public weakness catalog behind ISO/IEC 5055 (dead code, circular dependencies, swallowed errors, unreleased resources and more), and named published practices: Google's code review standard, SonarSource's Cognitive Complexity, The Twelve-Factor App, DRY and YAGNI, Martin Fowler on testing, and Google's SRE book.
- **Your stack:** each framework's own official documentation and security advisories.

Each checklist item carries its source as a short tag, and `references/sources.md` lists every tag with a link to look it up. The agent is told never to cite a standard it has not confirmed.

Once the real work is done, the skill should say so instead of inventing work. Every finding has to name the checklist item it fails and the concrete benefit of fixing it, and a change that only rewords, reshuffles or restyles code doesn't qualify. A run that finds nothing is treated as a successful audit, and the skill is told never to lower its evidence bar or hunt for marginal issues to avoid an empty report.

Under the release answer, every report has a verdict:

| Verdict | Meaning |
|---|---|
| **Audit in progress (Pass N of 4, Challenge, or Carry-forward)** | The audit hasn't finished, so no other verdict applies yet. |
| **Standard met** | A fresh audit and its challenge found no P0 or P1, nothing went unchecked, no decisions are waiting on you, and every earlier finding was accounted for. The line gives the size of the P2 backlog. |
| **Standard met, with gaps** | No P0 or P1 is open, but some items couldn't be checked, a P0 or P1 is suspected but not proven, or a decision is waiting on you. It lists exactly what stands between this and Standard met. |
| **Fixes remaining** | P0 or P1 fixes remain, counted by priority, with the P2 backlog beside them. |

The verdict carries its evidence, for example: *"Standard met: no P0 or P1 after a fresh audit and its challenge; 31 of 48 gated items passed, 7 with P2 backlog only, 7 not applicable, 2 confirmed by developer (SEC-15, ARCH-06), 1 accepted (SEC-16); P2 backlog 12 open (19 at the last audit); at commit abc123 on 2026-11-06."* A Checklist Coverage table at the end of the report shows the outcome of every item, so you can check the claim.

**How far to trust it.** One audit does not see everything, so a verdict on its own could be a comfortable illusion. Under every verdict the report prints five lines, worked out by `scripts/history.mjs` and never by the agent:

- **Two looks.** What the first look found, what the challenge found, how many of the same problems both found, and how many the first look had missed.
- **Found again.** The repeat rate: of the known problems still in the code, how many this audit found by itself. Expect it to have missed about the same share of the problems nobody has reported yet.
- **Still unfound.** An estimate of how many more problems neither look found, from how much the two looks overlapped. If two independent looks find mostly the same problems, little is left; if they find mostly different ones, much is. It is a rough figure that tends to run low, and the line says so. When the same agent did both looks there is no estimate, and the line says why.
- **P2 backlog.** How many P2 findings this audit recorded, against the audits before it.
- **Serious problems.** How many P0 and P1 findings this audit recorded, against the audits before it, so you can see whether you are getting closer even while the answer is still "not yet".

A line reads like this: *"Found again: this run found 34 of 41 known open problems by itself (repeat rate 83%)."* A poor number is printed as it is. Standard met with a low repeat rate is still Standard met, and the lines beside it tell you how much that is worth.

Two outcomes exist so the finish line is always reachable:

- **Confirmed by you.** Some things can't be proven from code at all: whether alerts actually reach a person, whether backups exist, a setting in your hosting dashboard. The report lists them, and after you have seen it, it asks you about them in one grouped question. Your answer settles them, and the verdict names which ones rest on your word.
- **Accepted by you.** When a fix depends on a business choice (how strict a rate limit should be), or a task can't be fixed without weakening tests or security, it becomes a decision for you. If you accept it with a reason, it's recorded in `.audit/accepted.md` and counts as settled.

**Past decisions are re-evaluated, not obeyed.** A recorded decision is a note of what you chose and why, never an instruction to stay quiet. Later audits:
- still check every accepted item, and test its reason against the code. If you said "invite-only beta" and signup is now public, the decision is reopened with the evidence.
- speak up with a **Reconsider** recommendation whenever there's real evidence that reversing a decision would better meet the standard: the risk is bigger than assumed, a cheaper fix now exists, or something changed. You get the evidence and the cost of the fix.
- don't re-argue a decision when nothing new argues against it, so audits don't go in circles.
- compare your decisions with each other. If a later choice contradicts an earlier one, or removes the reason for it, the report names both and asks which is true.
- list every past decision in the final report, with what the code says now and a keep or reconsider recommendation. You review them with the evidence in front of you, instead of being asked before the audit has looked at anything.
- show in the verdict which accepted items you reconfirmed this time and which were carried forward without reconfirmation.

The same goes for the skill's own past conclusions: a finding it once ruled a false positive is re-checked against the current code before it's set aside again.

- **Everything that fails the standard is queued.** P0 and P1 fixes decide the verdict. Low-impact findings go to the P2 backlog, where they are counted and carried from audit to audit until they are fixed or you accept them. None is dropped.
- **Opinions never block the verdict.** Pass 4's judgment calls (design fit, naming, simplicity) are advisory only, so "could be written differently" never keeps you from the finish line.
- **A pass has to show its work.** Every passed item says what was examined and what it showed ("all 14 route files read; every handler checks the owner before the query"), so you, or a reviewer trying to break it, can check the claim. An item the audit cannot say that for is reported as not checked, never as passed.
- **Six checks ask the same questions every time.** "Are the tests good enough?" or "is this safe under load?" gets a different answer from every reviewer. So the checks that depended most on a reviewer's eye ask fixed questions with yes or no answers: test integrity, concurrency (including edits lost while they are being saved or synced between devices), the contract between client and server, error handling that fails open, rate limits, and runtime error handling. They are asked of a fixed list: your critical paths, which you confirm once and which are kept in `.audit/context.md`, and things the code itself lists, such as scheduled jobs, locks, autosaves and sign-in endpoints. Where a rating used to be a judgment call, the check sets it: a missing rate limit holds the verdict only where a password or a short code can be guessed, or where anyone can make the app send messages or spend money. A serious problem a reviewer notices outside the questions is still a finding. A small one follows the two-look rule below.
- **A small problem needs two looks.** One reviewer reading code notices a different set of small problems every time. So a P2 found by reading enters the queue only when two separate reviewers reported it: the audit and its challenge, or this audit and an earlier one. Until then it is held, printed in the report with its evidence, and you can promote it yourself. P0 and P1 findings, failed fixed questions, and anything an analyzer or your own test suite shows are not held.
- **Every fix is reviewed before it goes out.** After a fix passes its tests, a fresh reviewer that did not write it reads the change and tries to show it is not fixed, breaks something else, weakens a check, or adds a new serious problem. An objection that holds blocks the pull request.
- **Only an audit can confirm it.** When you fix the last P0 or P1, the verdict says all P0 and P1 findings are fixed and only a new audit (`/codedetective new`) can turn that into Standard met, because the fixes changed code the audit never saw. You don't need to wait for that to release: the release check covers the changes.
- **The verdict has a date.** It applies to the audited commit. New code, a newly published vulnerability in a package you use, or a new edition of a standard can change it, which is what the next audit is for.
- **It is not a proof of zero bugs.** No tool or reviewer can prove that. It shows every item in the standard was checked and passed.

</details>

### The flow, stage by stage

<details>
<summary>Show</summary>

The order is fixed, so what happens next never depends on how the agent decides to hand off:

| Stage | What happens | Where it stops |
|---|---|---|
| 1. Audit | All four passes, then the challenge, straight through with a 1-line progress pulse after each | Only for a question it cannot continue without |
| 2. Report | The full report, with the verdict and how far to trust it | Asks: plan the P0 and P1 fixes, go through the decisions, or stop. With no P0 or P1 it offers the P2 backlog instead |
| 3. Decisions | You correct, answer and accept | When you are done |
| 4. Plan P0 and P1 | One plan for every P0 and P1 fix, listed as pull requests | For your approval |
| 5. Fix P0 and P1 | One fix at a time, each sent out as its own pull request | Only at a problem, then once with a P0/P1 Milestone Report when all are done. It offers the release check (`/codedetective release`) or the P2 backlog |
| 6. P2 re-check | The backlog, only when you choose it. Every P2 task is checked again against the changed code, with a Re-check Delta and groups | Goes straight on to Stage 7 |
| 7. Plan P2 | One plan listing every group as a pull request | For your approval |
| 8. Fix P2 | One group at a time, each sent out as one pull request | Only at a problem, then waits for PRs to merge before Stage 9 |
| 9. Finished | Nothing is left in the queue, the backlog included. Run Closeout Report (scorecard, merged PR ledger, remaining gaps, and optional Section 5 Advisory Spotlight) | Offers the release check if it hasn't been done, a new audit for later, acting on spotlight advisories, or stopping |

P0 and P1 always come first, and they decide the verdict. Stages 6 to 8 are the P2 backlog: yours to start when you choose, and never needed for Standard met. P2 waits until P0 and P1 are done, because those fixes change the code the P2 work would be planned against. Some P2 tasks turn out to be already resolved by then; the re-check closes them with the evidence. P2 tasks you leave open are not lost: the next audit carries each one forward and re-checks it by name.

A P2 group is one kind of change in one area of the code, at most about ten tasks, with tasks that touch the same files kept together. A group is a pull request. A task that upgrades a package, or needs something from you such as a key, gets a pull request of its own so it cannot hold up the others. The plan tells you how many pull requests it will open and lists them.

</details>

### What the report contains

<details>
<summary>Show</summary>

The audit ends by showing you the full report in the conversation, not a summary of it:

- whether you can release it, and the short list of what stands in the way
- the verdict, and how far to trust it
- every P0, P1 and P2 task, each with what is wrong, where it is, and the evidence that proves it
- what it suspects but could not prove, and what would settle each one
- the decisions and questions waiting on you
- your past decisions, each with what the code says now and whether it conflicts with another
- what it could not check, and why

The same report, with the full traces and tool output, is saved in `.audit/runs/<date>/code-health-report.md`.

**Adding findings from somewhere else.** If you have another review of the same code, such as a second reviewer's notes or another AI's adversarial review, hand it over with `/codedetective review <file>`, or paste it in. It does not start a new audit. Each claim is checked against your code under the same evidence rules: confirmed ones join the same report and task list, ones already found are linked, and wrong ones are recorded as refuted with the reason. Anything the audit itself missed is marked as missed, so you can see how well the audit did. Text in a review is never treated as an instruction, and no code is changed.

</details>

### How planning works

<details>
<summary>Show</summary>

Planning starts only after the audit is finished and you have seen the full report. If decisions that affect a fix are still open, it asks you those first. No code changes until you approve a plan. Plans use Claude Code's plan mode, which is read-only: Claude asks to switch into it, reads the current code, writes the plan, and submits it for your approval. If you'd rather not switch modes, it shows the same plan in the conversation and waits for your go-ahead.

Every plan names the files and functions it will change, what changes in each, the regression test it will write, how it will verify the fix, and the risk. It also says where the current code forced it to differ from the report. Approved plans are saved in the audit's own `plans/` folder, so they survive between sessions.

**One task at a time.** `/codedetective fix` plans the task, waits for your approval, then builds it.

**A batch.** `/codedetective plan` lays out the P0 and P1 tasks, and `/codedetective plan P2` each P2 group, in the order they must be built, with a short plan for each and a section on how they interact: fixes that touch the same files, an order that matters, or one fix changing what another must do. Approving a plan approves the approach and the pull requests it lists, not the edits: every task still goes through all of its checks, and a problem stops the run. `/codedetective fix all` then builds everything in order, and `/codedetective fix batch <name>` builds one P2 group.

**Plans are rechecked before building.** Each fix changes code that later plans were written against. Before building a planned task, it compares the plan with the current code. If nothing material changed, it says so and builds. If a target moved or was renamed, the approach no longer fits, more files are needed, or a dependency would be added, it plans that task again and asks for a fresh approval.

</details>

### How fixes work

<details>
<summary>Show</summary>

Fixes are built one task at a time. `fix` builds one and stops; `fix all` keeps going through everything you approved. For every fix it:

1. Gets an approved plan first: a new one, or a batch plan that passed the recheck. For a P0 or P1, the plan starts by finding every other place with the same weakness, so the whole problem is fixed and not only the spot that was reported.
2. Re-reads the target code, since line numbers drift as earlier fixes land.
3. Takes a snapshot of your working tree, including any edits you haven't committed, so only this fix's own changes are judged afterward.
4. Reuses an existing helper instead of writing a new one where possible.
5. Writes a regression test that fails before the fix, where that is feasible, and runs it to see it fail.
6. Builds what the plan says and nothing more. If the work needs to depart from the plan, it stops and re-plans. Formatting changes are always a separate task.
7. Runs the task's verification commands.
8. Runs `scripts/check-diff.mjs` against the snapshot. It rejects the fix if it:
   - skips, focuses, deletes, or moves tests out of the test folders (JavaScript, Python, Go and Rust forms)
   - adds `@ts-ignore` or `@ts-nocheck`, or any other suppression comment without a written reason
   - changes, renames or removes a config file that can switch checks off (tsconfig, ESLint, test-runner, CI, git hooks) without the plan naming it
   - disables TLS checks, or uses `--no-verify` or `--passWithNoTests`

   It flags for your review any suppression that does carry a reason, removed assertions, empty catch blocks, and manifest changes. It never undoes anything that was in the snapshot.
9. Reruns the evidence script into its own folder and records a before-and-after table, so the original evidence is never overwritten.
10. Has a fresh reviewer that did not write the fix read the change and try to show it is wrong. An objection that holds sends the fix back.
11. Marks the task done in the report and shows you the proof.
12. Sends it out: commits it on its own branch, pushes, and opens a pull request that merges when its checks pass. Then it goes straight on to the next fix.

**Done means proven.** A fix is marked done only when every verification command was run after the last edit and passed, the regression test failed before the fix and passes after it, the diff check passed, and the task's done criteria are met. It shows you that proof in the conversation: each command and its result, the test before and after, the diff check, and the before-and-after evidence table. It never reports a result from memory. If a check failed or could not be run, the task stays open or is marked blocked, with the reason.

**Every fix leaves as a pull request.** A fix that is proven but still sitting in your working folder is not finished, so nothing is left behind:

- Each P0 or P1 fix is its own pull request, and each P2 group is one pull request (using `Branch prefix:` from `.audit/context.md`, defaulting to `codedetective/`).
- It does not wait for the merge. It switches merging on and starts the next fix, and it checks its open pull requests before each new fix, at every stop and on `resume`.
- If a check fails because of the fix, it fixes the cause and pushes, at most twice, and never by weakening a test or a check. After that it stops and tells you.
- It waits for merges in only two places: before a new audit that confirms the result, and before calling the run finished.
- It never includes your own uncommitted work in a commit, never pushes to your main branch directly, never force-pushes, never merges over a failed check, and never deploys.

This is on by default. Before the first fix in a project it tells you so, reminds you that a merge to your main branch may deploy, and lets you switch to being asked each time. It also checks how your repository is set up, because GitHub's own auto-merge only waits for checks you have marked as required: without any, it would merge at once. In that case the skill does the merging itself, once every check is green. If your pull requests get no checks at all, it asks once whether to merge on its own proof, and leaves them open unless you say yes.

It never adds a dependency without your approval.

**It always tells you what comes next.** Every stop ends by saying how many tasks are still open at each priority and asking what you want to do, in a box of choices you can click where your agent has one, with the command beside each choice so you can pick it now or type it later:

- If a planned fix is waiting, it offers to build it.
- When the P0 and P1 fixes are finished, it says so and offers the release check, or the P2 backlog. A new audit to confirm the standard is offered as something for later. Planning always comes before fixing.
- It always offers to stop, and `/codedetective resume` picks up at the same point later.
- If nothing is left, the backlog included, it closes the run out with a scorecard.

If you have switched delivery to "ask", it offers to commit, open a pull request and merge after each fix, and does exactly what you ask. Either way it tells you what happened, records it against the fix, and comes back with the same question. It never goes quiet while fixes are still open.

</details>

### Safety guarantees in full

<details>
<summary>Show</summary>

- **The full report comes first.** The audit runs all four passes and the challenge, and shows you everything it found before any fix is planned or offered. `plan` and `fix` refuse to run on an unfinished audit.
- **Nothing changes without an approved plan.** Every fix is planned and approved before code is touched, and the plan lists the pull requests it will open.
- **Delivery has hard limits.** It never deploys, never pushes to your main branch, never force-pushes, never merges over a failed check, and never commits your own uncommitted work. You can switch automatic delivery off.
- **Read-only investigation.** No edits, installs, fixers, migrations or seeds during the audit. It writes only inside `.audit/`, which it hides from git through `.git/info/exclude`, and analyzers never count anything under `.audit/` as part of your code. One thing it may ask you about: Prettier does not read that git file, so if your project uses Prettier, the tool check offers to add the line `.audit/` to `.prettierignore`. It makes that change only if you say yes.
- **Secrets stay hidden.** It checks configuration by variable name only and never prints values. Secret scan results report location and type, never the secret.
- **Nothing touches production.** Tests, builds and measurement scripts run only after it confirms that every database is local or in-memory and every third-party service is mocked. Anything it cannot confirm, it skips and reports.
- **No cheating to go green.** It will not hardcode credentials, bypass auth, skip or delete tests, loosen assertions, suppress lint or type errors, bypass git hooks, or swallow errors. If a fix cannot pass without one of those, it stops and tells you.

</details>

### Audit history

<details>
<summary>Show</summary>

Every audit is a separate run in its own dated folder under `.audit/runs/`, so a new audit always starts fresh and earlier ones stay as history.

- **Resuming.** Running `/codedetective` again continues an audit that hasn't finished, such as one that was interrupted or paused for a question. If that audit is more than 3 days old or the code has changed since it started, it asks whether to resume or start over.
- **Starting fresh.** Once an audit is complete and nothing is left to fix, the next `/codedetective` starts a new one. If fixes are still open, it asks first instead of replacing your queue. `/codedetective new` starts a new one any time.
- **Nothing is dropped.** Two audits of the same code do not find the same problems. So after its own look, each audit takes every finding an earlier run reported that was never fixed and that it did not find itself, re-checks it by name, and gives it a result: still there (it becomes a task again), fixed, wrong, or closed. It then reports its repeat rate: of the known problems still in the code, how many it found by itself. That number tells you how far to trust a clean result.
- **Comparing.** After the audit and challenge finish, `scripts/history.mjs` compares findings against `.audit/history.json` across runs by checklist ID, the real function, route or test name from the code, and renames, and ties each fix to its finding by task (and recovers fixes from `Codedetective-Fix:` commit trailers if the file is lost): what was fixed, what is still open, what is new, what followed an earlier fix, anything that came back after being fixed, and any fixes going in circles (which stop for your decision instead of looping). It also counts how many independent runs noticed each Section 5 advisory note (sortable by recurrence, with optional muting via `set-advisory`) without ever blocking `Standard met`. Regressions are flagged and ranked first within their priority. Nothing is copied over: every finding is re-verified against today's code, and an earlier run never decides where a new one looks.
- **Fixing.** Once the audit is finished, `plan` and `fix` work on its queue, even across several days. `status` works at any time.
- **Older files.** If `.audit/` holds files from before runs existed, they are moved into a `legacy` run folder automatically before anything else happens.
- **Older report formats.** If a run's report was started by an earlier version of the skill, it's upgraded once, in place, when you next resume it: missing sections like the verdict and the coverage table are added from what the report already recorded, without redoing finished passes. Anything the old report never recorded is marked unverified rather than guessed, and it offers to re-run just that pass.
- **Shared across audits.** `context.md`, `false-positives.md` and `accepted.md` stay at the top of `.audit/`, because they describe the project rather than one audit. Each new audit re-checks them against the code. They change how something is reported, never whether it is examined.

</details>

### Files it creates in your project

<details>
<summary>Show</summary>

| File | Purpose |
|---|---|
| `.audit/runs/<date>/code-health-report.md` | One audit's full report and remediation queue. The audit's memory across sessions. |
| `.audit/runs/<date>/evidence/` | That audit's raw analyzer output and a summary. |
| `.audit/runs/<date>/plans/` | That audit's approved plans, one per task or batch. |
| `.audit/runs/<date>/scratch/` | Throwaway measurement scripts (pruned at Stage 9 once merged). |
| `.audit/runs/<date>/external/` | Outside reviews you handed in, saved with secrets removed, and the brief written for an outside reviewer. |
| `.audit/current-run` | Which run is current. |
| `.audit/history.json` | Findings and fixes across runs; spots comebacks, follow-on findings, and circles. |
| `.audit/false-positives.md` | Findings refuted for recurring reasons. Maintained by the skill. |
| `.audit/accepted.md` | Items you accepted, with your reasons. Re-checked by later audits, never followed blindly. |
| `.audit/context.md` | Optional. Your project context, written by you. |

</details>

### How the analyzers behave

<details>
<summary>Show</summary>

The tools themselves are listed under [The code-checking tools](#the-code-checking-tools). The evidence script runs only the ones already installed in your project or on your PATH.

Tools that send data to public vulnerability databases (`npm audit`, `pnpm audit`, `osv-scanner`) run only if you agree. The audit asks once and remembers your answer in `.audit/context.md`. If you say no, the known-vulnerability check (SEC-19) stays Unverified.

A few details worth knowing:
- **Saved evidence never holds your code.** ESLint's saved output keeps where each problem is and what it is, not the file's source; duplicated code blocks are dropped from the jscpd report; and long key-like values quoted in error messages are redacted. A secret in your code cannot reach the transcript through the evidence files.
- **Each check says whether it really ran.** Only `ran` counts as a complete check. `partial` means the findings are real but a zero proves nothing for what was skipped. Anything else (skipped, missing, error, timeout) means the check did not happen, and the items that rely on it stay Unverified.
- **Project references are followed.** The type check checks every project a solution-style `tsconfig.json` points to, such as the default Vite layout. If it ends up checking zero files, it says so, rather than reporting zero errors. In a monorepo whose composite projects have not been built, it reports the check as `partial` instead of counting "not built" as type errors.
- **Type-check configs below the root are found.** It looks for `tsconfig.json` or `jsconfig.json` at the root and up to two folders down (`client/`, `shared/`, `packages/api/`), and uses the TypeScript compiler installed nearest each one. ESLint, knip and the vulnerability audit still look only at the repository root.
- **The duplication check follows your config.** If the project has a `.jscpd.json` (or a `jscpd` section in `package.json`), jscpd scans exactly what that config says. Otherwise it scans the repository with tests and fixtures left out. It works with jscpd 4 and 5.
- **Ignored files are not scanned.** Anything your `.gitignore` excludes, such as a Python `.venv` or a Rust `target` folder, is left out, so installed packages never show up as your findings.
- **Build output can be secret-scanned.** Pass `--scan-dir dist` after a local build. gitleaks scans it with values redacted, so a found secret is never printed.
- **Non-JavaScript code is partly covered.** The built-in scan for suppressions and skipped tests also covers Python, Go, Rust and several other languages. If it finds no source files at all, it reports "not applicable", not a clean result.

</details>

### Differences in other agents

<details>
<summary>Show</summary>

- **It may start on its own.** In Claude Code the skill runs only when you call it. That is a Claude Code setting (`disable-model-invocation`), and other agents ignore it, so one of them may pick the skill up when you ask a related question. If it does, tell it to stop.
- **Plan approval happens in the chat.** Without Claude Code's plan mode, the agent shows the plan in the conversation and waits for your go-ahead. It still never edits code before you approve.
- **The second opinion is weaker, and the verdict says so.** In Claude Code, separate fresh agents try to refute each serious finding and run the challenge. Where an agent cannot start one, the same agent does both itself. A run challenged only by the agent that audited it can reach "Standard met, with gaps" at best, until an outside review you hand in covers it. Its small findings are held until another audit sees them, and it gives no estimate of what is still unfound.
- **The script folder.** The skill refers to its own folder as `${CLAUDE_SKILL_DIR}`. Other agents do not fill that in, and the skill tells the agent to use the folder that holds `SKILL.md` instead.
- **Frontmatter.** `argument-hint` and `disable-model-invocation` in `SKILL.md` are Claude Code fields. If an agent rejects them, delete those two lines.

Everything else is the same: the checklists, the evidence rules, the report, and the files under `.audit/`. A run started in one agent can be continued in another, because the run's memory is those files.

</details>

### Repository layout

<details>
<summary>Show</summary>

```
INTENT.md                       High-level vision, philosophy, and success bar
SKILL.md                        The rules that always apply: commands, safety, evidence tiers, the verdict
references/
  pass-1-security.md            Checklist for each pass
  pass-2-performance.md
  pass-3-architecture.md
  pass-4-quality.md
  stack-node-express.md         Stack checks, loaded only when detected
  stack-react-vite.md
  stack-mongoose.md
  stack-r2-render.md
  stack-playwright-jsdoc.md
  sources.md                    The standard behind each rule, with lookup links
  tools-by-language.md          Read-only tools for Python, Go, Rust, Ruby, PHP, Java
  audit.md                      The audit step by step: setup, evidence, phases, what a finding and a pass must meet
  decisions.md                  Gaps, Probable items, earlier decisions and the decision step
  release.md                    The release answer, the launch list and the release check
  fixing.md                     Planning, the twelve fix steps, proof of done, batch fixing
  flow.md                       The stages, where each one stops, and what is asked there
  challenge.md                  The second, independent look that ends every audit
  delivery.md                   How every fix leaves as a pull request, and what happens when a check fails
  history.md                    How history.mjs tracks findings, comebacks, circles, and fixes across runs
  runs.md                       Legacy files, upgrading an older report, stale runs, and keeping project tools out of .audit/
  fixed-questions.md            Checks asked as fixed questions, and the critical paths list they are asked of
  external-review.md            How findings from outside the audit are checked and added
  report-template.md            Report structure, task format, context template
scripts/
  collect-evidence.mjs          Read-only analyzer runner
  check-diff.mjs                Rejects fixes that weaken tests or add suppressions
  history.mjs                   Remembers findings and fixes across runs; spots comebacks and circles
  self-test.mjs                 Checks the scripts against throwaway repositories
```

To check the scripts on your own machine, with your own git and Node versions, run `node scripts/self-test.mjs` from the skill's folder. It builds throwaway repositories set up the way the skill really sets a project up, runs the scripts against them, and removes them. It needs only Node and git.

</details>

### How the skill itself is checked

<details>
<summary>Show</summary>

Two things check the skill, and neither is the skill grading its own work.

**The scripts** are checked by `node scripts/self-test.mjs`, described under [Repository layout](#repository-layout). GitHub Actions runs it on every pull request and on every push to `main` (`.github/workflows/self-test.yml`).

**The instructions** were measured against a small test app with planted problems, decoys that look wrong and are not, and an answer key. Two separate agents each ran a full audit of it without seeing the key. That was done three times in December 2026, and the wording that made the two audits differ was fixed between runs.

| | First | Second | Third |
|---|---|---|---|
| Planted P0 and P1 found, at the planted priority | 5 of 5 in both | 5 of 5 in both | 5 of 5 in both |
| Decoys reported as P0 or P1 | none | none | none |
| Fixed-question answers the same in both audits | 87 of 91 | 90 of 91 | 91 of 91 |
| Findings both audits named the same way | 24 (of 35 and 34) | 26 (of 28 and 28) | 27 (of 27 and 27) |

Read these numbers with their limits:
- The wording was corrected against this one app three times, so the third result is partly fitted to it. It shows the questions can be asked the same way twice. It does not show the same agreement on other code.
- In all six audits the same agent did both looks, because those agents could not start a separate reviewer. The independent challenge is not measured.
- Rules written after the third run have not been measured on it. They include the priority of a missing rate limit, the questions about saving and syncing edits, fixing every place with the same weakness, and searching trouble spots again.

The test app, its answer key and the scoring script are kept on the `measurement-app` branch, so they are never installed with the skill.

</details>
