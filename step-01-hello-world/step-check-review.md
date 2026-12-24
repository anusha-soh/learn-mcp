# Check of step-01-hello-world before commit

Checked on 23 December 2026 with the work-checker skill. Pass and fail come from the code's report, [`step-check.md`](step-check.md) (no AI in it, saved unedited). The leads in part 2 are Claude's reading: check each quote yourself before you act on it.

**Where it ran:** your local fork on Windows, manual (AI) half only. The code half was not run: its `selftest` fails on this Windows machine (35 of 38), so there is no `step-check.md` and no pass/fail verdict from code. Everything below is a manual reading with quotes. Updated again after commit `5f6123b step-01: added vitest` (blank-timezone test, `result` defined checks, and a NOTES.md note).

## 1. What the code found

No code report. The code half (`stepcheck`) was not run, because its self-test fails on this Windows machine, so there are 0 code exceptions to copy here.

## 2. Claude's review: leads to check yourself

One line per Submission checklist item, in the README's order:

- [ ] **Fork synced with the bootcamp repo.** Can't tell from the files: `git status -sb` shows "## main...origin/main [ahead 1]", and `git rev-list --left-right --count origin/main...upstream/main` gives "14	0" on the local refs (not freshly fetched). Check fetch/sync in GitHub Desktop.
- [ ] **All code for this step is in `step-01-hello-world/` and pushed to your fork.** Evidence found for location: `git ls-files step-01-hello-world` lists `src/index.ts`, `test/index.test.ts`, `package.json`, `cloudflare.config.ts`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `package-lock.json`, `NOTES.md`, `step-check-review.md`, `.dev.vars.example`, `claude.png`, `chatgpt.png` and `README.md`. Not pushed yet: `git status -sb` shows "ahead 2" (commits `5f6123b step-01: added vitest` and `bec7248 step-01: correct NOTES.md accuracy issues from work checker review`); the working tree is clean.
- [ ] **No secrets are committed (`.dev.vars.example` only).** Evidence found in the files I read: `.dev.vars.example` holds only comments — "# Copy to .dev.vars for local secrets. Never commit .dev.vars." and "# Step 01 uses no auth or API secrets yet." (lines 1-2); no key-like values in `src/index.ts`, the configs, `test/index.test.ts` or `NOTES.md`. The code half's secret scan was not run, so this is a manual read, not a scan.
- [ ] **The server is deployed to your own Cloudflare account and the `/mcp` URL works.** Evidence: `NOTES.md` line 3 — "Live server: https://learn-mcp-step-01.soh-fde.workers.dev/mcp". Manual call (2026-07-28 `tools/list`, no sign-in) returned HTTP 200 listing `greet` and `get_time`; `greet` returned "Hello, Areesha! Welcome to Stockroom."; `get_time` returned UTC, fell back to UTC for an empty string, and returned `isError: true` with "Unknown IANA timezone \"Invalid/Zone\". Pass a valid IANA name like \"Asia/Karachi\" or \"America/New_York\", or omit timezone for UTC."; `GET /` returned 404 "Not found". Note the 403 with Python's default User-Agent under Other leads.
- [ ] **It works in claude.ai or Claude Desktop.** Evidence: `claude.png` shows "hey Use your Soh-fde MCP tool to greet Areesha" → "Used Soh-fde MCP: Greet" → "The greeting from your Soh-fde tool is: \"Hello, Areesha! Welcome to Stockroom.\"" Can't tell beyond the screenshot.
- [ ] **It works in ChatGPT (custom MCP server).** Evidence: `chatgpt.png` shows "use greet tool to greet Zarik" → "Greeting Zarik warmly" → the reply, then "what tool did you use?" → "I used the `mcp__soh_fde__greet` tool to greet Zarik." and "the tool returned: \"Hello, Zarik! Welcome to Stockroom.\"" Can't tell beyond the screenshot.
- [ ] **Screenshots committed as `claude.png` and `chatgpt.png`, showing the model calling `greet`.** Evidence: both files are tracked (`git ls-files`) and both show a `greet` call as quoted above. `claude.png` has a sliver of the left sidebar with partial words ("bsite", "claim"); check nothing private is visible and crop if unsure.
- [ ] **NOTES.md starts with this step's live `/mcp` URL.** Evidence: `NOTES.md` line 3 — "Live server: https://learn-mcp-step-01.soh-fde.workers.dev/mcp" (third line, and the URL names `learn-mcp-step-01`). Route and hours are filled in: line 4 "Route: Semester edition", line 6 "Hours: in class 1.5 · at home 5–8 · total ~6.5–9.5".
- [ ] **Reflection: NOTES.md ends with three lines in your own words.** Evidence: the file ends at `NOTES.md` lines 137-141 with "## Reflection" and three filled bullets — "**What I learned:** …" (line 139), "**What was hard, and how I got past it:** …" (line 140), "**What I will learn next on my own:** …" (line 141). They are filled in, first person and specific; the prose is polished throughout (for example line 139), so confirm they are your own words.
- [ ] **Tagged `step-01-done` and pushed.** Evidence missing: `git tag -l "step-01*"` returned nothing, and `git status -sb` shows "ahead 2". Tag and push in GitHub Desktop after the commit.
- [ ] **Submitted once through the form (or updated).** Can't tell from the files: the form is outside the repo.

Then any other lead:

- [ ] **Tests send the legacy JSON-RPC shape, not the 2026-07-28 shape.** `test/index.test.ts` lines 50-55 send `{ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }` with no `_meta` protocol version, and lines 66-74 send `tools/call` with no `Mcp-Protocol-Version`, `Mcp-Method` or `Mcp-Name` headers. The live server under 2026-07-28 refused a `tools/call` without `Mcp-Name`: "Bad Request: the request headers and body disagree: the body carries params.name=\"greet\" but the required Mcp-Name header is absent" (HTTP 400). So the tests exercise the SDK's legacy-compatible path; consider one test in the 2026-07-28 shape (headers and `_meta`). You recorded this as a known limit in `NOTES.md` line 77: "**Test-harness fidelity note:** The Vitest tests send the legacy JSON-RPC shape (no Mcp-Name/_meta headers) … Not fixed for Step 01 since real-world behavior was separately verified via curl with the correct headers; worth revisiting if a later step needs stricter test-harness fidelity." Your call whether to leave it for step 1.
- [ ] **The blank-timezone fix has a test.** Evidence found: `test/index.test.ts` lines 118-128 add `it("falls back to UTC when timezone is blank", async () => {` with `params: { name: "get_time", arguments: { timezone: "" } },` (line 123) and asserts `expect(blankRes.result).toBeDefined();` (line 125), `expect(blankRes.result?.isError).not.toBe(true);` (line 126) and `expect(blankRes.result?.content?.[0]?.text).toContain("(UTC)");` (line 127). It sits in the main describe block next to the existing `get_time` test (lines 86-116), matching the file's structure. Still no test for `greet` with a blank `name`.
- [ ] **Weak `isError` assertions — addressed.** The earlier `expect(...result?.isError).not.toBe(true);` lines now have a preceding defined check: `expect(utcRes.result).toBeDefined();` (line 93), `expect(khiRes.result).toBeDefined();` (line 103), `expect(badRes.result).toBeDefined();` (line 113) and `expect(blankRes.result).toBeDefined();` (line 125). Each now fails if `result` is missing. Check you are happy with that as the fix.
- [ ] **Input schemas have no length limits.** `src/index.ts` line 20: `name: z.string().trim().min(1).describe("The person's name to greet."),` and lines 42-46: `timezone: z.string().trim().optional().describe("Optional IANA time zone (for example, Asia/Karachi). Defaults to UTC."),`. `AGENTS.md` says: "keep input schemas tight: required fields, enums, length limits." Consider `.max(...)` on both.
- [ ] **No structured content.** Both tools return only `content: [{ type: "text", … }]` (`src/index.ts` lines 26-33, 55-62, 71-78, 80-88), with no `structuredContent` or output schema. `AGENTS.md` says: "Return structured content alongside a short text summary." Decide whether that applies to step 1's simple tools or add it.
- [ ] **`--live` will likely report this URL as failing because of Cloudflare's block on Python's User-Agent.** The same 2026-07-28 `tools/list` call returned HTTP 403 with the body `"title":"Error 1010: Access denied","status":403` and `"what_you_should_do":"**Do not retry.** Your user-agent has been banned by the site owner."` when sent with Python's default urllib User-Agent. The checker's `http()` (`scripts/check.py` lines 379-387) sets no User-Agent, so it sends `Python-urllib/…`. With `User-Agent: work-checker-skill/1.0` the same request returned HTTP 200 listing `greet` and `get_time`. Worth adding to your issue report.
- [ ] **README.md is untouched by your commits.** `git log --oneline -- step-01-hello-world/README.md` shows only bootcamp commits (`1793888`, `13bfdb1`, `fd0dc02`). Good.

## 3. Not checked

- The code half (`stepcheck`) and its `step-check.md` report: not run, because its self-test fails on this Windows machine (35 of 38).
- `npm run typecheck` and `npm test`: not run by the code half; the test file was read, not executed by me. The learner reports `npm test -- --run` passes 5/5; that is the learner's run, not a code report.
- The code half's secret scan: not run; the files were read manually.
- The code half's git checks (tracked files, lockfile, tag, uncommitted changes): not run; I ran `git status`, `git ls-files`, `git log` and `git tag -l` manually and quoted what they printed.
- The code half's `--live` check: not run; I called the live `/mcp` URL manually with the 2026-07-28 shape and quoted the responses.
- The screenshots: viewed, quoted above; can't verify from the repo that they were not edited or staged.
- The submission form: outside the repo.

## 4. Your decisions

- [ ] Whether to add `.max(...)` limits to `name` and `timezone`, and whether to add `structuredContent` now or keep step 1's tools as plain text.
- [ ] Whether to add a 2026-07-28-shape test, or leave the harness-fidelity note as recorded in `NOTES.md` line 77; and whether to add a test for a blank `name`.
- [ ] Whether the reflection lines (and the polished notes around them) are in your own words; quote one back if you change it.
- [ ] Whether to crop the left edge of `claude.png` ("bsite", "claim") so no sidebar text is visible.
- [ ] Whether to add the Cloudflare 403 / Python User-Agent finding to your bootcamp issue, since it will affect the code half's `--live` check too.
- [ ] When to fetch/sync your fork, push the pending commits `5f6123b` and `bec7248`, and tag `step-01-done` in GitHub Desktop.
