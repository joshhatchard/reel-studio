# Reel Engine

The shell for the reel tools. **Ideas** is real (SQLite backed, with AI generation through Claude on the Mac).
Every other section is still a scaffold: an empty state with a skeleton preview of its future layout. Grey blocks are
placeholders, and so is "Mac: unknown". Home shows one real number: ideas with status New.

Stack: Vite, React 19, TypeScript, Tailwind CSS v4, shadcn/ui (radix-nova, blocks sidebar-07 and dashboard-01),
react-router, lucide-react, Geist via @fontsource.

## Run

Use Node 20 or later. On this Mac it lives in /usr/local/bin, so add that to PATH first.

```sh
export PATH=/usr/local/bin:$PATH
npm install
npm run dev            # http://localhost:5173, proxies /api to serve.py on 8766 (or API_PORT)
```

## Build and serve

```sh
npm run build          # type checks, then writes dist/
python3 serve.py       # serves dist/ and /api on 0.0.0.0:8766 with SPA fallback
PORT=9000 python3 serve.py
ENGINE_DB=/tmp/x.db ENGINE_MAC_HOST=mac python3 serve.py   # other db file, other ssh host
```

`serve.py` uses only the Python standard library. Data lives in `data/engine.db` (SQLite, created on start,
gitignored). Tables are added through the `MIGRATIONS` list in serve.py; each runs once and is recorded in the
`migrations` table, so later sections append their own.

## API

JSON in and out. Errors are `{"error": "...", "field": "..."}` with 400, 404, 405, 502, 503 or 504.

| Method | Path | |
| --- | --- | --- |
| GET | /api/ideas | `{ideas: [...]}`, pinned first then newest |
| POST | /api/ideas | `{title, note?, tags?, status?, pinned?}`, returns the idea (201) |
| PATCH | /api/ideas/{id} | any of those fields |
| DELETE | /api/ideas/{id} | `{deleted: id}` |
| POST | /api/ideas/generate | `{prompt?, count?}` (default 8, max 15), returns `{batch, ideas}` |

Idea: `id, title, note, tags[], status (new, shortlisted, scripted, dropped), pinned, source (manual, ai), batch,
created_at, updated_at`. Tags are free form and lowercased.

Generate runs `ssh mac` then `~/.local/bin/claude -p --model sonnet` with the prompt on stdin and
`CLAUDE_CODE_OAUTH_TOKEN` read on the Mac from `~/.claude-oauth-token` (same approach as Reel Studio). It sends the
instruction, existing titles and a style brief, validates the JSON list it gets back, and inserts the ideas with
source `ai`. Timeout 120 s. If ssh cannot connect it returns 503 "Mac is offline".

## Tests

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest                 # API: CRUD, validation, generate with a fake runner
node scripts/ideas-e2e.mjs                 # browser pass on a spare port and a temp db, screenshots in screenshots/ideas
```


## Keys

| Keys | Action |
| --- | --- |
| Cmd/Ctrl + K | Command palette, jumps between sections and stages |
| Cmd/Ctrl + B | Collapse or expand the sidebar |
| N | Ideas: focus quick capture (Enter adds, Cmd+Enter adds and opens details) |
| / | Ideas: focus search |
| Esc | Close the editor or dialog, clear search |

## Screenshots

`node scripts/screenshots.mjs http://127.0.0.1:8766 docs/screenshots` takes Playwright screenshots at 1440 and 390,
and reports console errors and horizontal overflow. Run `npx playwright install chromium` once first.

## Layout

```
src/lib/nav.ts            sections, descriptions, reel stages (single source for sidebar, breadcrumb, palette)
src/lib/api.ts            JSON client for /api
src/components/ideas/     Ideas: use-ideas (optimistic store), quick capture, card, list/board, editor, generate
src/components/           app-sidebar, nav-main, nav-user, site-header, command-menu, theme, page parts, skeletons
src/components/ui/        shadcn components, added with the CLI
src/pages/                ideas.tsx is real; the rest are empty states, reels.tsx is an empty stage page
serve.py                  static server for dist/ plus the /api JSON API on SQLite
tests/                    pytest for the API
```
