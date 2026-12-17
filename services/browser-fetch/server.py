"""Browser fetch sidecar for boards that need a real browser.

The app posts a URL here; we render it in headless Chromium (JS executed,
challenges given time to resolve) and return the final HTML so the portal
parsers can do their usual anchor extraction. Internal-only service: the
app reaches it as http://browser:3099 inside compose.
"""
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

PORT = int(os.environ.get("PORT", "3099"))
USER_AGENT = os.environ.get(
    "BROWSER_USER_AGENT",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36",
)

_browser = None
_lock = threading.Lock()


def get_browser():
    global _browser
    if _browser is None:
        from playwright.sync_api import sync_playwright

        pw = sync_playwright().start()
        _browser = pw.chromium.launch(
            args=["--no-sandbox", "--disable-dev-shm-usage"]
        )
    return _browser


def fetch_rendered(url: str, timeout_ms: int = 45000, settle_ms: int = 4000):
    with _lock:
        browser = get_browser()
        context = browser.new_context(
            user_agent=USER_AGENT,
            locale="uk-UA",
            viewport={"width": 1400, "height": 900},
        )
        page = context.new_page()
        try:
            response = None
            # Bot challenges often need a second load: retry once when the
            # settled page is still a challenge shell.
            for _attempt in range(2):
                response = page.goto(
                    url, wait_until="domcontentloaded", timeout=timeout_ms
                )
                page.wait_for_timeout(settle_ms)
                try:
                    page.wait_for_load_state("networkidle", timeout=8000)
                except Exception:
                    pass
                head = page.content()[:6000].lower()
                challenged = (
                    "just a moment" in head
                    or "__cf_chl" in head
                    or "cf-chl" in head
                )
                if not challenged:
                    break
            # Listing pages often lazy-load on scroll; nudge the viewport a
            # few times so client-rendered results make it into the HTML.
            for _ in range(3):
                try:
                    page.mouse.wheel(0, 1400)
                except Exception:
                    break
                page.wait_for_timeout(1200)
            html = page.content()
            status = response.status if response else 0
            return {"html": html, "status": status, "url": page.url}
        finally:
            context.close()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # keep logs terse
        pass

    def _json(self, code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"status": "ok"})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/fetch":
            self._json(404, {"error": "not found"})
            return
        length = int(self.headers.get("Content-Length") or 0)
        try:
            payload = json.loads(self.rfile.read(length) or b"{}")
            url = payload.get("url") or ""
            if not url.startswith(("http://", "https://")):
                raise ValueError("url is required")
            result = fetch_rendered(
                url,
                timeout_ms=int(payload.get("timeoutMs") or 45000),
                settle_ms=int(payload.get("settleMs") or 4000),
            )
            self._json(200, result)
        except Exception as error:  # noqa: BLE001 - surface as 502 to caller
            self._json(502, {"error": str(error)})


if __name__ == "__main__":
    # Single-threaded on purpose: the sync Playwright API is bound to the
    # thread that created the browser. One render at a time is fine here.
    HTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
