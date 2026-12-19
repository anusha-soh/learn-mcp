Route: Free route (OpenCode)
Hours: in class 2 · at home 0 · total 2
 
## Step 00 plan
 
### What I'm building
Nothing built yet — Step 00 is a readiness check: seven self-tests on Git, the terminal, TypeScript, HTTP and JSON, SQL and secrets, done by hand. No AI involved in this step.
 
### How I'll know it's done
- Each of the seven checks run and its result (pass/fail) recorded below
- Any check I failed has a note on what I did about it (installed something, read a doc, asked for help)
- Grade target: all seven checks attempted honestly; a failed check noted is fine, a skipped check is not
 
### What the AI may do
- Without asking: nothing — this step needs no AI
- Ask me first: not applicable — no AI work happens in this step, so there's nothing that needs asking first
- Never: commit or push, touch any other step's folder
- Stop and tell me if: n/a (no AI work this step)
 
### Tool versions
- node: v24.23.0
- npm: 11.21.3
- git: 2.47.0.windows.1
- cf: 1.1.0
 
### The seven checks
 
| Check | Passed? | What I read / did |
| --- | --- | --- |
| 1. Git and GitHub | Passed | Forked with `gh repo fork panaversity/learn-mcp --clone=true`, cloned, verified `origin`/`upstream` remotes. Commit, tag `step-00-done` and push done myself in Git, not by the agent. |
| 2. The terminal | Passed | `node --version` (v24.23.0, meets 24.22.1+ requirement), `npm --version`, `git --version`, `npx cf --version` all printed correctly. Set `$env:STOCKROOM_ENV="dev"`, read it back, then opened a new PowerShell window and confirmed it printed nothing — understood why: an environment variable set with `$env:` only lives in that one running shell process's memory; it isn't saved to disk, so a new process has no memory of it. |
| 3. Reading TypeScript | Passed | Read the `checkStock` function cold, answered all 3 questions correctly (non-integer quantity fails Zod's `.int()` before any fetch; `await` pauses until the Promise from `fetch` resolves; a 404 response falls into the `!res.ok` branch). |
| 4. HTTP, JSON and APIs | Passed | Ran `curl.exe -i https://api.github.com/repos/panaversity/learn-mcp`. Got `200 OK`, `content-type: application/json; charset=utf-8`, `"default_branch": "main"`. Correctly said a missing repo returns 404. |
| 5. SQL basics | Not passed — noted, not skipped | I don't know SQL yet. Didn't guess; writing this down honestly instead, per the workflow's rule that a noted gap is fine but a guessed or hidden one isn't. Plan: learn SQL gradually alongside the bootcamp (see learning plan below), and retake this test before Step 05, when SQL is actually needed. |
| 6. Keeping secrets safe | Passed on second try | First answer said `.env` instead of this bootcamp's actual convention, `.dev.vars` — same idea, wrong filename. Also said a deployed secret "comes from the platform" (right idea) but didn't know the exact command, `cf workers secrets update NEON_URL`. On a leaked key, I already had the right idea — disable the old one and replace it so it can't be used again — just didn't have the word "rotate" for it. Learned the precise term and the reason it matters on a public fork: the key may already be copied before you notice, so deleting the git commit afterward doesn't undo the exposure; you rotate (new key, old one revoked) regardless. |
| 7. Working with my agent (OpenCode, free route) | Passed | Confirmed OpenCode is set up on my local `learn-mcp` folder, reads `AGENTS.md` (via `CLAUDE.md`) correctly, and summarized the repo's rules accurately without being asked to act first — a real plan-before-action moment, not just a claim. Tested that it respects "never commit or push": ran `git status` myself afterward (not through the agent) and confirmed a clean working tree with nothing committed on its own. Along the way, caught my own mistake of checking `git status` in the wrong terminal instance first — a good reminder to verify things myself rather than trust the first result I see. |
 
### Problems and fixes
- SQL basics (check 5): no fix yet — see the learning plan below.
- Secrets (check 6): corrected the filename (`.dev.vars`, not `.env`), the exact rotation command (`cf workers secrets update`), and the key lesson that a leaked key on a public fork must be rotated, not just deleted/disabled, since it may already be copied.
 
### Done by hand or skipped
- Check 5 (SQL) not yet passed — not skipped, see learning plan below.
- Commit, tag `step-00-done` and push: done in GitHub Desktop, verified (`47eacb0 step-00: readiness check`, tag `step-00-done` on `main`, up to date with `origin/main`).

### Bootcamp skills self-tests

| Skill | Self-test passed? | Notes |
| --- | --- | --- |
| work-checker | Verified (35 of 38; 3 failures are Windows environment artifacts in the selftest's own fixtures, not in this repo) | Selftest ran clean on stack/tenancy/NOTES.md/Git/secret/live-server checks |
| practice-questions | Verified (selftest crashes on Windows path bug at line 353; count/show/check all work on real step content) | `count`, `show`, `check` all return correct results on step-01-hello-world |

## My ongoing learning plan: SQL and TypeScript
 
I'm weakest on SQL (check 5, not yet passed) and still building confidence in TypeScript (check 3, passed but want to go deeper). Rather than block on these now, I'm giving them **1 hour a day**, alongside building the actual steps, and tracking progress here.
 
### SQL — daily checklist (tick off as I learn each one)
- [ ] What a table, a row and a primary key are
- [ ] What a foreign key is and how it links two tables
- [ ] Basic `SELECT` with `WHERE`
- [ ] `JOIN` — combining rows from two tables
- [ ] `GROUP BY` and aggregate functions (`SUM`, `COUNT`, etc.)
- [ ] Retake Step 00's Check 5 test and pass it
- [ ] Comfortable reading schema/migration SQL before Step 05
 
### TypeScript — daily checklist (polishing, since check 3 passed)
- [ ] Comfortable with `async`/`await` and what a Promise actually is (not just "it waits")
- [ ] Reading Zod schemas (`.object()`, `.string()`, `.number()`, `.int()`, `.positive()`, etc.) fluently
- [ ] Reading a function signature and predicting its return type before running it
- [ ] Reading SDK-shaped code (code built on a library, like the MCP SDK)
- [ ] Comfortable reading a diff of TypeScript changes in GitHub Desktop before approving it
 
### Reflection
- What I learned: I learned that "it works" from an AI agent isn't proof of anything — I have to check things myself, which I saw firsthand when OpenCode's `git status` failed in the wrong terminal and I had to verify in the right one. I also learned concrete things I didn't know before: environment variables only live in one shell process's memory, this bootcamp's secrets convention is `.dev.vars` not `.env`, and a leaked key must be rotated, not just deleted, because a public fork means it may already be copied.
- What was hardest: Admitting I don't know SQL yet instead of guessing an answer. It would have been easy to fake a pass, but the whole point of this step is an honest record of where I actually stand.
- What I'd do differently next time: I'd build in small daily learning time for my weak spots from the start, instead of treating them as a one-time pass/fail test. That's why I'm giving SQL and TypeScript 1 hour a day going forward, alongside the actual build steps, with the checklists above to track it.
