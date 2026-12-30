import { env } from "cloudflare:workers";
import { McpServer, ResourceNotFoundError, ResourceTemplate } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

const NOTE_PREFIX = "note:";
const NOTE_TITLE_MAX = 120;
const NOTE_CONTENT_MAX = 10_000;
const DEFAULT_LIST_LIMIT = 20;
const MAX_LIST_LIMIT = 50;
const SORT_ORDERS = ["newest", "oldest"] as const;
type SortOrder = (typeof SORT_ORDERS)[number];

// Stored note shape. Tool inputs are validated by Zod below; this schema checks
// what comes back out of KV before the handlers trust it.
const NoteSchema = z.object({
	id: z.uuid(),
	title: z.string(),
	content: z.string(),
	createdAt: z.string(),
});
type Note = z.infer<typeof NoteSchema>;

// Only the title and creation time are copied into KV metadata, so list_notes
// can return short summaries without reading every note's content.
const NoteMetadataSchema = z.object({
	title: z.string(),
	createdAt: z.string(),
});

const NoteSummarySchema = z.object({
	id: z.uuid(),
	title: z.string(),
	createdAt: z.string(),
});
type NoteSummary = z.infer<typeof NoteSummarySchema>;

// Output schemas describe the structuredContent each tool returns. The tool
// list advertises them, so clients and widgets can validate results.
const ListNotesOutputSchema = z.object({
	notes: z.array(NoteSummarySchema),
	total: z.number().int().nonnegative(),
	nextCursor: z.string().nullable(),
});

const NoteOutputSchema = z.object({
	note: NoteSchema,
});

const DeleteNoteOutputSchema = z.object({
	deletedNote: NoteSummarySchema,
});

function noteKey(id: string): string {
	return `${NOTE_PREFIX}${id}`;
}

// Every error keeps the same shape: an MCP tool error result (isError: true)
// with a message saying what went wrong and what the model can do next.
type ToolErrorResult = {
	isError: true;
	content: [{ type: "text"; text: string }];
};

function toolError(text: string): ToolErrorResult {
	return { isError: true, content: [{ type: "text", text }] };
}

// The cursor carries both the sort order and the offset, so continuing a
// paginated list keeps the order the first page was sorted in.
function encodeCursor(sort: SortOrder, offset: number): string {
	return `${sort}:${offset}`;
}

function decodeCursor(cursor: string): { sort: SortOrder; offset: number } {
	const [rawSort, rawOffset] = cursor.split(":");
	const sort = rawSort === "oldest" ? "oldest" : "newest";
	return { sort, offset: Number.parseInt(rawOffset ?? "0", 10) };
}

async function readNote(id: string): Promise<Note | null> {
	const raw = await env.NOTES.get(noteKey(id));
	if (raw === null) {
		return null;
	}
	try {
		const parsed = NoteSchema.safeParse(JSON.parse(raw));
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}

// KV lists keys in key order, not creation order, so gather the summaries
// (metadata only) and sort them here. The notes demo has a small number of
// notes; step 5 moves this to a real database.
async function listNoteSummaries(): Promise<NoteSummary[]> {
	const summaries: NoteSummary[] = [];
	let kvCursor: string | undefined;
	do {
		const page = await env.NOTES.list({
			prefix: NOTE_PREFIX,
			cursor: kvCursor,
			limit: 1000,
		});
		for (const key of page.keys) {
			const metadata = NoteMetadataSchema.safeParse(key.metadata);
			if (metadata.success) {
				summaries.push({
					id: key.name.slice(NOTE_PREFIX.length),
					...metadata.data,
				});
			}
		}
		kvCursor = page.list_complete ? undefined : page.cursor;
	} while (kvCursor);
	return summaries;
}

function sortNoteSummaries(summaries: NoteSummary[], order: SortOrder): NoteSummary[] {
	return summaries.sort((a, b) => {
		const byDate =
			order === "newest"
				? b.createdAt.localeCompare(a.createdAt)
				: a.createdAt.localeCompare(b.createdAt);
		return byDate || (order === "newest" ? b.id.localeCompare(a.id) : a.id.localeCompare(b.id));
	});
}

/**
 * Build a fresh MCP server per request so no request or client state
 * can ever be shared across concurrent requests in the same Worker isolate.
 * Notes live in Workers KV (the NOTES binding), not in Worker memory.
 */
function createServer(): McpServer {
	const server = new McpServer({
		name: "stockroom-sales-assistant",
		version: "1.0.0",
	});

	server.registerTool(
		"list_notes",
		{
			title: "List Notes",
			description:
				"List saved notes as short summaries (ID, title and creation time), without their full content. Use when the user asks what notes exist or needs to find a note's ID. Call get_note to read a note's full content.",
			inputSchema: z.object({
				limit: z
					.number()
					.int("must be a whole number")
					.min(1, "must be between 1 and 50")
					.max(MAX_LIST_LIMIT, `must be between 1 and ${MAX_LIST_LIMIT}`)
					.default(DEFAULT_LIST_LIMIT)
					.describe("How many notes to return on this page (1-50). Defaults to 20."),
				cursor: z
					.string({ error: "must be text" })
					.regex(
						/^(?:newest|oldest):\d+$/,
						"must be a cursor value returned by a previous list_notes call; omit it for the first page",
					)
					.max(20, "is longer than any value list_notes returns; omit it or use the exact value returned")
					.optional()
					.describe(
						"Opaque cursor from the previous list_notes result to fetch the next page. It carries its sort order; omit sort when continuing a paginated list. Omit the cursor for the first page.",
					),
				sort: z
					.enum(SORT_ORDERS, { error: 'must be "newest" or "oldest"' })
					.optional()
					.describe(
						'Order by creation time: "newest" (default) or "oldest". When continuing with a cursor, omit sort or pass the same order used on the first page.',
					),
			}),
			outputSchema: ListNotesOutputSchema,
			annotations: {
				title: "List Notes",
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ limit, cursor, sort }) => {
			const parsedCursor = cursor ? decodeCursor(cursor) : null;
			if (parsedCursor && sort !== undefined && sort !== parsedCursor.sort) {
				return toolError(
					`Cursor "${cursor}" is for "${parsedCursor.sort}" order, not "${sort}". Omit sort or pass "${parsedCursor.sort}" with this cursor, or omit the cursor to start a new list.`,
				);
			}
			const effectiveSort: SortOrder = parsedCursor ? parsedCursor.sort : (sort ?? "newest");
			const sorted = sortNoteSummaries(await listNoteSummaries(), effectiveSort);

			const start = parsedCursor ? parsedCursor.offset : 0;
			if (parsedCursor && start >= sorted.length) {
				return toolError(
					`Cursor "${cursor}" is past the end of the notes list. Call list_notes without a cursor to start from the first page.`,
				);
			}

			if (sorted.length === 0) {
				return {
					content: [
						{
							type: "text",
							text: "No notes yet. Use create_note to save the first one.",
						},
					],
					structuredContent: {
						notes: [],
						total: 0,
						nextCursor: null,
					},
				};
			}

			const pageNotes = sorted.slice(start, start + limit);
			const end = start + pageNotes.length;
			const nextCursor = end < sorted.length ? encodeCursor(effectiveSort, end) : null;
			const orderLabel = effectiveSort === "newest" ? "newest first" : "oldest first";
			const lines = pageNotes.map(
				(note) => `- ${note.id}: "${note.title}" (created ${note.createdAt})`,
			);
			const footer = nextCursor
				? `\nMore notes are available. Call list_notes with cursor "${nextCursor}" for the next page.`
				: "";

			return {
				content: [
					{
						type: "text",
						text: `Notes ${start + 1}-${end} of ${sorted.length} (${orderLabel}):\n${lines.join("\n")}${footer}`,
					},
				],
				structuredContent: {
					notes: pageNotes,
					total: sorted.length,
					nextCursor,
				},
			};
		},
	);

	server.registerTool(
		"get_note",
		{
			title: "Get Note",
			description:
				"Read one saved note's title, full content and creation time by its ID. Use when the user asks to open, show or read a specific note and you have its ID from list_notes or create_note. If you do not know the ID, call list_notes first.",
			inputSchema: z.object({
				id: z
					.uuid("must be a note ID in UUID format; call list_notes to get a valid note ID")
					.describe("The note's ID, as returned by list_notes or create_note."),
			}),
			outputSchema: NoteOutputSchema,
			annotations: {
				title: "Get Note",
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			const note = await readNote(id);
			if (!note) {
				return toolError(
					`No note found with ID "${id}". Call list_notes to see which notes exist and get a valid ID.`,
				);
			}

			return {
				content: [
					{
						type: "text",
						text: `Note "${note.title}" (ID ${note.id}, created ${note.createdAt}):\n${note.content}`,
					},
				],
				structuredContent: { note },
			};
		},
	);

	server.registerTool(
		"create_note",
		{
			title: "Create Note",
			description:
				"Save a new note with a short title and the note's content. Use when the user wants to record or remember information. Returns the new note's ID for follow-up calls such as get_note or delete_note.",
			inputSchema: z.object({
				title: z
					.string({ error: "is required and must be text" })
					.trim()
					.min(1, "must be 1-120 characters and not blank after trimming spaces")
					.max(NOTE_TITLE_MAX, `must be ${NOTE_TITLE_MAX} characters or fewer`)
					.describe("Short title for the note, such as the customer and topic. 1-120 characters."),
				content: z
					.string({ error: "is required and must be text" })
					.trim()
					.min(1, "must be 1-10,000 characters and not blank after trimming spaces")
					.max(NOTE_CONTENT_MAX, "must be 10,000 characters or fewer")
					.describe("The note's full text to save. 1-10,000 characters."),
			}),
			outputSchema: NoteOutputSchema,
			annotations: {
				title: "Create Note",
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: false,
				openWorldHint: false,
			},
		},
		async ({ title, content }) => {
			const note: Note = {
				id: crypto.randomUUID(),
				title,
				content,
				createdAt: new Date().toISOString(),
			};

			await env.NOTES.put(noteKey(note.id), JSON.stringify(note), {
				metadata: { title: note.title, createdAt: note.createdAt },
			});

			// Tell any open subscriptions/listen streams on this Worker instance
			// that the resource list gained a note.
			handler.notify.resourcesChanged();

			return {
				content: [
					{
						type: "text",
						text: `Created note "${note.title}" with ID ${note.id}. Use get_note to read it or delete_note to remove it.`,
					},
				],
				structuredContent: { note },
			};
		},
	);

	server.registerTool(
		"delete_note",
		{
			title: "Delete Note",
			description:
				"Permanently delete one saved note by its ID. Use only when the user clearly asks to delete or remove a specific note. If you do not know the note's ID, call list_notes first and confirm which note matches.",
			inputSchema: z.object({
				id: z
					.uuid("must be a note ID in UUID format; call list_notes to get a valid note ID")
					.describe("The ID of the note to delete, as returned by list_notes or create_note."),
			}),
			outputSchema: DeleteNoteOutputSchema,
			annotations: {
				title: "Delete Note",
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: false,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			const note = await readNote(id);
			if (!note) {
				return toolError(
					`No note found with ID "${id}", so nothing was deleted. Call list_notes to see which notes exist and get a valid ID.`,
				);
			}

			await env.NOTES.delete(noteKey(id));

			// Same notice as create_note: the resource list lost a note.
			handler.notify.resourcesChanged();

			const deletedNote: NoteSummary = {
				id: note.id,
				title: note.title,
				createdAt: note.createdAt,
			};

			return {
				content: [
					{
						type: "text",
						text: `Deleted note "${note.title}" (ID ${id}, created ${note.createdAt}).`,
					},
				],
				structuredContent: { deletedNote },
			};
		},
	);

	// Each note is also a read-only resource at note://<id>. The template's list
	// callback answers resources/list, and the read callback returns the note's
	// text for resources/read. The app or user chooses resources; the model
	// cannot call them the way it calls a tool.
	server.registerResource(
		"note",
		new ResourceTemplate("note://{id}", {
			list: async () => {
				const notes = sortNoteSummaries(await listNoteSummaries(), "newest");
				return {
					resources: notes.map((note) => ({
						uri: `note://${note.id}`,
						name: note.title,
						title: note.title,
						description: `Saved note created ${note.createdAt}`,
						mimeType: "text/plain",
					})),
				};
			},
		}),
		{
			title: "Stockroom note",
			description:
				"A saved Stockroom note, read-only. Read it at note://<id> or attach it to a chat.",
			mimeType: "text/plain",
			// Notes become private to the caller from step 04, and a deleted note
			// must not keep being served from a saved copy, so never cache a read.
			cacheHint: { ttlMs: 0, cacheScope: "private" },
		},
		async (uri, variables) => {
			// The id comes from the client's URI, so validate it before trusting it.
			const rawId = typeof variables.id === "string" ? variables.id : "";
			const parsedId = z.uuid().safeParse(rawId);
			const note = parsedId.success ? await readNote(parsedId.data) : null;
			if (note === null) {
				// Clients get a JSON-RPC error (-32602, data: { uri }), not a
				// friendly text result; the host app handles a missing resource.
				throw new ResourceNotFoundError(uri.href);
			}

			return {
				contents: [{ uri: uri.href, mimeType: "text/plain", text: note.content }],
			};
		},
	);

	// A prompt is a user-picked message template. Its handler only builds the
	// messages; the model then chooses the notes tools on its own. Prompt
	// arguments are strings, and this schema tells clients that `tag` is optional.
	server.registerPrompt(
		"summarize_notes",
		{
			title: "Summarize Notes",
			description:
				"Summarize saved Stockroom notes, optionally only those about a given tag or topic.",
			argsSchema: z.object({
				tag: z
					.string({ error: "must be text" })
					.trim()
					.min(1, "must be 1-50 characters and not blank after trimming spaces")
					.max(50, "must be 50 characters or fewer")
					.optional()
					.describe(
						"Optional topic to focus the summary on. Notes have no tag field, so the model matches it by keyword or meaning. 1-50 characters.",
					),
			}),
		},
		({ tag }) => {
			const steps = [
				"Call list_notes to see the saved notes. If it returns a nextCursor, call list_notes again with that cursor until you have seen every note.",
				"Read each note's full content with get_note, or from its note://<id> resource if the note is attached to this conversation.",
			];
			const closing = "Do not create, edit or delete any notes.";

			if (tag === undefined) {
				return {
					messages: [
						{
							role: "user" as const,
							content: {
								type: "text" as const,
								text: [
									"Summarize my saved Stockroom notes.",
									"",
									"Use the notes tools and resources to gather them:",
									...steps.map((step, index) => `${index + 1}. ${step}`),
									`${steps.length + 1}. Write a concise summary of what the notes say, grouping related notes by topic and naming each note by its title. Include dates or numbers only when a note states them; do not invent details. If there are no notes, say so.`,
									"",
									closing,
								].join("\n"),
							},
						},
					],
				};
			}

			return {
				messages: [
					{
						role: "user" as const,
						content: {
							type: "text" as const,
							text: [
								`Summarize my saved Stockroom notes about "${tag}".`,
								"",
								"Use the notes tools and resources to gather them:",
								...steps.map((step, index) => `${index + 1}. ${step}`),
								`${steps.length + 1}. Treat "${tag}" as a topic, not a stored field: select notes that match it by keyword or by meaning, even when they do not use the exact words.`,
								`${steps.length + 2}. Write a concise summary of the matching notes, grouping related notes by topic and naming each note by its title. Include dates or numbers only when a note states them; do not invent details. If no notes match "${tag}", say so plainly.`,
								"",
								closing,
							].join("\n"),
						},
					},
				],
			};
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
