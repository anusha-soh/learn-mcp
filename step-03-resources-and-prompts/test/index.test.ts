import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";

interface ToolInfo {
	name: string;
	title?: string;
	description?: string;
	annotations?: {
		title?: string;
		readOnlyHint?: boolean;
		destructiveHint?: boolean;
		idempotentHint?: boolean;
		openWorldHint?: boolean;
	};
	outputSchema?: {
		type?: string;
		properties?: Record<string, unknown>;
	};
}

interface NoteData {
	id: string;
	title: string;
	content: string;
	createdAt: string;
}

interface NoteSummaryData {
	id: string;
	title: string;
	createdAt: string;
}

interface ResourceInfo {
	uri: string;
	name: string;
	title?: string;
	description?: string;
	mimeType?: string;
}

interface ResourceTemplateInfo {
	name: string;
	uriTemplate: string;
	title?: string;
	description?: string;
	mimeType?: string;
}

interface ResourceContent {
	uri: string;
	mimeType?: string;
	text?: string;
}

interface PromptArgumentInfo {
	name: string;
	description?: string;
	required?: boolean;
}

interface PromptInfo {
	name: string;
	title?: string;
	description?: string;
	arguments?: PromptArgumentInfo[];
}

interface PromptMessageInfo {
	role: string;
	content: { type: string; text?: string };
}

interface JsonRpcResponse {
	jsonrpc: string;
	id: number | string | null;
	result?: {
		tools?: ToolInfo[];
		resources?: ResourceInfo[];
		resourceTemplates?: ResourceTemplateInfo[];
		prompts?: PromptInfo[];
		messages?: PromptMessageInfo[];
		contents?: ResourceContent[];
		ttlMs?: number;
		cacheScope?: string;
		content?: Array<{ type: string; text?: string }>;
		structuredContent?: {
			note?: NoteData;
			notes?: NoteSummaryData[];
			total?: number;
			nextCursor?: string | null;
			deletedNote?: NoteSummaryData;
		};
		isError?: boolean;
	};
	error?: { code: number; message: string; data?: { uri?: string } };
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

const MODERN_META = {
	"io.modelcontextprotocol/protocolVersion": "2026-07-28",
	"io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1.0.0" },
	"io.modelcontextprotocol/clientCapabilities": {},
};

async function callResource(uri: string): Promise<JsonRpcResponse> {
	return postMcp({
		jsonrpc: "2.0",
		id: 1,
		method: "resources/read",
		params: { uri },
	});
}

async function getPrompt(name: string, args?: Record<string, string>): Promise<JsonRpcResponse> {
	return postMcp({
		jsonrpc: "2.0",
		id: 1,
		method: "prompts/get",
		params: args === undefined ? { name } : { name, arguments: args },
	});
}

// A 2026-07-28 request carries its protocol version and client info in params._meta
// and mirrors the method (and name) in HTTP headers.
async function postModern(
	method: string,
	params: Record<string, unknown>,
	nameHeader?: string,
): Promise<{ response: Response; body: JsonRpcResponse }> {
	const headers: Record<string, string> = {
		"content-type": "application/json",
		accept: "application/json, text/event-stream",
		"MCP-Protocol-Version": "2026-07-28",
		"Mcp-Method": method,
	};
	if (nameHeader !== undefined) {
		headers["Mcp-Name"] = nameHeader;
	}
	const response = await exports.default.fetch("https://example.com/mcp", {
		method: "POST",
		headers,
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: 1,
			method,
			params: { ...params, _meta: MODERN_META },
		}),
	});
	return { response, body: (await response.json()) as JsonRpcResponse };
}

function textOf(res: JsonRpcResponse): string {
	return res.result?.content?.[0]?.text ?? "";
}

// Invalid inputs and missing notes come back as MCP tool errors (isError: true)
// the model can read and act on, not JSON-RPC failures or thrown exceptions.
function expectToolError(res: JsonRpcResponse): string {
	expect(res.error).toBeUndefined();
	expect(res.result?.isError).toBe(true);
	expect(res.result?.structuredContent).toBeUndefined();
	const text = textOf(res);
	expect(text.length).toBeGreaterThan(0);
	return text;
}

async function createNote(title: string, content: string): Promise<NoteData> {
	const res = await callTool("create_note", { title, content });
	expect(res.error).toBeUndefined();
	expect(res.result?.isError).not.toBe(true);
	const note = res.result?.structuredContent?.note;
	if (!note) {
		throw new Error(`No structured note in response: ${textOf(res)}`);
	}
	expect(note.title).toBe(title);
	expect(note.content).toBe(content);
	expect(note.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
	expect(Date.parse(note.createdAt)).not.toBeNaN();
	return note;
}

beforeEach(async () => {
	const listed = await env.NOTES.list();
	await Promise.all(listed.keys.map((key) => env.NOTES.delete(key.name)));
});

describe("step-03-resources-and-prompts notes MCP server", () => {
	it("returns 404 outside /mcp", async () => {
		const response = await exports.default.fetch("https://example.com/");
		expect(response.status).toBe(404);
		expect(await response.text()).toBe("Not found");
	});

	it("lists the four notes tools with structured output schemas and annotations", async () => {
		const res = await postMcp({
			jsonrpc: "2.0",
			id: 1,
			method: "tools/list",
			params: {},
		});
		const tools = res.result?.tools ?? [];
		expect(tools.map((tool) => tool.name).sort()).toEqual([
			"create_note",
			"delete_note",
			"get_note",
			"list_notes",
		]);

		const byName = new Map(tools.map((tool) => [tool.name, tool]));
		for (const tool of tools) {
			expect(tool.title).toBeTruthy();
			expect(tool.annotations?.title).toBe(tool.title);
			expect(typeof tool.annotations?.readOnlyHint).toBe("boolean");
			expect(typeof tool.annotations?.destructiveHint).toBe("boolean");
			expect(tool.outputSchema?.type).toBe("object");
		}

		expect(byName.get("list_notes")?.annotations).toMatchObject({
			readOnlyHint: true,
			destructiveHint: false,
		});
		expect(byName.get("get_note")?.annotations).toMatchObject({
			readOnlyHint: true,
			destructiveHint: false,
		});
		expect(byName.get("create_note")?.annotations).toMatchObject({
			readOnlyHint: false,
			destructiveHint: false,
		});
		expect(byName.get("delete_note")?.annotations).toMatchObject({
			readOnlyHint: false,
			destructiveHint: true,
		});

		expect(Object.keys(byName.get("list_notes")?.outputSchema?.properties ?? {}).sort()).toEqual([
			"nextCursor",
			"notes",
			"total",
		]);
		expect(Object.keys(byName.get("get_note")?.outputSchema?.properties ?? {})).toEqual(["note"]);
		expect(Object.keys(byName.get("create_note")?.outputSchema?.properties ?? {})).toEqual(["note"]);
		expect(Object.keys(byName.get("delete_note")?.outputSchema?.properties ?? {})).toEqual([
			"deletedNote",
		]);
	});

	it("creates, reads, lists and deletes a note stored in KV with structured content and text", async () => {
		const created = await callTool("create_note", {
			title: "Karachi Foods call",
			content: "Ali wants a price list on Friday.",
		});
		expect(created.error).toBeUndefined();
		expect(textOf(created)).toContain("Created note");
		const note = created.result?.structuredContent?.note;
		expect(note).toMatchObject({
			title: "Karachi Foods call",
			content: "Ali wants a price list on Friday.",
		});
		if (!note) {
			throw new Error("create_note returned no structuredContent.note");
		}
		expect(textOf(created)).toContain(note.id);

		// The note is really in KV, not in Worker memory.
		const stored = await env.NOTES.get(`note:${note.id}`);
		expect(stored).toContain("Ali wants a price list on Friday.");

		const got = await callTool("get_note", { id: note.id });
		expect(got.error).toBeUndefined();
		expect(got.result?.isError).not.toBe(true);
		expect(got.result?.structuredContent?.note).toEqual(note);
		expect(textOf(got)).toContain("Karachi Foods call");
		expect(textOf(got)).toContain("Ali wants a price list on Friday.");

		const listedRes = await callTool("list_notes", {});
		expect(listedRes.error).toBeUndefined();
		expect(listedRes.result?.structuredContent).toEqual({
			notes: [{ id: note.id, title: note.title, createdAt: note.createdAt }],
			total: 1,
			nextCursor: null,
		});
		expect(textOf(listedRes)).toContain(note.id);
		expect(textOf(listedRes)).toContain("Karachi Foods call");
		expect(textOf(listedRes)).not.toContain("Ali wants a price list on Friday.");

		const deleted = await callTool("delete_note", { id: note.id });
		expect(deleted.error).toBeUndefined();
		expect(deleted.result?.isError).not.toBe(true);
		expect(deleted.result?.structuredContent).toEqual({
			deletedNote: { id: note.id, title: note.title, createdAt: note.createdAt },
		});
		expect(textOf(deleted)).toContain("Deleted note");

		const afterDelete = await callTool("get_note", { id: note.id });
		expect(afterDelete.result?.isError).toBe(true);
		expect(afterDelete.result?.structuredContent).toBeUndefined();
		expect(textOf(afterDelete)).toContain("No note found");

		const emptyList = await callTool("list_notes", {});
		expect(emptyList.result?.structuredContent).toEqual({
			notes: [],
			total: 0,
			nextCursor: null,
		});
		expect(textOf(emptyList)).toContain("No notes yet");
	});

	it("returns a clear error for a missing note on get_note and delete_note", async () => {
		const missingId = "00000000-0000-4000-8000-000000000000";

		const got = await callTool("get_note", { id: missingId });
		const gotText = expectToolError(got);
		expect(gotText).toContain("No note found");
		expect(gotText).toContain("list_notes");

		const deleted = await callTool("delete_note", { id: missingId });
		const deletedText = expectToolError(deleted);
		expect(deletedText).toContain("No note found");
		expect(deletedText).toContain("nothing was deleted");
		expect(deletedText).toContain("list_notes");
	});

	it("returns clear, recoverable tool errors for invalid inputs and writes nothing", async () => {
		const blankTitle = await callTool("create_note", { title: "   ", content: "Some text" });
		const blankTitleText = expectToolError(blankTitle);
		expect(blankTitleText).toContain("title");
		expect(blankTitleText).toContain("not blank after trimming spaces");

		const overlongTitle = await callTool("create_note", {
			title: "x".repeat(121),
			content: "Some text",
		});
		expect(expectToolError(overlongTitle)).toContain("120 characters or fewer");

		const blankContent = await callTool("create_note", { title: "Blank content", content: "   " });
		expect(expectToolError(blankContent)).toContain("10,000 characters");

		const overlongContent = await callTool("create_note", {
			title: "Too long",
			content: "x".repeat(10_001),
		});
		expect(expectToolError(overlongContent)).toContain("10,000 characters or fewer");

		const missingContent = await callTool("create_note", { title: "Only a title" });
		const missingContentText = expectToolError(missingContent);
		expect(missingContentText).toContain("content");
		expect(missingContentText).toContain("required");

		const badId = await callTool("get_note", { id: "not-a-uuid" });
		const badIdText = expectToolError(badId);
		expect(badIdText).toContain("id");
		expect(badIdText).toContain("list_notes");

		const badDeleteId = await callTool("delete_note", { id: "not-a-uuid" });
		expect(expectToolError(badDeleteId)).toContain("list_notes");

		const badLimit = await callTool("list_notes", { limit: 51 });
		expect(expectToolError(badLimit)).toContain("between 1 and 50");

		const zeroLimit = await callTool("list_notes", { limit: 0 });
		expect(expectToolError(zeroLimit)).toContain("between 1 and 50");

		const badSort = await callTool("list_notes", { sort: "recent" });
		expect(expectToolError(badSort)).toContain('must be "newest" or "oldest"');

		const badCursor = await callTool("list_notes", { cursor: "page-two" });
		expect(expectToolError(badCursor)).toContain(
			"cursor value returned by a previous list_notes call",
		);

		// None of the invalid calls reached a handler, so nothing was saved.
		const stored = await env.NOTES.list();
		expect(stored.keys).toHaveLength(0);
	});

	it("paginates with a cursor, newest first by default and oldest first on request", async () => {
		const first = await createNote("First note", "One");
		await new Promise((resolve) => setTimeout(resolve, 5));
		const second = await createNote("Second note", "Two");
		await new Promise((resolve) => setTimeout(resolve, 5));
		const third = await createNote("Third note", "Three");

		const pageOne = await callTool("list_notes", { limit: 2 });
		expect(textOf(pageOne)).toContain("Notes 1-2 of 3 (newest first)");
		expect(textOf(pageOne)).toContain(third.id);
		expect(textOf(pageOne)).toContain(second.id);
		expect(textOf(pageOne)).not.toContain(first.id);
		expect(pageOne.result?.structuredContent).toEqual({
			notes: [
				{ id: third.id, title: third.title, createdAt: third.createdAt },
				{ id: second.id, title: second.title, createdAt: second.createdAt },
			],
			total: 3,
			nextCursor: "newest:2",
		});
		const cursor = textOf(pageOne).match(/cursor "([^"]+)"/)?.[1];
		expect(cursor).toBe("newest:2");

		const pageTwo = await callTool("list_notes", { limit: 2, cursor });
		expect(textOf(pageTwo)).toContain("Notes 3-3 of 3 (newest first)");
		expect(textOf(pageTwo)).toContain(first.id);
		expect(textOf(pageTwo)).not.toContain("More notes are available");
		expect(pageTwo.result?.structuredContent).toEqual({
			notes: [{ id: first.id, title: first.title, createdAt: first.createdAt }],
			total: 3,
			nextCursor: null,
		});

		// The cursor carries its sort order, so oldest-first paging stays
		// oldest-first even when the next call omits `sort`.
		const oldestPageOne = await callTool("list_notes", { limit: 2, sort: "oldest" });
		const oldestText = textOf(oldestPageOne);
		expect(oldestText).toContain("Notes 1-2 of 3 (oldest first)");
		expect(oldestPageOne.result?.structuredContent?.notes?.map((note) => note.id)).toEqual([
			first.id,
			second.id,
		]);
		expect(oldestPageOne.result?.structuredContent?.nextCursor).toBe("oldest:2");
		const oldestCursor = oldestPageOne.result?.structuredContent?.nextCursor;
		expect(oldestCursor).toBe("oldest:2");

		// Switching sort while reusing a cursor is refused with a clear fix.
		const mismatchedSort = await callTool("list_notes", {
			limit: 2,
			cursor: oldestCursor,
			sort: "newest",
		});
		const mismatchText = expectToolError(mismatchedSort);
		expect(mismatchText).toContain('for "oldest" order, not "newest"');
		expect(mismatchText).toContain("Omit sort");
		expect(mismatchText).toContain("omit the cursor");

		const oldestPageTwo = await callTool("list_notes", { limit: 2, cursor: oldestCursor });
		expect(textOf(oldestPageTwo)).toContain("Notes 3-3 of 3 (oldest first)");
		expect(textOf(oldestPageTwo)).toContain(third.id);
		expect(oldestPageTwo.result?.structuredContent).toEqual({
			notes: [{ id: third.id, title: third.title, createdAt: third.createdAt }],
			total: 3,
			nextCursor: null,
		});

		const matchingSort = await callTool("list_notes", {
			limit: 2,
			cursor: "newest:2",
			sort: "newest",
		});
		expect(matchingSort.result?.structuredContent?.notes).toEqual([
			{ id: first.id, title: first.title, createdAt: first.createdAt },
		]);

		const pastEnd = await callTool("list_notes", { cursor: "newest:99" });
		const pastEndText = expectToolError(pastEnd);
		expect(pastEndText).toContain("past the end");
		expect(pastEndText).toContain("without a cursor");
	});

	it("rejects a cursor whose offset equals the note count instead of showing an empty page", async () => {
		await createNote("First note", "One");
		await createNote("Second note", "Two");
		await createNote("Third note", "Three");

		const atEnd = await callTool("list_notes", { cursor: "newest:3" });
		const atEndText = expectToolError(atEnd);
		expect(atEndText).toContain("past the end");
		expect(atEndText).toContain("without a cursor");
		expect(atEndText).not.toContain("Notes 4-3");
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
			const note = res.result?.structuredContent?.note;
			if (!note) {
				throw new Error(`No note in response: ${textOf(res)}`);
			}
			return note.id;
		});
		expect(new Set(ids).size).toBe(20);

		const listed = await callTool("list_notes", { limit: 50 });
		expect(textOf(listed)).toContain("Notes 1-20 of 20");
		expect(listed.result?.structuredContent?.total).toBe(20);
		expect(listed.result?.structuredContent?.nextCursor).toBeNull();
		const notes = listed.result?.structuredContent?.notes ?? [];
		expect(notes).toHaveLength(20);
		for (const title of titles) {
			expect(notes.map((note) => note.title)).toContain(title);
		}
	});
});

describe("step-03-resources-and-prompts resources and notifications", () => {
	it("advertises the note://{id} template, lists each note as a resource and reads its text", async () => {
		const templatesRes = await postMcp({
			jsonrpc: "2.0",
			id: 1,
			method: "resources/templates/list",
			params: {},
		});
		expect(templatesRes.error).toBeUndefined();
		expect(templatesRes.result?.resourceTemplates).toEqual([
			{
				name: "note",
				uriTemplate: "note://{id}",
				title: "Stockroom note",
				description:
					"A saved Stockroom note, read-only. Read it at note://<id> or attach it to a chat.",
				mimeType: "text/plain",
			},
		]);

		const empty = await postMcp({
			jsonrpc: "2.0",
			id: 2,
			method: "resources/list",
			params: {},
		});
		expect(empty.result?.resources).toEqual([]);

		const first = await createNote("First note", "One");
		await new Promise((resolve) => setTimeout(resolve, 5));
		const second = await createNote("Second note", "Two");

		const listed = await postMcp({
			jsonrpc: "2.0",
			id: 3,
			method: "resources/list",
			params: {},
		});
		expect(listed.error).toBeUndefined();
		expect(listed.result?.resources).toEqual([
			{
				uri: `note://${second.id}`,
				name: "Second note",
				title: "Second note",
				description: `Saved note created ${second.createdAt}`,
				mimeType: "text/plain",
			},
			{
				uri: `note://${first.id}`,
				name: "First note",
				title: "First note",
				description: `Saved note created ${first.createdAt}`,
				mimeType: "text/plain",
			},
		]);

		const uri = `note://${first.id}`;
		const read = await callResource(uri);
		expect(read.error).toBeUndefined();
		expect(read.result?.contents).toEqual([
			{ uri, mimeType: "text/plain", text: "One" },
		]);
	});

	it("returns a -32602 JSON-RPC error with data.uri for missing, malformed or deleted notes", async () => {
		const note = await createNote("Karachi Foods call", "Ali wants a price list on Friday.");

		const missingUri = "note://00000000-0000-4000-8000-000000000000";
		const missing = await callResource(missingUri);
		expect(missing.result).toBeUndefined();
		expect(missing.error?.code).toBe(-32602);
		expect(missing.error?.data).toEqual({ uri: missingUri });

		const malformedUri = "note://not-a-uuid";
		const malformed = await callResource(malformedUri);
		expect(malformed.result).toBeUndefined();
		expect(malformed.error?.code).toBe(-32602);
		expect(malformed.error?.data).toEqual({ uri: malformedUri });

		await callTool("delete_note", { id: note.id });
		const uri = `note://${note.id}`;
		const afterDelete = await callResource(uri);
		expect(afterDelete.result).toBeUndefined();
		expect(afterDelete.error?.code).toBe(-32602);
		expect(afterDelete.error?.data).toEqual({ uri });
	});

	it("marks a resource read private and uncacheable for 2026-07-28 clients", async () => {
		const note = await createNote("Cache test", "Private note text.");
		const uri = `note://${note.id}`;

		const { response, body } = await postModern("resources/read", { uri }, uri);
		expect(response.status).toBe(200);
		expect(body.error).toBeUndefined();
		expect(body.result?.contents?.[0]).toMatchObject({
			uri,
			mimeType: "text/plain",
			text: "Private note text.",
		});
		expect(body.result?.ttlMs).toBe(0);
		expect(body.result?.cacheScope).toBe("private");
	});

	// A live list-changed notification opens an SSE stream on one request while
	// another request writes a note. The Workers Vitest runtime treats the open
	// stream and the later request as separate request contexts and rejects the
	// cross-request write, so this behavior is verified against `npm run dev`
	// with the curl `subscriptions/listen` + `create_note` commands instead.
});

describe("step-03-resources-and-prompts prompts", () => {
	it("advertises summarize_notes with an optional tag argument", async () => {
		const listed = await postMcp({
			jsonrpc: "2.0",
			id: 1,
			method: "prompts/list",
			params: {},
		});
		expect(listed.error).toBeUndefined();
		expect(listed.result?.prompts).toEqual([
			{
				name: "summarize_notes",
				title: "Summarize Notes",
				description:
					"Summarize saved Stockroom notes, optionally only those about a given tag or topic.",
				arguments: [
					{
						name: "tag",
						description:
							"Optional topic to focus the summary on. Notes have no tag field, so the model matches it by keyword or meaning. 1-50 characters.",
						required: false,
					},
				],
			},
		]);
	});

	it("runs summarize_notes without a tag by telling the model to use the notes tools and resources", async () => {
		const res = await getPrompt("summarize_notes");
		expect(res.error).toBeUndefined();
		expect(res.result?.messages).toHaveLength(1);
		const message = res.result?.messages?.[0];
		expect(message?.role).toBe("user");
		expect(message?.content.type).toBe("text");
		const text = message?.content.text ?? "";
		expect(text).toContain("Summarize my saved Stockroom notes.");
		expect(text).toContain("list_notes");
		expect(text).toContain("nextCursor");
		expect(text).toContain("get_note");
		expect(text).toContain("note://<id>");
		expect(text).toContain("Do not create, edit or delete any notes.");
	});

	it("passes a trimmed tag and asks for keyword or semantic matches", async () => {
		const res = await getPrompt("summarize_notes", { tag: "  Karachi Foods  " });
		expect(res.error).toBeUndefined();
		const message = res.result?.messages?.[0];
		expect(message?.role).toBe("user");
		const text = message?.content.text ?? "";
		expect(text).toContain('Summarize my saved Stockroom notes about "Karachi Foods".');
		expect(text).toContain("keyword or by meaning");
		expect(text).toContain('If no notes match "Karachi Foods", say so plainly.');
		expect(text).toContain("list_notes");
		expect(text).toContain("get_note");
		expect(text).toContain("note://<id>");
	});

	it("rejects a blank or over-long tag as invalid params", async () => {
		const blank = await getPrompt("summarize_notes", { tag: "   " });
		expect(blank.result).toBeUndefined();
		expect(blank.error?.code).toBe(-32602);

		const tooLong = await getPrompt("summarize_notes", { tag: "a".repeat(51) });
		expect(tooLong.result).toBeUndefined();
		expect(tooLong.error?.code).toBe(-32602);
	});
});
