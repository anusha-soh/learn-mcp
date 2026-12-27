// Deliberately badly designed version of `get_note`, for comparison only.
// This file is NOT imported by `src/index.ts`, so it is never registered on
// `/mcp` and Claude or ChatGPT will never see it. It exists so the comparison
// in `bad-vs-good-comparison.md` can point at real code next to the good tool.

import { env } from "cloudflare:workers";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export function registerBadNotesTool(server: McpServer): void {
	server.registerTool(
		"notes",
		{
			// No description, no title, no annotations and no output schema.
			inputSchema: z.object({
				// Everything is optional, unexplained and unchecked.
				id: z.string().optional(),
				data: z.unknown().optional(),
			}),
		},
		async ({ id, data }) => {
			// Guesses what the caller meant and turns any value into a key.
			const rawId = typeof id === "string" ? id : typeof data === "string" ? data : "";
			const raw = await env.NOTES.get(`note:${rawId}`);

			// A failed lookup looks like an ordinary answer, with no next step.
			if (raw === null) {
				return { content: [{ type: "text" as const, text: "error" }] };
			}

			// Returns the stored JSON as plain text, with no structured content.
			return { content: [{ type: "text" as const, text: raw }] };
		},
	);
}
