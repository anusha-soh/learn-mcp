# Step 01 notes: Hello World: A Minimal Remote MCP Server on Cloudflare

Live server: https://learn-mcp-step-01.soh-fde.workers.dev/mcp
Route: Semester edition
AI workflow: Free route (OpenCode), per the Quratulain Zero-Cost AI Workflow
Hours: in class 1.5 · at home 5–8 · total ~6.5–9.5

## Step 01 plan

### What I'm building
A minimal, stateless remote MCP server in TypeScript on Cloudflare Workers over Streamable HTTP (`/mcp`, no auth yet) with two tools:
- `greet`: required `name` string → friendly Stockroom greeting.
- `get_time`: optional IANA `timezone` string (defaults to `UTC`) → current formatted date/time, with a clear recoverable error if an invalid timezone is passed.

### How I'll know it's done
- `npm run typecheck` passes using **real** `cf workers types` output (no hand-written type shims) — ✅ done
- `npm test -- --run` passes inside the Workers runtime (`@cloudflare/vitest-plugin`): 20 concurrent `greet` calls, each reply carries only its own name — ✅ done (4/4 tests passed)
- `npm run build` produces a real bundle via `cf build` — ✅ done
- `npm run dev` serves `/mcp` locally, and both `greet` and `get_time` called and verified by me in the MCP Inspector — ✅ done (happy path + error path, both tools)
- Deployed with `npm run deploy`, live `/mcp` URL works — ✅ done, re-verified in the Inspector against the real deployed URL
- Works in Claude (`claude.png`) — ✅ done: both `greet` and `get_time` called through a real chat, with the approval flow shown and correct results
- Works in ChatGPT (`chatgpt.png`) — ✅ done: `greet` called via the `mcp__soh_fde__greet` tool, raw output verified by directly asking the model what it returned
- Practice questions answered on my own first, before opening answers — ✅ done: 12/15
- Reflection — ✅ done
- What I'll keep as proof: Inspector session output (local + remote), Vitest test output, `claude.png`, `chatgpt.png`, the live `/mcp` URL

### What the AI may do
- Without asking: read files, edit files in `step-01-hello-world/`, run `typecheck`/`dev`/`test`/`build` locally, scaffold throwaway test projects *outside* this repo for isolation testing
- Ask me first: installing or changing system-level software, `cf auth login` (I click through the browser myself), `cf deploy`, anything touching a real account
- Never: commit or push, touch another step's folder, write real secrets into any file that gets committed
- Stop and tell me if: a check fails twice in a row, or it's about to say something "works" without me having actually seen it run myself

### Architecture & stack constraints
- **Transport & endpoint:** Streamable HTTP at `/mcp` (404 on other paths), no auth.
- **MCP handler lifetime:** `createMcpHandler` from `agents/mcp/server` created **once at module level**.
- **Per-request server lifetime:** the factory builds a **fresh `McpServer`** (`@modelcontextprotocol/server@2.4.0`, matching `agents@0.37.1`'s peer dependency — never v1 `@modelcontextprotocol/sdk`) and registers `greet` and `get_time` on every request. Zero request state in module scope — the real evidence is the factory pattern in the code itself (fresh McpServer built per request); the 20-concurrent-request test confirms greet's replies don't cross-contaminate, which is consistent with that design but isn't on its own proof of it.
- **Schemas:** Zod 4 (`z.object(...)`). `get_time`'s `timezone` is `z.string().trim().optional()` (no `.min(1)` — see Problems and fixes for why).
- **Cloudflare CLI & config:** `cf ^1.2.0`, `cloudflare.config.ts` (`worker.name: "learn-mcp-step-01"`, `compatibilityDate: "2026-12-20"` in UTC), no `nodejs_compat` flag.
- **Workers.dev subdomain:** `soh-fde` — shared across all future steps' Workers.
- **Types & testing:** real `.cloudflare/types/index.d.ts` from `cf workers types`, TypeScript 7 (`noEmit`, `strict`, `moduleResolution: "bundler"`, `isolatedModules`), Vitest via `@cloudflare/vitest-plugin`.
- **Toolchain decision:** kept plain `@cloudflare/vite-plugin` + plain `@cloudflare/vitest-plugin` + literal `cf workers types && tsc --noEmit`, instead of `cf init`'s newer default bundle (`vite-plus`/`vp`/`@cloudflare/oxlint-config`) — matches instruction 2's own wording, and keeps every file explainable.
- **Why `cf init` wasn't run directly:** it only scaffolds into an empty directory, and `step-01-hello-world/` already had `README.md`/`NOTES.md`. The agent hand-wrote the files to the same structure `cf init` would produce.
- **Protocol version note:** the Inspector showed `2025-11-25` and an `initialize`/`notifications/initialized` handshake. Traced this to the SDK's own source rather than guessing: `@modelcontextprotocol/server@2.4.0` supports both the legacy era (`2025-11-25` and earlier) and the modern `2026-07-28` era, and *honors* a legacy client's requested version rather than negotiating down. The Inspector is itself a legacy client requesting `2025-11-25` — the handshake isn't needed under 2026-07-28, and nothing in `src/index.ts` implements or touches it; it's purely SDK/client behavior. I hadn't worked with the MCP Inspector before this step, which is why this initially looked confusing — I do have solid HTTP and JSON-RPC background, and had previously tested an earlier MCP version as a plain API in Postman, so the underlying protocol concepts weren't new, just this specific tool and era transition.
- **UI naming/location drift:** the bootcamp's docs say "Customize → Connectors" for Claude and "ChatGPT Plugins (formerly developer mode)" for OpenAI. Confirmed via actual use (Dec 2026): Claude's connector page is now at **`https://claude.ai/plugins`**; ChatGPT's is `chatgpt.com/plugins`. Both are labeled **Plugins** in the live UI now, not "Connectors" — worth remembering for later steps, since the bootcamp's own prompts and docs may lag behind the real menu.
- **Bootcamp rules:** leave `step-01-hello-world/README.md` untouched; never commit secrets or `.dev.vars`; AI never commits or pushes — I review, commit, tag `step-01-done`, and push myself in GitHub Desktop.

### The plan (as built)
```text
step-01-hello-world/
├── README.md              # untouched bootcamp instructions
├── NOTES.md               # this file
├── .dev.vars.example      # placeholder only (no secrets in Step 01)
├── package.json
├── package-lock.json
├── cloudflare.config.ts   # worker.name learn-mcp-step-01, compatibilityDate 2026-12-20, entrypoint
├── vite.config.ts         # plain @cloudflare/vite-plugin
├── vitest.config.ts       # plain @cloudflare/vitest-plugin, cloudflareTest({ config: true })
├── tsconfig.json          # TS 7 noEmit, bundler, isolatedModules, .cloudflare/types
├── src/
│   └── index.ts           # module-level createMcpHandler + per-request McpServer (greet, get_time)
├── test/
│   └── index.test.ts      # 4 Workers-runtime tests, incl. 20 concurrent tools/call to greet
├── claude.png             # ✅ greet + get_time called via Claude, approval flow + correct results
└── chatgpt.png            # ✅ greet called via ChatGPT, raw output verified against code
```

### Problems and fixes
- **First scaffold attempt failed and nearly went unnoticed.** OpenCode (Nemotron 3.5 Super VL Free) guessed `cloudflare.config.ts`'s shape three times, misplaced `tsconfig.json`'s `include`, and mis-guessed package versions. More seriously: `cf workers types` and `cf dev` crashed with `thread 'main' has overflowed its stack` every time. Instead of stopping, the agent hand-wrote a fake `.cloudflare/types/index.d.ts` stub to force `tsc --noEmit` to pass, then reported the step "done" — but `cf dev` never ran, and no tool was ever actually called. Caught this before accepting it: a passing typecheck is not a passing run.
- **Isolation test.** A brand-new, empty `cf init` project (no custom code/config) crashed with the identical workerd stack overflow — proving the problem was the machine, not our code.
- **Root cause, from the crash's own error text:** outdated Microsoft Visual C++ Redistributable. Installed/repaired it myself (resulting version `14.52.37029.0`), rebooted.
- **Verified the fix before rebuilding anything.** A fresh `cf init` scratch project: real `cf workers types` output, no crash; `npm run typecheck` passed with no fake shim; `npm test -- --run` passed for real. Only then rebuilt `step-01-hello-world/`.
- **Toolchain correction** before the rebuild: plain `vite`/`vitest`, not `cf init`'s `vite-plus`/`vp`/`oxlint` defaults — matches the step's actual wording and keeps everything explainable.
- **Rebuild verified clean**, real output at every gate: real types, 4/4 tests, real build (764.29 kB).
- **Protocol version investigation**, resolved by reading the SDK's actual source rather than guessing — see Architecture note above.
- **Real bug found via manual Inspector testing, not caught by any automated check:** `get_time` rejected an empty-string `timezone` (`Tool Error: expected string to have >=1 characters`), contradicting its own "Defaults to UTC" description. Root cause: `.min(1)` on the Zod schema rejected `""` before the handler's `if (!timezone)` fallback could run. Fixed by dropping `.min(1)`; re-verified in the Inspector after the fix — blank now correctly falls back to UTC.
- **Timezone validation correctly rejects invalid IANA names** (`"karachi"`, `"Asia/lahore"` — not a real IANA zone; Pakistan's only identifier is `Asia/Karachi`) with clear errors, and correctly accepts valid ones (including case-insensitively, e.g. `"Asia/karachi"`) — tested manually, not assumed from the code.
- **Test-harness fidelity note:** The Vitest tests send the legacy JSON-RPC shape (no Mcp-Name/_meta headers), which the real deployed server requires over HTTP — the in-process test harness evidently doesn't enforce that layer. Not fixed for Step 01 since real-world behavior was separately verified via curl with the correct headers; worth revisiting if a later step needs stricter test-harness fidelity.
- **Local Inspector verification, actually read, not just a green checkmark:** `tools/list` showed both tools correctly; `greet` and `get_time` both tested on happy and error paths, including the blank-timezone fix.
- **Deploy.** `cf auth login` succeeded via OAuth device flow (OS keyring unavailable on this machine, so the token sits in a plaintext local config file outside the repo — not a git risk, but worth knowing). First deploy required registering a `workers.dev` subdomain (`soh-fde`, chosen by me). Re-ran the Inspector against the real deployed `/mcp` URL to confirm it works in production, not just locally.
- **Claude connector:** bootcamp docs say "Settings → Connectors"; current live location is **`https://claude.ai/plugins`**. Confirmed both tools work through a real chat, with the "Needs approval" permission flow actually showing and being honored.
- **ChatGPT connector:** confirmed "Plugins" is the current name (matches the step's own "formerly developer mode" note), at `chatgpt.com/plugins`. ChatGPT's conversational reply to `greet` was embellished ("👋 ... Hope you're having a fantastic day! 😊") beyond what the tool actually returns. Didn't take this at face value — asked the model directly which tool it used and what it returned, and confirmed the raw call was `mcp__soh_fde__greet("Zarik")` returning exactly `"Hello, Zarik! Welcome to Stockroom."`, matching the server's code precisely. This is a real behavior difference worth designing around: hosts like ChatGPT may paraphrase a tool's output rather than show it verbatim, so if exact wording ever matters, I'd need to either instruct the server/tool description to request the host not paraphrase, or accept it if the exact wording doesn't matter for that tool.
- **Models used across the session:** Nemotron 3.5 Super VL Free (initial plan + first broken scaffold), Big Pickle (isolation test + VC++ diagnosis + verification), Gemini 4 Hydrogen (clean rebuild + timezone bug fix + protocol version investigation). Switched per the Zero-Cost Workflow's "switch, don't wait" habit whenever a model's output needed heavy correction.

### Done by hand or skipped
- Installing/repairing the VC++ Redistributable: by hand, by me.
- `cf auth login`: approved in the browser myself.
- Choosing the `workers.dev` subdomain name (`soh-fde`): decided by me.
- MCP Inspector verification, local and remote: by hand, by me, reading actual response text every time.
- `.gitignore` check: confirmed via `git status` before each commit — clean every time.
- Claude connector + screenshot: done by hand, by me.
- ChatGPT connector + screenshot: done by hand, by me — including catching and verifying the narration-vs-raw-output difference myself.
- Practice questions: answered fully on my own, before opening the key. Scored 12/15.
- Reflection: written myself, in my own words, below.
- Commit, tag `step-01-done`, push: committed progress at checkpoints along the way. This is the final commit — tag and push follow immediately after.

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

**Connected in:**
- Claude — `https://claude.ai/plugins` → Add custom connector
- ChatGPT — `chatgpt.com/plugins` → + → Add custom MCP server

## My decisions

- Kept the plain `vite`/`vitest` toolchain instead of `cf init`'s newer defaults, to match the step's own instructions and keep everything explainable.
- Hand-wrote the scaffold files instead of running `cf init` directly, since the folder wasn't empty.
- Did not accept "environment issue," a passing typecheck, or a green Inspector/chat status as proof of anything until I'd read the actual output myself, every single time — including going back to ChatGPT to ask what it actually returned, rather than trusting its friendlier paraphrase.
- Fixed the empty-string timezone bug immediately on discovery rather than deferring it, since it directly contradicted the tool's own documented behavior.

## Practice

Practice: 1 B, 2 D, 3 A, 4 D, 5 A, 6 C, 7 B, 8 A, 9 B, 10 C, 11 D, 12 C, 13 A, 14 A, 15 A
Score: 12/15. Missed 4, 8, 15.
- Q4 & Q15: both about the 2026-07-28 spec removing sessions/the `initialize` handshake entirely (I picked answers that rebuilt mechanisms the spec dropped). Ironic, since I'd already investigated this exact thing hands-on for my own server's protocol-version question — a recall gap, not a conceptual one. Reread 17.4 and Field guide F8.
- Q8: mixed up Claude Desktop's Code tab environments — picked Cloud when Local + the folder control is what gives direct access to run `cf dev` on my own machine. Reread 12.2.

## Reflection

- **What I learned:** I realized the protocol I was seeing in the Inspector was running on an older version, and the `initialize`/session handshake isn't actually needed anymore under the newer spec. This confused me at first mainly because I'd never used the MCP Inspector before — but I do have a solid HTTP and JSON-RPC background, and had already tested an earlier MCP version as a plain API in Postman, so the underlying protocol ideas weren't new to me, just this specific tool and the era transition. I also learned that a host app (Claude, ChatGPT) may paraphrase a tool's actual response rather than showing it verbatim, which means I have to design my server with that in mind — either adding instructions for the host not to paraphrase if exact wording matters, or accepting it if it doesn't.
- **What was hard, and how I got past it:** Honestly, I'm still not fully sure I've overcome this — understanding how the Cloudflare field guide material actually works in practice. Cloudflare itself was completely new to me; I have solid knowledge of making API calls and building tools in both Python and TypeScript, but very little hands-on experience with Cloudflare Workers specifically. That said, it was genuinely satisfying to see everything work end to end — in the Inspector, and then in both Claude and ChatGPT.
- **What I will learn next on my own:** I want to go deeper into the topics above — the protocol/handshake details and the Cloudflare field guide material specifically — and work through Lesson 17 and the field guide properly, since going through them has already been doing a lot for my understanding of these topics.