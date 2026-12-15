# Stack Reference: Playwright & JSDoc Type Checking

Written against current Playwright and TypeScript `checkJs`, late 2026.

Each item has an ID. When Phase 0 loads this file, its items are gated like checklist items: cite the ID in findings, tasks and Checklist Coverage.

## Playwright

- PW-01: **Isolation.** Each test runs independently with its own storage, cookies and data. Flag tests that depend on execution order or on shared server-side records. Tests that modify server state use separate accounts.
- PW-02: **Auth state.** Authentication uses a setup project and `storageState`, and the stored auth directory (commonly `playwright/.auth`) is gitignored because it contains cookies and headers.
- PW-03: **Locators.** Role and user-facing text locators (`getByRole`, `getByLabel`, `getByText`) rather than CSS or XPath tied to markup.
- PW-04: **Web-first assertions.** `await expect(locator).toBeVisible()`, not `expect(await locator.isVisible()).toBe(true)`, which does not wait.
- PW-05: **No sleeps.** No `waitForTimeout` used as synchronization.
- PW-06: **Third parties mocked** with `page.route()`; test only what the project controls.
- PW-07: **Flakiness.** Retries in config are not masking flaky tests; if it is safe to run locally, measure with `--repeat-each`.
- PW-08: **Environment.** End-to-end tests run only against a local or ephemeral environment, never a shared staging database.

How these are answered, so that two audits give the same answer:
- **PW-01, PW-06, PW-07 and PW-08** are settled by ARCH-05's fixed questions in `references/pass-3-architecture.md` (T3, T5, T4 and T5). Report a failure once, there, and name the item here in the task.
- **PW-03, PW-04 and PW-05** are answered by the linter where `eslint-plugin-playwright` is installed with the rule on: `no-raw-locators`, `prefer-web-first-assertions` and `no-wait-for-timeout`. A lint error is a finding shown by a tool. Where the rule is not on, what you notice by reading a test follows the two-look rule in `references/audit.md`.

## JSDoc with TypeScript checkJs

- JSDOC-01: **Config.** `tsconfig.json` or `jsconfig.json` sets `allowJs`, `checkJs`, `strict` and `noEmit`. `checkJs` is equivalent to `// @ts-check` on every file.
- JSDOC-02: **Suppressions.** Count and locate `@ts-nocheck`, `@ts-ignore` and `@ts-expect-error`. Each needs a justification; `@ts-nocheck` on a whole file is a finding.
- JSDOC-03: **Silent `any`.** Under `strict: true` (`noImplicitAny`), TypeScript control-flow narrows initializers such as `let x = null` or `const out = []` and emits `TS7034`/`TS7005` when a closure leaves them untypeable, so do not flag them when `tsc` passes with `strict` enabled. Silent `any` is a finding only when `noImplicitAny` is off, when an explicit `@type {any}` or `@type {Object}` widens a boundary, or when `tsc` reports an implicit-any error.
- JSDOC-04: **Shared shapes.** Request and response shapes are defined once (a `@typedef` or a shared schema) and imported by both client and server.
