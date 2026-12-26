import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

interface JsonRpcResponse {
	jsonrpc: string;
	id: number | string | null;
	result?: {
		tools?: Array<{ name: string }>;
		content?: Array<{ type: string; text?: string }>;
		isError?: boolean;
	};
	error?: { code: number; message: string };
}

async function postMcp(body: unknown): Promise<JsonRpcResponse> {
	const response = await exports.default.fetch("https://example.com/mcp", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
		},
		body: JSON.stringify(body),
	});

	expect(response.status).toBe(200);
	const contentType = response.headers.get("content-type") ?? "";
	const raw = await response.text();

	if (contentType.includes("text/event-stream")) {
		const dataLine = raw
			.split(/\r?\n/)
			.find((line) => line.startsWith("data: ") && line.length > 6);
		if (!dataLine) {
			throw new Error(`No SSE data line in response: ${raw}`);
		}
		return JSON.parse(dataLine.slice(6)) as JsonRpcResponse;
	}

	return JSON.parse(raw) as JsonRpcResponse;
}

describe("step-02-tool-design MCP server", () => {
	it("returns 404 outside /mcp", async () => {
		const response = await exports.default.fetch("https://example.com/");
		expect(response.status).toBe(404);
		expect(await response.text()).toBe("Not found");
	});

	it("lists greet and get_time tools", async () => {
		const res = await postMcp({
			jsonrpc: "2.0",
			id: 1,
			method: "tools/list",
			params: {},
		});
		const names = res.result?.tools?.map((t) => t.name) ?? [];
		expect(names).toContain("greet");
		expect(names).toContain("get_time");
	});

	it("keeps 20 concurrent greet calls isolated", async () => {
		const names = Array.from({ length: 20 }, (_, i) => `Learner-${String(i + 1).padStart(2, "0")}`);

		const responses = await Promise.all(
			names.map((name, index) =>
				postMcp({
					jsonrpc: "2.0",
					id: index + 10,
					method: "tools/call",
					params: {
						name: "greet",
						arguments: { name },
					},
				}),
			),
		);

		responses.forEach((res, index) => {
			expect(res.error).toBeUndefined();
			expect(res.id).toBe(index + 10);
			const text = res.result?.content?.[0]?.text ?? "";
			expect(text).toBe(`Hello, ${names[index]}! Welcome to Stockroom.`);
		});
	});

	it("formats UTC, valid IANA timezones, and rejects invalid ones cleanly", async () => {
		const utcRes = await postMcp({
			jsonrpc: "2.0",
			id: 100,
			method: "tools/call",
			params: { name: "get_time", arguments: {} },
		});
		expect(utcRes.result).toBeDefined();
		expect(utcRes.result?.isError).not.toBe(true);
		expect(utcRes.result?.content?.[0]?.text).toContain("(UTC)");

		const khiRes = await postMcp({
			jsonrpc: "2.0",
			id: 101,
			method: "tools/call",
			params: { name: "get_time", arguments: { timezone: "Asia/Karachi" } },
		});
		expect(khiRes.result).toBeDefined();
		expect(khiRes.result?.isError).not.toBe(true);
		expect(khiRes.result?.content?.[0]?.text).toContain("(Asia/Karachi)");

		const badRes = await postMcp({
			jsonrpc: "2.0",
			id: 102,
			method: "tools/call",
			params: { name: "get_time", arguments: { timezone: "Invalid/Zone" } },
		});
		expect(badRes.result).toBeDefined();
		expect(badRes.result?.isError).toBe(true);
		expect(badRes.result?.content?.[0]?.text).toContain("Unknown IANA timezone");
	});

	it("falls back to UTC when timezone is blank", async () => {
		const blankRes = await postMcp({
			jsonrpc: "2.0",
			id: 103,
			method: "tools/call",
			params: { name: "get_time", arguments: { timezone: "" } },
		});
		expect(blankRes.result).toBeDefined();
		expect(blankRes.result?.isError).not.toBe(true);
		expect(blankRes.result?.content?.[0]?.text).toContain("(UTC)");
	});
});
