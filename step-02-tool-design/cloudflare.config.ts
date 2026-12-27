import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "learn-mcp-step-02",
		compatibilityDate: "2026-12-26",
		entrypoint,
		env: {
			// Workers KV namespace learn-mcp-step-02-notes, created with
			// `npx cf kv namespaces create --title learn-mcp-step-02-notes`.
			NOTES: bindings.kv({ id: "dfe9e612775947198e2485dd9dbe0e74" }),
		},
	},
});
