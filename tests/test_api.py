"""API tests against a real server on a free port, with a fake Claude runner."""

from __future__ import annotations

import json
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import serve  # noqa: E402


class FakeRunner:
    def __init__(self):
        self.reply: str | Exception = "[]"
        self.prompts: list[str] = []
        self.delay = 0.0

    def __call__(self, prompt: str, timeout: float) -> str:
        self.prompts.append(prompt)
        if self.delay:
            time.sleep(self.delay)
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


@pytest.fixture
def runner():
    return FakeRunner()


@pytest.fixture
def server(tmp_path, runner):
    app = serve.App(serve.Database(tmp_path / "data" / "engine.db"), runner, timeout=1.0)
    srv = serve.make_server(0, app, host="127.0.0.1")
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    yield f"http://127.0.0.1:{srv.server_address[1]}"
    srv.shutdown()
    srv.server_close()


def call(base: str, method: str, path: str, body=None, raw: bytes | None = None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(base + path, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read()), r.headers.get("Content-Type")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read()), e.headers.get("Content-Type")


# --------------------------------------------------------------------------- CRUD

def test_db_created_with_migrations(tmp_path):
    db = serve.Database(tmp_path / "x" / "engine.db")
    assert (tmp_path / "x" / "engine.db").exists()
    names = [r["name"] for r in db.query("SELECT name FROM migrations")]
    assert names == ["001_ideas", "002_reels"]
    serve.Database(tmp_path / "x" / "engine.db")  # second open does not re-run migrations


def test_crud_roundtrip(server):
    status, body, ctype = call(server, "GET", "/api/ideas")
    assert status == 200 and body == {"ideas": []} and ctype.startswith("application/json")

    status, idea, _ = call(server, "POST", "/api/ideas", {"title": "  Group  project  chaos ", "tags": ["Uni", "#uni", "design"]})
    assert status == 201
    assert idea["title"] == "Group project chaos"
    assert idea["tags"] == ["uni", "design"]
    assert idea["status"] == "new" and idea["pinned"] is False and idea["source"] == "manual"
    assert idea["note"] == "" and idea["created_at"] == idea["updated_at"]

    status, upd, _ = call(server, "PATCH", f"/api/ideas/{idea['id']}", {"status": "shortlisted", "pinned": True, "note": "the beat"})
    assert status == 200
    assert upd["status"] == "shortlisted" and upd["pinned"] is True and upd["note"] == "the beat"
    assert upd["title"] == "Group project chaos"
    assert upd["updated_at"] >= idea["updated_at"]

    call(server, "POST", "/api/ideas", {"title": "Second"})
    _, listing, _ = call(server, "GET", "/api/ideas")
    assert [i["title"] for i in listing["ideas"]] == ["Group project chaos", "Second"]  # pinned first

    status, body, _ = call(server, "DELETE", f"/api/ideas/{idea['id']}")
    assert status == 200 and body == {"deleted": idea["id"]}
    _, listing, _ = call(server, "GET", "/api/ideas")
    assert [i["title"] for i in listing["ideas"]] == ["Second"]


def test_404s(server):
    for method, body in (("GET", None), ("PATCH", {"title": "x"}), ("DELETE", None)):
        status, err, _ = call(server, method, "/api/ideas/999", body)
        assert status == 404 and err["error"] == "idea 999 not found"
    status, err, ctype = call(server, "GET", "/api/nope")
    assert status == 404 and "error" in err and ctype.startswith("application/json")
    status, _, _ = call(server, "GET", "/api/ideas/abc")
    assert status == 404


@pytest.mark.parametrize(
    "body, field",
    [
        ({}, "title"),
        ({"title": "   "}, "title"),
        ({"title": 5}, "title"),
        ({"title": "x" * 201}, "title"),
        ({"title": "ok", "note": 3}, "note"),
        ({"title": "ok", "tags": "a,b"}, "tags"),
        ({"title": "ok", "tags": ["x" * 33]}, "tags"),
        ({"title": "ok", "status": "done"}, "status"),
        ({"title": "ok", "pinned": "yes"}, "pinned"),
        ({"title": "ok", "colour": "red"}, "colour"),
    ],
)
def test_create_validation(server, body, field):
    status, err, _ = call(server, "POST", "/api/ideas", body)
    assert status == 400
    assert err["field"] == field and err["error"]


def test_patch_validation(server):
    _, idea, _ = call(server, "POST", "/api/ideas", {"title": "x"})
    status, err, _ = call(server, "PATCH", f"/api/ideas/{idea['id']}", {})
    assert status == 400
    status, err, _ = call(server, "PATCH", f"/api/ideas/{idea['id']}", {"title": ""})
    assert status == 400 and err["field"] == "title"
    status, err, _ = call(server, "PATCH", f"/api/ideas/{idea['id']}", {"status": "maybe"})
    assert status == 400 and err["field"] == "status"


def test_bad_json_body(server):
    status, err, _ = call(server, "POST", "/api/ideas", raw=b"{not json")
    assert status == 400 and err["error"] == "request body is not valid JSON"
    status, err, _ = call(server, "POST", "/api/ideas", ["a list"])
    assert status == 400


def test_method_not_allowed(server):
    status, err, _ = call(server, "PATCH", "/api/ideas", {"title": "x"})
    assert status == 405 and "error" in err


def test_spa_fallback_still_works(server):
    if not (serve.DIST / "index.html").exists():
        pytest.skip("dist not built")
    with urllib.request.urlopen(server + "/reels/script") as r:
        assert r.status == 200 and b"<div id=\"root\">" in r.read()


# --------------------------------------------------------------------------- generate

GOOD = json.dumps([
    {"title": "When your cofounder is also your flatmate and owes rent", "note": "Rent as equity.", "tags": ["flatmates", "money"]},
    {"title": "Pitching to investors between two lectures", "note": "", "tags": ["investors"]},
    {"title": "Pitching to investors between two lectures", "note": "dupe", "tags": []},
    {"title": "", "note": "no title, dropped"},
    "not an object",
])


def test_generate_success(server, runner):
    call(server, "POST", "/api/ideas", {"title": "Existing idea about tutors"})
    runner.reply = "Here you go:\n```json\n" + GOOD + "\n```"
    status, body, _ = call(server, "POST", "/api/ideas/generate", {"prompt": "startup cringe", "count": 5})
    assert status == 201
    titles = [i["title"] for i in body["ideas"]]
    assert titles == ["When your cofounder is also your flatmate and owes rent", "Pitching to investors between two lectures"]
    assert all(i["source"] == "ai" and i["batch"] == body["batch"] for i in body["ideas"])
    assert body["ideas"][0]["tags"] == ["flatmates", "money"]
    prompt = runner.prompts[0]
    assert "startup cringe" in prompt and "Existing idea about tutors" in prompt and "Write 5 new ideas" in prompt
    assert "student founder" in prompt
    _, listing, _ = call(server, "GET", "/api/ideas")
    assert len(listing["ideas"]) == 3


def test_generate_caps_to_count(server, runner):
    runner.reply = json.dumps([{"title": f"Idea {i}", "note": "", "tags": []} for i in range(10)])
    status, body, _ = call(server, "POST", "/api/ideas/generate", {"count": 3})
    assert status == 201 and len(body["ideas"]) == 3
    assert "Write 3 new ideas" in runner.prompts[0]


def test_generate_default_count(server, runner):
    runner.reply = json.dumps([{"title": "One", "note": "", "tags": []}])
    status, _, _ = call(server, "POST", "/api/ideas/generate")
    assert status == 201
    assert "Write 8 new ideas" in runner.prompts[0]


@pytest.mark.parametrize("count", [0, 16, "8", 2.5, True])
def test_generate_bad_count(server, runner, count):
    status, err, _ = call(server, "POST", "/api/ideas/generate", {"count": count})
    assert status == 400 and err["field"] == "count"
    assert runner.prompts == []


@pytest.mark.parametrize("reply", ["sorry, I can't", "[{\"title\": \"x\",]", "{\"title\": \"an object\"}", "[]", "[{\"note\": \"no title\"}]"])
def test_generate_bad_json(server, runner, reply):
    runner.reply = reply
    status, err, _ = call(server, "POST", "/api/ideas/generate", {"count": 3})
    assert status == 502 and err["error"]
    _, listing, _ = call(server, "GET", "/api/ideas")
    assert listing["ideas"] == []


def test_generate_mac_offline(server, runner):
    runner.reply = serve.MacOffline("ssh: connect to host mac port 22: Operation timed out")
    status, err, _ = call(server, "POST", "/api/ideas/generate", {})
    assert status == 503 and err["error"] == "Mac is offline"


def test_generate_claude_failed(server, runner):
    runner.reply = serve.ClaudeFailed("claude exited with 1: not logged in")
    status, err, _ = call(server, "POST", "/api/ideas/generate", {})
    assert status == 502 and "not logged in" in err["error"]


def test_generate_timeout(server, runner):
    runner.delay = 7.0  # server timeout is 1 s, plus 5 s grace
    runner.reply = "[]"
    status, err, _ = call(server, "POST", "/api/ideas/generate", {})
    assert status == 504 and "longer than" in err["error"]


# --------------------------------------------------------------------------- ssh runner

def test_ssh_runner_offline(monkeypatch):
    class P:
        returncode, stdout, stderr = 255, "", "ssh: Could not resolve hostname mac"

    seen = {}

    def fake_run(argv, **kw):
        seen["argv"], seen["input"] = argv, kw["input"]
        return P()

    monkeypatch.setattr(serve.subprocess, "run", fake_run)
    with pytest.raises(serve.MacOffline):
        serve.ssh_claude_runner()("hello", 10)
    assert seen["argv"][:5] == ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8"]
    assert seen["argv"][5] == "mac"
    assert ".claude-oauth-token" in seen["argv"][6] and "$HOME/.local/bin/claude -p" in seen["argv"][6]
    assert "--model sonnet" in seen["argv"][6]
    assert seen["input"] == "hello"


def test_ssh_runner_parses_envelope(monkeypatch):
    class P:
        returncode, stderr = 0, ""
        stdout = json.dumps({"type": "result", "subtype": "success", "is_error": False, "result": "[1]"})

    monkeypatch.setattr(serve.subprocess, "run", lambda argv, **kw: P())
    assert serve.ssh_claude_runner()("x", 10) == "[1]"
