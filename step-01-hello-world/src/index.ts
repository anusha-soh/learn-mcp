import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

/**
 * Build a fresh MCP server per request so no request or client state
 * can ever be shared across concurrent requests in the same Worker isolate.
 */
function createServer(): McpServer {
	const server = new McpServer({
		name: "stockroom-sales-assistant",
		version: "1.0.0",
	});

	server.registerTool(
		"greet",
		{
			description: "Return a friendly Stockroom greeting for a person by name.",
			inputSchema: z.object({
				name: z.string().trim().min(1).describe("The person's name to greet."),
			}),
			annotations: {
				readOnlyHint: true,
			},
		},
		async ({ name }) => ({
			content: [
				{
					type: "text",
					text: `Hello, ${name}! Welcome to Stockroom.`,
				},
			],
		}),
	);

	server.registerTool(
		"get_time",
		{
			description:
				"Return the current date and time in UTC or in a specified IANA time zone.",
			inputSchema: z.object({
				timezone: z
					.string()
					.trim()
					.min(1)
					.optional()
					.describe("Optional IANA time zone (for example, Asia/Karachi). Defaults to UTC."),
			}),
			annotations: {
				readOnlyHint: true,
			},
		},
		async ({ timezone }) => {
			const now = new Date();
			if (!timezone) {
				return {
					content: [
						{
							type: "text",
							text: `Current time: ${now.toUTCString()} (UTC)`,
						},
					],
				};
			}

			try {
				const formatted = new Intl.DateTimeFormat("en-US", {
					timeZone: timezone,
					dateStyle: "full",
					timeStyle: "long",
				}).format(now);
				return {
					content: [
						{
							type: "text",
							text: `Current time: ${formatted} (${timezone})`,
						},
					],
				};
			} catch {
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `Unknown IANA timezone "${timezone}". Pass a valid IANA name like "Asia/Karachi" or "America/New_York", or omit timezone for UTC.`,
						},
					],
				};
			}
		},
	);

	return server;
}

// Create the stateless handler once at module level; it invokes createServer() on each request.
const handler = createMcpHandler(createServer);

export default {
	fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> | Response {
		const url = new URL(request.url);
		if (url.pathname === "/mcp") {
			return handler(request, env, ctx);
		}
		return new Response("Not found", { status: 404 });
	},
} satisfies ExportedHandler<Env>;
