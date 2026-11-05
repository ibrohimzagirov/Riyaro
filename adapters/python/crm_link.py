"""Связь с crm.nurtech.dev для проектов на Python (aiohttp, FastAPI, python-telegram-bot). Только стандартная библиотека.

Тот же договор, что `server/src/crm-link` шаблона autoparts (docs/project-link.md в nurtech-crm):
  проект → CRM: POST /api/link/events {kind: boot | alert | feedback | metric, data}
  CRM → проект: GET /api/crm/status с Bearer <ключ>, раз в 5 минут
  проект ← CRM: GET /api/link/team — команда проекта (по желанию)
Без ключа (CRM_LINK_TOKEN) всё молчит; сбой CRM никогда не ломает проект. События уходят из фонового потока —
event loop и обработчики бота не ждут сети.

    from crm_link import CrmLink
    crm = CrmLink(app="Neurogate", revision=os.environ.get("REVISION"), users=lambda: {"total": n, "active7d": m})
    crm.boot()
    # aiohttp:  app.router.add_get("/api/crm/status", crm.aiohttp_handler)
    # FastAPI:  @app.get("/api/crm/status") def s(authorization: str = Header("")): return crm.fastapi_status(authorization)
    # ошибки:   except Exception as e: crm.alert(e, where="POST /api/pay")
"""
from __future__ import annotations

import hmac
import json
import os
import queue
import re
import threading
import time
import traceback
import urllib.request
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Optional

CRM_URL = "https://crm.nurtech.dev"
MAX_BYTES = 64 * 1024
WINDOW_S = 600
KINDS = {"boot", "alert", "feedback", "metric"}
TOKEN_RE = re.compile(r"^ntl_[0-9a-f]{64}$")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    # Перенаправление запрещено: адрес CRM нельзя подменить ответом сервера.
    def redirect_request(self, *args, **kwargs):
        return None


_opener = urllib.request.build_opener(_NoRedirect())


def same_token(given: str, want: str) -> bool:
    return bool(given) and bool(want) and hmac.compare_digest(given.encode(), want.encode())


def alert_key(error: BaseException | str, where: str = "") -> str:
    msg = f"{type(error).__name__}: {error}" if isinstance(error, BaseException) else str(error)
    return re.sub(r"/\d+(?=/|$)", "/:id", where or "") + "|" + re.sub(r"\d+", "#", msg.split("\n")[0])[:200]


class CrmLink:
    def __init__(self, app: str | None = None, revision: str | None = None, token: str | None = None,
                 users: Optional[Callable[[], Dict[str, Any]]] = None, db: Optional[Callable[[], bool]] = None,
                 stale_jobs: Optional[Callable[[], list]] = None, sender: Optional[Callable[[str, str, Optional[dict]], Any]] = None):
        self.token = token if token is not None else os.environ.get("CRM_LINK_TOKEN", "")
        self.enabled = bool(TOKEN_RE.match(self.token or ""))
        self.app, self.revision = app, revision or os.environ.get("REVISION")
        self.users, self.db, self.stale_jobs = users, db, stale_jobs
        self.started_at = datetime.now(timezone.utc)
        self._send_raw = sender or self._http
        self._q: "queue.Queue[tuple[str, dict, int]]" = queue.Queue(maxsize=50)
        self._seen: Dict[str, list] = {}
        self._errors: list = []
        self._lock = threading.Lock()
        if self.enabled:
            threading.Thread(target=self._worker, name="crm-link", daemon=True).start()

    # --- сеть ---
    def _http(self, method: str, path: str, body: Optional[dict] = None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(CRM_URL + path, data=data, method=method, headers={
            "authorization": f"Bearer {self.token}", "accept": "application/json",
            **({"content-type": "application/json"} if data else {})})
        with _opener.open(req, timeout=10) as r:
            raw = r.read(MAX_BYTES + 1)
            if len(raw) > MAX_BYTES:
                raise RuntimeError("ответ CRM больше 64 КБ")
            if r.status >= 300:
                raise RuntimeError(f"CRM {r.status}")
            return json.loads(raw) if raw else None

    def request(self, method: str, path: str, body: Optional[dict] = None):
        if not self.enabled:
            raise RuntimeError("нет CRM_LINK_TOKEN")
        return self._send_raw(method, path, body)

    def _worker(self):
        while True:
            kind, data, tries = self._q.get()
            while True:
                try:
                    self._send_raw("POST", "/api/link/events", {"kind": kind, "data": data})
                    break
                except Exception:
                    if kind == "alert" or tries >= 6:
                        break  # ошибки сервера устаревают; остальное — до 6 попыток (30 с … 16 мин)
                    time.sleep(min(30 * 2 ** (tries - 1), 600))
                    tries += 1

    # --- события ---
    def send(self, kind: str, data: Optional[dict] = None) -> bool:
        """В очередь фонового потока. False — связи нет или очередь полна (событие отброшено)."""
        if not self.enabled or kind not in KINDS:
            return False
        try:
            self._q.put_nowait((kind, data or {}, 1))
            return True
        except queue.Full:
            return False

    def boot(self) -> bool:
        return self.send("boot", {"revision": self.revision, "startedAt": self.started_at.isoformat(), "app": self.app})

    def feedback(self, text: str, **extra) -> bool:
        return self.send("feedback", {"text": text, **extra})

    def alert(self, error: BaseException | str, where: str = "", request_id: str | None = None,
              user_id: int | None = None, now: float | None = None) -> bool:
        """Ошибка сервера → CRM (бот CRM пишет в чат разработки). Повторы за 10 минут склеиваются. Не бросает."""
        try:
            now = now if now is not None else time.time()
            with self._lock:
                self._errors = [t for t in self._errors if now - t < 86400] + [now]
                key = alert_key(error, where)
                prev = self._seen.get(key)
                if prev and prev[0] > now:
                    prev[1] += 1
                    return False
                repeats = prev[1] if prev else 0
                self._seen[key] = [now + WINDOW_S, 0]
                if len(self._seen) > 500:
                    self._seen.pop(next(iter(self._seen)))
            stack = ""
            if isinstance(error, BaseException) and error.__traceback__:
                stack = "\n".join(l.strip() for l in traceback.format_tb(error.__traceback__)[-3:])
            return self.send("alert", {
                "where": where, "name": type(error).__name__ if isinstance(error, BaseException) else "Error",
                "message": str(error)[:600], "stack": stack[:900], "requestId": request_id, "userId": user_id,
                "revision": self.revision, "repeats": repeats})
        except Exception:
            return False

    def team(self):
        return self.request("GET", "/api/link/team")

    # --- статус для CRM ---
    def status(self) -> dict:
        db, users, stale = True, {"total": None, "active7d": None}, []
        try:
            db = self.db() is not False if self.db else True
        except Exception:
            db = False
        try:
            users = {**users, **(self.users() if self.users else {})}
        except Exception:
            pass
        try:
            stale = list(self.stale_jobs()) if self.stale_jobs else []
        except Exception:
            pass
        now = time.time()
        return {"schemaVersion": 1, "app": self.app, "revision": self.revision, "startedAt": self.started_at.isoformat(),
                "db": db, "users": users, "errors24h": len([t for t in self._errors if now - t < 86400]),
                "staleJobs": stale, "pendingEvents": self._q.qsize()}

    def check(self, authorization: str | None) -> int:
        """200 — свой ключ; 401 — чужой; 404 — связи нет (ручки как будто нет)."""
        if not self.enabled:
            return 404
        given = re.sub(r"^Bearer\s+", "", authorization or "", flags=re.I)
        return 200 if same_token(given, self.token) else 401

    async def aiohttp_handler(self, request):
        from aiohttp import web
        code = self.check(request.headers.get("Authorization"))
        return web.json_response(self.status() if code == 200 else {"statusCode": code}, status=code)

    def fastapi_status(self, authorization: str | None):
        from fastapi import HTTPException
        code = self.check(authorization)
        if code != 200:
            raise HTTPException(status_code=code, detail="Ключ связи не подходит" if code == 401 else "Not Found")
        return self.status()
