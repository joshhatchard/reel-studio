"""Reels and Script API tests against a real server, with a fake Claude runner."""

from __future__ import annotations

import sys
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import script_prompt  # noqa: E402
import serve  # noqa: E402
from test_api import FakeRunner, call  # noqa: E402

GOOD = """Your flatmate asks what your startup does.
You say it's an app for group projects.
He says "so like a group chat."
You explain it for twenty minutes.
He says "so like a group chat."
You go to your room and rename the company."""


class SeqRunner(FakeRunner):
    """Replies with each item of `replies` in turn (the last one repeats)."""

    def __init__(self):
        super().__init__()
        self.replies: list = []

    def __call__(self, prompt: str, timeout: float) -> str:
        if self.replies:
            self.reply = self.replies.pop(0) if len(self.replies) > 1 else self.replies[0]
        return super().__call__(prompt, timeout)


@pytest.fixture
def runner():
    r = SeqRunner()
    r.reply = GOOD
    return r


@pytest.fixture
def ctx(tmp_path, runner):
    app = serve.App(serve.Database(tmp_path / "engine.db"), runner, timeout=1.0)
    srv = serve.make_server(0, app, host="127.0.0.1")
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    yield base, app
    srv.shutdown()
    srv.server_close()


def new_reel(base, **body):
    status, reel, _ = call(base, "POST", "/api/reels", body)
    assert status == 201
    return reel


def age_last_version(app, reel_id, seconds):
    old = (datetime.now(timezone.utc) - timedelta(seconds=seconds)).isoformat().replace("+00:00", "Z")
    app.db.execute(
        "UPDATE script_versions SET created_at=? WHERE id=(SELECT MAX(id) FROM script_versions WHERE reel_id=?)",
        (old, reel_id),
    )


# --------------------------------------------------------------------------- CRUD

def test_reels_crud(ctx):
    base, _ = ctx
    assert call(base, "GET", "/api/reels")[1] == {"reels": []}
    reel = new_reel(base)
    assert reel["title"] == "Untitled reel" and reel["idea_id"] is None and reel["brief"] == ""
    assert reel["stages"] == {s: "empty" for s in serve.STAGES}
    assert reel["script_stats"] == {"lines": 0, "words": 0, "seconds": 0.0}
    assert reel["script_status"] == {"status": "idle"}

    status, upd, _ = call(base, "PATCH", f"/api/reels/{reel['id']}", {"title": "  Flatmate  pitch ", "brief": "b"})
    assert status == 200 and upd["title"] == "Flatmate pitch" and upd["brief"] == "b"
    status, upd, _ = call(base, "PATCH", f"/api/reels/{reel['id']}", {"stages": {"script": "done"}})
    assert upd["stages"]["script"] == "done" and upd["stages"]["voice"] == "empty"

    for bad, field in (({"title": ""}, "title"), ({"stages": {"nope": "done"}}, "stages"),
                       ({"stages": {"voice": "great"}}, "stages"), ({"colour": 1}, "colour")):
        status, err, _ = call(base, "PATCH", f"/api/reels/{reel['id']}", bad)
        assert status == 400 and err["field"] == field

    second = new_reel(base, title="Second")
    listing = call(base, "GET", "/api/reels")[1]["reels"]
    assert [r["title"] for r in listing] == ["Second", "Flatmate pitch"]  # most recently updated first

    assert call(base, "GET", f"/api/reels/{second['id']}")[1]["title"] == "Second"
    assert call(base, "DELETE", f"/api/reels/{second['id']}")[:2] == (200, {"deleted": second["id"]})
    assert call(base, "GET", f"/api/reels/{second['id']}")[0] == 404
    assert call(base, "GET", "/api/reels/abc")[0] == 404
    assert call(base, "PUT", "/api/reels")[0] == 405


def test_duplicate_copies_script_and_stages(ctx):
    base, _ = ctx
    reel = new_reel(base, title="Original", brief="the brief")
    call(base, "PUT", f"/api/reels/{reel['id']}/script", {"text": "line one\nline two"})
    status, dup, _ = call(base, "POST", f"/api/reels/{reel['id']}/duplicate")
    assert status == 201 and dup["id"] != reel["id"]
    assert dup["title"] == "Original copy" and dup["brief"] == "the brief" and dup["idea_id"] is None
    assert dup["first_line"] == "line one" and dup["stages"]["script"] == "draft"
    versions = call(base, "GET", f"/api/reels/{dup['id']}/script/versions")[1]["versions"]
    assert len(versions) == 1 and versions[0]["note"] == "Duplicated from Original"


def test_delete_unlinks_idea(ctx):
    base, app = ctx
    _, idea, _ = call(base, "POST", "/api/ideas", {"title": "Idea"})
    reel_id = call(base, "POST", f"/api/ideas/{idea['id']}/send-to-script")[1]["reel"]["id"]
    app.scripts.wait(reel_id)
    call(base, "DELETE", f"/api/reels/{reel_id}")
    assert call(base, "GET", f"/api/ideas/{idea['id']}")[1]["reel_id"] is None
    assert call(base, "GET", f"/api/reels/{reel_id}/script/versions")[0] == 404


# --------------------------------------------------------------------------- send to script

def test_send_to_script_flow(ctx, runner):
    base, app = ctx
    _, idea, _ = call(base, "POST", "/api/ideas", {"title": "Flatmate asks what the startup does", "note": "He never gets it"})
    status, res, _ = call(base, "POST", f"/api/ideas/{idea['id']}/send-to-script")
    assert status == 201 and res["existing"] is False
    reel = res["reel"]
    assert reel["title"] == idea["title"] and reel["idea_id"] == idea["id"]
    assert reel["brief"] == "Flatmate asks what the startup does\n\nHe never gets it"
    assert res["idea"]["status"] == "scripted" and res["idea"]["reel_id"] == reel["id"]

    app.scripts.wait(reel["id"])
    assert call(base, "GET", f"/api/reels/{reel['id']}/script/status")[1] == {"status": "idle"}
    script = call(base, "GET", f"/api/reels/{reel['id']}/script")[1]
    assert script["text"] == GOOD and script["version"]["source"] == "ai_generate"
    assert script["stats"]["lines"] == 6
    assert "He never gets it" in runner.prompts[0] and "one spoken line per line" in runner.prompts[0]
    assert call(base, "GET", f"/api/reels/{reel['id']}")[1]["stages"]["script"] == "draft"

    # Sending again opens the same reel instead of making another
    status, again, _ = call(base, "POST", f"/api/ideas/{idea['id']}/send-to-script")
    assert again["existing"] is True and again["reel"]["id"] == reel["id"]
    assert len(call(base, "GET", "/api/reels")[1]["reels"]) == 1
    assert call(base, "POST", "/api/ideas/999/send-to-script")[0] == 404


def test_send_returns_before_generation_finishes(ctx, runner):
    base, app = ctx
    runner.delay = 0.5
    _, idea, _ = call(base, "POST", "/api/ideas", {"title": "Slow one"})
    _, res, _ = call(base, "POST", f"/api/ideas/{idea['id']}/send-to-script")
    rid = res["reel"]["id"]
    assert res["reel"]["script_status"]["status"] == "generating"
    assert call(base, "GET", f"/api/reels/{rid}/script/status")[1]["status"] == "generating"
    assert call(base, "POST", f"/api/reels/{rid}/script/generate")[0] == 409
    assert call(base, "POST", f"/api/reels/{rid}/script/revise", {"instruction": "x"})[0] == 409
    app.scripts.wait(rid)
    assert call(base, "GET", f"/api/reels/{rid}/script/status")[1]["status"] == "idle"


def test_mac_offline_keeps_reel_and_retry_works(ctx, runner):
    base, app = ctx
    runner.reply = serve.MacOffline("ssh: Could not resolve hostname")
    _, idea, _ = call(base, "POST", "/api/ideas", {"title": "Offline idea"})
    rid = call(base, "POST", f"/api/ideas/{idea['id']}/send-to-script")[1]["reel"]["id"]
    app.scripts.wait(rid)
    status = call(base, "GET", f"/api/reels/{rid}/script/status")[1]
    assert status["status"] == "failed" and status["kind"] == "offline" and "Mac is offline" in status["message"]
    script = call(base, "GET", f"/api/reels/{rid}/script")[1]
    assert script["text"] == "" and script["version"] is None and script["status"]["status"] == "failed"

    runner.reply = GOOD
    status, st, _ = call(base, "POST", f"/api/reels/{rid}/script/generate")
    assert status == 202 and st["status"] == "generating"
    app.scripts.wait(rid)
    assert call(base, "GET", f"/api/reels/{rid}/script")[1]["text"] == GOOD


def test_revise_offline_is_503(ctx, runner):
    base, _ = ctx
    reel = new_reel(base)
    call(base, "PUT", f"/api/reels/{reel['id']}/script", {"text": GOOD})
    runner.reply = serve.MacOffline("down")
    status, err, _ = call(base, "POST", f"/api/reels/{reel['id']}/script/revise", {"instruction": "funnier"})
    assert status == 503 and err["error"] == "Mac is offline"


# --------------------------------------------------------------------------- generate and validation

def test_generate_success_cleans_output(ctx, runner):
    base, app = ctx
    reel = new_reel(base, brief="Group project partner steals the idea")
    runner.reply = "Here's the script:\n```\n1. First line here\n2) Second line — with a dash\n- Third line\n\n[cut to phone]\n4. Fourth line\n```"
    assert call(base, "POST", f"/api/reels/{reel['id']}/script/generate")[0] == 202
    app.scripts.wait(reel["id"])
    text = call(base, "GET", f"/api/reels/{reel['id']}/script")[1]["text"]
    assert text == "First line here\nSecond line, with a dash\nThird line\nFourth line"
    assert "Group project partner steals the idea" in runner.prompts[0]


def test_bad_output_retries_once(ctx, runner):
    base, app = ctx
    reel = new_reel(base)
    runner.replies = ["Sure!", GOOD]
    call(base, "POST", f"/api/reels/{reel['id']}/script/generate")
    app.scripts.wait(reel["id"])
    assert len(runner.prompts) == 2 and "previous reply was rejected" in runner.prompts[1]
    assert call(base, "GET", f"/api/reels/{reel['id']}/script")[1]["text"] == GOOD


def test_bad_output_twice_fails(ctx, runner):
    base, app = ctx
    reel = new_reel(base)
    runner.replies = ["", "one\ntwo"]
    call(base, "POST", f"/api/reels/{reel['id']}/script/generate")
    app.scripts.wait(reel["id"])
    st = call(base, "GET", f"/api/reels/{reel['id']}/script/status")[1]
    assert st["status"] == "failed" and st["kind"] == "error" and "not usable" in st["message"]
    assert len(runner.prompts) == 2


def test_parse_script_reply():
    p = script_prompt.parse_script_reply
    assert p('"a b"\n"c d"\n"e f"\n"g h"') == "a b\nc d\ne f\ng h"  # every line quoted: unwrap
    mixed = 'Line one.\n"Bro, it is Uber but for something."\nLine three.\nLine four.'
    assert p(mixed) == mixed  # a quoted dialogue line on its own stays
    assert p("**Bold**\n# Title\na\nb\nc") == "Bold\na\nb\nc"
    with pytest.raises(script_prompt.BadScript):
        p("only\nthree\nlines")
    with pytest.raises(script_prompt.BadScript):
        p("\n".join(["x"] * 31))
    assert script_prompt.script_stats("a b c\n\nd e") == {"lines": 2, "words": 5, "seconds": 1.8}


# --------------------------------------------------------------------------- versions

def test_autosave_coalesces_within_two_minutes(ctx):
    base, app = ctx
    reel = new_reel(base)
    rid = reel["id"]
    s1 = call(base, "PUT", f"/api/reels/{rid}/script", {"text": "one"})[1]
    s2 = call(base, "PUT", f"/api/reels/{rid}/script", {"text": "one\ntwo"})[1]
    s3 = call(base, "PUT", f"/api/reels/{rid}/script", {"text": "one\ntwo\nthree  \n"})[1]
    assert s1["coalesced"] is False and s2["coalesced"] is True and s3["coalesced"] is True
    assert s3["text"] == "one\ntwo\nthree"
    versions = call(base, "GET", f"/api/reels/{rid}/script/versions")[1]["versions"]
    assert len(versions) == 1 and versions[0]["text"] == "one\ntwo\nthree" and versions[0]["source"] == "manual"

    same = call(base, "PUT", f"/api/reels/{rid}/script", {"text": "one\ntwo\nthree"})[1]
    assert same["changed"] is False

    age_last_version(app, rid, 130)
    s4 = call(base, "PUT", f"/api/reels/{rid}/script", {"text": "one\ntwo\nthree\nfour"})[1]
    assert s4["coalesced"] is False
    assert len(call(base, "GET", f"/api/reels/{rid}/script/versions")[1]["versions"]) == 2

    assert call(base, "PUT", f"/api/reels/{rid}/script", {"nope": 1})[0] == 400
    assert call(base, "PUT", f"/api/reels/{rid}/script", {"text": 5})[0] == 400


def test_manual_edit_after_ai_version_makes_new_version(ctx, runner):
    base, app = ctx
    reel = new_reel(base)
    call(base, "POST", f"/api/reels/{reel['id']}/script/generate")
    app.scripts.wait(reel["id"])
    res = call(base, "PUT", f"/api/reels/{reel['id']}/script", {"text": GOOD + "\nextra"})[1]
    assert res["coalesced"] is False
    sources = [v["source"] for v in call(base, "GET", f"/api/reels/{reel['id']}/script/versions")[1]["versions"]]
    assert sources == ["manual", "ai_generate"]


def test_revise_and_undo_via_restore(ctx, runner):
    base, _ = ctx
    rid = new_reel(base, brief="brief text")["id"]
    call(base, "PUT", f"/api/reels/{rid}/script", {"text": GOOD})
    revised = GOOD.replace("rename the company", "rename the company to Group Chat")
    runner.reply = revised
    status, res, _ = call(base, "POST", f"/api/reels/{rid}/script/revise", {"instruction": "funnier ending", "text": GOOD})
    assert status == 200 and res["text"] == revised and res["version"]["source"] == "ai_edit"
    assert res["version"]["note"] == "funnier ending" and res["unchanged"] is False
    prompt = runner.prompts[-1]
    assert "funnier ending" in prompt and "1. Your flatmate asks" in prompt and "brief text" in prompt

    status, undone, _ = call(base, "POST", f"/api/reels/{rid}/script/restore", {"version_id": res["previous_version_id"]})
    assert status == 200 and undone["text"] == GOOD and undone["version"]["note"].startswith("Restored")
    versions = call(base, "GET", f"/api/reels/{rid}/script/versions")[1]["versions"]
    assert [v["source"] for v in versions] == ["manual", "ai_edit", "manual"]  # nothing destroyed

    # Typing right after a restore starts a new version, the restore stays as it was
    call(base, "PUT", f"/api/reels/{rid}/script", {"text": GOOD + "\nmore"})
    assert len(call(base, "GET", f"/api/reels/{rid}/script/versions")[1]["versions"]) == 4

    assert call(base, "POST", f"/api/reels/{rid}/script/revise", {"instruction": "  "})[0] == 400
    assert call(base, "POST", f"/api/reels/{rid}/script/restore", {"version_id": 9999})[0] == 404
    assert call(base, "POST", f"/api/reels/{rid}/script/restore", {"version_id": "1"})[0] == 400


def test_revise_sends_unsaved_text_first(ctx, runner):
    base, _ = ctx
    rid = new_reel(base)["id"]
    runner.reply = GOOD
    res = call(base, "POST", f"/api/reels/{rid}/script/revise", {"instruction": "tighten", "text": "a\nb\nc\nd"})[1]
    assert "1. a\n2. b" in runner.prompts[-1]
    assert res["text"] == GOOD


def test_revise_empty_script_is_400(ctx):
    base, _ = ctx
    rid = new_reel(base)["id"]
    status, err, _ = call(base, "POST", f"/api/reels/{rid}/script/revise", {"instruction": "funnier"})
    assert status == 400 and "empty" in err["error"]


def test_regenerate_adds_version_never_destroys(ctx, runner):
    base, app = ctx
    rid = new_reel(base)["id"]
    call(base, "PUT", f"/api/reels/{rid}/script", {"text": "mine\nmine\nmine\nmine"})
    call(base, "POST", f"/api/reels/{rid}/script/generate")
    app.scripts.wait(rid)
    versions = call(base, "GET", f"/api/reels/{rid}/script/versions")[1]["versions"]
    assert [v["text"] for v in versions] == [GOOD, "mine\nmine\nmine\nmine"]
