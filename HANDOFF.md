# Handoff: Reel Engine and Reel Studio (as of 18 Dec 2026)

Owner: Josh Hatchard (UI/UX designer and software dev student, Sydney). He makes short vertical comedy reels in the voice of a deadpan student founder and wants a dashboard that makes them stage by stage and learns from every reel.

## House rules (Josh's preferences)
- Short, plain replies. No em dashes, no emoji in UI copy. No "X, Y, and Z" list sentences.
- Code: minimal. Design: creative.
- Approvals are Josh's call. Never approve a stage for him.
- Free editing, no friction: one box per script, autosave, no mode switches, no save buttons.
- Say what was not verified. The voice has never been listened to by an agent.
- Never paste or request secrets in chat. Keys live in files (see Secrets).

## What exists
| Thing | Where | State |
|---|---|---|
| Reel Engine (NEW, the one to build on) | `reel-engine-wip/` (git repo, Mac: ~/Desktop/ReelEngine, mini: ~/ReelEngine) | Shell + Ideas done and live. Reels file browser + Script stage WRITTEN BUT UNTESTED and uncommitted (21 files) |
| Reel Studio (OLD, reference only) | `reel-studio-old/` (Mac ~/Desktop/ReelStudio, mini ~/ReelStudio, port 8765) | Works end to end up to Render AI bar, 181 tests. Josh wants Reel Engine built from scratch, so do not reuse its code, but read it for ideas (stage gates, voice builder, QA, playbook learning) |
| Infrastructure map | `reference/infrastructure-map.html` | Interactive diagram of the planned sections |
| Build prompts used so far | `prompts/` | re_p1 scaffold, re_p2 ideas, re_p3 spacing, re_p4 reels + script (the unfinished one), rs_p8 render AI for old app |
| Voice and style references | `reference/` | style spec, ElevenLabs timeline script (`el_voice.py`), project LOG |

## Reel Engine
Stack: Vite + React + TypeScript + Tailwind v4 + shadcn/ui (real shadcn blocks via the CLI), react-router, lucide. Dark default, green accent #22C55E. Backend is a stdlib `serve.py` (JSON API under /api, SPA fallback, SQLite at `data/engine.db` with a migrations table). Port 8766, bound to 0.0.0.0, reached over Tailscale at http://100.90.154.11:8766/. No login yet (token gate is a pending offer).

Sidebar: Make (Home, Ideas, Reels), Know (References, Library), Learn (Performance, Playbook), System (Jobs, Settings). Single account for now (multiple accounts such as design vs software lanes are planned later, not now). Idea flows straight into Script; there is no separate Idea stage.

Done and live: shell, empty-state pages with skeleton previews, Ideas (quick capture, list/board, tags, statuses, autosave editor, "Generate with AI" via Claude on the Mac, 9s for 5 ideas).

In progress (written, never run or tested): Reels as a Figma-style file browser (/reels grid of reel "files"), a reel workspace (/reels/:id) with stage tabs (only Script built), Send to script from an idea (creates a reel, generates in a background thread with status polling), the one-box script editor with versions, Ask AI revise with undo, stats toward the 30 to 40 s target. Full spec is in `prompts/re_p4.md`. Resume instructions:
1. In `reel-engine-wip`: `git status`, read the diff, do not rewrite finished work.
2. Run `python -m pytest` (needs requirements-dev.txt in a venv), `npm install && npm run build`.
3. Browser pass (Playwright) at 1440 and 390 px, look at the screenshots.
4. One real generation through POST /api/ideas/{id}/send-to-script.
5. Commit including `dist/` (the mini serves the built dist, no Node needed at run time).

Planned next: Voice stage (ElevenLabs, comes BEFORE storyboard so storyboard timing uses real line durations), Storyboard (low-fi SVG visuals), Render (Blender on the Mac, plus an Ask AI adjust bar), Compare, Export, then Library, Performance, Playbook (learning loop), Jobs, Settings.

## Architecture
- Linux mini (always on, Debian, 8 GB): serves the app, SQLite, ElevenLabs calls, audio analysis. Reached by Tailscale. User service `reelengine` (and `reelstudio`); linger is not enabled so after a reboot run `systemctl --user start reelengine`.
- Josh's Mac (`ssh mac`, Tailscale, must be awake): Blender renders and all Claude calls (`~/.local/bin/claude -p ... --model sonnet`, token read from `~/.claude-oauth-token` on the Mac). If asleep the API must return a clear "Mac is offline" message.
- Claude Code builds features on the Mac from prompt files (`reference/re_job.sh` runs one and sends a Telegram ping when done via `tg_notify.sh`; `reference/re_run.sh` is the runner: `claude -p` with `--model sonnet --max-turns 80`). Josh has limited Claude usage: check usage first, prefer Sonnet and low turn caps, avoid Opus.
- Node on the mini: ~/.hermes/tools/node-*/bin. Node on the Mac: /usr/local/bin.

## Voice facts (from the first reel)
- ElevenLabs voice "Chris" `iP95p4xoKVk53GoZ742B`, stability 0.3, similarity 0.75, style 0.5, speed 1.1 is the voice Josh approved. Per-line pauses 0.3 to 0.75 s. Use `/with-timestamps` and rebuild the pipeline timeline (captions and cuts derive from `timeline.json`).
- Targets: 30 to 40 s, 1080x1920, about -14 LUFS, peak at most -3 dBFS (last render hit -0.5), pace 155 to 190 wpm.
- Lessons: a 12-line script came out at 52 s and some lines at 258 to 276 wpm, so warn on length and pace in the voice stage. ffmpeg must be on the service PATH.

## Secrets (not included in this package)
- `~/.elevenlabs_token`, `~/.reelstudio_token` (old app), `~/.claude-oauth-token` (Mac), Telegram creds in `~/.hermes/.env`. Ask Josh to provide or recreate them. Tell him to revoke the old ElevenLabs key.
- `config.yaml` of the old app and `data/` folders were deliberately left out.

## Known issues and gaps
- New Reels/Script code is unverified. Old Reel Studio flagged "Could not load ideas" once on a stale server; reload fixed it.
- Reel Engine has no auth, anyone on the tailnet can edit.
- pytest is not installed on the mini; tests run on the Mac venv.
- Nobody has listened to the generated voice audio.

## Package notes
To keep the zip small, `reel-studio-old/` has no git history, images, audio or video. It is source and docs only.
