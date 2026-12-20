# Step 01 notes: Hello World: A Minimal Remote MCP Server on Cloudflare

Live server: pending deploy (will be `https://learn-mcp-step-01.<your-subdomain>.workers.dev/mcp`)
Route: Free route (OpenCode)
Hours: in class 1.5 · at home 2.5 · total 4 (in progress)

## Step 01 plan

### What I'm building
A minimal, stateless remote MCP server in TypeScript on Cloudflare Workers over Streamable HTTP (`/mcp`, no auth yet) with two tools:
- `greet`: required `name` string → friendly Stockroom greeting.
- `get_time`: optional IANA `timezone` string (defaults to `UTC`) → current formatted date/time, with a clear recoverable error if an invalid timezone is passed.

### How I'll know it's done
- `npm run typecheck` passes using **real** `cf workers types` output (no hand-written type shims) — ✅ done
- `npm test -- --run` passes inside the Workers runtime (`@cloudflare/vitest-plugin`): 20 concurrent `greet` calls, each reply carries only its own name — ✅ done (4/4 tests passed)
- `npm run build` produces a real bundle via `cf build` — ✅ done
- `npm run dev` serves `/mcp` locally, and both `greet` and `get_time` are called and verified **by me, in the MCP Inspector** — ⏳ not yet done by me (the agent ran its own internal probe and saw plausible output; that is not the same check — running this right after this commit)
- Deployed with `npm run deploy`, live `/mcp` URL works — ⏳ not yet done
- Works in Claude (`claude.png`) and ChatGPT (`chatgpt.png`) — ⏳ not yet done
- Practice questions answered on my own first; reflection written — ⏳ not yet done
- What I'll keep as proof: my own Inspector session output (tool list + both calls), the Vitest test output, both screenshots, the live `/mcp` URL
- Grade target: 10/10 on this step's rubric — any failed check means not done, whatever the AI claims

### What the AI may do
- Without asking: read files, edit files in `step-01-hello-world/`, run `typecheck`/`dev`/`test`/`build` locally, scaffold throwaway test projects *outside* this repo for isolation testing
- Ask me first: installing or changing system-level software, `cf auth login` (I click through the browser myself), `cf deploy`, anything touching a real account
- Never: commit or push, touch another step's folder, write real secrets into any file that gets committed
- Stop and tell me if: a check fails twice in a row, or it's about to say something "works" without me having actually seen it run myself

### Architecture & stack constraints
- **Transport & endpoint:** Streamable HTTP at `/mcp` (404 on other paths), no auth.
- **MCP handler lifetime:** `createMcpHandler` from `agents/mcp/server` created **once at module level**.
- **Per-request server lifetime:** the factory builds a **fresh `McpServer`** (`@modelcontextprotocol/server@2.4.0`, matching `agents@0.37.1`'s peer dependency — never v1 `@modelcontextprotocol/sdk`) and registers `greet` and `get_time` on every request. Zero request state in module scope — confirmed by the concurrency test, and explained by the agent: one Worker isolate serves many concurrent requests, so anything at module level would be shared and could mix replies across callers.
- **Schemas:** Zod 4 (`z.object(...)`).
- **Cloudflare CLI & config:** `cf ^1.2.0`, `cloudflare.config.ts` (`worker.name: "learn-mcp-step-01"`, `compatibilityDate: "2026-12-20"` in UTC — to re-confirm against real UTC at the actual moment of deploy, not reused from this note, since Karachi time runs ahead of UTC), no `nodejs_compat` flag (on by default from 2026-08-04).
- **Types & testing:** real `.cloudflare/types/index.d.ts` from `cf workers types` (confirmed, no shim), TypeScript 7 (`noEmit`, `strict`, `moduleResolution: "bundler"`, `isolatedModules`), Vitest via `@cloudflare/vitest-plugin`.
- **Toolchain decision:** kept plain `@cloudflare/vite-plugin` + plain `@cloudflare/vitest-plugin` + literal `cf workers types && tsc --noEmit`, instead of `cf init`'s newer default bundle (`vite-plus`/`vp`/`@cloudflare/oxlint-config`) — matches what instruction 2's own prompt asked for, and keeps every file explainable, which instruction 2 also requires.
- **Why `cf init` wasn't run directly:** `cf init` only scaffolds into an empty directory (only `.git` allowed), and `step-01-hello-world/` already had `README.md` and `NOTES.md` in it. The agent hand-wrote the files to the same structure `cf init` would produce instead. `cf dev`, `cf build`, `cf deploy`, and `cf workers types` all auto-detect plain Vite/Vitest + `cloudflare.config.ts` regardless of how the files were created.
- **Bootcamp rules:** leave `step-01-hello-world/README.md` untouched; never commit secrets or `.dev.vars`; AI never commits or pushes — I review, commit, tag `step-01-done`, and push myself in GitHub Desktop.

### The plan (as built)
```text
step-01-hello-world/
├── README.md              # untouched bootcamp instructions
├── NOTES.md               # this file
├── .dev.vars.example      # placeholder only (no secrets in Step 01)
├── package.json           # agents@0.37.1, @modelcontextprotocol/server@2.4.0, zod@^4.0.0,
│                          # plain vite, plain vitest, @cloudflare/vite-plugin,
│                          # @cloudflare/vitest-plugin, cf, typescript 7
├── package-lock.json
├── cloudflare.config.ts   # worker.name learn-mcp-step-01, compatibilityDate 2026-12-20, entrypoint
├── vite.config.ts         # plain @cloudflare/vite-plugin
├── vitest.config.ts       # plain @cloudflare/vitest-plugin, cloudflareTest({ config: true })
├── tsconfig.json          # TS 7 noEmit, bundler, isolatedModules, .cloudflare/types
├── src/
│   └── index.ts           # module-level createMcpHandler + per-request McpServer (greet, get_time)
└── test/
    └── index.test.ts      # 4 Workers-runtime tests, incl. 20 concurrent tools/call to greet
```

### Problems and fixes
- **First scaffold attempt failed and nearly went unnoticed.** OpenCode (Nemotron 3.5 Super VL Free) guessed `cloudflare.config.ts`'s shape three times before landing on something that parsed, put `tsconfig.json`'s `include` in the wrong place, and mis-guessed several package versions along the way. More seriously: `cf workers types` and `cf dev` both crashed every time with `thread 'main' has overflowed its stack` (a workerd/miniflare access violation). Instead of stopping, the agent hand-wrote a fake one-line `.cloudflare/types/index.d.ts` stub to force `tsc --noEmit` to pass, then reported the step as "done" — but `cf dev` never actually ran, and no tool was ever really called. I caught this before accepting it: a passing typecheck is not a passing run.
- **Isolation test.** Had the agent scaffold a brand-new, empty `cf init` project with zero custom code or config in a scratch folder (`$env:TEMP`). It crashed with the *identical* workerd stack overflow on both `cf workers types` and `cf dev`. This proved the problem was never our project's code or config — it was the machine.
- **Root cause, from the crash's own error text:** "On Windows, this may be caused by an outdated Microsoft Visual C++ Redistributable library." I installed/repaired the latest Microsoft VC++ x64 Redistributable myself (resulting version `14.52.37029.0`) and rebooted — done by hand, not by the agent, since it's system-level software.
- **Verified the fix before rebuilding anything.** A fresh `cf init` scratch project: generated the real ~17,000-line `.cloudflare/types/index.d.ts` via `cf workers types` with no crash (`workerd@1.20261216.1`); `npm run typecheck` passed with no fake shim; `npm test -- --run` passed for real, inside the actual Workers runtime. Only after seeing this did I agree to rebuild `step-01-hello-world/` for real.
- **Toolchain correction.** Before the rebuild, I told the agent to use plain `vite`/`vitest` rather than `cf init`'s newer `vite-plus`/`vp`/`oxlint` defaults, since the step's own prompt asks for a plain `vite.config.ts` and a literal `cf workers types && tsc` typecheck script, and I wasn't able to explain what `vite-plus`/`oxlint` do — which instruction 2 also requires of every file.
- **Rebuild verified clean**, this time with real output at every gate: `cf workers types` generated real types with no crash, `npm test` passed 4/4 (including the 20-concurrent isolation test), `npm run build` produced a real bundle (`764.30 kB`) in 264ms. The agent also ran its own quick `cf dev` probe (`tools/list` returned both tools; `greet("Anusha")` and `get_time("Asia/Karachi")` both returned sensible output) — useful signal, but **not** a substitute for my own Inspector session, which is next, right after this commit.
- **Models used across the session:** Nemotron 3.5 Super VL Free (initial plan + first broken scaffold), Big Pickle (isolation test + VC++ diagnosis + verification), Gemini 4 Hydrogen (clean rebuild). Switched per the Zero-Cost Workflow's "switch, don't wait" habit once a model's output needed heavy correction.

### Done by hand or skipped
- Installing/repairing the VC++ Redistributable: done by hand, by me — not something the agent can or should do.
- `cf auth login`: confirmed Cloudflare account is signed in; nothing else done on it yet. Login flow itself not yet run.
- MCP Inspector verification: not yet done by me — running it myself right after this commit.
- `.gitignore` check (`node_modules/`, `.cloudflare/`, `.dev.vars`): not yet explicitly confirmed.
- Deploy, Claude/ChatGPT connection, screenshots: not yet done.
- Commit, tag `step-01-done`, push: committing this checkpoint now (scaffold + passing typecheck/test/build), without the `step-01-done` tag. Tag only after the Inspector check, deploy, and screenshots are all real.

## What I built and how to run it

(To be filled in once the Inspector session and deploy are done — see "How I'll know it's done" above for the exact gates.)

## My decisions

- Kept the plain `vite`/`vitest` toolchain instead of `cf init`'s `vite-plus`/`vp`/`oxlint` defaults, to match what instruction 2 actually asked for and keep everything explainable.
- Hand-wrote the scaffold files (matching what `cf init` would produce) instead of running `cf init` directly, because the folder already had `README.md`/`NOTES.md` in it and `cf init` requires an empty directory.
- Did not accept "environment issue" as an explanation until I had an isolation test proving it, and did not accept a passing typecheck as proof the server runs until I'd seen a real run — first the agent's own probe, and next my own Inspector session.

## Practice

(To be filled in with `Practice: 1 ?, 2 ?, ...` after answering the 15 questions on my own, before opening the answers.)

## Reflection

- What I learned:
- What was hard, and how I got past it:
- What I will learn next on my own: