# Read-only Tools by Language

The evidence script covers JavaScript and TypeScript tooling, plus a built-in scan for suppressions and skipped tests in several languages. For other languages, run the equivalents below by hand during Phase 0, under the same rules as the script:

- Run only tools already installed in the project or on PATH. Never install one during reconnaissance; list missing ones as recommendations.
- Never use a fix or format mode (`--fix`, `format`, `-w`).
- Send any build output to a temp folder, never into the repository.
- Tools marked "network" query public vulnerability databases; run them only if the user agreed to network tools.
- Save each tool's output under the run's `evidence/` folder, and record in the summary which tools ran, which were missing, and how many files each checked. A tool that checked nothing makes the items it covers Unverified, never Passed.

Check the project's own configuration first (`pyproject.toml`, `setup.cfg`, `.golangci.yml`, `Cargo.toml`, `Gemfile`, `composer.json`, CI workflows). If the project already runs a tool, use its configuration rather than defaults.

| Language | Lint and quality | Types | Security | Known vulnerabilities (network) | Dead code and duplication |
|---|---|---|---|---|---|
| Python | `ruff check` | `mypy` or `pyright` | `bandit -r <src>` | `pip-audit` | `vulture`; `jscpd` also reads Python |
| Go | `go vet ./...`, `staticcheck ./...` or `golangci-lint run` | the compiler (`go build -o /dev/null ./...` or `go vet`) | `gosec ./...` | `govulncheck ./...` | `staticcheck` reports unused code; `jscpd` |
| Rust | `cargo clippy` with `CARGO_TARGET_DIR` set to a temp folder | the compiler (`cargo check`, same temp target) | `cargo clippy` lints; review `unsafe` blocks by hand | `cargo audit` | compiler warnings for unused code; `jscpd` |
| Ruby | `rubocop` | `steep` or `sorbet` if configured | `brakeman` (Rails) | `bundle audit` | `debride`; `jscpd` |
| PHP | `phpstan analyse` or `psalm` | same | `psalm --taint-analysis` | `composer audit` | `jscpd` |
| Java and Kotlin | the build's own check task with `--offline` where possible, writing to a temp build folder | the compiler | `spotbugs` with find-sec-bugs if configured | `dependency-check` if configured | `jscpd` |

## Test order, retries and mutation testing

For the fixed questions of ARCH-05 (`references/pass-3-architecture.md`). Use only what the project already has installed, and only after the isolation check in `SKILL.md`.

| Runner | Random order, for the second run of T3 | Retries to look for in T4 |
|---|---|---|
| Vitest | `--sequence.shuffle` | `retry` in the configuration, or `--retry` |
| Jest | `--randomize` (shuffles the tests within each file; default runner only) | `jest.retryTimes` |
| Node's built-in runner | `--test-randomize` (Node 26.1 and later; marked early development) | `--test-rerun-failures`, which reruns only the tests that have not passed yet |

For Playwright, see PW-07 in `references/stack-playwright-jsdoc.md`. For any other runner, use its own random-order option if the recorded version has one. Look it up in that version's documentation; never guess a flag. Without one, run the suite twice in its normal order and say so in the answer.

**Mutation testing, for C2.** Run a mutation tool only when the project already has one set up, and only on the critical path's own function (StrykerJS: `--mutate <file>:<startLine>-<endLine>`). A surviving mutant fails C2 only when it is one of C2's plain breaks, the check or the write removed (`references/pass-3-architecture.md`). Any other surviving mutant follows "What falls outside the questions" in `references/fixed-questions.md`. The tool works in a copy of the code: check where its configuration puts that copy and its reports, and if either is a tracked path, do not run it and answer C2 by naming the assertion instead.

Suppression and skip markers for these languages (`# noqa`, `# type: ignore`, `@pytest.mark.skip`, `//nolint`, `t.Skip()`, `#[ignore]`, `#[allow(...)]`) are already counted by the evidence script's built-in scan and checked by `check-diff.mjs`.
