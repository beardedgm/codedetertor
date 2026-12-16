# Pass 3: Architecture, Contracts & Test Integrity

Every item is a hypothesis. Cite the item's ID in every finding, task and plan. Prefer tool evidence from the run's `evidence/` folder over reading code by eye. Apply the stack reference files Phase 0 selected.

The tag in brackets after each item names the recognized source behind it. `references/sources.md` says what each tag is and where to look it up; cite it in the task's `STANDARD` field.

**ARCH-01 Module Boundaries** [CWE-1047, CWE-1054, CWE-1057]
Documented boundaries hold: shared code free of runtime-specific APIs, no forbidden cross-layer imports, no circular dependencies (see the circular import output).

**ARCH-02 Contract Symmetry** [CWE-602]
This item is asked as fixed questions. Read `references/fixed-questions.md` first. Ask these three questions and no others. Each is answered by a trace: Holds names the lines on both sides; Fails names the difference.

Of each critical path that takes a request across a trust boundary, where a client or another service calls the server (the list in `.audit/context.md`):

| | Holds when | A failure shows |
|---|---|---|
| B1 | Every rule the caller applies before sending (required fields, lengths, ranges, allowed values, plan limits) is enforced again by the receiver. Client validation cannot stand in for server enforcement. | The caller's rule and its line, and the receiver's handler with no matching check. |
| B2 | Caller and receiver agree on the shape of the request and of the answer: one shared definition that both import, or two definitions that match field by field in name, type and whether the field is required. | The field that differs, on both sides. |

Of each saved or exchanged format the project defines (found by search: export and import files, documents stored with a version or schema marker, payloads the project's own services send each other):

| | Holds when | A failure shows |
|---|---|---|
| B3 | Everything the writer puts in is read back by the reader, or is dropped on purpose and the code says so. | The field written and never read, or read and never written. |

Pin a failure of B1 or B2 to the critical path's starting point, and of B3 to the function that writes the format.

- **A caller outside the repository.** Where the caller is another organization's service (a payment provider's webhook, a partner's system) and neither its code nor its own definition of the request is in the repository, B1 and B2 are Not Applicable for that path; name the caller. What the receiver must check of such a caller is SEC-17's subject, and SEC-24's for a payment provider.
- **Not a difference:** rules that belong only on the server, such as authorization, ownership, quotas and checks that depend on stored state. The server is the side that must have them.
- **Priority** follows the task schema, by reachable consequence. A failure of B1 that lets a caller past a rule the product relies on is a security finding and needs the verifier's Survives.
- **Stack items on the same ground** (for example `JSDOC-04`) are settled by the answers here. Report a failure once, under ARCH-02, and name the stack item in the task.
- **Outside these questions:** wording in the documentation or the interface that disagrees with what the code does, two features that treat the same idea differently, a difference on a path that is not on the list. Follow "What falls outside the questions" in `references/fixed-questions.md`.

**ARCH-03 Type Rigor** [TypeScript strict; CWE-704; ban-ts-comment]
Results of the project's type checker. Implicit `any`, unchecked casts, untyped boundaries, loose types in core business logic, and the count and location of type suppression comments (see the suppression output). A whole-file type check opt-out is a finding.

**ARCH-04 Configuration** [Twelve-Factor III; CWE-1051]
Configuration loaded through one validated module at startup. Undocumented differences across environments, required variables with no validation, and defaults unsafe in production.

**ARCH-05 Test Integrity** [Fowler: Non-Determinism; Fowler: Test Coverage]
This item is asked as fixed questions. Read `references/fixed-questions.md` first. Ask these eight questions and no others, answer each Holds, Fails or Unverified (Not Applicable only where this item says so), and record every answer in the report's Fixed Questions table.

Of each test suite (every test command the project defines, recorded in Phase 0):

| | Holds when | Answered by | A failure is pinned to |
|---|---|---|---|
| T1 | No committed test is skipped or focused. | The suppression output (`test-skip`, `test-only`, and the markers of other languages). A skip that depends on the platform or on an optional tool, with the reason in the code, holds; list it. | The test file and the test's name |
| T2 | Every test asserts something. | The linter's rule for tests without assertions, where the project has it on (`jest/expect-expect`, `vitest/expect-expect`, or the same rule in the plugin for the project's runner). Without one, by reading each test once: a test body with no assertion, no expected throw and no call to a helper that asserts fails. | The test file and the test's name |
| T3 | The suite gives the same result twice. | Two local runs, the second in random order where the runner has that option (`references/tools-by-language.md`), and only after the isolation check in `SKILL.md` ("Nothing runs against shared or production systems"). A test that passes in one run and fails in the other fails this question. | The test file and the test's name |
| T4 | No test passes only on a retry. | The runner's retry setting, and what the two runs of T3 report as retried. Retries that are switched on but were never needed hold; say that they are on. | The test file and the test's name |
| T5 | No test can reach a real outside service. | The suite's setup and configuration: every database is in-memory, containerized or a local throwaway, and every third party is faked or refused. This is the isolation check itself, so answer it before T3. | The setup or configuration file |
| T6 | Every test runs before release, whatever CI selects for one change. | The CI files. Where CI picks tests by the files that changed, two things must be true: some job runs the whole suite before a release or on the default branch, and a changed file that matches no rule runs everything. A project with no CI is Not Applicable for T6. | The workflow file or the selection script |

Of each critical path (the list in `.audit/context.md`):

| | Holds when | Answered by | A failure is pinned to |
|---|---|---|---|
| C1 | A named test exercises the path through its starting point. | The test's file and name. | The path's starting point from the list, never a test |
| C2 | That test fails when the path is broken in the way the list describes. | The exact assertion that would fail, with its file and line, and one sentence tracing why (see "The break for C2" below). Where the project already has a mutation testing tool set up, run it on the path's function alone and cite its result instead (`references/tools-by-language.md`). | The path's starting point from the list, never a test |

Caveat: a coverage percentage says which lines ran, not which behavior was checked. C2 is answered by an assertion that would fail, never by a coverage figure.

- **The break for C2** is the plainest one, made inside the path's starting point, the function the list names. For a path whose job is to refuse, make it never refuse. For a path whose job is to write, make the write not happen; and where the list's phrase names another outcome ("saved under another account"), make exactly that happen. Make one break for each thing the phrase names. C2 holds when a test fails for every one of them, and fails when any one leaves the suite passing. Where the function already behaves as a break would make it (the check is missing, or its result is ignored, or the data the phrase names is left behind), that break needs no copy: the suite passes today, so C2 fails. This decides when the two disagree: a path that already does, in any part, what the phrase calls broken fails C2, even if a test catches another part.
- **No subtler break.** A break that needs two requests at once is W1's question, not C2's. One that keeps the answer and changes the effect follows "What falls outside the questions". Code that calls the path and could skip it is a finding under the item whose subject it is (SEC-03 for an access check).
- **Showing C2 by a run.** Copy the project into the run's `scratch/` folder or a temporary folder, make the break in the copy, never in the working tree, run the suite there under the same isolation check as T3, and name the test that failed or say that none did.
- **C2 follows C1.** With no test that exercises the path there is none to ask about.
- **A suite that cannot be run safely here** leaves T3 unanswered for that suite: Unverified, with what stopped it. T4 is then answered from the retry setting alone and says so.
- **Priority.** A failed question is its own finding, Preventive and P2: what is wrong is the test. When a skipped, focused or never-failing test is hiding a failure that exists today, shown by running it, that failure is a second finding, under the checklist item the code fails and at its own priority, with its own task. Never fold the two into one: the fix of the failure usually repairs the test as well, and the P2 re-check then closes the test's task.
- **Stack items on the same ground** (for example `PW-01`, `PW-07`, `PW-08`) are settled by the answers here. Report a failure once, under ARCH-05, and name the stack item in the task.
- **Outside these questions:** a fake that behaves differently from the real library, a wait that may be too short, a weak assertion on a path that is not on the list, a case nobody tested. Follow "What falls outside the questions" in `references/fixed-questions.md`; a request to add assertions to a passing, steady test is below the materiality floor. If it is about whether a critical path's test fails for one of C2's plain breaks, it is the answer to C2 and belongs there.

**ARCH-06 Observability** [Google SRE ch. 6]
Whether a failure in a critical path would actually be noticed: logging, metrics, alerts, error tracking, and a health check that verifies real dependencies rather than returning a static success.
