#!/usr/bin/env python3
"""serve.py's app with a fake Claude runner, for browser tests. Not for real use.

    python3 scripts/e2e_server.py PORT DB_PATH

Generate replies with a canned script after FAKE_DELAY seconds (default 3). Revise edits the numbered
script in the prompt: it rewrites line 3 and the last line and keeps the rest identical. A brief that
contains OFFLINE behaves like the Mac being asleep.
"""

from __future__ import annotations

import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import serve  # noqa: E402

CANNED = """Your flatmate asks what your startup does.
You say it's an app that splits group project work fairly.
He says "so like a group chat."
You open the pitch deck. He opens Instagram.
You explain the algorithm for twenty minutes.
He nods like a man who has never nodded before.
He says "so like a group chat, but stressful."
You go to your room to rethink the product.
At 2am you hear him pitching it to his girlfriend.
"It's like a group chat, but for fairness."
She says "that's actually genius."
He's now the co-founder."""


def fake_runner(prompt: str, timeout: float) -> str:
    time.sleep(float(os.environ.get("FAKE_DELAY", "3")))
    if "OFFLINE" in prompt:
        raise serve.MacOffline("ssh: connect to host mac: Operation timed out")
    m = re.search(r"## Current script \(numbered here for reference only\)\n(.*?)\n\n## Instruction", prompt, re.S)
    if not m:
        return CANNED
    lines = [re.sub(r"^\d+\. ", "", ln) for ln in m.group(1).splitlines()]
    if len(lines) >= 3:
        lines[2] = lines[2].rstrip(".") + ", and he means it."
    lines[-1] = "Somehow this is your fault."
    return "\n".join(lines)


def main() -> None:
    port, db = int(sys.argv[1]), sys.argv[2]
    app = serve.App(serve.Database(db), fake_runner)
    server = serve.make_server(port, app, host="127.0.0.1")
    print(f"e2e server on {port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
