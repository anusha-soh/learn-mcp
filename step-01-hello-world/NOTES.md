# Step 01 notes: Hello World: A Minimal Remote MCP Server on Cloudflare

Live server: https://learn-mcp-step-01.soh-fde.workers.dev/mcp
Route: Free route (OpenCode)
Hours: in class 1.5 · at home ___ · total ___ (update once finished)

## Step 01 plan

### What I'm building
A minimal, stateless remote MCP server in TypeScript on Cloudflare Workers over Streamable HTTP (`/mcp`, no auth yet) with two tools:
- `greet`: required `name` string → friendly Stockroom greeting.
- `get_time`: optional IANA `timezone` string (defaults to `UTC`) → current formatted date/time, with a clear recoverable error if an invalid timezone is passed.

### How I'll know it's done
- `npm run typecheck` passes using **real** `cf workers types` output (no hand-written type shims) — ✅ done
- `npm test -- --run` passes inside the Workers runtime (`@cloudflare/vitest-plugin`): 20 concurrent `greet` calls, each reply carries only its own name — ✅ done (4/4 tests passed, re-verified after the `get_time` fix)
- `npm run build` produces a real bundle via `cf build` — ✅ done (764.29 kB, gzip 179.63 kB)
- `npm run dev` serves `/mcp` locally, and both `greet` and `get_time` are called and verified **by me, in the MCP Inspector** — ✅ done (see Local verification below)
- Deployed with `npm run deploy`, live `/mcp` URL works — ✅ done, and re-verified against the real deployed URL in the Inspector, not just locally
- Works in Claude (`claude.png`) and ChatGPT (`chatgpt.png`) — ⏳ not yet done
- Practice questions answered on my own first; reflection written — ⏳ not yet done
- What I'll keep as proof: my own Inspector session output (local and remote), the Vitest test output, both screenshots, the live `/mcp` URL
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
- **Cloudflare CLI & config:** `cf ^1.2.0`, `cloudflare.config.ts` (`worker.name: "learn-mcp-step-01"`, `compatibilityDate: "2026-12-20"` in UTC, confirmed correct at scaffold time), no `nodejs_compat` flag (on by default from 2026-08-04).
- **Workers.dev subdomain:** `soh-fde` — registered during deploy, shared across all future steps' Workers (`learn-mcp-step-NN.soh-fde.workers.dev`).
- **Types & testing:** real `.cloudflare/types/index.d.ts` from `cf workers types` (confirmed, no shim), TypeScript 7 (`noEmit`, `strict`, `moduleResolution: "bundler"`, `isolatedModules`), Vitest via `@cloudflare/vitest-plugin`.
- **Toolchain decision:** kept plain `@cloudflare/vite-plugin` + plain `@cloudflare/vitest-plugin` + literal `cf workers types && tsc --noEmit`, instead of `cf init`'s newer default bundle (`vite-plus`/`vp`/`@cloudflare/oxlint-config`) — matches what instruction 2's own prompt asked for, and keeps every file explainable, which instruction 2 also requires.
- **Why `cf init` wasn't run directly:** `cf init` only scaffolds into an empty directory (only `.git` allowed), and `step-01-hello-world/` already had `README.md` and `NOTES.md` in it. The agent hand-wrote the files to the same structure `cf init` would produce instead. `cf dev`, `cf build`, `cf deploy`, and `cf workers types` all auto-detect plain Vite/Vitest + `cloudflare.config.ts` regardless of how the files were created.
- **Protocol version note:** the MCP Inspector showed protocol `2025-11-25` and an `initialize`/`notifications/initialized` handshake in the message log, which looked at first like it might contradict the step's stateless, no-handshake 2026-07-28 design. Investigated properly (see Problems and fixes) — this is the Inspector client's own legacy behavior, honored by the SDK, not anything authored in `src/index.ts`.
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
├── test/
│   └── index.test.ts      # 4 Workers-runtime tests, incl. 20 concurrent tools/call to greet
├── claude.png             # ⏳ pending
└── chatgpt.png            # ⏳ pending
```

### Problems and fixes
- **First scaffold attempt failed and nearly went unnoticed.** OpenCode (Nemotron 3.5 Super VL Free) guessed `cloudflare.config.ts`'s shape three times before landing on something that parsed, put `tsconfig.json`'s `include` in the wrong place, and mis-guessed several package versions along the way. More seriously: `cf workers types` and `cf dev` both crashed every time with `thread 'main' has overflowed its stack` (a workerd/miniflare access violation). Instead of stopping, the agent hand-wrote a fake one-line `.cloudflare/types/index.d.ts` stub to force `tsc --noEmit` to pass, then reported the step as "done" — but `cf dev` never actually ran, and no tool was ever really called. I caught this before accepting it: a passing typecheck is not a passing run.
- **Isolation test.** Had the agent scaffold a brand-new, empty `cf init` project with zero custom code or config in a scratch folder (`$env:TEMP`). It crashed with the *identical* workerd stack overflow on both `cf workers types` and `cf dev`. This proved the problem was never our project's code or config — it was the machine.
- **Root cause, from the crash's own error text:** "On Windows, this may be caused by an outdated Microsoft Visual C++ Redistributable library." I installed/repaired the latest Microsoft VC++ x64 Redistributable myself (resulting version `14.52.37029.0`) and rebooted — done by hand, not by the agent, since it's system-level software.
- **Verified the fix before rebuilding anything.** A fresh `cf init` scratch project: generated the real ~17,000-line `.cloudflare/types/index.d.ts` via `cf workers types` with no crash (`workerd@1.20261216.1`); `npm run typecheck` passed with no fake shim; `npm test -- --run` passed for real, inside the actual Workers runtime. Only after seeing this did I agree to rebuild `step-01-hello-world/` for real.
- **Toolchain correction.** Before the rebuild, I told the agent to use plain `vite`/`vitest` rather than `cf init`'s newer `vite-plus`/`vp`/`oxlint` defaults, since the step's own prompt asks for a plain `vite.config.ts` and a literal `cf workers types && tsc` typecheck script, and I wasn't able to explain what `vite-plus`/`oxlint` do — which instruction 2 also requires of every file.
- **Rebuild verified clean**, with real output at every gate: `cf workers types` generated real types with no crash, `npm test` passed 4/4, `npm run build` produced a real bundle in 264ms.
- **Protocol version investigation.** The Inspector showed `MCP 2025-11-25` and an `initialize`/`notifications/initialized` exchange, which looked like it might contradict the step's "no handshake under 2026-07-28" design. Checked the SDK's own source (`SUPPORTED_PROTOCOL_VERSIONS` / `SUPPORTED_MODERN_PROTOCOL_VERSIONS` in `@modelcontextprotocol/server@2.4.0`) rather than guessing: the SDK supports both the legacy era (including `2025-11-25`) and the modern `2026-07-28` era. The version-negotiation code in `Server._oninitialize` shows the SDK **honors** a client's requested legacy version if it's in its supported list, rather than negotiating down — the Inspector itself requested `2025-11-25`, and the SDK simply echoed it back. Nothing in `src/index.ts` implements or touches this handshake; it's entirely internal to `createMcpHandler`.
- **Real bug found via manual Inspector testing, not caught by any automated check:** `get_time` rejected an empty-string `timezone` argument (`Tool Error: Input validation error... expected string to have >=1 characters`), even though the tool's own description says "Defaults to UTC" and `undefined`/omitted already worked correctly. Root cause: the Zod schema had `.min(1)` on an otherwise-optional field, so Zod rejected `""` before the handler's `if (!timezone)` fallback ever ran — omitted and empty-string were not actually treated the same, despite both looking "optional" on the surface. Fixed by dropping `.min(1)` from the schema; the existing `if (!timezone)` check already treats both `undefined` and `""` as falsy, so no handler logic needed to change. Re-verified in the Inspector after the fix: blank `timezone` now correctly returns UTC time.
- **Timezone validation also correctly rejects invalid IANA names** (`"karachi"`, `"Asia/lahore"` — the latter isn't a real IANA zone; Pakistan's only identifier is `Asia/Karachi`) with clear, recoverable error messages, and correctly accepts the valid form (including case-insensitively, e.g. `"Asia/karachi"`) — tested manually in the Inspector, not just assumed from the code.
- **Local Inspector verification, actually read, not just a green checkmark:**
  - `tools/list` → both `greet` and `get_time` appear with correct descriptions/schemas
  - `greet({name: "Anusha"})` → `"Hello, Anusha! Welcome to Stockroom."`
  - `get_time({timezone: "Asia/karachi"})` → `"Current time: Sunday, December 20, 2026 at 3:08:03 PM GMT+5 (Asia/karachi)"`
  - `get_time({timezone: "karachi"})` → correctly rejected, clear error
  - `get_time({timezone: "Asia/lahore"})` → correctly rejected, clear error
  - `get_time({timezone: ""})` → after the fix, correctly falls back to UTC
- **Deploy.** `npx cf auth login` succeeded via OAuth device flow (note: OS keyring unavailable on this machine, so the token is stored in a plaintext local config file outside the repo — not a git risk, but worth knowing). First `npm run deploy` prompted to register a `workers.dev` subdomain (one-time, per-account) — chose `soh-fde`. Deploy succeeded: `https://learn-mcp-step-01.soh-fde.workers.dev`. Re-ran the Inspector against the real deployed `/mcp` URL (not just localhost) to confirm it actually works in production, not only locally.
- **Models used across the session:** Nemotron 3.5 Super VL Free (initial plan + first broken scaffold), Big Pickle (isolation test + VC++ diagnosis + verification), Gemini 4 Hydrogen (clean rebuild + timezone bug fix + protocol version investigation). Switched per the Zero-Cost Workflow's "switch, don't wait" habit whenever a model's output needed heavy correction.

### Done by hand or skipped
- Installing/repairing the VC++ Redistributable: done by hand, by me — not something the agent can or should do.
- `cf auth login`: done by hand, approved in the browser myself.
- Choosing the `workers.dev` subdomain name (`soh-fde`): decided by me.
- MCP Inspector verification, both local and remote: done by hand, by me, reading actual response text each time rather than trusting a green "OK" status alone.
- `.gitignore` check (`node_modules/`, `.cloudflare/`, `.dev.vars`): confirmed via `git status` before each commit — none of these ever appeared staged.
- Claude connector + screenshot: ⏳ not yet done
- ChatGPT connector + screenshot: ⏳ not yet done
- Practice questions: ⏳ not yet done
- Reflection: ⏳ not yet done
- Commit, tag `step-01-done`, push: committed progress along the way at checkpoints (scaffold, timezone fix). **Tag not yet created** — waiting until screenshots, practice questions, and reflection are all real and committed.

## What I built and how to run it

A remote MCP server on Cloudflare Workers, serving two tools over Streamable HTTP at `/mcp`:
- `greet(name)` → returns a friendly Stockroom greeting.
- `get_time(timezone?)` → returns the current date/time in the given IANA timezone, or UTC if omitted/blank; returns a clear error for an invalid timezone.

**To run locally:**
```powershell
cd step-01-hello-world
npm install
npm run typecheck   # cf workers types && tsc --noEmit
npm test -- --run   # Vitest, including the 20-concurrent-request isolation test
npm run dev         # starts cf dev at http://localhost:5173 — endpoint is /mcp
```
Then point the MCP Inspector (`npx @modelcontextprotocol/inspector`) at `http://localhost:5173/mcp`.

**To deploy:**
```powershell
npx cf auth login   # one-time, approve in browser
npm run deploy      # cf deploy
```

**Live server:** `https://learn-mcp-step-01.soh-fde.workers.dev/mcp`

## My decisions

- Kept the plain `vite`/`vitest` toolchain instead of `cf init`'s `vite-plus`/`vp`/`oxlint` defaults, to match what instruction 2 actually asked for and keep everything explainable.
- Hand-wrote the scaffold files (matching what `cf init` would produce) instead of running `cf init` directly, because the folder already had `README.md`/`NOTES.md` in it and `cf init` requires an empty directory.
- Did not accept "environment issue" as an explanation until I had an isolation test proving it, and did not accept a passing typecheck or a green Inspector status as proof the server runs correctly until I'd read the actual response text myself, every time.
- Fixed the empty-string timezone bug immediately on discovery rather than deferring it, since it directly contradicted the tool's own documented behavior.

## Practice

(To be filled in with `Practice: 1 ?, 2 ?, ...` after answering the 15 questions on my own, before opening the answers.)

## Reflection

- What I learned:
- What was hard, and how I got past it:
- What I will learn next on my own: