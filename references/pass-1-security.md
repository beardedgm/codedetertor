# Pass 1: Security, Authorization & Data Integrity

Every item is a hypothesis to investigate, not a bug to find. For each, record a tier, a Verified Safeguard, or Not Applicable with a reason. Cite the item's ID in every finding, task, plan and false-positive entry. Map every security finding to its OWASP Top 10:2025 category (codes in brackets) and an ASVS 5.0 chapter where one fits. Also apply the stack reference files Phase 0 selected.

Work along the trust boundaries and assets named in Phase 0: start each item at the boundaries where untrusted data enters and follow it toward the assets.

**Caveats** mark where common advice goes too far or where a defense only looks like one. A caveat is part of the check: if the code relies on what a caveat calls insufficient, that reliance is the finding. Where the right fix depends on a business choice (a limit, a lifetime, what to keep), record it under Decisions Needed instead of forcing it into the queue.

The **conditional** sections apply only when Phase 0 finds the feature. Mark the whole section Not Applicable otherwise.

## Access control & identity

**SEC-01 Authentication & Sessions** [A07; ASVS V6, V7]
Trace login, token or session issuance, expiry, refresh and revocation. Inspect cookie flags (`HttpOnly`, `SameSite`, `Secure`), CSRF protection and CORS configuration. Check password hashing algorithm and cost, and that tokens come from a cryptographically secure source. Check that password reset and magic-link tokens expire quickly and die after first use.
Caveat: CORS is not authentication. A wildcard or reflected origin with credentials enabled is a finding even though "the browser blocks it."

**SEC-02 Self-contained Tokens** [A07; ASVS V9]
If JWTs or similar are used: algorithm pinned (no `none`, no algorithm taken from the token), signature verified on every request, expiry enforced, issuer and audience checked, secrets not shared across environments. Auth tokens are not kept in `localStorage` or other script-readable storage.

**SEC-03 Authorization & Tenant Isolation** [A01; ASVS V8]
For every create, read, update, delete, export and upload endpoint or handler, trace whether ownership or role is checked server-side. Confirm users cannot supply arbitrary IDs, foreign tenant IDs, storage keys or privileged fields to reach records outside their scope.
Caveat: unguessable IDs (UUIDs, random keys) are not authorization, a hidden button or admin URL is not access control, and a check in the client does not count. Each of these is a finding when it is the only defense.

**SEC-04 Property-level Authorization & Data Exposure** [A01; OWASP API3:2023]
Two directions: mass assignment (request bodies written into models without a field allowlist, letting a user set `role`, `tenantId` or `isAdmin`), and excessive exposure (whole database documents serialized into responses, leaking password hashes, reset tokens or internal fields).

**SEC-05 Request State Leakage** [A01]
In long-running server processes, look for request-specific or user-specific state held in module-scoped variables, globals, singletons or class-level fields, where one request can read or overwrite another user's data under concurrent load. This is a tenant isolation failure, not just a race. The same applies to caches keyed without the user or tenant.

**SEC-06 Open Redirects** [A01]
Redirect targets taken from request input (`next`, `returnTo`, `redirect`) in login, logout, magic-link and OAuth flows, without an allowlist of exact destinations.
Caveat: a "starts with our domain" check is bypassable (`ourdomain.com.evil.example`, protocol-relative `//evil.example`, encoded values). Only exact matches or relative paths count.

## Input & output

**SEC-07 Injection** [A05; ASVS V1, V2]
Trace untrusted input into database queries (SQL injection, NoSQL operator injection), shell commands, template rendering, outbound requests (SSRF [A01]), filesystem paths (traversal), deserializers, and regexes (ReDoS). For ReDoS, require a regex on user-controlled input with a demonstrated catastrophic pattern and no upstream length limit small enough to keep it fast; report it here, not under PERF-02 or a stack item.
Caveat: values that look internal (filenames on shared storage, job payloads, data from another service, model output) are untrusted if a user influenced them. Trust follows who wrote the value, not which channel delivered it.

**SEC-08 XSS & Frontend Security** [A05; ASVS V3]
Trace user-authored content (Markdown, rich text, SVG, custom blocks) to the DOM. Note where sanitization happens relative to the render boundary, and any raw HTML injection points. Check security headers, framing protection, and whether the Content Security Policy actually restricts script sources.
Caveat: a CSP that allows `unsafe-inline` scripts or wildcard script sources gives little XSS protection; report it as weak rather than as a safeguard.

**SEC-09 Prototype Pollution** [A08]
Deep merges or recursive assignment of request bodies into objects, keys like `__proto__` or `constructor` not stripped.

## Files & imports

**SEC-10 File Upload & Storage Lifecycle** [A01, A08; ASVS V5]
Trace upload authorization, key or path allocation (server-generated, never the client filename), size limits, and content type enforcement (declared type vs actual contents, such as magic bytes). Check signed URL method, scope, lifetime and reuse, and what happens to rejected or abandoned uploads: orphaned objects, or records pointing at unverified files.
Caveat: a declared `Content-Type` is a claim by the client. Only a server-side check of the stored object proves what was uploaded.

**SEC-11 Archive & Import Processing** [A08; ASVS V5]
For any archive or bulk import: path traversal (Zip Slip), decompression size limits (zip bombs), entry count limits, duplicate entries, where every entry ends up, and whether a failure rolls back cleanly.

## Secrets, crypto & data protection

**SEC-12 Secrets & Sensitive Data** [A04; ASVS V11, V14]
Verify secrets, keys, tokens and personal data cannot leak into client bundles, logs, error trackers, analytics, backups, exports or error responses. If a production build is safe to run locally into a temp directory, secret-scan the built output with the evidence script's `--scan-dir` (never a plain text search, which can print the secret); report location and type, never the value. Check how encryption keys are stored and used. Webhook and signature comparisons use timing-safe equality.
Caveat: removing a secret from the current code does not remove it from git history. A secret that was ever committed needs rotating, and the finding says so. Where verified synthetic test fixtures or intentionally blank build variables cause recurring `gitleaks` hits in tests or git history, suggest allowlisting those specific paths or fingerprints in `.gitleaks.toml` or `.gitleaksignore` (with developer approval) rather than re-triaging the same test-fixture count on every run.

**SEC-13 Account & Data Deletion** [A04; ASVS V14]
When a user or tenant is deleted, trace every store that holds their data: primary database, related collections, object storage (uploaded files), caches, search indexes, analytics, logs and backups. Report stores the deletion path never touches, and soft-deleted data that stays readable.
Caveat: what must be kept and for how long is often a legal or business decision. Record retention questions under Decisions Needed rather than deciding them.

## Failure handling, logging & abuse

**SEC-14 Mishandling of Exceptional Conditions** [A10; ASVS V16]
This item is asked as fixed questions. Read `references/fixed-questions.md` first. Ask these three questions and no others, of each critical path (the list in `.audit/context.md`). Each is answered by a trace: Holds names the handler and its line; Fails names the lines that show it.

| | Holds when | A failure shows |
|---|---|---|
| X1 | When a step on the path throws or is refused, the path stops: it does not grant access, report success, or carry on as if the step had worked. | The `catch` or handler, its line, and what it does next. |
| X2 | When the path writes in more than one step and a later step fails, the earlier write is undone or the whole is safe to run again: a transaction, a compensating step, or steps that are the same done once or twice. | The two writes, and nothing that joins them. |
| X3 | The caller learns that it failed, by an error answer or a visible message, and not only by a line in a log. | The error path that ends without telling the caller. |

Pin a failure to the critical path's starting point.

- **A path that writes once, or not at all,** holds X2; say which.
- **X3 follows X1.** A path that carries on as if the step had worked has not told the caller that it failed.
- **Background work** (a failure inside a scheduled job, timer or worker) is PERF-07's question R2; report it there.
- **Priority** follows the task schema. A failure of X1 on an access or payment path is a security finding and needs the verifier's Survives.
- **Outside these questions:** error handling on a path that is not on the list, a message that could be clearer, a call with no time limit. Follow "What falls outside the questions" in `references/fixed-questions.md`.

**SEC-15 Security Logging & Alerting** [A09; ASVS V16]
Security events (failed logins, authorization denials, admin actions, password resets) are logged; PII, tokens and secrets are not. Error tracker events are scrubbed before sending. Production error responses hide stack traces, queries, paths and internal names. Something actually alerts when these events spike.

**SEC-16 Abuse Controls & Business Flows** [A06; OWASP API4:2023, API6:2023]
This item is asked as fixed questions. Read `references/fixed-questions.md` first. Ask these three questions and no others. Each is answered by a trace from the route to the limiter.

Of each endpoint of these kinds (found by search, from the route table and from the callers of each outside service recorded in Phase 0; list every one): signing in, signing up, password reset, and sending a verification or an invite; upload signing and uploads; and any endpoint that calls a paid third-party service. An upload endpoint takes a file's bytes as the request body or as a multipart part, or signs a URL for one. An endpoint that takes data inside a JSON body is not one; the pipeline's A3 covers its size.

| | Holds when | A failure shows |
|---|---|---|
| A1 | A rate limit or quota applies to it before the costly work is done. | The route, with no limiter between the request and the work. |
| A2 | The limit's counter is kept in a shared store, so it holds when more than one instance runs. | The counter kept in one process's memory. |

Of the request pipeline as a whole, and of each upload endpoint:

| | Holds when | A failure shows |
|---|---|---|
| A3 | A request body above a stated size is refused before it is parsed or stored. | The parser or upload handler with no size limit. |

Pin a failure of A1 or A2 to the route's registration: the file that registers the route, with the endpoint named by its method and path, `POST /password-resets` ("Units found by search" in `references/fixed-questions.md`). Pin a failure of A3 to the file that sets up the pipeline, or to the upload handler's function.

Caveat: a rate limiter that counts in one process's memory allows the limit once for each instance that runs, including the overlap window during a deploy. Counters belong in a shared store.

- **A2 follows A1.** With no limit there is no counter to ask about.
- **The right limit is a business decision.** A1 asks only whether a limit applies before the costly work. Whether its number is right goes under Decisions Needed, never into the queue. What the limit counts by is outside these questions.
- **One instance only.** When A2 fails and `.audit/context.md` records that the project runs a single instance, record a Decision Needed in place of a task: ask whether that will stay true, including the moment a deploy overlaps the old instance with the new.
- **Priority** is set here, not judged case by case.
  - P1: A1 fails on an endpoint that checks a password, or a code with fewer than 64 random bits (a 6-digit code has about 20). Nothing then stops guessing.
  - P1: A1 fails on an endpoint that can be called without signing in and where each request sends a message or spends money. Anyone can then flood a person's inbox or run up a bill.
  - P2: every other failure of A1 or A2, including sign-up, uploads, an endpoint that needs a signed-in account, a check of a longer random token, and a limit that counts in one process.
  - A3 follows the Performance rule in `references/audit.md`.
- **A counter that cannot last.** Where the project's own deployment files show that a request may be served by a fresh process (serverless functions), a limit counted in memory is no limit: A1 fails.
- **Outside these questions:** an endpoint of another kind that could be scripted at scale, a limit counted by something the caller controls or by an address every caller shares, the cost of checking one request, stored records that grow without a cap. Follow "What falls outside the questions" in `references/fixed-questions.md`.

**SEC-17 Webhooks & Integrations** [A08; OWASP API10:2023]
Inbound webhooks verify signatures, reject replays, and process idempotently. Responses from third-party APIs are validated before use. A payment provider's webhook is reported under SEC-24 when the payments section applies.
Caveat: a secret or unguessable webhook URL is not authentication. Only a verified signature is.

## Consistency & supply chain

**SEC-18 Concurrency & Consistency** [A06]
This item is asked as fixed questions. Read `references/fixed-questions.md` first. Ask these twelve questions and no others. Each is answered by a trace: Holds names the mechanism and its line; Fails names the lines that show it.

Of each critical path that creates, changes or deletes stored data (the list in `.audit/context.md`):

| | Holds when | A failure shows |
|---|---|---|
| W1 | Where the path decides from stored data and then writes something that changes what it read (is a credit left, is the code unused, is the name free, which records belong to the account), the read, the decision and the write are one step: a transaction, a conditional write or version check, a unique index, or a single atomic operation. Another request that touches the same record at that moment, on this path or another, cannot slip between them. A path that makes no such decision holds; name its write. | The read, the decision and the write, with nothing that makes them one step. |
| W2 | The same write sent twice does no harm, as when the write succeeded, the answer was lost and the client tried again: an idempotency key, a natural key or upsert, or an operation that is the same done once or twice. | What the second attempt does: a second row, a second charge, a counter moved twice. |
| W3 | Whatever makes W1 hold still holds with two instances of the server running, as during a deploy: it lives in the database or a shared store, not in one process's memory. | The in-process lock, map or queue it rests on. |

A critical path that only reads or checks (a guard such as an ownership check) is not asked W1 to W3 and gets no rows. W3 follows W1: when W1 fails there is no mechanism to ask about, and when W1 holds because the path makes no such decision, W3 holds with it.

Of each lock, lease or mutex the code defines, one unit per lock name (found by search):

| | Holds when | A failure shows |
|---|---|---|
| L1 | Its holder cannot write after losing it: it cannot expire while held, or the holder checks that it still holds it before each write that depends on it. | The expiry, and the write that runs with no check after it. |
| L2 | It is held in a shared store, so it still means something when two instances run. | Where it is held. |

Of each scheduled job, timer or queue worker that writes (found by search):

| | Holds when | A failure shows |
|---|---|---|
| J1 | It cannot do the same work twice when two instances are live or one run overlaps the next: a lease, a claimed-row update, or work that is the same done once or twice. | The trigger, and the write that would happen twice. |

Of each background saver in client code, the code that sends a user's edits without waiting for them to press a button each time, or keeps them to send later: an autosave, a save queue, an offline outbox, a draft store, an upload queue (found by search). The unit is the function that starts the send. Screens that share one saver are one unit; a screen that saves its own way is another.

| | Holds when | A failure shows |
|---|---|---|
| E1 | From the moment the user makes an edit until the server confirms it, a copy that outlives the page is kept on the device, and the next visit sends it or offers it. This covers an edit that is waiting, one that is being sent, and one that waits behind another. A handler that runs as the page closes is not enough by itself: a phone can end a page without running it. The kept copy is removed only when that edit itself is confirmed, never when some other save of the same record is (a change of view, a save made before the copy was restored). | The moment with no kept copy, and what the user loses if the page ends then. |
| E2 | An edit made while an earlier save is on its way is still sent afterwards. The answer to the earlier save does not mark it saved, clear it or draw over it. | The line that clears or replaces it. |
| E3 | When another device or tab has saved first, neither side's work disappears without a word: the two are merged from a base that is still the right one, also after a save that took several rounds or carried several records at once, or the save is refused and both versions are kept or shown. | The version that is lost, and the step that loses it. |
| E4 | An answer or a read that arrives late never replaces something newer: the code compares a version or an order before it applies what came back. | The read, the newer state, and the line that overwrites it. |
| E5 | A save belongs to the account and the record it was made for. Signing out, switching account, opening another record or deleting this one while it is on its way cannot send it, keep it or show it under another. Code that waits for an answer and then acts on "the open one" reads which one that is after the wait. | Where the account or record is read after the edit was made and not taken from the edit. |
| E6 | A save that fails, is refused, or lands without its answer arriving leaves the edit kept and the user told, and sending it again cannot put its older value over a newer one. | The path where the edit is dropped or stays silent, or the resend that overwrites. |

A form that saves only when the user presses a button and stays open until the answer comes is not a background saver. When the client's code is not in the repository, these questions are Not Applicable; when it has no such saver, write the search and "0 found".

Pin a failure of W1, W2 or W3 to the critical path's starting point, and of J1 to the job's definition: the function that does its work, not the timer or queue call that starts it. Pin a failure of L1 or L2 to the lock itself, with its name as the code writes it: the file that declares the name, or, when the name is written where the lock is taken, the function that takes it (the first in path order when several do). Pin a failure of E1 to E6 to the saver: the function that starts the send.

- **One instance only.** When W3, L2 or J1 fails only because the protection lives in one process, and `.audit/context.md` records that the project runs a single instance, record a Decision Needed in place of a task: ask whether that will stay true, including the moment a deploy overlaps the old instance with the new.
- **Priority** follows the task schema, by reachable consequence. A P0 or P1 needs the verifier's Survives like any other.
- **A lost edit** is P1 when the user's work, or a choice about who may see something, is gone or undone with no message in a situation ordinary use reaches (a slow connection, a locked phone, two devices). It is P2 when the screen showed the edit as not saved, or a copy is kept that the user can get back.
- **Where the project chose the rule** (its documents or a recorded decision say that this device's value wins, for example), E3 is not a finding. Say what the rule costs, and list it under Decisions Needed when the person losing the work is told nothing and no decision covers that.
- **Where the cause is the server's write** (it has no version check, so no client could notice), it is a failure of W1, and E3 fails with it: its evidence says "follows W1" and it shares that task.
- **Outside these questions:** something the screen only displays that goes stale or arrives out of order, a race on a path that is not on the list. Follow "What falls outside the questions" in `references/fixed-questions.md`. If it is on a listed critical path's write, it is the answer to W1 or W2 and belongs there.

**SEC-19 Software Supply Chain** [A03]
- Lockfile present, committed, and resolving to the expected registry only.
- Packages with install scripts identified; anything unexpected flagged.
- Dependencies that are very new, very low-download, or close misspellings of popular packages flagged for human review. AI-suggested code sometimes references packages that do not exist, and attackers register those names.
- CI actions pinned to a commit or trusted version.
- Known vulnerabilities from the evidence script (`npm audit` or `osv-scanner`, only if the user allowed network) or the ecosystem equivalent. Record which advisory source was used and its date.
- Agent instruction and skill files in the repo (`CLAUDE.md`, `AGENTS.md`, skill folders) are treated as code that steers tools, and reviewed for instructions that weaken security.

SEC-19 can be Passed only if a known-vulnerability check actually ran (status `ran` for `npm audit`, `pnpm audit`, `osv-scanner`, or the ecosystem equivalent from `references/tools-by-language.md`). A committed lockfile and clean install scripts are not enough: without an advisory check, SEC-19 is Unverified, and the report says the user can allow network tools to close it. A project that declares no third-party dependency at all gives an advisory check nothing to read: for it the known-vulnerability bullet is Not Applicable, naming the manifest that shows it, and SEC-19 is judged on the other bullets. This is the one case where an advisory tool's `skipped` or "not set up" status does not leave the item Unverified, whatever the evidence summary prints.

Caveat: a clean audit only means no known advisory matched. It does not detect a newly malicious package or make install scripts safe. Do not recommend runtime sandboxing (such as the Node permission model) as the fix for a supply chain finding; it is defense in depth, not containment.

## Conditional: AI & LLM features

Apply when the app calls a language model, runs agents with tools, uses retrieval (RAG), or streams model audio or text to users. Map findings to the OWASP Top 10 for LLM Applications 2025 as well as the main categories.

**SEC-20 Prompt Injection & Untrusted Context**
Text a user or third party can influence (messages, uploaded documents, retrieved records, web pages, tool results) reaches the model. Check that instructions and data are separated, that the model cannot be talked into using tools or data beyond the current user's scope, and that retrieval only returns records the current user may read.
Caveat: no prompt wording reliably stops injection. The defense is limiting what the model can reach and do, not asking it to behave.

**SEC-21 Model Output Handling**
Model output is untrusted input. Trace it to every sink: the DOM (render as text or sanitize), database writes (validate against a schema), URLs and redirects, shell commands, file paths, and other tools. Structured output is validated before use, not just parsed.

**SEC-22 Model Keys, Identity & Spend**
Provider keys stay server-side; any user-supplied keys are encrypted at rest and never logged or returned. Agents and tools act with the current user's permissions, not a shared admin credential. Per-user and global spend or token limits exist, with a cap that stops runaway loops, and requests have timeouts.

## Conditional: Payments & subscriptions

Apply when the app takes payments, runs subscriptions, or gates features by plan.

**SEC-23 Server-side Pricing & Entitlements** [A06]
Prices, plans and quantities come from the server's own data, never from the client. Access is granted only after a verified payment event (webhook or a server-side status check), not after the client returns from checkout. Plan checks for gated features happen on the server for every request.

**SEC-24 Payment Webhook Processing** [A08]
Payment webhooks verify the provider signature, store processed event IDs to reject replays, process idempotently, and handle out-of-order events. Failed payments, cancellations, refunds and disputes each move the account to a defined state, and access is revoked when it should be.
Caveat: the checkout success redirect proves nothing about payment. Treat it as navigation only.
