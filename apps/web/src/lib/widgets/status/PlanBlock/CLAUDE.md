# PlanBlock

The project's plan: sections, task rows, task actions, the task panel and the task editor.

## Composition

- `PlanBlock` renders the totals, filters, sections and rows; a row opens `PlanTaskPanel` in the drawer.
- `PlanTaskPanel` shows the task state, actions, details and history; `PlanTaskForm` creates and edits a task.
- `PlanMarkdown` renders a task's `description` as GFM Markdown; `PlanAttachments` lists, uploads, previews, downloads and removes files.
- `PlanText` renders the short task fields with inline code only.
- `usePlanTaskActions` owns the take/release/done/reopen, edit and delete modals and mutations.

## Rules

- **A checkbox in a task description edits the stored Markdown.** `PlanMarkdown` maps the rendered checkbox to its source line through `node.position.start.line` and rewrites that line's `- [ ]`/`- [x]` marker, then `PlanTaskPanel` saves the new description. A checkbox without a source line stays disabled.
- **Attachments are private and never linked directly.** The browser downloads them as blobs through `projectsApi.getPlanAttachment`; S3 URLs do not leave the API. Image previews use temporary object URLs and revoke them on unmount.
- **The API is the limit authority.** The upload control checks 8 MB and 50 files for a quick error, but the controller and `PlanAttachmentsService` enforce the same limits. Deleting a task, the plan block or the project removes attachment documents and S3 objects.
- **Plan mutations return the whole plan.** Upload, remove and checkbox updates use `usePlanMutation`, so the panel, cache and event history refresh together; do not patch the task locally.
- The task form sends `description` as Markdown; empty descriptions are stored as `null` by the API.

## Not here

- File storage lives in `PlanAttachmentsService` (API) and `shared/api/projects.api.ts`; the plan schemas live in `packages/schemas/src/projects.schema.ts`.
