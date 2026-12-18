# Reel Engine

The shell for the reel tools. This is a scaffold: every section is an empty state with a skeleton
preview of its future layout. There is no backend and no data. Grey blocks are placeholders, and so is "Mac: unknown".

Stack: Vite, React 19, TypeScript, Tailwind CSS v4, shadcn/ui (radix-nova, blocks sidebar-07 and dashboard-01),
react-router, lucide-react, Geist via @fontsource.

## Run

Use Node 20 or later. On this Mac it lives in /usr/local/bin, so add that to PATH first.

```sh
export PATH=/usr/local/bin:$PATH
npm install
npm run dev            # http://localhost:5173
```

## Build and serve

```sh
npm run build          # type checks, then writes dist/
python3 serve.py       # serves dist/ on 0.0.0.0:8766 with SPA fallback
PORT=9000 python3 serve.py
```

`serve.py` uses only the Python standard library, so dist/ can be copied anywhere with Python 3 and served.


## Keys

| Keys | Action |
| --- | --- |
| Cmd/Ctrl + K | Command palette, jumps between sections and stages |
| Cmd/Ctrl + B | Collapse or expand the sidebar |

## Screenshots

`node scripts/screenshots.mjs http://127.0.0.1:8766 docs/screenshots` takes Playwright screenshots at 1440 and 390,
and reports console errors and horizontal overflow. Run `npx playwright install chromium` once first.

## Layout

```
src/lib/nav.ts            sections, descriptions, reel stages (single source for sidebar, breadcrumb, palette)
src/components/           app-sidebar, nav-main, nav-user, site-header, command-menu, theme, page parts, skeletons
src/components/ui/        shadcn components, added with the CLI
src/pages/                one empty state per section, reels.tsx is an empty stage page
serve.py                  static server for dist/
```
