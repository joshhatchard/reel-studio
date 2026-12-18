#!/usr/bin/env python3
"""Reel Engine server. Stdlib only.

    PORT=8766 python3 serve.py
    ENGINE_DB=/tmp/test.db PORT=9001 python3 serve.py

Serves dist/ with SPA fallback (paths without a file extension get index.html so client
routes like /reels/script work on refresh) and a JSON API under /api backed by SQLite at
data/engine.db. Binds 0.0.0.0 on $PORT (default 8766).

To add a table for a new section, append a statement to MIGRATIONS. Each one runs once,
in order, and is recorded in the `migrations` table.
"""

from __future__ import annotations

import json
import os
import re
import sqlite3
import subprocess
import sys
import threading
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeout
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
DEFAULT_DB = ROOT / "data" / "engine.db"

# --------------------------------------------------------------------------- database

MIGRATIONS: list[tuple[str, str]] = [
    (
        "001_ideas",
        """
        CREATE TABLE ideas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            note TEXT NOT NULL DEFAULT '',
            tags TEXT NOT NULL DEFAULT '[]',
            status TEXT NOT NULL DEFAULT 'new',
            pinned INTEGER NOT NULL DEFAULT 0,
            source TEXT NOT NULL DEFAULT 'manual',
            batch TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX ideas_status ON ideas(status);
        """,
    ),
]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class Database:
    """One SQLite file, one lock. Fine for a single user."""

    def __init__(self, path: Path | str):
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(str(path), check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.lock = threading.Lock()
        self.migrate()

    def migrate(self) -> None:
        with self.lock, self.conn:
            self.conn.execute("CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)")
            done = {r[0] for r in self.conn.execute("SELECT name FROM migrations")}
            for name, sql in MIGRATIONS:
                if name not in done:
                    self.conn.executescript(f"BEGIN; {sql}; INSERT INTO migrations VALUES ('{name}', '{now_iso()}'); COMMIT;")

    def query(self, sql: str, args: tuple = ()) -> list[dict]:
        with self.lock:
            return [dict(r) for r in self.conn.execute(sql, args)]

    def execute(self, sql: str, args: tuple = ()) -> int:
        with self.lock, self.conn:
            return self.conn.execute(sql, args).lastrowid or 0


# --------------------------------------------------------------------------- ideas

STATUSES = ("new", "shortlisted", "dropped", "scripted")
SOURCES = ("manual", "ai")
TITLE_MAX, NOTE_MAX, TAG_MAX, TAGS_MAX = 200, 5000, 32, 12


class ApiError(Exception):
    def __init__(self, status: int, message: str, field: str | None = None):
        super().__init__(message)
        self.status, self.message, self.field = status, message, field


def row_to_idea(r: dict) -> dict:
    return {
        "id": r["id"],
        "title": r["title"],
        "note": r["note"],
        "tags": json.loads(r["tags"]),
        "status": r["status"],
        "pinned": bool(r["pinned"]),
        "source": r["source"],
        "batch": r["batch"],
        "created_at": r["created_at"],
        "updated_at": r["updated_at"],
    }


def clean_title(v) -> str:
    if not isinstance(v, str):
        raise ApiError(400, "title must be a string", "title")
    v = " ".join(v.split())
    if not v:
        raise ApiError(400, "title is required", "title")
    if len(v) > TITLE_MAX:
        raise ApiError(400, f"title must be at most {TITLE_MAX} characters", "title")
    return v


def clean_note(v) -> str:
    if v is None:
        return ""
    if not isinstance(v, str):
        raise ApiError(400, "note must be a string", "note")
    v = v.strip()
    if len(v) > NOTE_MAX:
        raise ApiError(400, f"note must be at most {NOTE_MAX} characters", "note")
    return v


def clean_tags(v) -> list[str]:
    if v is None:
        return []
    if not isinstance(v, list) or not all(isinstance(t, str) for t in v):
        raise ApiError(400, "tags must be a list of strings", "tags")
    out: list[str] = []
    for t in v:
        t = " ".join(t.strip().lower().lstrip("#").split())
        if not t:
            continue
        if len(t) > TAG_MAX:
            raise ApiError(400, f"each tag must be at most {TAG_MAX} characters", "tags")
        if t not in out:
            out.append(t)
    if len(out) > TAGS_MAX:
        raise ApiError(400, f"at most {TAGS_MAX} tags", "tags")
    return out


def clean_choice(v, field: str, choices: tuple[str, ...]) -> str:
    if v not in choices:
        raise ApiError(400, f"{field} must be one of: {', '.join(choices)}", field)
    return v


def clean_bool(v, field: str) -> bool:
    if not isinstance(v, bool):
        raise ApiError(400, f"{field} must be true or false", field)
    return v


class Ideas:
    FIELDS = ("title", "note", "tags", "status", "pinned")

    def __init__(self, db: Database):
        self.db = db

    def list(self) -> list[dict]:
        rows = self.db.query("SELECT * FROM ideas ORDER BY pinned DESC, created_at DESC, id DESC")
        return [row_to_idea(r) for r in rows]

    def get(self, idea_id: int) -> dict:
        rows = self.db.query("SELECT * FROM ideas WHERE id=?", (idea_id,))
        if not rows:
            raise ApiError(404, f"idea {idea_id} not found")
        return row_to_idea(rows[0])

    def create(self, body, source: str = "manual", batch: str | None = None) -> dict:
        if not isinstance(body, dict):
            raise ApiError(400, "body must be a JSON object")
        unknown = set(body) - set(self.FIELDS)
        if unknown:
            raise ApiError(400, f"unknown field: {sorted(unknown)[0]}", sorted(unknown)[0])
        title = clean_title(body.get("title"))
        note = clean_note(body.get("note"))
        tags = clean_tags(body.get("tags"))
        status = clean_choice(body.get("status", "new"), "status", STATUSES)
        pinned = clean_bool(body.get("pinned", False), "pinned")
        ts = now_iso()
        new_id = self.db.execute(
            "INSERT INTO ideas (title, note, tags, status, pinned, source, batch, created_at, updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?)",
            (title, note, json.dumps(tags), status, int(pinned), source, batch, ts, ts),
        )
        return self.get(new_id)

    def update(self, idea_id: int, body) -> dict:
        self.get(idea_id)
        if not isinstance(body, dict) or not body:
            raise ApiError(400, "body must be a JSON object with at least one field")
        unknown = set(body) - set(self.FIELDS)
        if unknown:
            raise ApiError(400, f"unknown field: {sorted(unknown)[0]}", sorted(unknown)[0])
        sets: dict[str, object] = {}
        if "title" in body:
            sets["title"] = clean_title(body["title"])
        if "note" in body:
            sets["note"] = clean_note(body["note"])
        if "tags" in body:
            sets["tags"] = json.dumps(clean_tags(body["tags"]))
        if "status" in body:
            sets["status"] = clean_choice(body["status"], "status", STATUSES)
        if "pinned" in body:
            sets["pinned"] = int(clean_bool(body["pinned"], "pinned"))
        sets["updated_at"] = now_iso()
        cols = ", ".join(f"{k}=?" for k in sets)
        self.db.execute(f"UPDATE ideas SET {cols} WHERE id=?", (*sets.values(), idea_id))
        return self.get(idea_id)

    def delete(self, idea_id: int) -> None:
        self.get(idea_id)
        self.db.execute("DELETE FROM ideas WHERE id=?", (idea_id,))

    def titles(self) -> list[str]:
        return [r["title"] for r in self.db.query("SELECT title FROM ideas ORDER BY id DESC LIMIT 300")]


# --------------------------------------------------------------------------- AI generate

STYLE_BRIEF = """\
Josh makes 30 to 40 second vertical comedy reels in the voice of a student founder: a uni student
trying to build a startup while juggling lectures, group projects, flatmates, money and investors.
An idea is a one-line hook that names the situation (who, where, what goes wrong), not a script.
Good: "When your group project partner pitches your startup idea back to you as his own".
Keep titles under 120 characters, plain, specific and funny. No emoji, no em dashes, no hashtags."""

GENERATE_TIMEOUT = 120.0
COUNT_DEFAULT, COUNT_MAX = 8, 15


class MacOffline(Exception):
    pass


class ClaudeFailed(Exception):
    pass


# A runner takes the prompt and a timeout and returns Claude's reply text.
Runner = Callable[[str, float], str]


def ssh_claude_runner(host: str = "mac", binary: str = "~/.local/bin/claude", model: str = "sonnet") -> Runner:
    """Run `claude -p` on the Mac over ssh, the same way Reel Studio's SshWorker does.

    The OAuth token is read on the Mac from ~/.claude-oauth-token, never copied here.
    The prompt goes on stdin so quoting is not a problem.
    """

    remote = (
        'export CLAUDE_CODE_OAUTH_TOKEN="$(cat "$HOME/.claude-oauth-token")"; '
        f"{binary.replace('~/', '$HOME/', 1)} -p --output-format json --max-turns 1 --model {model}"
    )

    def run(prompt: str, timeout: float) -> str:
        argv = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", host, remote]
        try:
            proc = subprocess.run(argv, input=prompt, capture_output=True, text=True, timeout=timeout)
        except subprocess.TimeoutExpired as e:
            raise ClaudeFailed(f"Claude took longer than {int(timeout)} s") from e
        except FileNotFoundError as e:
            raise MacOffline("ssh is not installed on this machine") from e
        if proc.returncode == 255:  # ssh itself failed: host down, asleep or unreachable
            raise MacOffline((proc.stderr or "").strip()[-300:])
        if proc.returncode != 0:
            raise ClaudeFailed(f"claude exited with {proc.returncode}: {(proc.stderr or proc.stdout)[-300:]}")
        return parse_envelope(proc.stdout)

    return run


def parse_envelope(output: str) -> str:
    """The `result` text from `claude -p --output-format json`."""
    for line in reversed(output.strip().splitlines()):
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            env = json.loads(line)
        except json.JSONDecodeError:
            continue
        if env.get("is_error") or env.get("subtype", "success") != "success":
            raise ClaudeFailed(f"claude reported an error: {str(env.get('result', env.get('subtype')))[:300]}")
        return str(env.get("result", ""))
    raise ClaudeFailed("claude output was not JSON")


def build_prompt(instruction: str, count: int, existing: list[str]) -> str:
    parts = [
        "You write comedy reel ideas.",
        "",
        "## Style",
        STYLE_BRIEF,
        "",
        f"## Task\nWrite {count} new ideas.",
    ]
    if instruction:
        parts.append(f"Direction from Josh: {instruction}")
    if existing:
        parts += ["", "## Existing ideas (do not repeat or closely paraphrase these)"]
        parts += [f"- {t}" for t in existing[:150]]
    parts += [
        "",
        "## Reply format",
        'Reply with only a JSON array, no commentary, no code fence. Each item: {"title": string, '
        '"note": string (one or two sentences on the angle or the beat that lands), "tags": [1 to 3 short lowercase strings]}.',
    ]
    return "\n".join(parts)


def parse_ideas_reply(text: str, count: int) -> list[dict]:
    """Validate Claude's reply into a list of {title, note, tags}. Raises ClaudeFailed."""
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.M)
    start, end = text.find("["), text.rfind("]")
    if start < 0 or end <= start:
        raise ClaudeFailed("Claude's reply had no JSON list")
    try:
        data = json.loads(text[start : end + 1])
    except json.JSONDecodeError as e:
        raise ClaudeFailed(f"Claude's reply was not valid JSON ({e.msg})") from e
    if not isinstance(data, list):
        raise ClaudeFailed("Claude's reply was not a list")
    out: list[dict] = []
    seen: set[str] = set()
    for item in data:
        if not isinstance(item, dict):
            continue
        try:
            title = clean_title(item.get("title"))
            note = clean_note(item.get("note"))
            tags = clean_tags(item.get("tags") if isinstance(item.get("tags"), list) else [])[:5]
        except ApiError:
            continue
        title = title.replace("—", ", ").replace("–", "-")
        if title.lower() in seen:
            continue
        seen.add(title.lower())
        out.append({"title": title, "note": note, "tags": tags})
    if not out:
        raise ClaudeFailed("Claude's reply had no usable ideas")
    return out[:count]


class Generator:
    def __init__(self, ideas: Ideas, runner: Runner, timeout: float = GENERATE_TIMEOUT):
        self.ideas = ideas
        self.runner = runner
        self.timeout = timeout
        self.pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="claude")

    def generate(self, body) -> dict:
        body = body or {}
        if not isinstance(body, dict):
            raise ApiError(400, "body must be a JSON object")
        instruction = body.get("prompt") or ""
        if not isinstance(instruction, str):
            raise ApiError(400, "prompt must be a string", "prompt")
        instruction = instruction.strip()[:1000]
        count = body.get("count", COUNT_DEFAULT)
        if isinstance(count, bool) or not isinstance(count, int) or not 1 <= count <= COUNT_MAX:
            raise ApiError(400, f"count must be a whole number from 1 to {COUNT_MAX}", "count")

        prompt = build_prompt(instruction, count, self.ideas.titles())
        future = self.pool.submit(self.runner, prompt, self.timeout)
        try:
            reply = future.result(timeout=self.timeout + 5)
        except MacOffline as e:
            raise ApiError(503, "Mac is offline") from e
        except FutureTimeout as e:
            raise ApiError(504, f"Claude took longer than {int(self.timeout)} s") from e
        except ClaudeFailed as e:
            raise ApiError(502, str(e)) from e
        try:
            items = parse_ideas_reply(reply, count)
        except ClaudeFailed as e:
            raise ApiError(502, str(e)) from e
        batch = f"ai-{now_iso()}"
        created = [self.ideas.create(item, source="ai", batch=batch) for item in items]
        return {"batch": batch, "ideas": created}


# --------------------------------------------------------------------------- HTTP

class App:
    def __init__(self, db: Database, runner: Runner | None = None, timeout: float = GENERATE_TIMEOUT):
        self.db = db
        self.ideas = Ideas(db)
        self.generator = Generator(self.ideas, runner or ssh_claude_runner(), timeout)

    def handle(self, method: str, path: str, body) -> tuple[int, object]:
        """Route an /api request. Returns (status, json payload)."""
        parts = [p for p in path.split("/") if p][1:]  # drop "api"
        if parts == ["health"] and method == "GET":
            return 200, {"ok": True}
        if parts[:1] == ["ideas"]:
            if parts == ["ideas"]:
                if method == "GET":
                    return 200, {"ideas": self.ideas.list()}
                if method == "POST":
                    return 201, self.ideas.create(body)
                raise ApiError(405, f"{method} not allowed on /api/ideas")
            if parts == ["ideas", "generate"]:
                if method == "POST":
                    return 201, self.generator.generate(body)
                raise ApiError(405, f"{method} not allowed on /api/ideas/generate")
            if len(parts) == 2:
                if not parts[1].isdigit():
                    raise ApiError(404, f"idea {parts[1]} not found")
                idea_id = int(parts[1])
                if method == "GET":
                    return 200, self.ideas.get(idea_id)
                if method == "PATCH":
                    return 200, self.ideas.update(idea_id, body)
                if method == "DELETE":
                    self.ideas.delete(idea_id)
                    return 200, {"deleted": idea_id}
                raise ApiError(405, f"{method} not allowed on /api/ideas/{idea_id}")
        raise ApiError(404, f"no API route for {method} {path}")


class Handler(SimpleHTTPRequestHandler):
    app: App  # set by make_server

    # ---- API
    def _api(self, method: str) -> None:
        path = urlsplit(self.path).path.rstrip("/")
        try:
            body = None
            length = int(self.headers.get("Content-Length") or 0)
            if length > 1_000_000:
                raise ApiError(413, "request body too large")
            if length:
                raw = self.rfile.read(length)
                try:
                    body = json.loads(raw)
                except (json.JSONDecodeError, UnicodeDecodeError) as e:
                    raise ApiError(400, "request body is not valid JSON") from e
            status, payload = self.app.handle(method, path, body)
        except ApiError as e:
            status, payload = e.status, {"error": e.message, **({"field": e.field} if e.field else {})}
        except Exception as e:  # never send an HTML error page to the client
            self.log_error("API error: %r", e)
            status, payload = 500, {"error": "internal server error"}
        data = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _is_api(self) -> bool:
        p = urlsplit(self.path).path
        return p == "/api" or p.startswith("/api/")

    def do_GET(self):
        if self._is_api():
            return self._api("GET")
        return super().do_GET()

    def do_HEAD(self):
        if self._is_api():
            return self._api("GET")
        return super().do_HEAD()

    def do_POST(self):
        self._api("POST") if self._is_api() else self.send_error(405)

    def do_PATCH(self):
        self._api("PATCH") if self._is_api() else self.send_error(405)

    def do_DELETE(self):
        self._api("DELETE") if self._is_api() else self.send_error(405)

    # ---- static + SPA fallback
    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        target = (DIST / path.lstrip("/")).resolve()
        inside = target == DIST or DIST in target.parents
        if not inside or (not target.exists() and not Path(path).suffix):
            self.path = "/index.html"
        return super().send_head()

    def end_headers(self):
        # Hashed assets can be cached forever; index.html and the API must always be fresh.
        if self.path.startswith("/assets/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def make_server(port: int, app: App, host: str = "0.0.0.0") -> ThreadingHTTPServer:
    handler = type("BoundHandler", (Handler,), {"app": app})
    return ThreadingHTTPServer((host, port), partial(handler, directory=str(DIST)))


def main() -> None:
    if not (DIST / "index.html").exists():
        sys.exit("dist/index.html not found. Run `npm run build` first.")
    port = int(os.environ.get("PORT", "8766"))
    db_path = Path(os.environ.get("ENGINE_DB", DEFAULT_DB))
    app = App(Database(db_path), ssh_claude_runner(host=os.environ.get("ENGINE_MAC_HOST", "mac")))
    server = make_server(port, app)
    print(f"Reel Engine on http://0.0.0.0:{port}/ (serving {DIST}, db {db_path})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
