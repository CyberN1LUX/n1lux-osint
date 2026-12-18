<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Linting

The `lint` script runs Oxlint with the rules in `oxlint.config.ts`.
Run it after changing code and fix each finding in the code: do not disable a
rule, add an ignore or add a cast. Fix type errors first.

Common findings:

- Unhandled promise: `await` it, return it or give it a `.catch()`. Use `void`
  only when a failure needs no handling.
- `as` cast: check the value instead.
- `sort()` or `reverse()`: use `toSorted()` or `toReversed()`.
- Impure render: read the clock, random values and refs in an effect or a
  handler.
- Component defined inside a component: move it to module level.
- File over 600 lines: move a component, hook or helper into its own file.

## Architecture

- The brief asked for a static HTML/CSS/JS site; it is built as this project's TanStack Start
  app instead, with the brief's modules mirrored in `src/lib/osint/` (tools, mock-data,
  validators, storage, rate-limit, export). Why: the project only runs and publishes this stack.
- Tools are defined once in the `TOOLS` array in `src/lib/osint/tools.ts`; validators and sample
  builders are `Record<ToolId, ...>` so a new tool fails the typecheck until both exist.
- Results come only from `src/lib/osint/mock-data.ts`. Why: the app is a demo; no network lookups.
- Device state (favorites, history, usage, theme, accent) lives in `OsintProvider`, which is the
  only code that touches localStorage, after mount. Why: keeps server and first client render equal.
- Theme is the `dark` class on `<html>`; accent is `data-accent` on `<html>`, mapped to
  `--primary` in `src/styles.css`. Why: one switch point for every component.
- Install support is manifest-only; no service worker. Why: a worker would cache stale previews.
