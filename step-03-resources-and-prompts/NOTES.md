# Step 03 notes: Resources and Prompts: The Other Two MCP Primitives

Live server: <fill in after deploy: https://learn-mcp-step-03.soh-fde.workers.dev/mcp>
Route: Semester edition
AI workflow: Free route (OpenCode), following the Quratulain Zero-Cost AI Workflow
Hours: in class ___ · at home ___ · total ___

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
- Submission checklist item by item, then commit, tag `step-03-done` and push in GitHub Desktop while `LESSON-PROGRESS.md` stays updated.

### Problems and fixes

### Done by hand or skipped

- Created the KV namespace `learn-mcp-step-03-notes` myself with `npx cf kv namespaces create --title learn-mcp-step-03-notes` and gave the returned ID (`c5e674ee2cfa41f19c4183223a46e1a0`) to the agent for `cloudflare.config.ts`.

## Primitives and build plan (instruction 2)

### The three primitives and who controls each

| Primitive | What it is | Who decides to use it | In this server |
| --- | --- | --- | --- |
| Tool | A function the model can call; may have side effects | The model | `list_notes`, `get_note`, `create_note`, `delete_note` |
| Resource | Read-only data at a URI; read, not called | The host app or the user (attaches it to context) | none yet |
| Prompt | A named message template with arguments | The user (picks it from a menu) | none yet |

- **Resources are application-driven:** the host lists them with `resources/list` (plus `resources/templates/list` for patterns like `note://{id}`) and reads one with `resources/read`, which returns contents (text or blob). A missing resource is a JSON-RPC error (SDK 2.4.0 / spec 2026-07-28: `ResourceNotFoundError` → `-32602` with `data: { uri }`; clients also accept the older `-32002`), never an empty result. List and read results carry cache hints (`ttlMs`, `cacheScope`), and changes are announced with `notifications/resources/list_changed` to clients on a `subscriptions/listen` stream.
- **Prompts are user-controlled:** the client lists them with `prompts/list` and gets messages from `prompts/get`. The handler only builds messages (no side effects) and arguments are strings. Prompts are still in the spec but rarely used; skills over MCP (step 10) do the reusable-procedure job better.
- Tools stay model-controlled; the same note data will be reachable all three ways.

### Plan for the notes server

1. **Notes as resources** (in `src/index.ts`, inside `createServer()`):
   - Register one resource template: `ResourceTemplate("note://{id}", { list })` via `server.registerResource("note", template, { title, description, mimeType: "text/plain", cacheHint }, readCallback)`.
   - The list callback reads the same KV metadata `list_notes` uses and returns one resource per note: `uri: note://<uuid>`, `name`/`title` = note title, `description`, `mimeType: "text/plain"`. `resources/list` and `resources/templates/list` both answer from this.
   - The read callback parses the id from the URI, validates it as a UUID, calls the existing `readNote(id)`, and returns `contents: [{ uri, mimeType: "text/plain", text: ... }]` (title and created time can wrap it). A missing or invalid note throws `ResourceNotFoundError` so the client gets the spec's JSON-RPC error instead of an empty result.
   - Cache hints: `cacheScope: "private"` (notes become per-user from step 04) and a short `ttlMs` (to be set deliberately when writing the tests, since a note can be deleted at any time).
   - Tools stay unchanged; `get_note` etc. keep working beside the resources.
2. **List-changed notification:** call `handler.notify.resourcesChanged()` after `create_note` and `delete_note` succeed. It only reaches clients holding an open `subscriptions/listen` stream on the same handler instance, because the default `InMemoryServerEventBus` lives inside the Worker isolate; other isolates or non-listening clients get nothing, which is fine for this step because clients can re-list and no data is lost. Demo with two curl commands against `npm run dev`: one holds a `subscriptions/listen` stream open, the other creates a note while it is open.
3. **The `summarize_notes` prompt:** register with `server.registerPrompt("summarize_notes", { title, description, argsSchema: z.object({ tag: z.string().trim().max(50).optional() }) }, handler)`. Arguments stay strings. The messages are instructions to the model (not the finished summary or the note text): e.g. a user message "Summarize my saved notes. Use `list_notes` to find them and `get_note` (or the `note://{id}` resources) to read them…", plus "focus on notes tagged <tag>" when `tag` is given. Notes have no tag field, so the tag filters by keyword in the prompt text. `prompts/list` shows it with optional `tag`; `prompts/get` returns the messages.
4. **Design decision — missing note resource:** `resources/read` for a missing or invalid note returns a JSON-RPC error (`ResourceNotFoundError`: `-32602` with message `Resource not found: note://<id>` and `data: { uri }`), not a friendly error string and not an empty contents list. The host app displays errors, and there is no model reading a toolkit-style friendly error the way there is for a tool.
5. **Tests and verification:** extend `test/index.test.ts` for the template advertised, `resources/list` includes created notes, `resources/read` returns the note text, a missing note gives a JSON-RPC error (not empty contents), `prompts/list` shows `summarize_notes` with optional `tag`, `prompts/get` returns messages with and without `tag`, and creating/deleting publishes a resources-changed event on the handler's bus. Then typecheck + tests, deploy, and check in Claude, Claude Desktop, ChatGPT and the MCP Inspector.
6. **Later prompts (not instruction 2):** NOTES.md entries on why prompts are rare vs skills, and the tool/resource/prompt review of the whole server, then deploy and test.

## What I built and how to run it

## My decisions

## Practice
Practice: 

## Reflection
- What I learned: Reps are the salespeople at Stockroom's customer companies who use the assistant all day with customers. Notes are short CRM-style account notes stored as text in Workers KV, scoped per user from step 4. Tools are different: with a tool, the server hands text back to the model, which reads it and can recover from a message like "Note X not found. Use list_notes." Resources skip the model — the app asks for `note://<id>` because the user attached it or opened it — and whatever comes back as a successful result is shown as the note's content. So returning `contents: []` or `contents: [{ text: "Not found" }]` would make the app show an empty note or the words "Not found" as if that were the note. Instead the server sends a proper JSON-RPC error, like a website returning a 404 rather than a 200 page that says "not found": a response with an error code and message that the host app recognizes as a failure and displays (or handles) accordingly.
- What was hard, and how I got past it:
- What I will learn next on my own:
