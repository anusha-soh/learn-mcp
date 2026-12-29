import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "learn-mcp-step-03",
		compatibilityDate: "2026-12-29",
		entrypoint,
		env: {
			// Workers KV namespace learn-mcp-step-03-notes, created with
			// `npx cf kv namespaces create --title learn-mcp-step-03-notes`.
			NOTES: bindings.kv({ id: "c5e674ee2cfa41f19c4183223a46e1a0" }),
		},
	},
});
