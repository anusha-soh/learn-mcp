# Lesson progress

- Step: 03 — Resources and Prompts (`step-03-resources-and-prompts/`)
- Last finished: prompt 3 resources + notifications — `note://{id}` template lists/reads notes, missing or invalid notes return `-32602` with `data.uri`, reads are `cacheScope: "private"` with `ttlMs: 0`, and create/delete call `handler.notify.resourcesChanged()`; typecheck and 11 tests pass, and the list-changed event was seen live on `npm run dev`.
- Next: prompt 4 — review and commit the prompt 3 changes in GitHub Desktop (suggested message: `step-03: publish notes as resources with list-changed notifications`), then add the `summarize_notes` prompt with optional `tag` and the NOTES.md entry on prompts vs skills.
- Check again: who controls tools, resources and prompts; why a missing resource is a JSON-RPC error; why notifications only reach open `subscriptions/listen` streams on the same handler/isolate.
- Reminder for later: prompt 5 review in NOTES.md, prompt 6 deploy + manual tests, practice questions, "Talk it through with your teacher", submission checklist, commit and tag `step-03-done`.
