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

## What I built and how to run it

## My decisions

## Practice
Practice: 

## Reflection
- What I learned: Reps are the salespeople at Stockroom's customer companies who use the assistant all day with customers. Notes are short CRM-style account notes stored as text in Workers KV, scoped per user from step 4.
- What was hard, and how I got past it:
- What I will learn next on my own:
