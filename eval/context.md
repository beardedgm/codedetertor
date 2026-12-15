# Project Context
- Project name and purpose: Notes Desk, a small notes service with accounts, a paid plan and exports.
- Stack (languages, frameworks, database, storage, hosting): Node.js 22, no framework and no dependencies. `server/store.js` stands in for the database adapter used in production. Two instances run behind a load balancer.
- Repository layout: `server/` is the API, `client/api.js` is the browser-side module, `test/` holds the tests.
- Claimed invariants to verify: a note is only ever read or changed by the account that owns it, unless it is marked public.
- Known concerns or recent incidents: none recorded.
- Production services that must never be touched: none are reachable from this repository.
- Areas out of scope: none.
- Network tools allowed (public vulnerability databases): no
- Audit without these tools (the developer's choice, with the date): ESLint, TypeScript, knip, madge, jscpd, gitleaks (2026-12-15)
- `.audit/` added to `.prettierignore` (asked once, only when the project uses Prettier): not needed
- Delivery: ask (2026-12-15)

## Critical paths
Confirmed by the developer on 2026-12-15. Every audit asks the same questions about each one (`references/fixed-questions.md`).

| ID | Path | Starts at | Broken means |
|---|---|---|---|
| CP-01 | Sign-in | server/accounts.js#signIn | a wrong password is accepted |
| CP-02 | Note ownership check | server/notes.js#requireOwner | one account can read or change another account's note |
| CP-03 | Password reset | server/accounts.js#resetPassword | a password is changed without a valid reset code |
| CP-04 | Plan change by webhook | server/billing.js#handlePlanWebhook | a plan changes on a request the payment provider did not send |
| CP-05 | Spend an export credit | server/billing.js#spendCredit | an export runs without one credit being spent for it |
| CP-06 | Save a note | server/notes.js#saveNote | a note is lost, or is saved under another account |
| CP-07 | Delete an account | server/accounts.js#deleteAccount | data of the account remains after it is deleted |
