# Bad vs. good tool design: `notes` vs. `get_note`

Instruction 6 asks for a deliberately bad version of one tool so we can see why tool design changes how often a model calls it correctly. The bad version is in [`src/bad-tool-example.ts`](src/bad-tool-example.ts) and is **not registered** by `src/index.ts`: the live server still exposes only the four good notes tools. The good version compared here is `get_note` in `src/index.ts`.

## Side by side

| | Bad: `notes` | Good: `get_note` |
| --- | --- | --- |
| **Name** | `notes` | `get_note` |
| **Description** | None | Says it reads one saved note's title, full content and creation time; when to use it; and to call `list_notes` first if the ID is unknown |
| **Input schema** | `id` (optional string, unchecked) and `data` (optional unknown); no `.describe()` | `id` required, must be a UUID, with `.describe()` and an actionable validation message |
| **Output** | Stored JSON as raw text | `structuredContent: { note }` matching `outputSchema`, plus a short readable summary |
| **Missing note** | Ordinary success text: `"error"` | Tool error (`isError: true`) naming the ID and suggesting `list_notes` |
| **Annotations** | None | `title`, `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false` |

## Why the good version gets called correctly more often

1. **The name is a search key.** Clients such as claude.ai load tools on demand by searching names and descriptions for the user's words. "Open the note about Karachi Foods" matches `get_note` directly. `notes` is vague: is it a list, a read, a create or a delete? A model that does pick it cannot tell whether to pass an ID or a query, and other tools that sound like "notes" compete with it.
2. **The description says when and how to use the tool.** The model never reads our TypeScript. For `get_note`, the description says what comes back, when to use it, and the exact next step when the ID is missing (`list_notes`). The bad tool has no description, so the model has to guess its purpose from a vague name and a permissive schema.
3. **A tight schema prevents wrong calls before they happen.** `get_note` makes `id` required and checks that it is a UUID, so the model sees the exact shape to supply; a bad value is refused before the handler runs with a message that leads back to `list_notes`. The bad schema makes everything optional and unchecked, so calls like `{}`, `{ id: "the sales note" }` or `{ data: 42 }` reach the handler, where the key becomes `note:` or `note:42` and quietly returns `"error"`.
4. **Structured output keeps the next call on track.** A successful `get_note` returns the note's ID, title, content and creation time in `structuredContent`, plus readable text for hosts that show text. With the bad tool, the model gets an opaque JSON string as plain text and has nothing reliable to reuse.
5. **Recoverable errors keep the conversation moving.** When an ID is wrong, `get_note` returns `isError: true` with a clear reason and a recovery step, so the model can call `list_notes` and retry. `"error"` looks like a normal answer (no `isError` flag), gives no reason, and suggests no next action, so the model is more likely to repeat the same call or give up.
6. **Annotations help the host treat the tool safely.** `title` labels the tool in permission prompts, and `readOnlyHint: true` tells Claude and ChatGPT this call changes nothing, which can make it cheaper to approve. Annotations are advisory host metadata rather than the main reason a model selects a tool, but missing them means the host cannot present or gate the bad tool sensibly.

## A concrete request

User: "Read my note about Karachi Foods."

- With the good server, the model can choose `get_note` for reading; if it does not have an ID, `get_note`'s description says to call `list_notes` first. It then sends `{ "id": "<uuid>" }` and gets structured content back.
- With the bad `notes` tool alongside the others, the model sees a vague name, no description and optional fields. It may call `list_notes` when the user wanted the content, call `notes` with no ID, or invent a field the handler ignores. Even when the right note is fetched, the raw JSON string gives the model no stable shape for follow-up calls.

This comparison is a design argument based on how clients discover tools and how models choose from schemas and descriptions; it is not a measured A/B benchmark. Instruction 7 tests real tool selection in Claude and ChatGPT with the four good tools deployed.
