import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";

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

async function callTool(name: string, args: Record<string, unknown>): Promise<JsonRpcResponse> {
	return postMcp({
		jsonrpc: "2.0",
		id: 1,
		method: "tools/call",
		params: { name, arguments: args },
	});
}

function textOf(res: JsonRpcResponse): string {
	return res.result?.content?.[0]?.text ?? "";
}

function toolFailed(res: JsonRpcResponse): boolean {
	return res.error !== undefined || res.result?.isError === true;
}

async function createNote(title: string, content: string): Promise<string> {
	const res = await callTool("create_note", { title, content });
	expect(res.error).toBeUndefined();
	expect(res.result?.isError).not.toBe(true);
	const id = textOf(res).match(/with ID ([0-9a-f-]{36})/)?.[1];
	if (!id) {
		throw new Error(`No note ID in response: ${textOf(res)}`);
	}
	return id;
}

beforeEach(async () => {
	const listed = await env.NOTES.list();
	await Promise.all(listed.keys.map((key) => env.NOTES.delete(key.name)));
});

describe("step-02-tool-design notes MCP server", () => {
	it("returns 404 outside /mcp", async () => {
		const response = await exports.default.fetch("https://example.com/");
		expect(response.status).toBe(404);
		expect(await response.text()).toBe("Not found");
	});

	it("lists the four notes tools and no demo tools", async () => {
		const res = await postMcp({
			jsonrpc: "2.0",
			id: 1,
			method: "tools/list",
			params: {},
		});
		const names = res.result?.tools?.map((tool) => tool.name).sort() ?? [];
		expect(names).toEqual(["create_note", "delete_note", "get_note", "list_notes"]);
	});

	it("creates, reads, lists and deletes a note stored in KV", async () => {
		const createdId = await createNote("Karachi Foods call", "Ali wants a price list on Friday.");

		// The note is really in KV, not in Worker memory.
		const stored = await env.NOTES.get(`note:${createdId}`);
		expect(stored).toContain("Ali wants a price list on Friday.");

		const got = await callTool("get_note", { id: createdId });
		expect(got.error).toBeUndefined();
		expect(got.result?.isError).not.toBe(true);
		expect(textOf(got)).toContain("Karachi Foods call");
		expect(textOf(got)).toContain("Ali wants a price list on Friday.");

		const listedRes = await callTool("list_notes", {});
		expect(listedRes.error).toBeUndefined();
		expect(textOf(listedRes)).toContain(createdId);
		expect(textOf(listedRes)).toContain("Karachi Foods call");
		expect(textOf(listedRes)).not.toContain("Ali wants a price list on Friday.");

		const deleted = await callTool("delete_note", { id: createdId });
		expect(deleted.error).toBeUndefined();
		expect(deleted.result?.isError).not.toBe(true);
		expect(textOf(deleted)).toContain("Deleted note");

		const afterDelete = await callTool("get_note", { id: createdId });
		expect(afterDelete.result?.isError).toBe(true);
		expect(textOf(afterDelete)).toContain("No note found");

		const emptyList = await callTool("list_notes", {});
		expect(textOf(emptyList)).toContain("No notes yet");
	});

	it("returns a clear error for a missing note on get_note and delete_note", async () => {
		const missingId = "00000000-0000-4000-8000-000000000000";

		const got = await callTool("get_note", { id: missingId });
		expect(got.result?.isError).toBe(true);
		expect(textOf(got)).toContain("No note found");
		expect(textOf(got)).toContain("list_notes");

		const deleted = await callTool("delete_note", { id: missingId });
		expect(deleted.result?.isError).toBe(true);
		expect(textOf(deleted)).toContain("nothing was deleted");
	});

	it("refuses invalid inputs before the handler runs", async () => {
		const blankTitle = await callTool("create_note", { title: "   ", content: "Some text" });
		expect(toolFailed(blankTitle)).toBe(true);

		const overlongTitle = await callTool("create_note", {
			title: "x".repeat(121),
			content: "Some text",
		});
		expect(toolFailed(overlongTitle)).toBe(true);

		const missingContent = await callTool("create_note", { title: "Only a title" });
		expect(toolFailed(missingContent)).toBe(true);

		const badId = await callTool("get_note", { id: "not-a-uuid" });
		expect(toolFailed(badId)).toBe(true);

		const badLimit = await callTool("list_notes", { limit: 51 });
		expect(toolFailed(badLimit)).toBe(true);

		const badSort = await callTool("list_notes", { sort: "recent" });
		expect(toolFailed(badSort)).toBe(true);

		const badCursor = await callTool("list_notes", { cursor: "page-two" });
		expect(toolFailed(badCursor)).toBe(true);
	});

	it("paginates with a cursor, newest first by default and oldest first on request", async () => {
		const first = await createNote("First note", "One");
		await new Promise((resolve) => setTimeout(resolve, 5));
		const second = await createNote("Second note", "Two");
		await new Promise((resolve) => setTimeout(resolve, 5));
		const third = await createNote("Third note", "Three");

		const pageOne = await callTool("list_notes", { limit: 2 });
		expect(textOf(pageOne)).toContain("Notes 1-2 of 3 (newest first)");
		expect(textOf(pageOne)).toContain(third);
		expect(textOf(pageOne)).toContain(second);
		expect(textOf(pageOne)).not.toContain(first);
		const cursor = textOf(pageOne).match(/cursor "(\d+)"/)?.[1];
		expect(cursor).toBe("2");

		const pageTwo = await callTool("list_notes", { limit: 2, cursor });
		expect(textOf(pageTwo)).toContain("Notes 3-3 of 3 (newest first)");
		expect(textOf(pageTwo)).toContain(first);
		expect(textOf(pageTwo)).not.toContain("More notes are available");

		const oldest = await callTool("list_notes", { sort: "oldest" });
		const oldestText = textOf(oldest);
		expect(oldestText).toContain("oldest first");
		expect(oldestText.indexOf(first)).toBeLessThan(oldestText.indexOf(third));

		const pastEnd = await callTool("list_notes", { cursor: "99" });
		expect(pastEnd.result?.isError).toBe(true);
		expect(textOf(pastEnd)).toContain("past the end");
	});

	it("keeps 20 concurrent create_note calls isolated in KV", async () => {
		const titles = Array.from({ length: 20 }, (_, i) => `Note ${String(i + 1).padStart(2, "0")}`);

		const responses = await Promise.all(
			titles.map((title) =>
				callTool("create_note", { title, content: `Content for ${title}` }),
			),
		);

		const ids = responses.map((res) => {
			expect(res.error).toBeUndefined();
			expect(res.result?.isError).not.toBe(true);
			const id = textOf(res).match(/with ID ([0-9a-f-]{36})/)?.[1];
			if (!id) {
				throw new Error(`No note ID in response: ${textOf(res)}`);
			}
			return id;
		});
		expect(new Set(ids).size).toBe(20);

		const listed = await callTool("list_notes", { limit: 50 });
		expect(textOf(listed)).toContain("Notes 1-20 of 20");
		for (const title of titles) {
			expect(textOf(listed)).toContain(title);
		}
	});
});
