# Step 03 notes: Resources and Prompts: The Other Two MCP Primitives

Live server: https://learn-mcp-step-03.soh-fde.workers.dev/mcp
Route: Semester edition
AI workflow: Free route (OpenCode), following the Quratulain Zero-Cost AI Workflow
Hours: in class 1 · at home 6 · total 7

## Step 03 plan

### What I'm building

Building on step 02's Workers KV notes store, step 03 exposes each note as a resource — listable with `resources/list` and readable with `resources/read` at `note://{id}` — sends a list-changed notification when a note is created or deleted, and adds one prompt, `summarize_notes`: a template with an optional `tag` argument that guides the model to build a summary using the notes tools and resources.

### How I'll know it's done

- `npm run typecheck` and `npm test` pass, and all the criteria in the step 03 README are ticked off.
- I have done the manual checks in Claude and ChatGPT.
- The work-checker skill ran smoothly and passed, and I have tagged and pushed my code to the remote.
- I keep the test results, `claude.png` and `chatgpt.png` showing a note attached as a resource and the prompt run, and the live `/mcp` URL.
- Grade target: 9.5 out of 10, but any failed check means not done

### What the AI may do

- Without asking: read files, edit files in this step's folder, run the checks
- Ask me first: install anything, create or change a Cloudflare resource, deploy or publish, anything that costs money
- Never: commit, tag or push, show or copy passwords and keys, touch another step's folder
- Stop and tell me if: a check fails twice in a row, or a change touches sign-in, money or another company's data

### The plan

**A. Set up the step (copy from step 02)**
1. Copy only source and config from step-02-tool-design/ — `src/index.ts`, `test/index.test.ts`, `cloudflare.config.ts`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.dev.vars.example`. Skip `README.md`, `NOTES.md`, screenshots, step-check files, and build artifacts.
2. Leave `src/bad-tool-example.ts` behind — it is not imported by the server.
3. Rename `learn-mcp-step-02` → `learn-mcp-step-03` everywhere: `cloudflare.config.ts`, `package.json`, and the server name in code. Update `compatibilityDate` to today's UTC date.
4. Create a new KV namespace `learn-mcp-step-03-notes` by hand and add its ID to `cloudflare.config.ts`, so steps 01–02 keep their own data. No secrets or other by-hand work at this stage.
5. Run `npm install`, typecheck and tests to confirm the copied baseline is green. Verify the copied `vitest.config.ts` keeps `test: { testTimeout: 30_000 }` for slow first-request cold starts in WSL on `/mnt/c`.

**B. Build the features**
1. Plan the change: read the `build-mcp-server` resources/prompts reference and the MCP docs; confirm who controls each primitive and sketch how notes become resources plus one prompt.
2. Resources: add a `note://{id}` template, list notes via `resources/list`, return note text via `resources/read`, and send a list-changed notification from the handler's notify controls when a note is created or deleted. Explain why that only reaches clients holding an open `subscriptions/listen` stream on the same handler, and demo it with two `curl` commands against `npm run dev`.
3. Prompt: add `summarize_notes` with an optional `tag` argument whose messages point the model at the notes tools/resources; record in NOTES.md why prompts are rarely used now and how skills over MCP differ.
4. Review: in NOTES.md, say for each feature why it is a tool, resource or prompt, and flag anything that should move.
5. Tests: extend the suite for resource template, list, read, prompt and the notification; keep everything green with typecheck.
6. Deploy and test: deploy `learn-mcp-step-03`, try attaching a resource and running the prompt in claude.ai, Claude Desktop and ChatGPT, with the MCP Inspector as fallback.

**C. Finish the step**
- "Talk it through with your teacher" before any commit, then the Step 03 practice questions.
- Submission checklist item by item, then commit, tag `step-03-done` and push from the git CLI while `LESSON-PROGRESS.md` stays updated.

### Problems and fixes

- **Skipped: automated test for the list-changed notification.** The plan called for a test that creating/deleting publishes a resources-changed event, but Workers Vitest treats the open SSE `subscriptions/listen` stream and a second request writing a note as separate request contexts and rejects writing into the open SSE stream from the second request. So the notification is not automated in `test/index.test.ts` and the agent demonstrated it against `npm run dev` with the two curl commands instead (see Done by hand or skipped). Production note: the event is best-effort — a stream in a different Worker isolate from the create/delete will not receive it.
- **WSL `npm run typecheck` failed with a workerd platform mismatch.** `step-03`'s `node_modules` had been installed on Windows, so only `@cloudflare/workerd-windows-64` was present and WSL needed `@cloudflare/workerd-linux-64`. Ran `npm install` once in WSL inside `step-03-resources-and-prompts/` (added 14 packages); `npm run typecheck` then passed and `npm test` passed 11/11 in 18.24s (first test 7.97s cold start — the 30s timeout works).
- **WSL `npm install` modified `package-lock.json`.** WSL's npm rewrote `"devOptional": true` to `"dev": true` on optional platform packages (42 insertions, 3 deletions, no version changes). Reverted with `git checkout -- package-lock.json`; the installed Linux `workerd` stayed in `node_modules`.
- **MCP Inspector would not start: port 6274 already in use.** A stale Inspector was still running (holding 6274 and its 6275/6278 app ports). Closed the old Inspector and relaunched fresh with `--server-url http://localhost:5173/mcp --transport http`; it connected to `localhost:5173/mcp` with 200s (the keychain/secret-file warnings are harmless for this server).
- **Inspector connected in legacy era (MCP 2025-11-25), not 2026-07-28.** The Inspector web client defaults `protocolEra` to `legacy` on purpose: a debugging tool must not auto-probe, because a `server/discover` probe stalls against silent legacy stdio servers and pollutes the transcript it exists to record. Legacy runs a plain `initialize` and lands on 2025-11-25. Fixed by relaunching with `--protocol-era modern` (the flag needs an ad-hoc target on the web client): it pins exactly 2026-07-28 and fails loudly against a non-modern server. No server change was needed.
- **WSL `npm run dev` kept serving old code after edits made from Windows.** After prompt 4 added `summarize_notes`, the Inspector CLI against the still-running dev server returned `{"result":{"prompts":[]}}` for `prompts/list` and `-32601 Method not found` for `prompts/get`: Vite's watcher does not reliably see changes made on `/mnt/c` from the Windows side. Restarted `npm run dev` (`Ctrl+C`, then `npm run dev` from the step folder); the same commands then returned the prompt. Restart the dev server after prompt edits made from Windows.

### Done by hand or skipped

- Created the KV namespace `learn-mcp-step-03-notes` myself with `npx cf kv namespaces create --title learn-mcp-step-03-notes` and gave the returned ID (`c5e674ee2cfa41f19c4183223a46e1a0`) to the agent for `cloudflare.config.ts`.
- The agent and I each demonstrated the list-changed notification with two PowerShell terminals against `npm run dev` (`http://localhost:5173/mcp`): Terminal 1 held a `subscriptions/listen` POST open (`curl.exe -N`, `notifications: { resourcesListChanged: true }`), Terminal 2 called `create_note`, and Terminal 1 printed the acknowledgement followed by `{"method":"notifications/resources/list_changed","params":{"_meta":{"io.modelcontextprotocol/subscriptionId":99}}}`. Automating this in Vitest was skipped (see Problems and fixes).

## Primitives and build plan (instruction 2)

### The three primitives and who controls each

| Primitive | What it is | Who decides to use it | In this server |
| --- | --- | --- | --- |
| Tool | A function the model can call; may have side effects | The model | `list_notes`, `get_note`, `create_note`, `delete_note` |
| Resource | Read-only data at a URI; read, not called | The host app or the user (attaches it to context) | `note://{id}` template (added in instruction 3) |
| Prompt | A named message template with arguments | The user (picks it from a menu) | none yet (`summarize_notes` comes in instruction 4) |

- **Resources are application-driven:** the host lists them with `resources/list` (plus `resources/templates/list` for patterns like `note://{id}`) and reads one with `resources/read`, which returns contents (text or blob). A missing resource is a JSON-RPC error (SDK 2.4.0 / spec 2026-07-28: `ResourceNotFoundError` → `-32602` with `data: { uri }`; clients also accept the older `-32002`), never an empty result. List and read results carry cache hints (`ttlMs`, `cacheScope`), and changes are announced with `notifications/resources/list_changed` to clients on a `subscriptions/listen` stream.
- **Prompts are user-controlled:** the client lists them with `prompts/list` and gets messages from `prompts/get`. The handler only builds messages (no side effects) and arguments are strings. Prompts are still in the spec but rarely used; skills over MCP (step 10) do the reusable-procedure job better.
- Tools stay model-controlled; the same note data will be reachable all three ways.

### Plan for the notes server

1. **Notes as resources** (in `src/index.ts`, inside `createServer()`):
   - Register one resource template: `ResourceTemplate("note://{id}", { list })` via `server.registerResource("note", template, { title, description, mimeType: "text/plain", cacheHint }, readCallback)`.
   - The list callback reads the same KV metadata `list_notes` uses and returns one resource per note: `uri: note://<uuid>`, `name`/`title` = note title, `description`, `mimeType: "text/plain"`. The list callback feeds `resources/list`; `resources/templates/list` returns the registered `note://{id}` pattern.
   - The read callback parses the id from the URI, validates it as a UUID, calls the existing `readNote(id)`, and returns `contents: [{ uri, mimeType: "text/plain", text: ... }]` (title and created time can wrap it). A missing or invalid note throws `ResourceNotFoundError` so the client gets the spec's JSON-RPC error instead of an empty result.
   - Cache hints: `cacheScope: "private"` (notes become per-user from step 04) and a short `ttlMs` (to be set deliberately when writing the tests, since a note can be deleted at any time).
   - Tools stay unchanged; `get_note` etc. keep working beside the resources.
2. **List-changed notification:** call `handler.notify.resourcesChanged()` after `create_note` and `delete_note` succeed. It only reaches clients holding an open `subscriptions/listen` stream on the same handler instance, because the default `InMemoryServerEventBus` lives inside the Worker isolate; other isolates or non-listening clients get nothing, which is fine for this step because clients can re-list and no data is lost. Demo with two curl commands against `npm run dev`: one holds a `subscriptions/listen` stream open, the other creates a note while it is open.
3. **The `summarize_notes` prompt:** register with `server.registerPrompt("summarize_notes", { title, description, argsSchema: z.object({ tag: z.string().trim().max(50).optional() }) }, handler)`. Arguments stay strings. The messages are instructions to the model (not the finished summary or the note text): e.g. a user message "Summarize my saved notes. Use `list_notes` to find them and `get_note` (or the `note://{id}` resources) to read them…", plus "focus on notes tagged <tag>" when `tag` is given. Notes have no tag field, so the tag filters by keyword in the prompt text. `prompts/list` shows it with optional `tag`; `prompts/get` returns the messages.
4. **Design decision — missing note resource:** `resources/read` for a missing or invalid note returns a JSON-RPC error (`ResourceNotFoundError`: `-32602` with message `Resource not found: note://<id>` and `data: { uri }`), not a friendly error string and not an empty contents list. The host app displays errors, and there is no model reading a toolkit-style friendly error the way there is for a tool.
5. **Tests and verification:** extend `test/index.test.ts` for the template advertised, `resources/list` includes created notes, `resources/read` returns the note text, a missing note gives a JSON-RPC error (not empty contents), `prompts/list` shows `summarize_notes` with optional `tag`, `prompts/get` returns messages with and without `tag`, and creating/deleting publishes a resources-changed event on the handler's bus. Then typecheck + tests, deploy, and check in Claude, Claude Desktop, ChatGPT and the MCP Inspector.
6. **Later prompts (not instruction 2):** NOTES.md entries on why prompts are rare vs skills, and the tool/resource/prompt review of the whole server, then deploy and test.

## Resources and list-changed notifications (instruction 3)

Implemented in `src/index.ts` with 3 new tests in `test/index.test.ts`; committed as `fe1ad87`. No prompt code or tests added yet.

**Shared helpers.** Extracted `listNoteSummaries()` and `sortNoteSummaries()` out of `list_notes` so the resource list callback uses the same KV metadata listing and sorting as the tool; `list_notes` behavior is unchanged (all 8 copied tests still pass).

**Resource template.** Registered one template with `server.registerResource("note", new ResourceTemplate("note://{id}", { list }), { title, description, mimeType: "text/plain", cacheHint }, readCallback)`:

- `resources/list` returns one resource per note: `uri: note://<uuid>`, `name` and `title` = note title, `description` with the created time, `mimeType: "text/plain"`; sorted newest first.
- `resources/read` validates `{id}` as a UUID, reads the note from KV, and returns `contents: [{ uri, mimeType: "text/plain", text: note.content }]`.
- A missing, malformed or deleted note throws `ResourceNotFoundError(uri.href)`, which the client receives as JSON-RPC `-32602` with `data: { uri }` — never an empty contents list or a "not found" text result.
- `cacheHint` is `{ ttlMs: 0, cacheScope: "private" }`: private because notes become per-user from step 04, and uncacheable because a note can be deleted at any time.

**List-changed notification.** `handler.notify.resourcesChanged()` is called after successful `create_note` and `delete_note`. It only reaches clients holding an open `subscriptions/listen` stream on the same handler instance and Worker isolate, because the default `InMemoryServerEventBus` is in-process. Clients that aren't listening, closed their stream, or hit another isolate get nothing; that's fine for this step because the notification is only a hint to re-list, no data is lost, and clients get the correct list on their next `resources/list`. A note created in a different isolate would not reach an open stream.

**Checks.** `npm run typecheck` passed, `npm test` 11/11 passed: the 8 copied tests plus 3 new resource tests — template advertised, list and read; `-32602` with `data.uri` for missing, malformed and deleted notes; and `ttlMs: 0` with `cacheScope: "private"` on a 2026-07-28 request. `.dev.vars.example` updated to say Step 03. The agent verified the list-changed event with the two curl commands against `npm run dev`; automating it in Vitest was skipped (see Problems and fixes and Done by hand or skipped).

## The summarize_notes prompt and why skills took over (instruction 4)

**Prompt.** Registered one prompt with `server.registerPrompt("summarize_notes", ...)` at the end of `createServer()`:

- `argsSchema: z.object({ tag: z.string().trim().min(1).max(50).optional() })`. `prompts/list` advertises `summarize_notes` ("Summarize Notes") with one optional argument, `tag`, marked `required: false`.
- The handler has no side effects; it only builds one `user` message. The message tells the model to call `list_notes` (following `nextCursor` until every note has been seen), read the notes with `get_note` or from an attached `note://<id>` resource, then summarize, naming each note by title and not inventing details. With `tag`, it adds that the tag is a topic, not a stored field, so the model matches notes by keyword or by meaning, and says so plainly if nothing matches. It ends with "Do not create, edit or delete any notes."
- A blank or over-50-character `tag` is rejected by Zod as invalid params (`-32602`) before the handler runs.

**Why MCP prompts are rarely used today.** Prompts are still in the 2026-07-28 spec and are not deprecated, but MCP's maintainers say they have mostly fallen out of use. They depend on the client: the user has to find the prompt in a menu or slash command that each app may or may not build for a connector, then pick it before the model starts. Arguments are strings only, the messages are fixed by the server, and the model cannot decide to load a prompt on its own mid-task. Tools the model can call and skills it can load on demand now cover most of the jobs prompts were meant for, so this step keeps the prompt small.

**How a skill served over MCP (step 10) differs.**

- **Who picks it:** A prompt is picked by the user from a menu (or slash command); the model never picks a prompt. A skill is advertised to the model with a name and description, and the model decides to use it when the user's request matches that description. (The client still asks the user to approve loading a skill from a server, and asks again when the skill's content changes.)
- **When it loads:** A prompt is fetched with `prompts/get` when the user selects it, and its messages enter the conversation at that moment. A skill uses progressive disclosure: only its short metadata sits in context up front, and the full instructions (plus any files, read through `resources/read`) load on demand, mid-conversation, when the model needs them. It costs little context until used.
- **Why it works better across clients:** A skill is served through the Skills over MCP extension (`skills/list`, `skills/get`, with its files read through `resources/read`) instead of relying on each app to build a prompt menu for connectors. The procedure lives on the server, versioned next to the tools it uses, so every connected client gets the same playbook and updates without users installing anything. Because the server authenticates callers, it can also serve a shared skill plus one built for each company. Skills over MCP is still a beta extension with rolling client support (Claude public beta, ChatGPT partial as of late 2026), so check the client support matrix; prompts stay in the spec for simple user-triggered templates.

**Checks.** `npm run typecheck` passed and `npm test` 15/15 passed: the 11 earlier tests plus 4 prompt tests — `prompts/list` advertises `summarize_notes` with optional `tag`; `prompts/get` without a tag points at `list_notes`, `nextCursor`, `get_note` and `note://<id>`; a tag is trimmed and asks for keyword or meaning matches; blank and over-long tags return `-32602`. Checked by hand with the Inspector CLI against `npm run dev` (`prompts/list`, `prompts/get` without a tag, and with `tag=Karachi Foods`).

## Tool, resource or prompt? Reviewing the whole server (instruction 5)

The controller decides the primitive: the model calls **tools**, the host app or user chooses **resources**, and the user picks **prompts**. Here is every feature in `src/index.ts`.

| Feature | Primitive | Chosen by | Why this primitive |
| --- | --- | --- | --- |
| `list_notes` | Tool | Model | The model needs to find out which notes exist and get their IDs before calling `get_note` or `delete_note`, or to answer "what notes do I have?". It is read-only (`readOnlyHint: true`) and returns summaries (ID, title, creation time) with `limit`/`cursor`/`sort` and `structuredContent`, keeping full content out of context. A resource would not work: the model cannot call `resources/read` on its own, and `resources/list` is for the app's picker. |
| `get_note` | Tool | Model | Reads one note's full content by ID while the model is working (for example, following the `summarize_notes` prompt). The same note is also a resource, but the tool is the model's read path and the resource is the user's. |
| `create_note` | Tool | Model | A side effect (writes a note to KV) the model must be able to do when the user asks to remember something. Resources are read-only and prompt handlers must have no side effects, so only a tool fits. It also sends the list-changed notice. |
| `delete_note` | Tool | Model | A destructive side effect (`destructiveHint: true`); the model can call it mid-conversation when the user asks to remove a note. The description tells the model to use it only when clearly asked and to find the ID first. |
| `note://{id}` resource template (list + read) | Resource | Host app or user | Read-only note content at a URI. The template's list callback feeds `resources/list` from live KV metadata (one resource per note), while `resources/templates/list` returns the registered `note://{id}` pattern; `resources/read` validates the UUID and returns the note text, or throws `ResourceNotFoundError` (`-32602`, `data: { uri }`) for a missing, malformed or deleted note. It is a template because notes are created and deleted at runtime, and `cacheHint` is `{ ttlMs: 0, cacheScope: "private" }` so a deleted note is never served from a saved copy and reads stay per-user from step 04. The user attaches or opens a resource to put it in context without the model calling anything. |
| `summarize_notes` | Prompt | User | A named message template with one optional string argument, `tag` (Zod-validated before the handler runs). The user picks it from the client's prompt menu; the handler reads nothing and only returns one `user` message telling the model to use `list_notes`, `get_note` or an attached `note://<id>` resource, then write the summary. It does not contain the summary or any note data, so it is not a resource; it does not act on data, so it is not a tool. |

**The list-changed notice is not a fourth primitive.** `handler.notify.resourcesChanged()` after `create_note` and `delete_note` sends `notifications/resources/list_changed`, a resource-list change notification. It belongs in the write tools that change the list, and reaches only clients holding an open `subscriptions/listen` stream on the same handler instance and Worker isolate. Nothing sends `prompts/list_changed` because the prompt list is fixed in code.

### Should anything move?

- **Move the summarization how-to into a skill in step 10.** The steps inside `summarize_notes` (call `list_notes`, follow `nextCursor` through every page, read each note with `get_note` or `note://`, group by topic, name titles, invent nothing, do not write) are reusable know-how, and parts of it repeat what the tool descriptions already say. In step 10, skills over MCP can hold that procedure on the server, advertise it to the model, and load it on demand, so a user who simply types "summarize my notes about Karachi Foods" still gets it without opening a prompt menu. Keep the prompt for this step (it is what step 3 teaches); from step 10 on it can shrink to a thin user-triggered shortcut, or be dropped, with the shared skill as the single home for the procedure.
- **Move the `delete_note` confirmation into the server in step 16.** Today "use only when the user clearly asks" is only a tool description, which a model can ignore. Step 16's confirmation pattern (form-mode elicitation with a sealed `requestState` bound to the company, user, tool and arguments) should ask the user before a delete runs. The primitive stays a tool; the confirmation just stops depending on the description.
- **Keep the rest as it is.** Do not remove `list_notes` or `get_note` because notes are also resources: resources are read only when the app or user chooses them, so the model needs its own read path, and the summarize prompt relies on both (tools for the model, attached `note://` resources for the user). Do not turn `create_note` or `delete_note` into a resource or prompt: resources cannot write and prompts must be side-effect-free. Do not replace the template with one combined notes document: it would grow without bound, could not be attached one note at a time, and would be harder to keep uncached; the template's list callback already keeps the list current. And `tag` stays a prompt argument only while notes have no stored tag field: if a later step adds real tags, filtering by tag belongs in `list_notes` as a tool input, not in prompt wording.

## Manual checks (local)

**Inspector launch, modern era** (with `npm run dev` serving `http://localhost:5173/mcp`):

```bash
cd /mnt/c/Users/HP/Desktop/Ksor/learn-mcp/step-03-resources-and-prompts
npx @modelcontextprotocol/inspector --server-url http://localhost:5173/mcp --transport http --protocol-era modern
```

- **WSL checks (done):** after the one-time WSL `npm install`, `npm run typecheck` passed and `npm test` passed 11/11 in 18.24s (first test 7.97s cold start; 30s timeout in `vitest.config.ts` holds). See Problems and fixes for the platform mismatch and the reverted `package-lock.json`.
- **Dev server (done):** `npm run dev` serving local `http://localhost:5173/mcp`.
- **MCP Inspector (done, modern era):** connected ad-hoc to `http://localhost:5173/mcp`; server card showed **MCP 2026-07-28** and all requests returned 200 (the "Read-only session" banner is expected with `--server-url`).
  - Resources tab: Templates (1) `note://{id}` — "Stockroom note", `text/plain`, "A saved Stockroom note, read-only. Read it at note://<id> or attach it to a chat."; URIs list showed 3 earlier notes (`Curl demo`, `Glaze check`, `Hotel Lira call`) from earlier local runs and the agent's curl demo.
  - Tools → `create_note` with `manual check` / `hello from the manual check`: created id `42660cbc-6ddc-4ebf-89ad-2bc0ecc26276`; structured output had id, title, content, createdAt. Resources tab showed the orange **List updated** dot (the `notifications/resources/list_changed` hint; the `URIs (3)` count stays stale until **Refresh**).
  - Resources → read `note://42660cbc-6ddc-4ebf-89ad-2bc0ecc26276`: content `hello from the manual check`, `text/plain`, last updated 30/12/2026 10:36:37.
  - Template with `id` = `00000000-0000-4000-8000-000000000000` → Read Error `Resource not found: note://00000000-0000-4000-8000-000000000000` (JSON-RPC `-32602` inside the response body; the HTTP POST still shows 200, which is normal for JSON-RPC). `not-a-uuid` goes through the same validation and `ResourceNotFoundError` and is covered by the Vitest test.
  - Tools → `delete_note` with that id: `Deleted note "manual check"`, structured output `deletedNote`; **List updated** dot fired again.
  - Read the deleted id again → Read Error `Resource not found: note://42660cbc-6ddc-4ebf-89ad-2bc0ecc26276`.
- **Two-terminal PowerShell curl demo (done, by me):** Terminal 1 held a `subscriptions/listen` stream open (`curl.exe -N`, `notifications: { resourcesListChanged: true }`, subscription id `99`) and printed the `notifications/subscriptions/acknowledged` ack (`{"notifications":{"resourcesListChanged":true}}`, `subscriptionId: 99`) plus `: keepalive` comments. Terminal 2 called `create_note` with title `Curl demo 2` and content `Hello from my own curl demo`; it returned note id `643a5b47-7929-4f9a-b13d-302162ca83ab` (`createdAt` `2026-12-30T10:32:53.599Z`). Terminal 1 then printed `{"method":"notifications/resources/list_changed","params":{"_meta":{"io.modelcontextprotocol/subscriptionId":99}}}`. The note stays in the local dev KV (fine; local only).
- **Prompt checks by hand (done, via the Inspector CLI, modern era):** `prompts/list` returned `summarize_notes` ("Summarize Notes") with optional `tag` (`required: false`, description shown). `prompts/get` without a tag returned one `user` message telling the model to call `list_notes` (following `nextCursor`), read notes with `get_note` or `note://<id>`, summarize by title without inventing details, and not create/edit/delete. `prompts/get` with `tag=Karachi Foods` included `"Karachi Foods"` as a topic, keyword-or-meaning matching, a plain no-match reply, and the same closing. The first attempt hit the stale dev server (see Problems and fixes); after restarting `npm run dev` it worked.

## Deploy and live manual tests (instruction 6)

**Deploy.** `npm run deploy` in `step-03-resources-and-prompts/` built and uploaded Worker `learn-mcp-step-03` (version ID `830c39fb-36a7-4921-bd37-7dd64c8d1e43`) with the `NOTES` KV binding (`c5e674ee2cfa41f19c4183223a46e1a0`, namespace `learn-mcp-step-03-notes`), live at `https://learn-mcp-step-03.soh-fde.workers.dev/mcp`.

**Live smoke checks by curl (done):**

- `tools/list` → `list_notes`, `get_note`, `create_note`, `delete_note`.
- `resources/templates/list` → `note://{id}` ("Stockroom note", `text/plain`).
- `resources/list` → `{"resources":[]}` (fresh live KV has no notes yet; there is no sign-in until step 04, so every client sees the same notes).
- `prompts/list` → `summarize_notes` with optional `tag` (`required: false`).

**Live manual checks (Claude and MCP Inspector):**

- **Claude tools (chat 1):** asked for two notes; the `Create Note` tool call saved `Karachi Foods follow-up` ("their interest in the new freezer line, to follow up next week") and `Hotel Lira call` ("renewal quote promised by Friday") — screenshots `manual-claude-create-notes.png` and `manual-claude-list-notes.png` (the second shows `List Notes` returning both, newest first, created Jan 1, 2027).
- **Claude tools (chat 2):** one message created both notes ("Used Soh-fde MCP integration, loaded tools" → "Both notes are saved") — screenshot `manual-claude-create-both-notes.png`; `list all notes` returned all **4** notes and Claude noticed the duplicates and offered to delete the older two — screenshot `manual-claude-list-four-notes.png`. The 4 notes are expected because there is no sign-in yet: the live `learn-mcp-step-03-notes` KV is shared, so creating the same two notes in two chats makes two pairs (step 04 adds per-user notes).
- **Claude prompt:** `summarize_notes` appears in Claude's **+ → Plugins** submenu as "Summarize Notes" (beside other plugins' tools and skills), not as a slash-only command — screenshot `manual-claude-plugins-menu.png`; choosing it opens the **Enter prompt inputs** dialog with the description "Summarize saved Stockroom notes, optionally only those about a given tag or topic." and the optional **Tag** field — screenshot `manual-claude-prompt-inputs.png`.
- **Claude prompt run (with tag):** running it with tag `karachi foods` attached the prompt message as a text file (`summarize_notes_text`, 818 bytes, 9 lines) containing the whole `prompts/get` user message, including the keyword-or-meaning rule and the closing "Do not create, edit or delete any notes." Claude said it would treat the attachment as instructions/data and only read or summarize. It used the `Soh-fde MCP integration`, left the two `Hotel Lira call` notes out as unrelated, and answered "Summary — Karachi Foods": two notes on this topic, both titled `Karachi Foods follow-up`, with the freezer-line interest and the next-week follow-up (one note adds pricing and next steps). It named the notes by title, added nothing not in the notes, and made no changes — screenshot `claude.png`.
- **Claude resources:** Claude's **+** menu shows no list of notes or `note://<id>` picker (only Upload, Your artifacts, Add to project, Design system, Plugins, Web search — `manual-claude-plugins-menu.png`), so resources were checked live with the MCP Inspector instead.
- **MCP Inspector (live, Resources tab):** connected to `https://learn-mcp-step-03.soh-fde.workers.dev/mcp` (v2.21.0). Resources showed **URIs (4)** with the notes (`Hotel Lira call`, `Karachi Foods follow-up`, ...) and **Templates (1)** `Stockroom note` — screenshot `inspector-live-resources-list.png`. Reading `Hotel Lira call` (`note://a036d28a-4a0c-4d25-a8...`) returned `Hotel Lira call: promised to send over the renewal quote by Friday.`, `text/plain`, last updated 01/01/2027 09:11:57 — screenshot `inspector-live-resource-read.png`.
- **ChatGPT tools:** created `Metro Mart stock check` and `Al-Noor Pharmacy delivery` notes and then asked it to "delete the duplicate one"; it reported **Duplicates deleted** ("I deleted one duplicate of each, keeping the more detailed original notes") and listed the 4 remaining notes: `Al-Noor Pharmacy delivery`, `Metro Mart stock check`, `Hotel Lira call`, `Karachi Foods follow-up` — screenshot `manual-chatgpt-delete-duplicates.png`, showing `delete_note` working from ChatGPT too.
- **ChatGPT + menu:** shows the connector as `notes-resource` under plugins (with a "Type to search plugins" box beside Add photos & files, Add from library, Create image, Web search, Deep research, Sketch, Thinking) — screenshot `manual-chatgpt-plugins-menu.png`. Selecting the connector did not show the notes as resources or the `summarize_notes` prompt: no resource attachment picker and no prompt entry were found (1 Jan 2027). So ChatGPT in this build shows the notes **tools** (`list_notes`, `get_note`, `create_note`, `delete_note` all worked) and lists the connector, but does not expose MCP resources or prompts; the same requests still work through tools in natural language. The resource and prompt checks are therefore covered by the MCP Inspector screenshots (`inspector-live-*.png`).
- **ChatGPT connector Permissions:** the connector's Permissions page has only tool-approval levels — Always ask, Allow read-only tools, Allow low-risk tools (Default), Allow all tools (Elevated risk) — currently set to **Allow all tools** — screenshot `manual-chatgpt-permissions.png`. Nothing there lists resources or prompts; it controls only when ChatGPT asks before calling tools.

- **MCP Inspector (live, Prompts tab):** showed **Prompts (1)** — `Summarize Notes`, "Summarize saved Stockroom notes, optionally only..."; **Get Prompt** with tag `Metro Mart` returned one message, `[0] role: user`, starting `Summarize my saved Stockroom notes about "Metro Mart".` followed by the notes-tools-and-resources steps — screenshot `inspector-live-prompt-metro-mart.png`.

**Manual tests done (1 Jan 2027):**

- Claude: tools, prompt dialog and prompt run with tag `karachi foods` (`claude.png`). Optional extra: run with no tag, and with a tag that matches nothing, to see the plain no-match reply.
- ChatGPT: tools work (`chatgpt.png`, a copy of `manual-chatgpt-delete-duplicates.png`); no resources picker or `summarize_notes` prompt in this build, recorded above; connector + menu and Permissions screenshots saved as `manual-chatgpt-plugins-menu.png` and `manual-chatgpt-permissions.png`.
- MCP Inspector (live): Resources list and read (`inspector-live-resources-list.png`, `inspector-live-resource-read.png`) and Prompts tab (`inspector-live-prompt-metro-mart.png`).

**Screenshots map:**
- `claude.png` — the `summarize_notes` prompt run in Claude (tag `karachi foods`); this build has no resource picker.
- `chatgpt.png` — tools working in ChatGPT (`delete_note`: "Duplicates deleted"); this build shows tools only, no resources or prompts.
- `inspector-live-resources-list.png` — live Inspector Resources tab: URIs (4) and Templates (1) `Stockroom note`.
- `inspector-live-resource-read.png` — live Inspector reading a note (`Hotel Lira call`) as a resource.
- `inspector-live-prompt-metro-mart.png` — live Inspector Prompts tab: `Summarize Notes` with tag `Metro Mart`.
- `manual-*.png` — extra raw captures: Claude tools and prompt inputs, ChatGPT plugins menu, permissions and delete test.

## Work-checker

Ran in WSL (`stepcheck step-03-resources-and-prompts --run --live`), report saved to `step-check.md`. All file, NOTES.md, git-hygiene, secret and stack/tenancy checks passed; `npm run typecheck` passed and `npm test` passed 15/15. The only exception is the `--live` check: HTTP 403 `Error 1010: Access denied`, the known Cloudflare block on the Python-urllib User-Agent (same as step 02), not a server problem.

## What I built and how to run it

Building on step 02's notes tools and Workers KV store, the server now also exposes each saved note as a resource at `note://<id>`: the host app lists and reads it, and the user can attach it to put it in the context. It also adds one ready-made `summarize_notes` prompt (with an optional `tag` argument) that the user can run directly from the prompt menu. The four tools (`list_notes`, `get_note`, `create_note`, `delete_note`) still create, list, read and delete notes.

To run and test it locally:

```bash
cd step-03-resources-and-prompts
npm install
npm run typecheck
npm test
npm run dev
```

Then test it with the MCP Inspector on the local `/mcp` URL that `npm run dev` prints (for example `http://localhost:5173/mcp`, with `--protocol-era modern`): check the tools, the `note://{id}` resource and the `summarize_notes` prompt. After `npm run deploy`, the live server is at `https://learn-mcp-step-03.soh-fde.workers.dev/mcp`, tested in the MCP Inspector and connected as a custom connector in Claude and ChatGPT.

## My decisions

**Missing or invalid `note://<id>`:** When a note is missing, malformed or deleted, the server returns a clear JSON-RPC error instead of an empty `contents` list or a "Not found" text result. The HTTP request still succeeds, so an empty or text result would just look like the note's content; throwing `ResourceNotFoundError` makes the server explicitly raise an error (`-32602`, `Resource not found: note://<id>`, `data: { uri }`) that the host app can recognize and display as a failure.

**The `summarize_notes` `tag` argument:** Notes have no stored tag field, so I treat `tag` as a keyword search: a topic the model matches against each note by keyword or by meaning. I chose this because I needed a way to find the notes about a topic; the prompt tells the model to select matching notes even when they don't use the exact words, and to say plainly if no notes match.

## Practice
Practice: 1 A, 2 B, 3 D, 4 A, 5 C, 6 C, 7 D, 8 C, 9 A, 10 A, 11 C, 12 A, 13 D, 14 A, 15 D

Practice summary: strongest Domain 2 (caching, SDLC setup) and Domain 3 (Claude Code rules); weakest Domain 4 (caching diagnosis and test design) and Domain 7 (prompt injection); Domain 8 was 5 of 8.

## Reflection
- What I learned: Reps are the salespeople at Stockroom's customer companies who use the assistant all day with customers. Notes are short CRM-style account notes stored as text in Workers KV, scoped per user from step 4. Tools are different: with a tool, the server hands text back to the model, which reads it and can recover from a message like "Note X not found. Use list_notes." Resources skip the model — the app asks for `note://<id>` because the user attached it or opened it — and whatever comes back as a successful result is shown as the note's content. So returning `contents: []` or `contents: [{ text: "Not found" }]` would make the app show an empty note or the words "Not found" as if that were the note. Instead the server sends a proper JSON-RPC error, like a website returning a 404 rather than a 200 page that says "not found": a response with an error code and message that the host app recognizes as a failure and displays (or handles) accordingly. Tools, skills and prompts: a tool is model-controlled, so when I type "summarize my notes about Karachi Foods" the model can choose to call list_notes/get_note itself; a prompt only runs if the user picks it from the menu, while a skill is advertised to the model by name and description so the model can load its instructions on demand when the typed request matches.
- What was hard, and how I got past it: The last manual tests in ChatGPT and Claude were hard because I couldn't find the proper place in the plugins menu to attach a note as a resource, or (in ChatGPT) to run the prompt. I got past it by testing the live URL in the MCP Inspector instead, where I checked the resource list, read a note, and ran the `summarize_notes` prompt.
- What I will learn next on my own: More about Cloudflare KV, how authentication will work in the next steps, and caching diagnosis and test design.
