#!/usr/bin/env python3
"""Serve dist/ with SPA fallback. Stdlib only.

    PORT=8766 python3 serve.py

Binds 0.0.0.0 on $PORT (default 8766). Unknown paths without a file extension get
index.html so client-side routes like /reels/script work on refresh.
"""

from __future__ import annotations

import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

DIST = Path(__file__).resolve().parent / "dist"


class SPAHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        target = (DIST / path.lstrip("/")).resolve()
        inside = target == DIST or DIST in target.parents
        if not inside or (not target.exists() and not Path(path).suffix):
            self.path = "/index.html"
        return super().send_head()

    def end_headers(self):
        # Hashed assets can be cached forever; index.html must always be fresh.
        if self.path.startswith("/assets/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main() -> None:
    if not (DIST / "index.html").exists():
        sys.exit("dist/index.html not found. Run `npm run build` first.")
    port = int(os.environ.get("PORT", "8766"))
    server = ThreadingHTTPServer(("0.0.0.0", port), partial(SPAHandler, directory=str(DIST)))
    print(f"Reel Engine on http://0.0.0.0:{port}/ (serving {DIST})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
