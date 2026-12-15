# Pass 3: Architecture, Contracts & Test Integrity

Every item is a hypothesis. Cite the item's ID in every finding, task and plan. Prefer tool evidence from the run's `evidence/` folder over reading code by eye. Apply the stack reference files Phase 0 selected.

The tag in brackets after each item names the recognized source behind it. `references/sources.md` says what each tag is and where to look it up; cite it in the task's `STANDARD` field.

**ARCH-01 Module Boundaries** [CWE-1047, CWE-1054, CWE-1057]
Documented boundaries hold: shared code free of runtime-specific APIs, no forbidden cross-layer imports, no circular dependencies (see the circular import output).

**ARCH-02 Contract Symmetry** [CWE-602]
Verify that producers and consumers agree on payload shapes, saved formats, normalization and shared constraints. Every receiving trust boundary must independently enforce the checks required to protect it; client validation cannot substitute for server enforcement. Distinguish accidental contract drift from intentional differences such as server-only authorization, ownership, quotas and state-dependent validation. Shared shapes are ideally defined once and imported by both sides.

**ARCH-03 Type Rigor** [TypeScript strict; CWE-704; ban-ts-comment]
Results of the project's type checker. Implicit `any`, unchecked casts, untyped boundaries, loose types in core business logic, and the count and location of type suppression comments (see the suppression output). A whole-file type check opt-out is a finding.

**ARCH-04 Configuration** [Twelve-Factor III; CWE-1051]
Configuration loaded through one validated module at startup. Undocumented differences across environments, required variables with no validation, and defaults unsafe in production.

**ARCH-05 Test Integrity** [Fowler: Non-Determinism; Fowler: Test Coverage]
This item is asked as fixed questions. Read `references/fixed-questions.md` first. Ask these eight questions and no others, answer each Holds, Fails or Unverified, and record every answer in the report's Fixed Questions table.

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
| C2 | That test fails when the path is broken in the way the list describes. | The exact assertion that would fail, with its file and line, and one sentence tracing why. Where the project already has a mutation testing tool set up, run it on the path's function alone and cite its result instead (`references/tools-by-language.md`). | The path's starting point from the list, never a test |

Caveat: a coverage percentage says which lines ran, not which behavior was checked. C2 is answered by an assertion that would fail, never by a coverage figure.

- **A suite that cannot be run safely here** leaves T3 unanswered for that suite: Unverified, with what stopped it. T4 is then answered from the retry setting alone and says so.
- **Priority.** A failed question is Preventive and P2, because nothing is broken yet. When a skipped, focused or never-failing test is hiding a failure that exists today, shown by running it, the finding is that failure, against the checklist item the code fails and at its priority.
- **Stack items on the same ground** (for example `PW-01`, `PW-07`, `PW-08`) are settled by the answers here. Report a failure once, under ARCH-05, and name the stack item in the task.
- **Everything else you notice about tests is an advisory note**, never a task: a fake that behaves differently from the real library, a wait that may be too short, a weak assertion on a path that is not on the list, a case nobody tested. Record it in Section 5 under ARCH-05 with the test file and the test's name. If it is about a critical path's test, it is the answer to C2 and belongs there.

**ARCH-06 Observability** [Google SRE ch. 6]
Whether a failure in a critical path would actually be noticed: logging, metrics, alerts, error tracking, and a health check that verifies real dependencies rather than returning a static success.
