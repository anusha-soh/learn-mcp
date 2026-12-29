# Step 02 notes: Designing Good Tools

Live server: https://learn-mcp-step-02.soh-fde.workers.dev/mcp
Route: Semester edition
AI workflow: Free route (OpenCode), following the [Quratulain Zero-Cost AI Workflow](../docs/quratulain-zero-cost-ai-workflow.md)
Hours: in class 1.5 · at home 4 · total 5.5

## Step 02 plan

### What I'm building

Step 1 proved the basic connection works — a minimal server with two demo tools that Claude and ChatGPT could reach and call. Step 2 replaces those demo tools with four real ones — list_notes, get_note, create_note, delete_note — that let a sales rep save and look up account notes. The notes live in Workers KV instead of the Worker's own memory, because Cloudflare can hand any request to a different copy of the Worker, and a note saved by one copy needs to still be there when a later request lands on another copy.

### How I'll know it's done

All the requirements in this step's README checklist are met. npm run typecheck and npm test pass. My KV namespace is set up correctly and bound to the Worker. I tested all four tools locally with the MCP Inspector and read the actual responses myself, not just a green test result. The server connects from both Claude and ChatGPT, and all five test prompts work as expected in both. All four tools — list_notes, get_note, create_note, delete_note — exist and respond correctly, including error cases like a missing note or an invalid ID.

- Grade target: 9.5 out of 10, but any failed check means not done

### What the AI may do

- Without asking: read files, edit files in this step's folder, run the checks
- Ask me first: install anything, create or change a Cloudflare resource, deploy or publish, anything that costs money
- Never: commit, tag or push, show or copy passwords and keys, touch another step's folder
- Stop and tell me if: a check fails twice in a row, or a change touches sign-in, money or another company's data

### The plan

1. Replace the demo tools (`greet`, `get_time`) with four notes tools — `list_notes`, `get_note`, `create_note`, `delete_note` — stored in Workers KV (`NOTES`), with tight Zod 4 schemas and clear descriptions.
2. Give every tool structured output plus readable text, correct annotations, and recoverable `isError` results for missing notes and bad input.
3. Add tests for CRUD, validation, pagination/sorting and concurrency; compare a bad vs good tool design (`bad-tool-example.ts` and `bad-vs-good-comparison.md`).
4. Deploy `learn-mcp-step-02` and check all five test prompts in Claude and ChatGPT.
5. Fix the `list_notes` cursor/sort bug (encode sort in the cursor, reject mismatched sort) and the end-of-list boundary before tagging, then verify typecheck, tests and the work-checker run from WSL.

### Problems and fixes

<Which model I used, what failed (the exact error or wrong figure), and what fixed it.>

- **Fixed: `list_notes` pagination cursor did not remember its sort order.** The cursor was only an offset, so switching `sort` between paginated calls with the same cursor could return mismatched notes. Deferred until after instructions 4–6, then fixed: the cursor now encodes sort and offset (for example `newest:2` or `oldest:2`), continuing with a cursor keeps its saved sort even when `sort` is omitted, and an explicit conflicting `sort` returns a recoverable `isError` telling the model to omit `sort`, pass the cursor's order, or omit the cursor to start again.
- **Fixed: `list_notes` cursor landing exactly at the end showed a malformed range.** With 3 notes, a cursor `newest:3` slipped past the `start > sorted.length` check and fell through to `slice(3, ...)`, showing `Notes 4-3 of 3`. Changed the check to `if (parsedCursor && start >= sorted.length)` so a cursor at or past the end returns the recoverable "past the end" error; the `parsedCursor` guard keeps `list_notes({})` on an empty list returning "No notes yet" instead of treating `0 >= 0` as past the end. Added a boundary test (`newest:3` with 3 notes); tests now 8/8.

### Done by hand or skipped

<What, why, and what I did instead.>

- Created the KV namespace `learn-mcp-step-02-notes` myself in the terminal with `npx cf kv namespaces create --title learn-mcp-step-02-notes` and gave the returned ID to the agent for `cloudflare.config.ts`. The agent did not create the resource or deploy anything.

## Tool design review (instruction 2)

### How the tools are defined today (`src/index.ts`)

The step-02 server is still the copied step-01 code. Inside `createServer()` one `McpServer` registers two tools with `server.registerTool(name, config, handler)`. `createMcpHandler(createServer)` gives a fresh server per request, and `fetch` routes `/mcp` to it (404 elsewhere).

- **`greet`**: description "Return a friendly Stockroom greeting for a person by name." Input `name` (`z.string().trim().min(1)` with `.describe()`). Annotation `readOnlyHint: true`. Returns plain text only; no `outputSchema` or `structuredContent`.
- **`get_time`**: description "Return the current date and time in UTC or in a specified IANA time zone." Input `timezone` (optional trimmed string, `.describe()`). Annotation `readOnlyHint: true`. Returns plain text; invalid zones return `isError: true` with a recoverable message ("Unknown IANA timezone … Pass a valid IANA name … or omit timezone for UTC.").

**Already good:** Zod 4 schemas validate inputs, every parameter is described, both tools are read-only, and `get_time` returns an actionable error instead of throwing.

**Still thin:** text-only results (no output schema or structured content); only `readOnlyHint` set (no `title`, `destructiveHint`, `idempotentHint`, `openWorldHint`); both are demo tools that step 02 replaces with the notes toolset in Workers KV.

### What makes a well-designed MCP tool (`build-mcp-server` skill and `references/tool-design.md`)

- **Names and descriptions are prompts.** Name tools in users' words (`show_sales_dashboard`, not `render_view`), because clients like claude.ai load tools on demand and search on the name and first words of the description. Keep names ≤64 characters. A description says what the tool does, what it returns, and what it does not do, and names the sibling tool when two are similar. Never put behaviour instructions ("always do X") in a description; review treats that as prompt injection.
- **Tight input schemas.** Required fields, `.min()`/`.max()`, `.int()`, regex formats, `.default()`, and `z.enum()` for choices instead of free text. `.describe()` every parameter. One Zod 4 schema in `z.object(...)` gives the TypeScript type, runtime check and JSON Schema together.
- **Right granularity.** One tool per action at 1–15 tools; every schema costs tokens on every turn. Split reads and writes into separate tools so each has its own schema and annotations; never hide GET/POST behind one `action` field. Combine steps of one job into one tool (`get_note`, not `get_note_title` + `get_note_body` + `get_note_tags`). Large APIs use search + execute.
- **Outputs.** Return `structuredContent` matching an `outputSchema` plus a short human-readable text summary (not every host reads structured content yet). Include IDs needed for follow-up calls; mutations confirm with the created/deleted identifier, not `"ok"`. Paginate or truncate large results and say so. Treat record text as untrusted data, never as instructions.
- **Annotations.** `readOnlyHint: true` for reads (hosts may auto-approve); `destructiveHint: true` for deletes/overwrites (hosts show a confirmation); `idempotentHint: true` when retries are safe; `openWorldHint: true` when the tool reaches outside the server. Also set `title`; Directory review requires `title`, `readOnlyHint` and `destructiveHint` on every tool.
- **Errors and state.** Return MCP tool errors (`isError: true`) with a reason and a next step (e.g. "Note X not found. Use `list_notes` to find a valid ID."), not thrown exceptions or opaque codes. Stay stateless: notes live in Workers KV (`NOTES` binding), never in Worker memory, because any copy of the Worker may answer the next call.

**Next (instruction 3):** replace `greet` and `get_time` with `list_notes`, `get_note`, `create_note` and `delete_note` backed by the KV namespace `NOTES`, following this checklist.

## Notes toolset (instruction 3)

Replaced `greet` and `get_time` with four note tools in `src/index.ts`, stored in Workers KV through the `NOTES` binding imported from `cloudflare:workers`. Nothing is kept in Worker memory; any copy of the Worker can read the same notes.

**KV namespace.** Created by hand in the terminal:

```powershell
npx cf kv namespaces create --title learn-mcp-step-02-notes
# returned id: dfe9e612775947198e2485dd9dbe0e74
```

`cloudflare.config.ts` binds it as `NOTES: bindings.kv({ id: "dfe9e612775947198e2485dd9dbe0e74" })`.

**Storage layout.**

- Key: `note:<uuid>`
- Value: JSON `{ id, title, content, createdAt }`
- KV metadata: `{ title, createdAt }`, so `list_notes` can return summaries without reading every note's content.
- Note IDs come from `crypto.randomUUID()` and are validated as UUIDs on input.

**Tools.**

| Tool | Input schema | What it does |
| --- | --- | --- |
| `list_notes` | `limit` int 1–50, default 20; `cursor` optional `<sort>:<offset>` token from the previous page (max 20); `sort` enum `"newest" \| "oldest"`, default `"newest"` | Returns summaries (ID, title, createdAt) only, sorted and paginated, with a next cursor when more notes remain. |
| `get_note` | `id` UUID (required) | Returns one note's title, full content and createdAt; returns `isError` suggesting `list_notes` when the ID is missing. |
| `create_note` | `title` trimmed 1–120 chars; `content` trimmed 1–10,000 chars | Saves a new note in KV and returns its ID for follow-up calls. |
| `delete_note` | `id` UUID (required) | Permanently removes a note; checks the note exists first and returns a clear `isError` when it does not. |

Every parameter has `.describe()`, and each tool description says what it returns and when to use it (and which sibling tool to call first). Structured content, `outputSchema` and annotations were added next, in instruction 4.

**Checks.** `npm run typecheck` passed, `npm test` passed (7 tests: tool list, create/get/list/delete round trip, KV persistence, missing-note errors, schema rejections, sorting/pagination, 20 concurrent creates), and `npm run build` succeeded.

**Cursor issue recorded under Problems and fixes:** the cursor was originally only an offset and did not remember its `sort` value; fixed after instruction 6 (see below).

## Structured output and annotations (instruction 4)

**Structured content.** Each tool now declares an `outputSchema` (a Zod 4 `z.object`, so the TypeScript type, runtime check and JSON Schema come from one schema) and returns `structuredContent` alongside a short human-readable text summary:

| Tool | `structuredContent` shape |
| --- | --- |
| `list_notes` | `{ notes: NoteSummary[], total, nextCursor: string \| null }` where each summary is `{ id, title, createdAt }` |
| `get_note` | `{ note: { id, title, content, createdAt } }` |
| `create_note` | `{ note: { id, title, content, createdAt } }` |
| `delete_note` | `{ deletedNote: { id, title, createdAt } }` |

Error results still return `isError: true` with a text message and no `structuredContent`. The text content stays because not every host reads `structuredContent` yet; structured data lets widgets and code use IDs and dates reliably instead of parsing prose.

**Annotations.** Every tool has a display `title` and annotations:

| Tool | `readOnlyHint` | `destructiveHint` | `idempotentHint` | `openWorldHint` |
| --- | --- | --- | --- | --- |
| `list_notes` | `true` | `false` | `true` | `false` |
| `get_note` | `true` | `false` | `true` | `false` |
| `create_note` | `false` | `false` | `false` | `false` |
| `delete_note` | `false` | `true` | `false` | `false` |

**How Claude and ChatGPT use these hints.** Annotations are advisory metadata in the `tools/list` response; the host decides what UI to show, and annotations are not a security boundary (the spec warns clients not to make tool-use decisions based only on hints from an untrusted server).

- **Claude (claude.ai / Claude Desktop):** shows the tool `title` in tool lists and permission dialogs. Read-only tools (`readOnlyHint: true`, `destructiveHint: false`) may be auto-approved or shown with lighter permission UI. Destructive tools (`destructiveHint: true`, `readOnlyHint: false`) can trigger a confirmation prompt before the call ("Claude wants to use Delete Note"). `idempotentHint` tells the host a retry is safe; `openWorldHint` tells it the tool reaches outside services (all four tools here are closed-world, so `false`). Claude's own permission settings can still confirm every tool or allow tools without asking.
- **ChatGPT (custom MCP connector):** reads the same `tools/list` metadata and shows tool titles/descriptions in its tool UI. It can use `readOnlyHint`/`destructiveHint` to decide whether a call needs an approval step or warning, and `idempotentHint`/`openWorldHint` for retry and external-access cues. Its connector approval settings can also require confirmation for every call. Because hints are only hints, step 16 will add server-side elicitation confirmations for destructive tools like `delete_note`.

**Observed in step 02 testing:** Claude asked for confirmation before every tool call, including read-only ones, while ChatGPT asked once when adding the connector and then only asked before `delete_note`; see instruction 7 below.

**Checks (instruction 4).** `npm run typecheck` passed and `npm test` passed 7/7; the tests now also check each tool's title, annotations, output schema and `structuredContent`, including the error results having no `structuredContent`.

## Error handling (instruction 5)

**Review of what was already there.**

- **Missing note.** `get_note` and `delete_note` already returned an MCP tool error (`isError: true`) saying `No note found ... Call list_notes ...`; `delete_note` adds that nothing was deleted. A cursor past the end of `list_notes` already explains how to restart from page one.
- **Invalid input.** Zod input schemas already refused bad arguments before the handler ran, and MCP SDK v2 turns those validation failures into `isError: true` tool results rather than JSON-RPC errors or thrown exceptions. But the default wording was raw Zod text such as `title: Too small: expected string to have >=1 characters` or `id: Invalid UUID`, which told the model what failed but not how to fix the call.
- **Unexpected errors.** A thrown error inside a handler is also caught by the SDK and returned as an `isError` tool result, so it cannot break the `/mcp` transport. No handler in `src/index.ts` throws for expected failures.

**Changes.**

- Added a `toolError(text)` helper that returns the standard `{ isError: true, content: [{ type: "text", text }] }` shape, and used it for every expected error.
- Added actionable messages to the Zod constraints. For example, a bad `get_note` id becomes `Input validation error: Invalid arguments for tool get_note: id: must be a note ID in UUID format; call list_notes to get a valid note ID`, and a blank title becomes `... create_note: title: must be 1-120 characters and not blank after trimming spaces`. Missing required fields, overlong title/content, bad `limit`, wrong `sort` and bad `cursor` all now say what is allowed (and, where useful, the next tool to call).

**Checks (instruction 5).** `npm run typecheck` passed and `npm test` passed 7/7. The tests now check that expected failures come back as `isError: true` tool results with no JSON-RPC error and no `structuredContent`, assert the actionable wording for missing notes, invalid ids, blank/overlong/missing title and content, bad limit, sort, cursor and past-end cursor, and confirm that invalid `create_note` calls write nothing to KV.

## Bad vs good tool design (instruction 6)

Wrote a deliberately badly designed version of `get_note` in [`src/bad-tool-example.ts`](src/bad-tool-example.ts): the tool is named `notes`, has no description, no title or annotations, no output schema, and a loose schema whose `id` and `data` fields are optional and unchecked. It is **not imported by `src/index.ts`**, so it is never registered on `/mcp` and does not appear in `tools/list`; the server keeps exposing only the four good notes tools.

The short comparison in [`bad-vs-good-comparison.md`](bad-vs-good-comparison.md) sets the bad `notes` tool next to the good `get_note` and explains why the good one gets called correctly more often: its name matches the user's words in on-demand tool search; its description states what it returns and when to use it (and to call `list_notes` when the ID is unknown); its schema requires a UUID and refuses bad input with an actionable error before the handler runs; it returns structured content plus readable text; and its missing-note error is a recoverable `isError` result rather than an ordinary `"error"` string. Annotations help the host label and approve the tool but are not the main selection driver. This is a design comparison, not a benchmark; instruction 7 tests selection in Claude and ChatGPT.

**Checks (instruction 6).** `npm run typecheck` passed with the bad tool file included, `npm test` passed 7/7 (including the test that `/mcp` lists only `list_notes`, `get_note`, `create_note` and `delete_note`), and `npm run build` succeeded without bundling the unimported bad-tool file.

## Cursor/sort fix (after instruction 6)

Fixed the deferred `list_notes` cursor bug before deploying in instruction 7:

- `nextCursor` now encodes the sort order and offset, for example `newest:2` or `oldest:2`, and the `cursor` input schema accepts that format with an actionable error for anything else.
- `list_notes` reads the saved order from the cursor, so a next page continues in the same order even when the next call omits `sort` (the cursor's order becomes the effective order).
- If a call passes both a cursor and a different explicit `sort`, it returns an `isError` tool result explaining the mismatch and how to recover: omit `sort`, pass the cursor's order, or omit the cursor to start a new list. `sort` now shows its default in the description rather than as a Zod default so the handler can tell "omitted" from "explicit different order".
- Expanded the pagination test: it checks `newest:2` / `oldest:2` cursors, oldest-first paging with `sort` omitted on page two, matching explicit sort, the conflicting-sort error, and a past-end cursor.

**Checks.** `npm run typecheck` passed, `npm test` passed 7/7, and `npm run build` succeeded.

## Deploy and tool selection (instruction 7)

Deployed `learn-mcp-step-02` to Cloudflare Workers at `https://learn-mcp-step-02.soh-fde.workers.dev/mcp` (version ID `ecf7a9ef-93c5-4771-9964-7a55b8ed7f07`). Verified the live `/mcp` endpoint answered `tools/list` with the four notes tools, their schemas, descriptions and annotations.

Tool selection tests with natural, tool-name-free prompts, run in both Claude and ChatGPT:

- **Prompt 1** ("Save a note called ..."): `create_note` ✓ in Claude and ChatGPT
- **Prompt 2** ("What notes have I saved so far?"): `list_notes` ✓ in Claude and ChatGPT
- **Prompt 3** ("Read me the full note about ..."): `get_note` ✓ in Claude (on a fresh-chat retry that chained `list_notes` to find the note ID first ✓) and in ChatGPT ✓
- **Prompt 4** ("Make a quick note ..."): `create_note` ✓ in Claude and ChatGPT
- **Prompt 5** ("Delete the note I just added ..."): `delete_note` ✓ in Claude and ChatGPT

All four tools were picked correctly in both Claude and ChatGPT on natural phrasing with no tool names. No name or opening-description changes were needed.

**Confirmation prompts in Claude and ChatGPT.** The two hosts gated calls differently even though they received the same tool metadata:

- **Claude** asked for confirmation before every tool call, including the read-only `list_notes` and `get_note` calls, not only `delete_note`. This suggests Claude was applying a blanket approval requirement for this unapproved/custom connector rather than treating the tools differently based only on `readOnlyHint` and `destructiveHint`.
- **ChatGPT** asked for confirmation once when the custom connector was added, then asked again only when `delete_note` (`destructiveHint: true`) was called; `list_notes`, `get_note` and `create_note` ran without per-call prompts.

This is consistent with the spec's warning that annotations are advisory hints, not a security boundary the host must enforce per tool. ChatGPT's behaviour was consistent with the annotations (the destructive call prompted, read/create calls did not), while Claude's connector policy required blanket approval; each host decided how to act on the hints.

## Running tests and the work-checker via WSL (after instruction 7)

**WSL test timeouts.** Running `npm test` in WSL with the repo on `/mnt/c` timed out the first two tests at Vitest's 5s default (`returns 404 outside /mcp` ~5.2s, `lists the four notes tools...` ~5.0s). The stack pointed into `postMcp`'s `exports.default.fetch`; the 404 test does not even touch KV or `list_notes`, so the cause was the first Worker request cold-starting slowly across the Windows drive bridge, not the server code. On native Windows the same tests pass 8/8 in about 6s, and in WSL with a higher timeout all 8/8 passed (first request took ~15.5s). Fixed by adding `test: { testTimeout: 30_000 }` to step 02's `vitest.config.ts`; each later step's `vitest.config.ts` will need the same setting if tests are run in WSL on `/mnt/c`.

**Why the work-checker runs in WSL, not Windows.** The checker skill files were not edited. On Windows its `selftest` passed only 35/38 because of Windows portability bugs in `scripts/check.py`: `run_cmd` tries to launch `npm` instead of `npm.CMD`, so `--run` gets `[WinError 2]` (exit 127) and reports typecheck/tests failed; and the selftest reads the saved UTF-8 report with the Windows default `cp1252` encoding, breaking two seal checks. On Windows `python3` is also the Microsoft Store stub, not Python. Running the checker in WSL avoids all three.

**One-time WSL setup (already done).**

- No re-clone: WSL uses the same Windows checkout at `/mnt/c/Users/HP/Desktop/Ksor/learn-mcp`.
- Ran `git config --global core.autocrlf true` once in WSL so WSL git treats the Windows CRLF checkout as clean; without it WSL `git status` showed dozens of unchanged files as modified and the checker's git section would falsely flag them.
- No Linux-side installs needed: WSL already has Python 3.12, Node 22 and npm 10, and OpenCode stays on Windows (it can call WSL through `wsl.exe`).
- Added `test: { testTimeout: 30_000 }` to step 02's `vitest.config.ts`. Copy the same setting into each later step's `vitest.config.ts` when running the checker with `--run` in WSL.

**How to run the checker via WSL for the rest of the bootcamp.**

1. Selftest (first time in a session; expected `38 of 38 tests passed`):
   ```bash
   cd /mnt/c/Users/HP/Desktop/Ksor/learn-mcp
   python3 .claude/skills/work-checker/scripts/check.py selftest
   ```
2. Check a step (add `--live` once its `/mcp` URL is in `NOTES.md`):
   ```bash
   python3 .claude/skills/work-checker/scripts/check.py stepcheck step-NN-name --run --save step-NN-name/step-check.md
   ```
   `--run` in WSL uses the Linux npm for typecheck and tests; `--save` writes the report into the same Windows folder. The skill's AI review half still runs in the agent/project thread.
3. From the Windows agent (OpenCode), the same command through `wsl.exe`:
   ```powershell
   wsl.exe -- bash -lc "cd /mnt/c/Users/HP/Desktop/Ksor/learn-mcp && python3 .claude/skills/work-checker/scripts/check.py stepcheck step-NN-name --run --save step-NN-name/step-check.md"
   ```

**Step 02 test run (in WSL).** `selftest` passed 38/38. `stepcheck step-02-tool-design --run --live` reported `npm run typecheck` passes and `npm test` passes (8/8, ~12.7s), with all file, secret, git-hygiene and stack/tenancy rule checks passing. The open items were the still-blank `Hours:`, `Practice:` and Reflection lines, the uncommitted files, the missing tag, and one `--live` exception: Cloudflare answered HTTP 403 `Error 1010: Access denied` to the checker's request. A request with a browser User-Agent reached the Worker, so this is Cloudflare's edge/bot filtering blocking the checker's `Python-urllib` User-Agent, not the server being down; the real clients work. Because the skill is not edited, treat this 403 as a known lead if it appears on later steps.

## What I built and how to run it

This server lets you manage notes for Stockroom's sales reps — you can create a note, list your notes, read one note's full content, or delete a note. You can just ask the AI naturally (for example, "what notes have I saved?" or "read me the note about X") and it picks the right tool itself.

To run it:

```bash
cd step-02-tool-design
npm install
npm run typecheck
npm test
npm run dev
```

Then point the MCP Inspector at the local /mcp URL that npm run dev prints, and call the four tools there to check them by hand. To deploy, run `npm run deploy`, then connect the live URL as a custom connector in Claude and ChatGPT.

## My decisions

When I found the list_notes cursor/sort bug (switching sort between paginated calls with the same cursor could return mismatched notes), I chose not to fix it immediately. It wasn't blocking the rest of the step, and I didn't want to get stuck polishing one edge case while the bigger pieces (annotations, error handling, the bad-tool comparison) were still unbuilt. I wrote the bug down clearly in NOTES.md — what breaks and the planned fix — and committed to coming back to it before tagging the step. I did come back and fix it properly before deploying, encoding the sort order into the cursor itself and rejecting a mismatched one with a clear error, instead of leaving it silently wrong.

I also caught a second, smaller edge case myself by reading the pagination code closely (a cursor landing exactly at the end of the list fell through to a malformed result instead of a clean "no more notes" message) — that wasn't something a failing test pointed to; I found it by actually reading what the code did at the boundary.

## Practice

Practice: 1 B, 2 C, 3 C, 4 D, 5 A, 6 B, 7 D, 8 A, 9 C, 10 D, 11 A, 12 C, 13 D, 14 C, 15 B
Score: 14/15. Missed 2.
- Q2: I picked C (two new threads), the correct answer is A — the coordinator answers a quick question directly in the project conversation and routes the actual work to a new thread. Reread 12.6, Many sessions at once.

## Reflection

- What I learned: The idea that really clicked this step was statelessness and Workers KV — understanding why a note saved in one copy of the Worker's memory would be invisible to the next request, and why a shared store like KV is the fix.
- What was hard, and how I got past it: Nothing blocked me outright this step, but the Zod schema syntax itself — the specific chained methods like .min(), .max(), .enum() — is something I understand well enough to use and verify, but not yet well enough to say I've fully internalized. I didn't need to resolve it to finish the step; it's just something I'm flagging as still soft for myself. Separately, my self-test checker failed on Windows due to encoding/subprocess issues unrelated to my code, which I worked around by reading the checks manually, then properly resolved by running the checker in WSL.
- What I will learn next, on my own: Mainly articulation — being able to explain and present what I built clearly, not just build it. Practically, I'm going to keep using WSL so my checks run reliably, and start writing NOTES.md's plan sections before I prompt the agent, not after.

## Submission

29 December 2026: pushed `main` and tag `step-02-done` to https://github.com/anusha-soh/learn-mcp and submitted the bootcamp form with the live server at https://learn-mcp-step-02.soh-fde.workers.dev/mcp.
