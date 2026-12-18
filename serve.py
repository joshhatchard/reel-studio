#!/usr/bin/env python3
"""Reel Engine server. Stdlib only.

    PORT=8766 python3 serve.py
    ENGINE_DB=/tmp/test.db PORT=9001 python3 serve.py

Serves dist/ with SPA fallback (paths without a file extension get index.html so client
routes like /reels/3/script work on refresh) and a JSON API under /api backed by SQLite at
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

import script_prompt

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
    (
        "002_reels",
        """
        ALTER TABLE ideas ADD COLUMN reel_id INTEGER;
        CREATE TABLE reels (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            idea_id INTEGER,
            brief TEXT NOT NULL DEFAULT '',
            stages TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE script_versions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reel_id INTEGER NOT NULL,
            text TEXT NOT NULL DEFAULT '',
            source TEXT NOT NULL DEFAULT 'manual',
            note TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );
        CREATE INDEX script_versions_reel ON script_versions(reel_id, id);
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
        "reel_id": r.get("reel_id"),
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


# --------------------------------------------------------------------------- reels and scripts

STAGES = ("script", "voice", "storyboard", "render", "compare", "export")
STAGE_STATES = ("empty", "draft", "done")
SCRIPT_SOURCES = ("ai_generate", "ai_edit", "manual")
SCRIPT_MAX, BRIEF_MAX, INSTRUCTION_MAX = 20_000, 5000, 1000
COALESCE_SECONDS = 120  # rapid manual saves within this window update one version instead of adding


def parse_iso(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def clean_text(v, field: str, limit: int) -> str:
    if v is None:
        return ""
    if not isinstance(v, str):
        raise ApiError(400, f"{field} must be a string", field)
    if len(v) > limit:
        raise ApiError(400, f"{field} must be at most {limit} characters", field)
    return v


def normalise_script(text: str) -> str:
    """Trim each line's right edge and the script's ends; keep inner blank lines as the user typed them."""
    return "\n".join(ln.rstrip() for ln in text.replace("\r\n", "\n").split("\n")).strip("\n")


def default_stages() -> dict:
    return {s: "empty" for s in STAGES}


def row_to_version(r: dict) -> dict:
    return {k: r[k] for k in ("id", "reel_id", "text", "source", "note", "created_at")} | {
        "stats": script_prompt.script_stats(r["text"])
    }


class Reels:
    FIELDS = ("title", "brief", "stages")

    def __init__(self, db: Database, jobs: "ScriptJobs | None" = None):
        self.db = db
        self.jobs = jobs

    # ---- reads
    def _latest(self, reel_id: int) -> dict | None:
        rows = self.db.query("SELECT * FROM script_versions WHERE reel_id=? ORDER BY id DESC LIMIT 1", (reel_id,))
        return rows[0] if rows else None

    def _serialise(self, r: dict, latest: dict | None) -> dict:
        text = latest["text"] if latest else ""
        first = next((ln.strip() for ln in text.splitlines() if ln.strip()), "")
        stages = default_stages() | json.loads(r["stages"] or "{}")
        return {
            "id": r["id"],
            "title": r["title"],
            "idea_id": r["idea_id"],
            "brief": r["brief"],
            "stages": stages,
            "first_line": first,
            "script_stats": script_prompt.script_stats(text),
            "script_status": self.jobs.status(r["id"]) if self.jobs else {"status": "idle"},
            "created_at": r["created_at"],
            "updated_at": r["updated_at"],
        }

    def list(self) -> list[dict]:
        rows = self.db.query("SELECT * FROM reels ORDER BY updated_at DESC, id DESC")
        latest = {
            v["reel_id"]: v
            for v in self.db.query(
                "SELECT * FROM script_versions WHERE id IN (SELECT MAX(id) FROM script_versions GROUP BY reel_id)"
            )
        }
        return [self._serialise(r, latest.get(r["id"])) for r in rows]

    def row(self, reel_id: int) -> dict:
        rows = self.db.query("SELECT * FROM reels WHERE id=?", (reel_id,))
        if not rows:
            raise ApiError(404, f"reel {reel_id} not found")
        return rows[0]

    def get(self, reel_id: int) -> dict:
        return self._serialise(self.row(reel_id), self._latest(reel_id))

    # ---- writes
    def _clean_stages(self, v, current: dict) -> dict:
        if not isinstance(v, dict):
            raise ApiError(400, "stages must be an object", "stages")
        out = dict(current)
        for k, state in v.items():
            if k not in STAGES:
                raise ApiError(400, f"unknown stage: {k}", "stages")
            out[k] = clean_choice(state, "stages", STAGE_STATES)
        return out

    def create(self, body=None, idea_id: int | None = None) -> dict:
        body = body or {}
        if not isinstance(body, dict):
            raise ApiError(400, "body must be a JSON object")
        unknown = set(body) - {"title", "brief"}
        if unknown:
            raise ApiError(400, f"unknown field: {sorted(unknown)[0]}", sorted(unknown)[0])
        title = clean_title(body["title"]) if "title" in body else "Untitled reel"
        brief = clean_text(body.get("brief"), "brief", BRIEF_MAX).strip()
        ts = now_iso()
        new_id = self.db.execute(
            "INSERT INTO reels (title, idea_id, brief, stages, created_at, updated_at) VALUES (?,?,?,?,?,?)",
            (title, idea_id, brief, json.dumps(default_stages()), ts, ts),
        )
        return self.get(new_id)

    def update(self, reel_id: int, body) -> dict:
        r = self.row(reel_id)
        if not isinstance(body, dict) or not body:
            raise ApiError(400, "body must be a JSON object with at least one field")
        unknown = set(body) - set(self.FIELDS)
        if unknown:
            raise ApiError(400, f"unknown field: {sorted(unknown)[0]}", sorted(unknown)[0])
        sets: dict[str, object] = {}
        if "title" in body:
            sets["title"] = clean_title(body["title"])
        if "brief" in body:
            sets["brief"] = clean_text(body["brief"], "brief", BRIEF_MAX).strip()
        if "stages" in body:
            current = default_stages() | json.loads(r["stages"] or "{}")
            sets["stages"] = json.dumps(self._clean_stages(body["stages"], current))
        sets["updated_at"] = now_iso()
        cols = ", ".join(f"{k}=?" for k in sets)
        self.db.execute(f"UPDATE reels SET {cols} WHERE id=?", (*sets.values(), reel_id))
        return self.get(reel_id)

    def delete(self, reel_id: int) -> None:
        self.row(reel_id)
        self.db.execute("DELETE FROM script_versions WHERE reel_id=?", (reel_id,))
        self.db.execute("UPDATE ideas SET reel_id=NULL WHERE reel_id=?", (reel_id,))
        self.db.execute("DELETE FROM reels WHERE id=?", (reel_id,))

    def duplicate(self, reel_id: int) -> dict:
        r = self.row(reel_id)
        latest = self._latest(reel_id)
        title = r["title"] if len(r["title"]) > TITLE_MAX - 5 else f"{r['title']} copy"
        ts = now_iso()
        new_id = self.db.execute(
            "INSERT INTO reels (title, idea_id, brief, stages, created_at, updated_at) VALUES (?,?,?,?,?,?)",
            (title, None, r["brief"], r["stages"], ts, ts),
        )
        if latest:
            self.db.execute(
                "INSERT INTO script_versions (reel_id, text, source, note, created_at) VALUES (?,?,?,?,?)",
                (new_id, latest["text"], "manual", "Duplicated from " + r["title"], ts),
            )
        return self.get(new_id)

    def touch(self, reel_id: int, script_text: str | None = None) -> None:
        """Bump updated_at; keep the script stage in step with whether there is any text."""
        r = self.row(reel_id)
        stages = default_stages() | json.loads(r["stages"] or "{}")
        if script_text is not None:
            if not script_text.strip():
                stages["script"] = "empty"
            elif stages["script"] == "empty":
                stages["script"] = "draft"
        self.db.execute("UPDATE reels SET stages=?, updated_at=? WHERE id=?", (json.dumps(stages), now_iso(), reel_id))

    # ---- script versions
    def script(self, reel_id: int) -> dict:
        self.row(reel_id)
        latest = self._latest(reel_id)
        text = latest["text"] if latest else ""
        return {
            "reel_id": reel_id,
            "text": text,
            "version": row_to_version(latest) if latest else None,
            "stats": script_prompt.script_stats(text),
            "status": self.jobs.status(reel_id) if self.jobs else {"status": "idle"},
        }

    def versions(self, reel_id: int) -> list[dict]:
        self.row(reel_id)
        rows = self.db.query("SELECT * FROM script_versions WHERE reel_id=? ORDER BY id DESC LIMIT 200", (reel_id,))
        return [row_to_version(r) for r in rows]

    def add_version(self, reel_id: int, text: str, source: str, note: str = "") -> dict:
        new_id = self.db.execute(
            "INSERT INTO script_versions (reel_id, text, source, note, created_at) VALUES (?,?,?,?,?)",
            (reel_id, text, source, note, now_iso()),
        )
        self.touch(reel_id, text)
        return row_to_version(self.db.query("SELECT * FROM script_versions WHERE id=?", (new_id,))[0])

    def save_script(self, reel_id: int, body) -> dict:
        """Autosave. A manual save within COALESCE_SECONDS of the last plain manual version updates it."""
        self.row(reel_id)
        if not isinstance(body, dict) or "text" not in body:
            raise ApiError(400, "body must be a JSON object with text", "text")
        text = normalise_script(clean_text(body["text"], "text", SCRIPT_MAX))
        latest = self._latest(reel_id)
        if (latest and latest["text"] == text) or (not latest and not text):
            return {**self.script(reel_id), "coalesced": False, "changed": False}
        age = (datetime.now(timezone.utc) - parse_iso(latest["created_at"])).total_seconds() if latest else None
        # Notes mark versions that should stay as they are (restores, duplicates), so typing starts a new one.
        coalesce = bool(latest and latest["source"] == "manual" and not latest["note"] and age < COALESCE_SECONDS)
        if coalesce:
            self.db.execute("UPDATE script_versions SET text=? WHERE id=?", (text, latest["id"]))
            self.touch(reel_id, text)
        else:
            self.add_version(reel_id, text, "manual")
        return {**self.script(reel_id), "coalesced": coalesce, "changed": True}

    def restore(self, reel_id: int, body) -> dict:
        self.row(reel_id)
        vid = body.get("version_id") if isinstance(body, dict) else None
        if isinstance(vid, bool) or not isinstance(vid, int):
            raise ApiError(400, "version_id must be a number", "version_id")
        rows = self.db.query("SELECT * FROM script_versions WHERE id=? AND reel_id=?", (vid, reel_id))
        if not rows:
            raise ApiError(404, f"version {vid} not found for reel {reel_id}")
        old = rows[0]
        latest = self._latest(reel_id)
        if latest and latest["id"] != old["id"]:
            when = parse_iso(old["created_at"]).astimezone().strftime("%d %b %H:%M")
            self.add_version(reel_id, old["text"], "manual", f"Restored version from {when}")
        return self.script(reel_id)


SCRIPT_TIMEOUT = 120.0
OFFLINE_MESSAGE = "Mac is offline. Wake the Mac or check ssh mac, then retry."


class ScriptJobs:
    """Script generation in background threads, revisions inline. One retry on an unusable reply."""

    def __init__(self, db: Database, runner: Runner, timeout: float = SCRIPT_TIMEOUT):
        self.db = db
        self.runner = runner
        self.timeout = timeout
        self.reels = Reels(db, self)
        self.lock = threading.Lock()
        self.state: dict[int, dict] = {}
        self.threads: dict[int, threading.Thread] = {}

    def status(self, reel_id: int) -> dict:
        with self.lock:
            return dict(self.state.get(reel_id) or {"status": "idle"})

    def _set(self, reel_id: int, **state) -> None:
        with self.lock:
            if state.get("status") == "idle":
                self.state.pop(reel_id, None)
            else:
                self.state[reel_id] = state

    def busy(self, reel_id: int) -> bool:
        return self.status(reel_id)["status"] == "generating"

    def _run_validated(self, prompt: str) -> str:
        """Call Claude, validate, and retry once with the reason if the reply is unusable."""
        reply = self.runner(prompt, self.timeout)
        try:
            return script_prompt.parse_script_reply(reply)
        except script_prompt.BadScript as first:
            reply = self.runner(prompt + script_prompt.retry_note(str(first)), self.timeout)
            try:
                return script_prompt.parse_script_reply(reply)
            except script_prompt.BadScript as second:
                raise ClaudeFailed(f"Claude's script was not usable ({second})") from second

    # ---- generate (background)
    def start_generate(self, reel_id: int) -> dict:
        r = self.reels.row(reel_id)
        with self.lock:
            if (self.state.get(reel_id) or {}).get("status") == "generating":
                raise ApiError(409, "a script is already being generated for this reel")
            self.state[reel_id] = {"status": "generating", "started_at": now_iso()}
        prompt = script_prompt.build_generate_prompt(r["brief"], r["title"])
        t = threading.Thread(target=self._generate, args=(reel_id, prompt), daemon=True, name=f"script-{reel_id}")
        self.threads[reel_id] = t
        t.start()
        return self.status(reel_id)

    def _generate(self, reel_id: int, prompt: str) -> None:
        try:
            text = self._run_validated(prompt)
            try:
                self.reels.row(reel_id)
            except ApiError:
                return self._set(reel_id, status="idle")  # deleted while generating
            self.reels.add_version(reel_id, text, "ai_generate", "Generated from the brief")
            self._set(reel_id, status="idle")
        except MacOffline:
            self._set(reel_id, status="failed", kind="offline", message=OFFLINE_MESSAGE, at=now_iso())
        except ClaudeFailed as e:
            self._set(reel_id, status="failed", kind="error", message=str(e), at=now_iso())
        except Exception as e:  # never let the thread die silently
            self._set(reel_id, status="failed", kind="error", message=f"Generation crashed: {e!r}"[:300], at=now_iso())

    def wait(self, reel_id: int, timeout: float = 5.0) -> None:
        """For tests: block until the background generation for this reel ends."""
        t = self.threads.get(reel_id)
        if t:
            t.join(timeout)

    # ---- revise (inline)
    def revise(self, reel_id: int, body) -> dict:
        r = self.reels.row(reel_id)
        if not isinstance(body, dict):
            raise ApiError(400, "body must be a JSON object")
        instruction = clean_text(body.get("instruction"), "instruction", INSTRUCTION_MAX).strip()
        if not instruction:
            raise ApiError(400, "instruction is required", "instruction")
        if self.busy(reel_id):
            raise ApiError(409, "wait for the script to finish generating")
        # The client may send the text on screen, so an edit that has not autosaved yet is revised too.
        if "text" in body:
            self.reels.save_script(reel_id, {"text": body["text"]})
        current = self.reels.script(reel_id)
        if not current["text"].strip():
            raise ApiError(400, "the script is empty, generate or write one first", "instruction")
        prompt = script_prompt.build_revise_prompt(current["text"], instruction, r["brief"])
        try:
            text = self._run_validated(prompt)
        except MacOffline as e:
            raise ApiError(503, "Mac is offline") from e
        except ClaudeFailed as e:
            raise ApiError(502, str(e)) from e
        previous_id = current["version"]["id"] if current["version"] else None
        if text == current["text"]:
            return {**current, "previous_version_id": previous_id, "unchanged": True}
        self.reels.add_version(reel_id, text, "ai_edit", instruction[:300])
        return {**self.reels.script(reel_id), "previous_version_id": previous_id, "unchanged": False}


def send_to_script(ideas: Ideas, jobs: ScriptJobs, idea_id: int) -> dict:
    """Create a reel from an idea, link both ways, mark the idea scripted and start generating."""
    idea = ideas.get(idea_id)
    if idea.get("reel_id"):
        try:
            return {"reel": jobs.reels.get(idea["reel_id"]), "idea": idea, "existing": True}
        except ApiError:
            pass  # the linked reel was deleted, make a new one
    brief = idea["title"] + (f"\n\n{idea['note']}" if idea["note"] else "")
    reel = jobs.reels.create({"title": idea["title"], "brief": brief[:BRIEF_MAX]}, idea_id=idea_id)
    ideas.db.execute(
        "UPDATE ideas SET reel_id=?, status='scripted', updated_at=? WHERE id=?", (reel["id"], now_iso(), idea_id)
    )
    jobs.start_generate(reel["id"])
    return {"reel": jobs.reels.get(reel["id"]), "idea": ideas.get(idea_id), "existing": False}


# --------------------------------------------------------------------------- HTTP

class App:
    def __init__(self, db: Database, runner: Runner | None = None, timeout: float = GENERATE_TIMEOUT):
        self.db = db
        self.ideas = Ideas(db)
        runner = runner or ssh_claude_runner()
        self.generator = Generator(self.ideas, runner, timeout)
        self.scripts = ScriptJobs(db, runner, timeout)
        self.reels = self.scripts.reels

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
            if len(parts) == 3 and parts[2] == "send-to-script" and parts[1].isdigit():
                if method == "POST":
                    return 201, send_to_script(self.ideas, self.scripts, int(parts[1]))
                raise ApiError(405, f"{method} not allowed on {path}")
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
        if parts[:1] == ["reels"]:
            return self.handle_reels(method, path, parts[1:], body)
        raise ApiError(404, f"no API route for {method} {path}")

    def handle_reels(self, method: str, path: str, rest: list[str], body) -> tuple[int, object]:
        def nope():
            return ApiError(405, f"{method} not allowed on {path}")

        if not rest:
            if method == "GET":
                return 200, {"reels": self.reels.list()}
            if method == "POST":
                return 201, self.reels.create(body)
            raise nope()
        if not rest[0].isdigit():
            raise ApiError(404, f"reel {rest[0]} not found")
        reel_id, sub = int(rest[0]), rest[1:]
        if not sub:
            if method == "GET":
                return 200, self.reels.get(reel_id)
            if method == "PATCH":
                return 200, self.reels.update(reel_id, body)
            if method == "DELETE":
                self.reels.delete(reel_id)
                return 200, {"deleted": reel_id}
            raise nope()
        if sub == ["duplicate"]:
            if method == "POST":
                return 201, self.reels.duplicate(reel_id)
            raise nope()
        if sub == ["script"]:
            if method == "GET":
                return 200, self.reels.script(reel_id)
            if method == "PUT":
                return 200, self.reels.save_script(reel_id, body)
            raise nope()
        if sub[:1] == ["script"] and len(sub) == 2:
            action = sub[1]
            if action == "versions" and method == "GET":
                return 200, {"versions": self.reels.versions(reel_id)}
            if action == "status" and method == "GET":
                self.reels.row(reel_id)
                return 200, self.scripts.status(reel_id)
            if action == "restore" and method == "POST":
                return 200, self.reels.restore(reel_id, body)
            if action == "generate" and method == "POST":
                return 202, self.scripts.start_generate(reel_id)
            if action == "revise" and method == "POST":
                return 200, self.scripts.revise(reel_id, body)
            if action in ("versions", "status", "restore", "generate", "revise"):
                raise nope()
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

    def do_PUT(self):
        self._api("PUT") if self._is_api() else self.send_error(405)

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
