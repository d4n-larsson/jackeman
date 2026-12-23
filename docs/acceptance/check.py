#!/usr/bin/env python3
"""Acceptance check for jackeman (docs/SPEC.md, "Acceptance").

Copies the project's src/ into a fresh directory with an empty data/, plays Google (a fake identity
provider on 127.0.0.1:18501, through JACKEMAN_GOOGLE_AUTH_URL and JACKEMAN_GOOGLE_TOKEN_URL), starts
`vo run src/main.vo -- serve` there with JACKEMAN_BASE_URL=http://127.0.0.1:18500, and drives the API and
the WebSocket through the session below: settings, sign-in and its checks, sessions, the origin rule,
the admin routes and the import, betting and its close, scoring and corrections, leaderboards, groups (one
per user, and everything happens in one) and invites, the chat and its live events, account deletion, the
pages, a restart and SIGTERM. Then it checks
the project itself: `vo check` clean, `vo fmt --check`, `vo test` (at least 15 tests of its own, 4 of
them properties), and main's grant.

  python3 docs/acceptance/check.py [PROJECT_DIR]   (default: the directory above docs/)

VO selects the vo binary (default: `vo` on PATH). Exit 0 when every step passes. Takes about two minutes.
"""
import base64
import glob
import hashlib
import http.client
import http.server
import json
import os
import re
import shutil
import signal
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(HERE))
VO = os.environ.get("VO", "vo")
PORT = 18500
GPORT = 18501
BASE = f"http://127.0.0.1:{PORT}"
GBASE = f"http://127.0.0.1:{GPORT}"
# std.security's session cookie: __Host-session, Secure, over HTTPS; session, without Secure, over plain HTTP.
HTTPS = BASE.startswith("https://")
SESSION = "__Host-session" if HTTPS else "session"
CLIENT_ID = "jackeman-acceptance.apps.googleusercontent.com"
CLIENT_SECRET = "acceptance-client-secret-0123456789"
ADMIN_EMAIL = "admin@example.com"
SEASON = "2026-27"
OLD_SEASON = "2025-26"

fails = 0
steps = 0


def report(ok, what, detail=""):
    global fails, steps
    steps += 1
    print(("PASS " if ok else "FAIL ") + what, flush=True)
    if not ok:
        fails += 1
        if detail:
            print("  " + str(detail).strip().replace("\n", "\n  ")[:3000], flush=True)
    return ok


def now_ms():
    return int(time.time() * 1000)


def wait_until(pred, seconds):
    end = time.time() + seconds
    while time.time() < end:
        if pred():
            return True
        time.sleep(0.05)
    return pred()


def b64url(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def iso(ms, offset_h=1):
    """ms as an ISO 8601 time at a fixed offset, as the import's `start`."""
    t = time.gmtime(ms // 1000 + offset_h * 3600)
    sign = "+" if offset_h >= 0 else "-"
    return time.strftime("%Y-%m-%dT%H:%M:%S", t) + f"{sign}{abs(offset_h):02d}:00"


# ---------------------------------------------------------------- the fake Google

class FakeGoogle:
    """The token endpoint (POST /token) and a placeholder sign-in page (GET /auth). issue(claims) makes a
    code whose exchange answers an ID token with those claims; issue(None, fail=500) one whose exchange
    fails. Every exchange is kept in `exchanges` (the form fields)."""

    def __init__(self):
        self.codes, self.exchanges, self.lock = {}, [], threading.Lock()

    def issue(self, claims, fail=0):
        code = b64url(os.urandom(18))
        with self.lock:
            self.codes[code] = (claims, fail)
        return code

    def start(self):
        g = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                body = b"<p>fake Google sign-in</p>"
                self.send_response(200)
                self.send_header("Content-Type", "text/html")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_POST(self):
                raw = self.rfile.read(int(self.headers.get("Content-Length", "0")))
                form = {k: v[0] for k, v in urllib.parse.parse_qs(raw.decode("utf-8", "replace")).items()}
                with g.lock:
                    g.exchanges.append({"path": self.path, "form": form,
                                        "content_type": self.headers.get("Content-Type", "")})
                    claims, fail = g.codes.pop(form.get("code", ""), (None, 400))
                status, out = 200, None
                if fail:
                    status, out = fail, {"error": "server_error"}
                elif (self.path != "/token" or form.get("grant_type") != "authorization_code"
                      or form.get("client_id") != CLIENT_ID or form.get("client_secret") != CLIENT_SECRET
                      or form.get("redirect_uri") != BASE + "/auth/google/callback"):
                    status, out = 400, {"error": "invalid_grant"}
                else:
                    head = b64url(json.dumps({"alg": "RS256", "kid": "fake", "typ": "JWT"}).encode())
                    payload = b64url(json.dumps(claims).encode())
                    out = {"access_token": b64url(os.urandom(24)), "expires_in": 3599, "token_type": "Bearer",
                           "scope": "openid email profile", "id_token": f"{head}.{payload}.{b64url(os.urandom(64))}"}
                body = json.dumps(out).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *a):
                pass

        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", GPORT), Handler)
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        return self


GOOGLE = None


# ---------------------------------------------------------------- HTTP client

class Reply:
    def __init__(self, status, headers, body):
        self.status, self.headers, self.body = status, headers, body
        self.json = None
        try:
            self.json = json.loads(body.decode()) if body else None
        except (ValueError, UnicodeDecodeError):
            pass

    def header(self, name):
        for k, v in self.headers:
            if k.lower() == name.lower():
                return v
        return None

    def all(self, name):
        return [v for k, v in self.headers if k.lower() == name.lower()]

    def __repr__(self):
        return f"{self.status} {self.body[:400]!r}"


def request(method, path, body=None, cookies=None, origin=BASE, headers=None, raw=None):
    h = {"Host": f"127.0.0.1:{PORT}"}
    if cookies:
        h["Cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())
    if origin and method not in ("GET", "HEAD"):
        h["Origin"] = origin
    data = raw
    if body is not None:
        data = json.dumps(body).encode()
        h["Content-Type"] = "application/json"
    if headers:
        h.update(headers)
    for attempt in range(3):
        try:
            c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=30)
            c.request(method, path, body=data, headers=h)
            r = c.getresponse()
            out = Reply(r.status, r.getheaders(), r.read())
            c.close()
            return out
        except (ConnectionError, http.client.HTTPException, socket.timeout) as e:
            err = e
            time.sleep(0.3)
    return Reply(0, [], repr(err).encode())


def cookie_attrs(set_cookie):
    parts = [p.strip() for p in set_cookie.split(";")]
    name, _, value = parts[0].partition("=")
    return name, value, {p.split("=")[0].lower(): (p.split("=", 1)[1] if "=" in p else True) for p in parts[1:]}


class User:
    """A browser: a cookie jar and the requests it sends."""

    def __init__(self, label):
        self.label, self.cookies, self.id, self.nickname = label, {}, None, None

    def take_cookies(self, reply):
        for sc in reply.all("Set-Cookie"):
            name, value, attrs = cookie_attrs(sc)
            if value == "" or str(attrs.get("max-age", "1")) == "0":
                self.cookies.pop(name, None)
            else:
                self.cookies[name] = value

    def call(self, method, path, body=None, origin=BASE, headers=None, raw=None):
        r = request(method, path, body, self.cookies, origin, headers, raw)
        self.take_cookies(r)
        return r

    def get(self, path):
        return self.call("GET", path)

    def start_sign_in(self):
        """GET /auth/google: (reply, the query parameters of where it sends the browser)."""
        r = self.call("GET", "/auth/google")
        loc = r.header("Location") or ""
        return r, {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlsplit(loc).query).items()}, loc

    def finish(self, params, claims, fail=0, state=None):
        code = GOOGLE.issue(claims, fail)
        st = params.get("state", "") if state is None else state
        return self.call("GET", "/auth/google/callback?" + urllib.parse.urlencode({"code": code, "state": st}))

    def sign_in(self, sub, email, name, **over):
        r, params, _ = self.start_sign_in()
        claims = good_claims(sub, email, name, params.get("nonce", ""))
        claims.update(over)
        r = self.finish(params, claims)
        me = self.get("/api/me")
        if me.status == 200 and me.json:
            self.id, self.nickname = me.json.get("id"), me.json.get("nickname")
        return r


def good_claims(sub, email, name, nonce):
    t = int(time.time())
    return {"iss": "https://accounts.google.com", "azp": CLIENT_ID, "aud": CLIENT_ID, "sub": sub, "email": email,
            "email_verified": True, "name": name, "given_name": name.split()[0], "nonce": nonce, "iat": t,
            "exp": t + 3600}


# ---------------------------------------------------------------- WebSocket client

class WS:
    def __init__(self, user=None, origin=BASE):
        self.events, self.lock, self.status, self.sock = [], threading.Lock(), 0, None
        try:
            s = socket.create_connection(("127.0.0.1", PORT), timeout=10)
        except OSError:
            return
        key = base64.b64encode(os.urandom(16)).decode()
        req = (f"GET /ws HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
               f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n")
        if origin:
            req += f"Origin: {origin}\r\n"
        if user and user.cookies:
            req += "Cookie: " + "; ".join(f"{k}={v}" for k, v in user.cookies.items()) + "\r\n"
        s.sendall((req + "\r\n").encode())
        head = b""
        try:
            while b"\r\n\r\n" not in head:
                ch = s.recv(1)
                if not ch:
                    break
                head += ch
        except OSError:
            pass
        m = re.match(rb"HTTP/1\.[01] (\d+)", head)
        self.status = int(m.group(1)) if m else 0
        want = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest())
        if self.status == 101 and want not in head:
            self.status = -1  # a wrong Sec-WebSocket-Accept
        if self.status != 101:
            s.close()
            return
        s.settimeout(None)
        self.sock = s
        threading.Thread(target=self.read, daemon=True).start()

    def recv(self, n):
        buf = b""
        while len(buf) < n:
            part = self.sock.recv(n - len(buf))
            if not part:
                raise OSError("closed")
            buf += part
        return buf

    def send_frame(self, op, data):
        mask = os.urandom(4)
        n = len(data)
        head = bytes([0x80 | op]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n))
        try:
            self.sock.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))
        except OSError:
            pass

    def read(self):
        try:
            frag = b""
            while True:
                h = self.recv(2)
                op, n = h[0] & 15, h[1] & 127
                if n == 126:
                    n = struct.unpack(">H", self.recv(2))[0]
                elif n == 127:
                    n = struct.unpack(">Q", self.recv(8))[0]
                mask = self.recv(4) if h[1] & 128 else None
                data = self.recv(n)
                if mask:
                    data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
                if op == 9:
                    self.send_frame(10, data)
                elif op == 8:
                    break
                elif op in (0, 1):
                    frag += data
                    if h[0] & 0x80:
                        try:
                            ev = json.loads(frag.decode())
                        except (ValueError, UnicodeDecodeError):
                            ev = {"kind": "(not JSON)", "text": frag[:200].decode("utf-8", "replace")}
                        with self.lock:
                            self.events.append(ev)
                        frag = b""
        except OSError:
            pass

    def find(self, pred):
        with self.lock:
            return [e for e in self.events if isinstance(e, dict) and pred(e)]

    def wait(self, pred, seconds=5):
        wait_until(lambda: self.find(pred), seconds)
        return self.find(pred)

    def close(self):
        if self.sock:
            self.send_frame(8, b"\x03\xe8")
            try:
                self.sock.close()
            except OSError:
                pass


def message_event(mid):
    return lambda e: e.get("kind") == "message" and isinstance(e.get("message"), dict) and e["message"].get("id") == mid


def deleted_event(mid):
    return lambda e: e.get("kind") == "deleted" and e.get("id") == mid


# ---------------------------------------------------------------- scoring, as the spec says

def pick_points(place, rank):
    if not isinstance(rank, int):
        return 0, 0, 0
    if rank == place:
        return 5, 1, 0
    if 1 <= rank <= 3:
        return 2, 0, 1
    return 0, 0, 0


# The longshots by entry id, from the race pages (see longshots_of): a podium pick of one scores 3 more.
LONGSHOTS = set()


def longshots_of(race):
    """The spec's longshots of a race page: in an individual race with World Cup standings, the entries
    outside the top 15 or not in them."""
    if race.get("format") in ("relay", "team_sprint") or not race.get("wc_as_of"):
        return set()
    return {e["id"] for e in race.get("entries", []) if e.get("wc_rank") is None or e["wc_rank"] > 15}


def bet_score(bet, ranks):
    """(points, exact, podium) of a bet {first, second, third} given entry id -> rank (int or str), with
    the perfect podium (5 more) and upsets (3 more a longshot on the podium)."""
    total = [0, 0, 0]
    for place, k in ((1, "first"), (2, "second"), (3, "third")):
        rank = ranks.get(bet[k])
        p = pick_points(place, rank)
        for i in range(3):
            total[i] += p[i]
        if bet[k] in LONGSHOTS and isinstance(rank, int) and 1 <= rank <= 3:
            total[0] += 3
    if total[1] == 3:
        total[0] += 5
    return tuple(total)


def expected_board(bets, results, nick, only=None):
    """Rows {user_id, nickname, points, exact, podium, bets, rank} in the spec's order, from
    bets: user id -> race id -> bet and results: race id -> entry id -> rank (finished races only)."""
    rows = {}
    for uid, mine in bets.items():
        if only is not None and uid not in only:
            continue
        for rid, bet in mine.items():
            if rid not in results:
                continue
            p, e, d = bet_score(bet, results[rid])
            row = rows.setdefault(uid, {"user_id": uid, "nickname": nick[uid], "points": 0, "exact": 0,
                                        "podium": 0, "bets": 0})
            row["points"] += p
            row["exact"] += e
            row["podium"] += d
            row["bets"] += 1
    if only is not None:
        for uid in only:
            rows.setdefault(uid, {"user_id": uid, "nickname": nick[uid], "points": 0, "exact": 0, "podium": 0,
                                  "bets": 0})
    out = sorted(rows.values(), key=lambda x: (-x["points"], -x["exact"], -x["podium"], x["nickname"].lower()))
    prev = None
    for i, x in enumerate(out):
        key = (x["points"], x["exact"], x["podium"])
        x["rank"] = out[i - 1]["rank"] if key == prev else i + 1
        prev = key
    return out


def board_rows(reply):
    if not reply.json or not isinstance(reply.json.get("rows"), list):
        return None
    keys = ("user_id", "nickname", "points", "exact", "podium", "bets", "rank")
    return [{k: r.get(k) for k in keys} for r in reply.json["rows"]]


def same_board(got, want):
    """Rows equal, allowing any order among rows that share a rank and a nickname compared case-insensitively."""
    if got is None or len(got) != len(want):
        return False
    key = lambda x: (x["rank"], x["nickname"].lower(), x["user_id"])
    return sorted(got, key=key) == sorted(want, key=key) and [x["rank"] for x in got] == [x["rank"] for x in want]


# ---------------------------------------------------------------- running the service

class Service:
    def __init__(self, tmp, env):
        self.tmp, self.env, self.p, self.log = tmp, env, None, None

    def start(self):
        self.log = open(os.path.join(self.tmp, "service.log"), "ab")
        self.p = subprocess.Popen([VO, "run", "src/main.vo", "--", "serve"], cwd=self.tmp, env=self.env,
                                  stdout=self.log, stderr=self.log, start_new_session=True)
        ok = wait_until(lambda: self.p.poll() is None and request("GET", "/api/health").status == 200, 90)
        return ok

    def stop(self, sig=signal.SIGTERM, seconds=10):
        """(exit status or None when it did not stop in time, seconds taken)."""
        if not self.p:
            return None, 0
        t = time.time()
        try:
            self.p.send_signal(sig)
            code = self.p.wait(timeout=seconds)
        except subprocess.TimeoutExpired:
            code = None
        took = time.time() - t
        try:
            os.killpg(self.p.pid, signal.SIGKILL)
        except OSError:
            pass
        self.p.wait()
        self.p = None
        self.log.close()
        return code, took

    def tail(self):
        try:
            return open(os.path.join(self.tmp, "service.log"), "rb").read()[-2000:].decode("utf-8", "replace")
        except OSError:
            return ""


def base_env(**extra):
    env = {k: v for k, v in os.environ.items() if not k.startswith("JACKEMAN_")}
    env.update({"JACKEMAN_BASE_URL": BASE, "JACKEMAN_GOOGLE_CLIENT_ID": CLIENT_ID,
                "JACKEMAN_GOOGLE_CLIENT_SECRET": CLIENT_SECRET, "JACKEMAN_ADMIN_EMAILS": f"boss@example.com, {ADMIN_EMAIL}",
                "JACKEMAN_GOOGLE_AUTH_URL": GBASE + "/auth", "JACKEMAN_GOOGLE_TOKEN_URL": GBASE + "/token"})
    env.update(extra)
    return env


def cli(tmp, args, env):
    """(exit status, stderr) of a run that must end by itself; one that serves instead is stopped."""
    p = subprocess.Popen([VO, "run", "src/main.vo", "--"] + args, cwd=tmp, env=env, stdout=subprocess.DEVNULL,
                         stderr=subprocess.PIPE, start_new_session=True)
    try:
        _, err = p.communicate(timeout=60)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        _, err = p.communicate()
        return None, err.decode("utf-8", "replace")
    return p.returncode, err.decode("utf-8", "replace")


def settings_steps(tmp):
    code, err = cli(tmp, [], base_env())
    report(code == 2 and "usage:" in err, "no command: usage text, exit 2", f"exit {code}: {err}")
    code, err = cli(tmp, ["frobnicate"], base_env())
    report(code == 2 and "usage:" in err, "an unknown command: usage text, exit 2", f"exit {code}: {err}")
    for name in ("JACKEMAN_BASE_URL", "JACKEMAN_GOOGLE_CLIENT_ID", "JACKEMAN_GOOGLE_CLIENT_SECRET"):
        for value in (None, ""):
            env = base_env()
            if value is None:
                env.pop(name)
            else:
                env[name] = value
            code, err = cli(tmp, ["serve"], env)
            report(code == 1 and f"error: {name}: not set" in err,
                   f"{name} {'missing' if value is None else 'empty'}: error, exit 1", f"exit {code}: {err}")
    for bad in ("ftp://jackeman.example", "https://jackeman.example/", "https://jackeman.example/app", "jackeman.example"):
        code, err = cli(tmp, ["serve"], base_env(JACKEMAN_BASE_URL=bad))
        report(code == 1 and "error: JACKEMAN_BASE_URL: must be an origin" in err,
               f"JACKEMAN_BASE_URL {bad!r}: error, exit 1", f"exit {code}: {err}")


# ---------------------------------------------------------------- the session

def session(tmp, svc):
    U = {}

    # ---- before signing in
    r = request("GET", "/api/health")
    report(r.status == 200 and r.json == {"ok": True}, "GET /api/health without a session: 200 {\"ok\": true}", r)
    r = request("GET", "/api/me")
    report(r.status == 401, "GET /api/me without a session: 401", r)
    r = request("GET", "/api/races")
    report(r.status == 401, "GET /api/races without a session: 401", r)

    # ---- no pages: they are the client's (nginx, client/), and Caddy sends them there
    r = request("GET", "/")
    report(r.status == 404, "GET /: 404, jackeman serves no pages", r)
    r = request("GET", "/no/such/page/here.xyz")
    report(r.status == 404, "a path that is no page: 404", r)

    # ---- signing in: the redirect
    anna = U["anna"] = User("anna")
    r, params, loc = anna.start_sign_in()
    report(r.status in (302, 303) and loc.startswith(GBASE + "/auth?"), "GET /auth/google: redirect to the sign-in URL",
           f"{r.status} {loc}")
    sc = [cookie_attrs(c) for c in r.all("Set-Cookie")]
    report(params.get("client_id") == CLIENT_ID and params.get("redirect_uri") == BASE + "/auth/google/callback"
           and params.get("response_type") == "code"
           and {"openid", "email", "profile"} <= set(params.get("scope", "").split())
           and len(params.get("state", "")) >= 22 and len(params.get("nonce", "")) >= 22,
           "the sign-in URL: client_id, redirect_uri, response_type, scope, state and nonce", params)
    report(bool(sc) and all(a.get("httponly") and a.get("secure") and str(a.get("samesite", "")).lower() == "lax"
                            for _, _, a in sc),
           "the sign-in cookie: HttpOnly, Secure, SameSite=Lax", r.all("Set-Cookie"))
    _, p2, _ = User("x").start_sign_in()
    report(p2.get("state") != params.get("state") and p2.get("nonce") != params.get("nonce"),
           "each sign-in has its own state and nonce", (params, p2))

    # ---- the callback's checks
    r = anna.finish(params, good_claims("sub-anna", "anna@example.com", "Anna Andersson", params["nonce"]),
                    state="not-the-state")
    report(r.status == 400, "callback with a state that is not the cookie's: 400", r)
    stranger = User("stranger")
    r = stranger.finish(params, good_claims("sub-anna", "anna@example.com", "Anna Andersson", params["nonce"]))
    report(r.status == 400, "callback without the sign-in cookie: 400", r)

    bad_claims = [("iss", {"iss": "https://evil.example"}), ("aud", {"aud": "someone-else"}),
                  ("exp", {"exp": int(time.time()) - 60}), ("nonce", {"nonce": "not-the-nonce"}),
                  ("email_verified", {"email_verified": False})]
    for what, over in bad_claims:
        u = User("bad")
        _, ps, _ = u.start_sign_in()
        claims = good_claims("sub-bad", "bad@example.com", "Bad Claims", ps.get("nonce", ""))
        claims.update(over)
        r = u.finish(ps, claims)
        report(r.status == 403 and SESSION not in u.cookies, f"an ID token with a wrong {what}: 403", r)
    u = User("bad")
    _, ps, _ = u.start_sign_in()
    r = u.finish(ps, None, fail=500)
    report(r.status == 502, "the token endpoint fails: 502", r)
    u = User("old")
    _, ps, _ = u.start_sign_in()
    r = u.finish(ps, good_claims("sub-old-iss", "old@example.com", "Oldstyle Issuer", ps.get("nonce", ""))
                 | {"iss": "accounts.google.com"})
    report(r.status in (302, 303), "an ID token with iss accounts.google.com is accepted", r)

    # ---- a good sign-in
    GOOGLE.exchanges.clear()
    r, params, _ = anna.start_sign_in()
    r = anna.finish(params, good_claims("sub-anna", "anna@example.com", "Anna Andersson", params["nonce"]))
    ex = GOOGLE.exchanges[-1] if GOOGLE.exchanges else {}
    form = ex.get("form", {})
    report(ex.get("path") == "/token" and "application/x-www-form-urlencoded" in ex.get("content_type", "")
           and form.get("grant_type") == "authorization_code" and form.get("client_id") == CLIENT_ID
           and form.get("client_secret") == CLIENT_SECRET and form.get("redirect_uri") == BASE + "/auth/google/callback",
           "the code exchange: a form with grant_type, code, redirect_uri, client_id and client_secret", ex)
    loc = r.header("Location") or ""
    session_cookie = [cookie_attrs(c) for c in r.all("Set-Cookie") if c.startswith(SESSION + "=")]
    report(r.status in (302, 303) and loc in ("/", BASE + "/"), "the callback signs in and sends the browser to /",
           f"{r.status} {loc}")
    attrs = session_cookie[0][2] if session_cookie else {}
    report(bool(session_cookie) and attrs.get("httponly") and bool(attrs.get("secure")) == HTTPS
           and str(attrs.get("samesite", "")).lower() == "lax" and attrs.get("path") == "/"
           and len(session_cookie[0][1]) >= 22,
           f"the session cookie {SESSION}: HttpOnly, {'Secure' if HTTPS else 'not Secure over plain HTTP'}, SameSite=Lax, Path=/, at least 128 bits",
           r.all("Set-Cookie"))
    me = anna.get("/api/me")
    report(me.status == 200 and me.json and me.json.get("nickname") == "Anna" and me.json.get("email") ==
           "anna@example.com" and me.json.get("admin") is False and isinstance(me.json.get("id"), int),
           "GET /api/me: id, nickname from the first word of the name, email, admin false", me)
    anna.id, anna.nickname = (me.json or {}).get("id"), "Anna"
    token = anna.cookies.get(SESSION, "")
    stored = b""
    for f in glob.glob(os.path.join(tmp, "data", "**", "*"), recursive=True):
        if os.path.isfile(f):
            stored += open(f, "rb").read()
    report(bool(token) and token.encode() not in stored, "the session token is not stored in the clear under data/")

    again = User("anna-phone")
    again.sign_in("sub-anna", "anna@example.com", "Anna Andersson")
    report(again.id == anna.id and anna.get("/api/me").status == 200,
           "signing in again with the same sub: the same user, both sessions valid", (again.id, anna.id))
    anna2 = U["anna2"] = User("anna2")
    anna2.sign_in("sub-anna-2", "anna2@example.com", "Anna Berg")
    report(anna2.nickname == "Anna 2", "a taken nickname gets a number: Anna 2", anna2.nickname)
    admin = U["admin"] = User("admin")
    admin.sign_in("sub-admin", ADMIN_EMAIL.upper(), "Ada Admin")
    me = admin.get("/api/me")
    report(me.status == 200 and me.json and me.json.get("admin") is True,
           "a user whose email is in JACKEMAN_ADMIN_EMAILS is an admin (case-insensitive)", me)

    names = {"bert": "Bert Berg", "cara": "Cara Carlsson", "dan": "Dan Dahl", "eve": "Eve Ek", "frank": "Frank Fors"}
    for k, name in names.items():
        U[k] = User(k)
        U[k].sign_in("sub-" + k, k + "@example.com", name)
    report(all(U[k].id for k in names), "five more users sign in", {k: U[k].id for k in names})
    nick = {u.id: u.nickname for u in U.values()}

    # ---- the origin rule
    r = anna.call("PATCH", "/api/me", {"nickname": "Annie"}, origin="https://evil.example")
    report(r.status == 403, "a change from another origin: 403", r)
    r = anna.call("PATCH", "/api/me", {"nickname": "Annie"}, origin=None)
    report(r.status == 403, "a change with neither Origin nor Sec-Fetch-Site: 403", r)
    r = anna.call("PATCH", "/api/me", {"nickname": "Annie"}, origin=None, headers={"Sec-Fetch-Site": "cross-site"})
    report(r.status == 403, "a change with Sec-Fetch-Site: cross-site: 403", r)
    r = request("POST", "/api/groups", {"name": "Nobody"}, origin="https://evil.example")
    report(r.status == 403, "another origin without a session: 403 before 401", r)
    r = anna.call("PATCH", "/api/me", {"nickname": "Anna Ski-Fan_1"}, origin=None,
                  headers={"Sec-Fetch-Site": "same-origin"})
    report(r.status == 200 and r.json and r.json.get("nickname") == "Anna Ski-Fan_1",
           "a change with Sec-Fetch-Site: same-origin is taken; letters, digits, a space, - and _", r)
    anna.nickname = nick[anna.id] = "Anna Ski-Fan_1"

    # ---- the profile
    for bad in ("A", "x" * 25, "Bad!", "semi;colon"):
        r = anna.call("PATCH", "/api/me", {"nickname": bad})
        report(r.status == 400, f"nickname {bad[:12]!r}: 400", r)
    r = anna.call("PATCH", "/api/me", {"nickname": "bert"})
    report(r.status == 409, "a nickname another user has (case-insensitive): 409", r)
    r = anna.call("PATCH", "/api/me", {"nickname": "Annie"})
    report(r.status == 429 and anna.get("/api/me").json.get("nickname") == "Anna Ski-Fan_1",
           "a second nickname the same day: 429, the first one stays", r)

    # ---- sign-out
    phone = again
    r = phone.call("POST", "/auth/sign-out", origin="https://evil.example")
    report(r.status == 403, "sign-out from another origin: 403", r)
    r = phone.call("POST", "/auth/sign-out")
    report(r.status == 204 and phone.get("/api/me").status == 401 and anna.get("/api/me").status == 200,
           "sign-out: 204; that session ends, the other stays", r)

    # ---- one group per user, and everything happens in a group: create one or join one first
    r = anna.get("/api/races")
    report(r.status == 403, "a user in no group: races are refused until they create or join one (403)", r)
    me = anna.get("/api/me")
    report(me.status == 200 and me.json and "group_id" in me.json and me.json.get("group_id") is None,
           "GET /api/me: group_id null while in no group", me)
    r = anna.call("POST", "/api/groups", {"name": "Team Anna"})
    gid = (r.json or {}).get("id")
    report(r.status == 201 and isinstance(gid, int) and r.json.get("name") == "Team Anna",
           "POST /api/groups: 201 with the group", r)
    me = anna.get("/api/me")
    report(me.status == 200 and me.json and me.json.get("group_id") == gid and anna.get("/api/races").status == 200,
           "in a group: /api/me names it, and the races are open", me)
    inv = anna.call("POST", f"/api/groups/{gid}/invites")
    code = (inv.json or {}).get("code", "")
    r = U["bert"].call("POST", f"/api/invites/{code}/accept")
    report(r.status == 200, "joining a group by its invite", r)
    dg = (U["dan"].call("POST", "/api/groups", {"name": "Crew Dan"}).json or {}).get("id")
    dcode = (U["dan"].call("POST", f"/api/groups/{dg}/invites").json or {}).get("code", "")
    eg = (U["eve"].call("POST", "/api/groups", {"name": "Eve's Crew"}).json or {}).get("id")
    ec = (U["eve"].call("POST", f"/api/groups/{eg}/invites").json or {}).get("code", "")
    joined = [U["cara"].call("POST", f"/api/invites/{dcode}/accept").status,
              U["frank"].call("POST", f"/api/invites/{ec}/accept").status]
    report(isinstance(dg, int) and isinstance(eg, int) and joined == [200, 200],
           "the others create a group or join one", (dg, eg, joined))

    # ---- a group's description
    r = U["dan"].call("PATCH", f"/api/groups/{dg}", {"description": "  Bets close at the start.  "})
    shown = (U["cara"].get(f"/api/invites/{dcode}").json or {}).get("group", {})
    report(r.status == 200 and (r.json or {}).get("description") == "Bets close at the start."
           and (r.json or {}).get("name") == "Crew Dan" and shown.get("description") == "Bets close at the start.",
           "the owner gives the group a description: trimmed, the name kept, and shown on its invite", (r, shown))
    r = U["cara"].call("PATCH", f"/api/groups/{dg}", {"description": "Mine now"})
    long = U["dan"].call("PATCH", f"/api/groups/{dg}", {"description": "x" * 501})
    report(r.status == 403 and long.status == 400, "a description from a member: 403; over 500 characters: 400", (r, long))

    # ---- admin: the import
    r = anna.call("POST", "/api/admin/import", {"season": SEASON, "races": []})
    report(r.status == 403, "an admin route for a user who is no admin: 403", r)
    r = anna.call("GET", "/api/admin/stats")
    report(r.status == 403, "the stats for a user who is no admin: 403", r)
    r = anna.call("GET", "/api/admin/races/1/fis")
    report(r.status == 403, "a race's results from FIS for a user who is no admin: 403", r)
    r = admin.call("GET", "/api/admin/stats")
    st = r.json or {}
    report(r.status == 200 and st.get("totals", {}).get("users") == len(st.get("users", [])) >= 6
           and st.get("totals", {}).get("groups") == len(st.get("groups", [])) >= 2,
           "the stats for an admin: every user and group, counted", r)
    r = anna.call("PATCH", "/api/admin/news", {"url": "https://www.svt.se/x", "hidden": True})
    report(r.status == 403, "hiding a headline as a user who is no admin: 403", r)
    r = admin.call("PATCH", "/api/admin/news", {"url": "https://www.svt.se/not-kept", "hidden": True})
    report(r.status == 404 and admin.call("GET", "/api/admin/news").status == 200,
           "an admin lists the headlines; hiding one that is not kept: 404", r)
    t0 = now_ms() // 1000 * 1000
    soon = t0 + 25000

    def skiers(prefix, n, codes=True):
        return [{"name": f"{prefix} Skier {i}", "nation": ["NOR", "SWE", "FIN", "ITA", "USA", "GER", "SUI"][i % 7],
                 "bib": i, "fis_code": f"{prefix}{3500000 + i}" if codes else None} for i in range(1, n + 1)]

    def race(key, name, start, gender="men", fmt="distance", tech="classic", entries=None, zone="Europe/Oslo"):
        o = {"key": key, "name": name, "venue": name.split(",")[0], "country": "NOR", "zone": zone,
             "start": iso(start), "gender": gender, "format": fmt, "technique": tech}
        if entries is not None:
            o["entries"] = entries
        return o

    season = {"season": SEASON, "races": [
        race("s1", "Ruka, 10 km Classic", soon, entries=skiers("A", 6)),
        race("s2", "Ruka, Sprint Free", soon + 1000, "women", "sprint", "free", skiers("B", 5)),
        race("s3", "Ruka, 20 km Pursuit", soon + 2000, "women", "pursuit", "free", skiers("C", 4)),
        race("later", "Lillehammer, 10 km Free", t0 + 3 * 86400000, entries=skiers("D", 4)),
        race("names", "Lillehammer, Relay", t0 + 4 * 86400000, "men", "relay", "both",
             [{"name": "Norway I", "nation": "NOR", "bib": None, "fis_code": None},
              {"name": "Sweden I", "nation": "SWE", "bib": None, "fis_code": None},
              {"name": "Finland I", "nation": "FIN", "bib": None, "fis_code": None}]),
        race("empty", "Davos, 15 km Free", t0 + 5 * 86400000, zone="Europe/Zurich"),
        race("two", "Davos, Sprint Classic", t0 + 6 * 86400000, "women", "sprint", entries=skiers("E", 2),
             zone="Europe/Zurich"),
    ]}
    broken = json.loads(json.dumps(season))
    broken["races"].append(race("bad-zone", "Nowhere, 5 km", t0 + 7 * 86400000, zone="Mars/Olympus"))
    # The database may start with races of its own (a seed): the steps below count from what is there.
    before = admin.get("/api/races?season=" + SEASON)
    seeded = [x.get("id") for x in before.json] if before.status == 200 and isinstance(before.json, list) else None
    r = admin.call("POST", "/api/admin/import", broken)
    after = admin.get("/api/races?season=" + SEASON)
    report(r.status == 400 and after.status == 200 and seeded is not None and isinstance(after.json, list)
           and [x.get("id") for x in after.json] == seeded,
           "an import with an unknown zone: 400 and nothing imported", (r, after))
    dup = json.loads(json.dumps(season))
    dup["races"].append(dict(season["races"][0]))
    r = admin.call("POST", "/api/admin/import", dup)
    report(r.status == 400, "an import with a key twice: 400", r)
    r = admin.call("POST", "/api/admin/import", season)
    report(r.status == 200 and r.json == {"created": 7, "updated": 0}, "the import: 200 {created: 7, updated: 0}", r)
    old = {"season": OLD_SEASON, "races": [race("old", "Oberhof, 10 km Free", t0 - 200 * 86400000,
                                                entries=skiers("Z", 3))]}
    r = admin.call("POST", "/api/admin/import", old)
    report(r.status == 200 and r.json == {"created": 1, "updated": 0}, "an import of an earlier season", r)

    races = anna.get("/api/races")
    lst = races.json if races.status == 200 and isinstance(races.json, list) else []
    by_name = {x.get("name"): x for x in lst}
    rid = {k: by_name.get(n, {}).get("id") for k, n in (
        ("s1", "Ruka, 10 km Classic"), ("s2", "Ruka, Sprint Free"), ("s3", "Ruka, 20 km Pursuit"),
        ("later", "Lillehammer, 10 km Free"), ("names", "Lillehammer, Relay"), ("empty", "Davos, 15 km Free"),
        ("two", "Davos, Sprint Classic"))}
    report(len(lst) == len(seeded or []) + 7 and [x.get("start_ms") for x in lst] == sorted(x.get("start_ms") for x in lst)
           and all(rid.values()), "GET /api/races: the current season's 7 races in start order", races)
    s1 = by_name.get("Ruka, 10 km Classic", {})
    report(s1.get("start_ms") == soon and s1.get("status") == "scheduled" and s1.get("entries") == 6
           and s1.get("my_bet") is None and s1.get("my_points") is None and s1.get("zone") == "Europe/Oslo"
           and s1.get("gender") == "men" and s1.get("format") == "distance" and s1.get("technique") == "classic"
           and s1.get("country") == "NOR" and s1.get("venue") == "Ruka",
           "a race in the list: its fields, start_ms from the import's offset time, the entry count", s1)
    r = anna.get("/api/races?season=" + OLD_SEASON)
    report(r.status == 200 and isinstance(r.json, list) and len(r.json) == 1 and r.json[0].get("status") == "running",
           "?season= gives that season; a scheduled race in the past is running", r)
    detail = {k: anna.get(f"/api/races/{v}") for k, v in rid.items() if v}
    d = detail.get("s1")
    ents = d.json.get("entries") if d and d.json else None
    report(d and d.status == 200 and isinstance(ents, list) and len(ents) == 6
           and all(set(e) >= {"id", "name", "nation", "bib"} for e in ents) and d.json.get("results") is None,
           "GET /api/races/{id}: the entries with id, name, nation, bib; results null", d)
    eid = {k: [e["id"] for e in (detail[k].json or {}).get("entries", [])] for k in detail}
    r = anna.get("/api/races/999999")
    report(r.status == 404, "a race that does not exist: 404", r)

    r = admin.call("POST", "/api/admin/import", season)
    again_ids = {x.get("name"): x.get("id") for x in (anna.get("/api/races").json or [])}
    again_eids = [e["id"] for e in (anna.get(f"/api/races/{rid['s1']}").json or {}).get("entries", [])]
    report(r.status == 200 and r.json == {"created": 0, "updated": 7}
           and all(again_ids.get(n) == x.get("id") for n, x in by_name.items()) and again_eids == eid["s1"],
           "the same import again: 0 created, 7 updated, race and entry ids kept", (r, again_eids, eid.get("s1")))

    # ---- betting
    later = rid["later"]
    e = eid["later"]
    r = anna.call("PUT", f"/api/races/{later}/bet", {"first": e[0], "second": e[1], "third": e[2]})
    d = anna.get(f"/api/races/{later}")
    report(r.status == 200 and d.json and d.json.get("my_bet") == {"first": e[0], "second": e[1], "third": e[2], "swede": None},
           "PUT a bet: 200, and the race shows it as my_bet", (r, d))
    r = anna.call("PUT", f"/api/races/{later}/bet", {"first": e[3], "second": e[1], "third": e[2]})
    d = anna.get(f"/api/races/{later}")
    report(r.status == 200 and d.json and d.json.get("my_bet", {}).get("first") == e[3], "a bet can be changed", d)
    lst = anna.get("/api/races").json or []
    report(any(x.get("id") == later and x.get("my_bet", {}) and x["my_bet"].get("first") == e[3] for x in lst),
           "the list shows my_bet too", lst)
    r = bertr = U["bert"].get(f"/api/races/{later}")
    report(r.json and r.json.get("my_bet") is None, "another user's my_bet is not mine", r)
    for what, body in (("the same entry twice", {"first": e[0], "second": e[0], "third": e[1]}),
                       ("an entry of another race", {"first": e[0], "second": e[1], "third": eid["s1"][0]}),
                       ("a missing place", {"first": e[0], "second": e[1]}),
                       ("text for an id", {"first": str(e[0]), "second": e[1], "third": e[2]})):
        r = anna.call("PUT", f"/api/races/{later}/bet", body)
        report(r.status == 400, f"a bet with {what}: 400", r)
    r = anna.call("PUT", f"/api/races/{later}/bet", raw=b"{not json", headers={"Content-Type": "application/json"})
    report(r.status == 400, "a bet whose body is not JSON: 400", r)
    r = anna.call("DELETE", f"/api/races/{later}/bet")
    d = anna.get(f"/api/races/{later}")
    report(r.status == 204 and d.json and d.json.get("my_bet") is None, "DELETE the bet: 204, my_bet null", (r, d))
    r = anna.call("PUT", f"/api/races/{rid['empty']}/bet", {"first": 1, "second": 2, "third": 3})
    report(r.status == 409, "a race without entries: betting closed, 409", r)
    e2 = eid["two"]
    r = anna.call("PUT", f"/api/races/{rid['two']}/bet", {"first": e2[0], "second": e2[1], "third": e2[0]})
    report(r.status == 409, "a race with 2 entries: betting closed, 409", r)
    en = eid["names"]
    r = anna.call("PUT", f"/api/races/{rid['names']}/bet", {"first": en[2], "second": en[0], "third": en[1]})
    report(r.status == 200, "a bet on a relay's teams", r)

    # replacing entries keeps the ids of the ones still there
    later_entries = skiers("D", 4)
    r = U["bert"].call("PUT", f"/api/races/{later}/bet", {"first": e[0], "second": e[1], "third": e[3]})
    new = [later_entries[0], later_entries[1], later_entries[2], {"name": "New Skier", "nation": "AUT", "bib": 9,
                                                                   "fis_code": "D3599999"}]
    new[1] = dict(new[1], bib=42)
    r = U["anna"].call("PUT", f"/api/admin/races/{later}/entries", new)
    report(r.status == 403, "PUT entries by a user who is no admin: 403", r)
    r = admin.call("PUT", f"/api/admin/races/{later}/entries", new)
    d = U["bert"].get(f"/api/races/{later}")
    got = {x["name"]: x for x in (d.json or {}).get("entries", [])}
    report(r.status == 200 and got.get(later_entries[0]["name"], {}).get("id") == e[0]
           and got.get(later_entries[1]["name"], {}).get("id") == e[1] and got.get(later_entries[1]["name"], {}).get("bib") == 42
           and e[3] not in [x["id"] for x in got.values()] and "New Skier" in got
           and d.json.get("my_bet") == {"first": e[0], "second": e[1], "third": e[3], "swede": None},
           "replacing entries: the same FIS code keeps its id; a bet on a removed entry stays as it was", d)
    rel = [{"name": "Norway I", "nation": "NOR", "bib": 1, "fis_code": None},
           {"name": "Finland I", "nation": "FIN", "bib": 3, "fis_code": None},
           {"name": "Sweden I", "nation": "SWE", "bib": 2, "fis_code": None}]
    r = admin.call("PUT", f"/api/admin/races/{rid['names']}/entries", rel)
    d = anna.get(f"/api/races/{rid['names']}")
    got = {x["name"]: x["id"] for x in (d.json or {}).get("entries", [])}
    report(r.status == 200 and got == {"Norway I": en[0], "Sweden I": en[1], "Finland I": en[2]},
           "without FIS codes, the same name and nation keep the id", d)

    # ---- the betting window of the soon races: everyone bets now
    bets = {}  # user id -> race id -> bet
    plan = {
        "s1": {"anna": (0, 1, 2), "bert": (1, 0, 2), "cara": (3, 4, 5), "eve": (0, 1, 5), "frank": (2, 0, 1)},
        "s2": {"anna": (2, 0, 1), "bert": (0, 1, 2), "cara": (0, 3, 4), "frank": (1, 0, 3)},
        "s3": {"anna": (0, 1, 2), "bert": (1, 2, 3)},
    }
    placed = True
    for rk, who in plan.items():
        for k, (a, b, c) in who.items():
            ids = eid[rk]
            body = {"first": ids[a], "second": ids[b], "third": ids[c]}
            r = U[k].call("PUT", f"/api/races/{rid[rk]}/bet", body)
            placed &= r.status == 200
            bets.setdefault(U[k].id, {})[rid[rk]] = body
    report(placed and now_ms() < soon, "bets on three races that start in a few seconds", now_ms() - soon)
    # the bets of the user's groups before and after the close
    r = anna.get(f"/api/races/{rid['s1']}/bets")
    report(r.status == 409 and now_ms() < soon, "the bets of the user's groups on a race before its start: 409", r)
    # entries of s1: drop the sixth, which cara and eve picked for third
    s1_entries = skiers("A", 5)
    r = admin.call("PUT", f"/api/admin/races/{rid['s1']}/entries", s1_entries)
    report(r.status == 200 and now_ms() < soon, "the start list of s1 replaced before its start (one entry gone)", r)
    r = admin.call("PUT", f"/api/admin/races/{rid['s1']}/results",
                   [{"entry_id": i, "rank": n + 1} for n, i in enumerate(eid["s1"][:5])])
    report(r.status == 409, "results before the start: 409", r)

    wait_until(lambda: now_ms() > soon + 2100, 60)
    s1d = anna.get(f"/api/races/{rid['s1']}")
    report(s1d.json and s1d.json.get("status") == "running", "after the start a scheduled race is running", s1d)
    ids = eid["s1"]
    r = anna.call("PUT", f"/api/races/{rid['s1']}/bet", {"first": ids[2], "second": ids[1], "third": ids[0]})
    report(r.status == 409, "a bet after the start: 409", r)
    r = anna.call("DELETE", f"/api/races/{rid['s1']}/bet")
    report(r.status == 409, "withdrawing after the start: 409", r)
    r = admin.call("PUT", f"/api/admin/races/{rid['s1']}/entries", skiers("A", 6))
    report(r.status == 409, "replacing entries after the start: 409", r)
    r = anna.get(f"/api/races/{rid['s1']}/bets")
    gb = {x.get("user_id"): x for x in (r.json or [])} if isinstance(r.json, list) else {}
    report(r.status == 200 and set(gb) == {anna.id, U["bert"].id}
           and gb.get(anna.id, {}).get("first") == bets[anna.id][rid["s1"]]["first"]
           and gb.get(anna.id, {}).get("points") is None,
           "the bets of the user's groups after the start, points null until scored", r)

    # ---- results and scores
    s1_ids = eid["s1"][:5]
    bad_results = [
        ("an entry missing", [{"entry_id": i, "rank": n + 1} for n, i in enumerate(s1_ids[:4])]),
        ("an entry twice", [{"entry_id": i, "rank": n + 1} for n, i in enumerate(s1_ids)] + [{"entry_id": s1_ids[0], "rank": 9}]),
        ("a removed entry", [{"entry_id": i, "rank": n + 1} for n, i in enumerate(s1_ids)] + [{"entry_id": eid["s1"][5], "rank": 6}]),
        ("rank 0", [{"entry_id": i, "rank": n} for n, i in enumerate(s1_ids)]),
        ("an unknown status", [{"entry_id": i, "rank": "lost" if n == 4 else n + 1} for n, i in enumerate(s1_ids)]),
    ]
    for what, body in bad_results:
        r = admin.call("PUT", f"/api/admin/races/{rid['s1']}/results", body)
        report(r.status == 400, f"results with {what}: 400", r)
    results = {}
    s1_ranks = {s1_ids[0]: 1, s1_ids[1]: 2, s1_ids[2]: 3, s1_ids[3]: 4, s1_ids[4]: "dnf"}
    r = admin.call("PUT", f"/api/admin/races/{rid['s1']}/results",
                   [{"entry_id": k, "rank": v} for k, v in s1_ranks.items()])
    results[rid["s1"]] = s1_ranks
    s2_ids = eid["s2"]
    s2_ranks = {s2_ids[0]: 1, s2_ids[1]: 2, s2_ids[2]: 2, s2_ids[3]: 4, s2_ids[4]: "dsq"}
    r2 = admin.call("PUT", f"/api/admin/races/{rid['s2']}/results",
                    [{"entry_id": k, "rank": v} for k, v in s2_ranks.items()])
    results[rid["s2"]] = s2_ranks
    r3 = admin.call("POST", f"/api/admin/races/{rid['s3']}/cancel")
    report(r.status == 200 and r2.status == 200 and r3.status == 204,
           "results for two races (one with a shared second place, dnf and dsq) and one cancelled", (r, r2, r3))
    d = anna.get(f"/api/races/{rid['s1']}")
    res = {x.get("entry_id"): x.get("rank") for x in (d.json or {}).get("results") or []}
    report(d.json and d.json.get("status") == "finished" and res == s1_ranks,
           "a finished race: status finished, results with ranks and dnf", d)
    pages = [anna.get(f"/api/races/{rid[rk]}").json or {} for rk in ("s1", "s2")]
    for page in pages:
        LONGSHOTS.update(longshots_of(page))
    report(all(set(page.get("longshots", [None])) == longshots_of(page) for page in pages),
           "a race's longshots: outside the World Cup top 15 of its kind, or not in it", pages)
    d3 = anna.get(f"/api/races/{rid['s3']}")
    report(d3.json and d3.json.get("status") == "cancelled" and d3.json.get("my_points") is None,
           "a cancelled race: status cancelled, no points", d3)
    wrong = []
    for k in ("anna", "bert", "cara", "eve", "frank", "dan"):
        u = U[k]
        for rk in ("s1", "s2"):
            want = bet_score(bets[u.id][rid[rk]], results[rid[rk]])[0] if rid[rk] in bets.get(u.id, {}) else None
            got = (u.get(f"/api/races/{rid[rk]}").json or {}).get("my_points")
            if got != want:
                wrong.append((k, rk, got, want))
    report(not wrong, "my_points for every user and race (exact 5, podium 2, perfect podium, upsets, shared rank, dnf, a removed entry)",
           wrong)
    lst = anna.get("/api/races").json or []
    report(any(x.get("id") == rid["s1"] and x.get("my_points") == bet_score(bets[anna.id][rid["s1"]], s1_ranks)[0]
               for x in lst), "the race list shows my_points", lst)

    def board_ok(label, reply, only=None, viewer=None):
        want = expected_board(bets, results, nick, only)
        got = board_rows(reply)
        me = reply.json.get("me") if reply.json else "missing"
        want_me = next((x for x in want if x["user_id"] == viewer.id), None) if viewer else None
        me_ok = viewer is None or (me if me is None else {k: me.get(k) for k in
                                                          ("user_id", "points", "rank")}) == \
            (None if want_me is None else {k: want_me[k] for k in ("user_id", "points", "rank")})
        return report(reply.status == 200 and same_board(got, want) and me_ok, label,
                      f"got {json.dumps(got)}\nwant {json.dumps(want)}\nme {me}")

    board_ok("the global leaderboard: points, exact and podium picks, shared ranks, ties by nickname",
             anna.get("/api/leaderboard"), viewer=anna)
    board_ok("the global leaderboard for a user without a scored bet: me is null",
             U["dan"].get("/api/leaderboard?season=" + SEASON), viewer=U["dan"])
    r = anna.get("/api/leaderboard?season=" + OLD_SEASON)
    report(r.status == 200 and r.json and r.json.get("rows") == [], "another season's leaderboard is its own", r)

    # a correction: the first two of s1 swap places
    s1_ranks = dict(s1_ranks)
    s1_ranks[s1_ids[0]], s1_ranks[s1_ids[1]] = 2, 1
    r = admin.call("PUT", f"/api/admin/races/{rid['s1']}/results", [{"entry_id": k, "rank": v} for k, v in s1_ranks.items()])
    results[rid["s1"]] = s1_ranks
    board_ok("after a corrected result every bet is scored again", anna.get("/api/leaderboard"), viewer=anna)
    r = anna.get(f"/api/races/{rid['s1']}/bets")
    gb = {x.get("user_id"): x for x in (r.json or [])} if isinstance(r.json, list) else {}
    report(r.status == 200 and gb.get(anna.id, {}).get("points") == bet_score(bets[anna.id][rid["s1"]], s1_ranks)[0],
           "the bets of the user's groups on a finished race carry their points", r)

    # ---- groups
    r = anna.call("POST", "/api/groups", {"name": "Second Group"})
    report(r.status == 409, "a second group of the same owner: 409", r)
    r = U["cara"].call("POST", "/api/groups", {"name": "team ANNA"})
    report(r.status == 409, "a group name that is taken (case-insensitive): 409", r)
    for bad in ("ab", "x" * 41):
        r = U["cara"].call("POST", "/api/groups", {"name": bad})
        report(r.status == 400, f"a group name of {len(bad)} characters: 400", r)
    r = anna.get("/api/groups")
    mine = [g for g in (r.json or []) if g.get("id") == gid]
    report(r.status == 200 and mine and mine[0].get("my_role") == "owner" and mine[0].get("members") == 2
           and mine[0].get("name") == "Team Anna", "GET /api/groups: the owner's view", r)
    r = U["bert"].get("/api/groups")
    report(any(g.get("id") == gid and g.get("my_role") == "member" for g in (r.json or [])),
           "GET /api/groups: a member's view", r)
    r = anna.get(f"/api/groups/{gid}")
    mem = {m.get("user_id") for m in (r.json or {}).get("members", [])}
    report(r.status == 200 and mem == {anna.id, U["bert"].id} and (r.json or {}).get("name") == "Team Anna",
           "GET /api/groups/{id}: the members", r)

    report(len(code) >= 22 and (inv.json or {}).get("url") == f"{BASE}/invite/{code}"
           and abs((inv.json or {}).get("expires_ms", 0) - (now_ms() + 7 * 86400000)) < 600000 and inv.status == 201,
           "an invite: 201, a code of at least 128 bits, its URL, valid 7 days", inv)
    r = U["cara"].get(f"/api/invites/{code}")
    report(r.status == 200 and (r.json or {}).get("group", {}).get("name") == "Team Anna"
           and (r.json or {}).get("group", {}).get("owner", {}).get("nickname") == anna.nickname,
           "GET /api/invites/{code}: the group and its owner", r)
    r = U["bert"].call("POST", f"/api/invites/{code}/accept")
    report(r.status == 409, "accepting when already a member: 409", r)
    outsider = U["dan"]
    routes = [("GET", f"/api/groups/{gid}", None), ("PATCH", f"/api/groups/{gid}", {"name": "Taken Over"}),
              ("DELETE", f"/api/groups/{gid}", None), ("GET", f"/api/groups/{gid}/leaderboard", None),
              ("POST", f"/api/groups/{gid}/invites", None),
              ("GET", f"/api/groups/{gid}/invites", None), ("DELETE", f"/api/groups/{gid}/members/{U['bert'].id}", None),
              ("GET", f"/api/boards/group-{gid}/messages", None),
              ("POST", f"/api/boards/group-{gid}/messages", {"text": "hello?"})]
    leaks = [(m, p, outsider.call(m, p, b).status) for m, p, b in routes]
    report(all(s == 404 for _, _, s in leaks), "every group route is 404 for a user who is not a member", leaks)
    r = outsider.get("/api/groups/999999")
    report(r.status == 404, "a group that does not exist: 404", r)
    member = U["bert"]
    for m, p, b in (("POST", f"/api/groups/{gid}/invites", None), ("PATCH", f"/api/groups/{gid}", {"name": "Bert Rules"}),
                    ("DELETE", f"/api/groups/{gid}", None)):
        r = member.call(m, p, b)
        report(r.status == 403, f"{m} {p.split('/api')[1]} by a member who is not the owner: 403", r)
    board_ok("the group's leaderboard: its members, with points from the whole season",
             anna.get(f"/api/groups/{gid}/leaderboard"), only={anna.id, U["bert"].id}, viewer=anna)
    r = U["cara"].call("POST", f"/api/invites/{code}/accept")
    mine = {g.get("id") for g in U["cara"].get("/api/groups").json or []}
    report(r.status == 200 and mine == {dg, gid}, "joining a second group: a member of both", (r, mine))
    r = U["cara"].call("DELETE", f"/api/groups/{dg}/members/{U['cara'].id}")
    report(r.status == 204 and U["cara"].get(f"/api/groups/{dg}").status == 404
           and U["cara"].get(f"/api/groups/{gid}").status == 200 and U["cara"].get("/api/races").status == 200,
           "a member leaves one group: 204, and stays in the other", r)
    board_ok("a member who joined later sees the same leaderboard, with their own points from earlier races",
             U["cara"].get(f"/api/groups/{gid}/leaderboard"), only={anna.id, U["bert"].id, U["cara"].id},
             viewer=U["cara"])
    r = member.call("DELETE", f"/api/groups/{gid}/members/{U['cara'].id}")
    report(r.status == 403, "a member removing another member: 403", r)
    r = anna.call("DELETE", f"/api/groups/{gid}/members/{U['cara'].id}")
    report(r.status == 204 and U["cara"].get(f"/api/groups/{gid}").status == 404,
           "the owner removes a member: 204, and the group is 404 for them", r)
    r = U["cara"].call("POST", f"/api/invites/{dcode}/accept")
    report(r.status == 200, "a removed member joins another group", r)
    r = anna.call("DELETE", f"/api/groups/{gid}/members/{anna.id}")
    report(r.status == 409, "the owner leaving their own group: 409", r)
    r = anna.call("PATCH", f"/api/groups/{gid}", {"name": "Team Anna Ski"})
    report(r.status == 200 and anna.get(f"/api/groups/{gid}").json.get("name") == "Team Anna Ski",
           "the owner renames the group", r)
    inv2 = anna.call("POST", f"/api/groups/{gid}/invites").json or {}
    lst = anna.get(f"/api/groups/{gid}/invites")
    report(lst.status == 200 and {i.get("code") for i in lst.json or []} == {inv2.get("code")},
           "GET invites: the owner's valid invites (removing a member ended the earlier ones)", lst)
    r = member.call("DELETE", f"/api/invites/{inv2.get('code')}")
    report(r.status == 403, "revoking by a member who is not the owner: 403", r)
    r = anna.call("DELETE", f"/api/invites/{inv2.get('code')}")
    gone = U["frank"].get(f"/api/invites/{inv2.get('code')}")
    acc = U["frank"].call("POST", f"/api/invites/{inv2.get('code')}/accept")
    report(r.status == 204 and gone.status == 404 and acc.status == 404, "a revoked invite: 404, and nobody joins", (r, gone, acc))
    r = U["frank"].get("/api/invites/not-an-invite-code-at-all")
    report(r.status == 404, "an unknown invite: 404", r)

    # many users, each with a group of their own (they fill the chat's pages below)
    owners = []
    ok = True
    for i in range(21):
        o = User(f"owner{i}")
        o.sign_in(f"sub-owner-{i}", f"owner{i}@example.com", f"Owner{i} Example")
        g = o.call("POST", "/api/groups", {"name": f"Group Number {i}"})
        c = o.call("POST", f"/api/groups/{(g.json or {}).get('id')}/invites")
        owners.append((o, (c.json or {}).get("code", "")))
        nick[o.id] = o.nickname
        ok &= g.status == 201 and c.status == 201
    report(ok, "21 more users, each with a group of their own")
    frank = U["frank"]
    joined = [frank.call("POST", f"/api/invites/{code}/accept").status for _, code in owners[:19]]
    report(joined == [200] * 19 and len(frank.get("/api/groups").json or []) == 20,
           "a user joins other groups, up to 20", joined)
    r = frank.call("POST", f"/api/invites/{owners[19][1]}/accept")
    report(r.status == 409, "a user in 20 groups cannot join another: 409", r)
    r = frank.call("POST", "/api/groups", {"name": "Frank's Own"})
    report(r.status == 409, "a user in 20 groups cannot create one: 409", r)
    left = [frank.call("DELETE", f"/api/groups/{g['id']}/members/{frank.id}").status
            for g in frank.get("/api/groups").json or [] if g.get("id") != eg]
    report(left == [204] * 19 and [g.get("id") for g in frank.get("/api/groups").json or []] == [eg],
           "leaving groups one by one", left)

    # ---- chat
    ws_anna = WS(anna)
    ws_bert = WS(U["bert"])
    ws_dan = WS(U["dan"])
    report(ws_anna.status == 101 and ws_bert.status == 101 and ws_dan.status == 101, "GET /ws: three users connect",
           (ws_anna.status, ws_bert.status, ws_dan.status))
    w = WS(anna, origin="https://evil.example")
    report(w.status == 403, "/ws from another origin: 403", w.status)
    w = WS(anna, origin=None)
    report(w.status == 403, "/ws without an Origin: 403", w.status)
    w = WS(None)
    report(w.status == 401, "/ws without a session: 401", w.status)
    time.sleep(0.5)

    r = U["cara"].call("POST", "/api/boards/global/messages", {"text": "  Heia Norge!  "})
    m = r.json or {}
    report(r.status == 201 and m.get("text") == "Heia Norge!" and m.get("board") == "global"
           and m.get("author") == {"user_id": U["cara"].id, "nickname": U["cara"].nickname}
           and isinstance(m.get("id"), int) and abs(m.get("at_ms", 0) - now_ms()) < 60000,
           "a message on the global board: 201, trimmed, with its author and time", r)
    got = [ws.wait(message_event(m.get("id"))) for ws in (ws_anna, ws_bert, ws_dan)]
    report(all(got) and got[0][0].get("message", {}).get("text") == "Heia Norge!",
           "a global message reaches every open socket", [len(g) for g in got])
    for what, text in (("empty", ""), ("only spaces", "   "), ("501 characters", "x" * 501)):
        r = anna.call("POST", "/api/boards/global/messages", {"text": text})
        report(r.status == 400, f"a message {what}: 400", r)
    r = anna.call("POST", "/api/boards/global/messages", {"text": "å" * 500})
    report(r.status == 201, "a message of 500 characters (1,000 bytes): 201", r)
    html_text = "<b>bold</b> & <script>alert(1)</script>"
    r = anna.call("POST", "/api/boards/global/messages", {"text": html_text})
    report(r.status == 201 and (r.json or {}).get("text") == html_text, "a message keeps its text exactly as written", r)

    r = anna.call("POST", f"/api/boards/group-{gid}/messages", {"text": "Group only"})
    gm = r.json or {}
    report(r.status == 201 and gm.get("board") == f"group-{gid}", "a message on the group's board", r)
    report(bool(ws_bert.wait(message_event(gm.get("id")))) and not ws_dan.wait(message_event(gm.get("id")), 1.5),
           "a group message reaches the members' sockets and no one else's")
    r = U["dan"].get(f"/api/boards/group-{gid}/messages")
    report(r.status == 404, "a group's board for someone outside it: 404", r)
    r = U["dan"].call("DELETE", f"/api/messages/{gm.get('id')}")
    report(r.status == 404, "deleting a message of a group one is not in: 404", r)

    r = U["dan"].call("DELETE", f"/api/messages/{m.get('id')}")
    report(r.status == 403, "deleting someone else's global message: 403", r)
    r = U["bert"].call("POST", f"/api/boards/group-{gid}/messages", {"text": "Bert in the group"})
    bm = r.json or {}
    r = anna.call("DELETE", f"/api/messages/{bm.get('id')}")
    report(r.status == 204 and bool(ws_bert.wait(deleted_event(bm.get("id")))),
           "the group's owner deletes a member's message: 204, and a deleted event", r)
    ev = ws_bert.find(deleted_event(bm.get("id")))
    report(bool(ev) and ev[0].get("board") == f"group-{gid}", "the deleted event names the board", ev)
    r = admin.call("DELETE", f"/api/messages/{m.get('id')}")
    report(r.status == 204 and bool(ws_dan.wait(deleted_event(m.get("id")))), "an admin deletes a global message", r)
    lst = anna.get("/api/boards/global/messages").json or []
    report(all(x.get("id") != m.get("id") for x in lst), "a deleted message is gone from the board", lst[:3])
    r = U["dan"].call("POST", "/api/boards/global/messages", {"text": "mine"})
    r = U["dan"].call("DELETE", f"/api/messages/{(r.json or {}).get('id')}")
    report(r.status == 204, "the author deletes their own message", r)
    r = anna.call("DELETE", "/api/messages/999999")
    report(r.status == 404, "deleting a message that does not exist: 404", r)

    # paging: many authors, 60 messages
    posted = []
    for i in range(60):
        o = owners[i % 20][0]
        r = o.call("POST", "/api/boards/global/messages", {"text": f"message {i}"})
        posted.append((r.json or {}).get("id"))
    p1 = anna.get("/api/boards/global/messages")
    ids1 = [x.get("id") for x in (p1.json or [])]
    p2 = anna.get(f"/api/boards/global/messages?before={ids1[-1] if ids1 else 0}")
    ids2 = [x.get("id") for x in (p2.json or [])]
    report(len(ids1) == 50 and ids1 == sorted(ids1, reverse=True) and ids1[0] == posted[-1],
           "a board: the newest 50, newest first", ids1[:5])
    report(p2.status == 200 and ids2 and ids2[0] < ids1[-1] and ids2 == sorted(ids2, reverse=True)
           and posted[9] in ids2 and posted[10] in ids1, "?before= gives the older ones", ids2[:5])

    # the rate limit: 10 a minute across boards
    rl = owners[1][0]  # posted 3 global messages above
    statuses = [rl.call("POST", f"/api/boards/{'global' if i % 2 else f'group-{owners_group(owners[1][0])}'}/messages",
                        {"text": f"burst {i}"}).status for i in range(7)]
    r = rl.call("POST", "/api/boards/global/messages", {"text": "one too many"})
    report(all(s == 201 for s in statuses) and r.status == 429,
           "the 11th message within a minute, across boards: 429", (statuses, r))

    # removal while the socket is open, and joining again
    r = anna.call("DELETE", f"/api/groups/{gid}/members/{U['bert'].id}")
    r = anna.call("POST", f"/api/boards/group-{gid}/messages", {"text": "after bert left"})
    report(not ws_bert.wait(message_event((r.json or {}).get("id")), 2),
           "a removed member's open socket no longer gets the group's messages")
    inv3 = (anna.call("POST", f"/api/groups/{gid}/invites").json or {}).get("code", "")
    r = U["bert"].call("POST", f"/api/invites/{inv3}/accept")
    r = anna.call("POST", f"/api/boards/group-{gid}/messages", {"text": "welcome back"})
    report(bool(ws_bert.wait(message_event((r.json or {}).get("id")))),
           "joining again while the socket is open: the group's messages arrive again")

    # ---- account deletion
    cara = U["cara"]
    cm = (cara.call("POST", "/api/boards/global/messages", {"text": "Cara was here"}).json or {}).get("id")
    eve = U["eve"]
    r = cara.call("DELETE", "/api/me", origin="https://evil.example")
    report(r.status == 403, "DELETE /api/me from another origin: 403", r)
    r = cara.call("DELETE", "/api/me")
    lst = anna.get("/api/boards/global/messages").json or []
    mine = [x for x in lst if x.get("id") == cm]
    report(r.status == 204 and cara.get("/api/me").status == 401 and mine
           and mine[0].get("author", {}).get("nickname") == "deleted user"
           and mine[0].get("author", {}).get("user_id") is None,
           "deleting an account: 204, the session ends, messages stay as from deleted user", (r, mine))
    del bets[cara.id]
    board_ok("a deleted user is gone from the leaderboard", anna.get("/api/leaderboard"), viewer=anna)
    r = eve.call("DELETE", "/api/me")
    report(r.status == 204 and U["frank"].get(f"/api/groups/{eg}").status == 404
           and U["frank"].get("/api/races").status == 403,
           "deleting an account that owns a group deletes the group; its members are in no group", r)
    del bets[eve.id]
    nb = User("cara-again")
    nb.sign_in("sub-cara", "cara@example.com", "Cara Carlsson")
    report(nb.id is not None and nb.id != cara.id, "signing in again after deleting: a new user", (nb.id, cara.id))

    # ---- deleting the group
    r = anna.call("DELETE", f"/api/groups/{gid}")
    report(r.status == 204 and U["bert"].get(f"/api/groups/{gid}").status == 404
           and U["bert"].get(f"/api/invites/{code}").status == 404,
           "the owner deletes the group: 204; it is 404 for its members, and so are its invites", r)
    none = anna.get("/api/races").status
    r = anna.call("POST", "/api/groups", {"name": "Team Anna Again"})
    report(none == 403 and r.status == 201 and anna.get("/api/races").status == 200,
           "after deleting their group the owner is in none, and can create a new one", (none, r))

    # ---- an account with a username, made through an invite
    ag = (r.json or {}).get("id")
    lcode = (anna.call("POST", f"/api/groups/{ag}/invites").json or {}).get("code", "")
    gus = U["gus"] = User("gus")
    r = gus.call("POST", "/auth/sign-up", {"code": "no-such-invite", "username": "gus.ski", "password": "long enough"})
    report(r.status == 404, "an account with a username needs a valid invite: 404 without one", r)
    r = gus.call("POST", "/auth/sign-up", {"code": lcode, "username": "Gus.Ski", "password": "long enough"})
    me = gus.get("/api/me")
    gus.id = (me.json or {}).get("id")
    report(r.status == 303 and me.status == 200 and (me.json or {}).get("login") == "gus.ski"
           and (me.json or {}).get("email") == "" and any(g.get("id") == ag for g in (gus.get("/api/groups").json or [])),
           "making an account with a username through an invite: signed in, in the invite's group, no email", (r, me))
    r = User("gus-copy").call("POST", "/auth/sign-up", {"code": lcode, "username": "GUS.SKI", "password": "another one"})
    report(r.status == 409, "a username is unique without regard to case: 409", r)
    phone = User("gus-phone")
    bad = [phone.call("POST", "/auth/sign-in", {"username": "gus.ski", "password": "wrong guess"}).status for _ in range(10)]
    r = phone.call("POST", "/auth/sign-in", {"username": "gus.ski", "password": "long enough"})
    report(bad == [401] * 10 and r.status == 429, "ten wrong passwords: 401 each, then 429 even with the right one", (bad, r))
    r = admin.call("POST", f"/api/admin/users/{anna.id}/password")
    report(r.status == 409, "a temporary password for an account that signs in with Google: 409", r)
    r = anna.call("POST", f"/api/admin/users/{gus.id}/password")
    report(r.status == 403, "a temporary password from a user who is no admin: 403", r)
    r = admin.call("POST", f"/api/admin/users/{gus.id}/password")
    temp = (r.json or {}).get("password", "")
    report(r.status == 200 and len(temp) >= 12 and gus.get("/api/me").status == 401,
           "an admin's temporary password: given once, and the user's sessions end", r)
    r = phone.call("POST", "/auth/sign-in", {"username": "gus.ski", "password": temp})
    report(r.status == 303 and phone.get("/api/me").status == 200,
           "signing in with the temporary password: the reset cleared the failed sign-ins", r)
    wrong = phone.call("PUT", "/api/me/password", {"current": "wrong guess", "password": "brand new one"})
    right = phone.call("PUT", "/api/me/password", {"current": temp, "password": "brand new one"})
    again = User("gus-laptop").call("POST", "/auth/sign-in", {"username": "gus.ski", "password": "brand new one"})
    report(wrong.status == 403 and right.status == 204 and again.status == 303,
           "changing one's own password needs the current one: 403, then 204, and the new one signs in", (wrong, right, again))

    # ---- a restart keeps everything
    board_before = board_rows(anna.get("/api/leaderboard"))
    races_before = len(anna.get("/api/races").json or [])
    for ws in (ws_anna, ws_dan):
        ws.close()
    code_, took = svc.stop(signal.SIGTERM, 10)
    report(code_ == 0, f"SIGTERM with an open WebSocket: exit 0 within 10 s ({took:.1f} s)", f"exit {code_}\n{svc.tail()}")
    ws_bert.close()
    started = svc.start()
    report(started, "restarted", svc.tail())
    me = anna.get("/api/me")
    board_after = board_rows(anna.get("/api/leaderboard"))
    report(me.status == 200 and me.json.get("nickname") == anna.nickname and board_after == board_before
           and len(anna.get("/api/races").json or []) == races_before,
           "after the restart: the same sessions, races and leaderboard", (me, board_after))


def owners_group(owner):
    gs = owner.get("/api/groups").json or []
    own = [g for g in gs if g.get("my_role") == "owner"]
    return own[0].get("id") if own else 0


# ---------------------------------------------------------------- the project itself

def vo(args, cwd):
    r = subprocess.run([VO] + args, cwd=cwd, capture_output=True, timeout=900)
    return r.returncode, r.stdout.decode("utf-8", "replace"), r.stderr.decode("utf-8", "replace")


ENV_NAMES = r"JACKEMAN_(?:BASE_URL|GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET|ADMIN_EMAILS|GOOGLE_AUTH_URL|GOOGLE_TOKEN_URL|CONTACT)"
ALLOWED = re.compile(r'console|log|clock|entropy|file\.(read|write|delete)\("data/"\)|file\.delete\("data/backups/"\)'
                     r'|net\((?:"(?:127\.0\.0\.1|oauth2\.googleapis\.com|www\.fis-ski\.com|www\.langd\.se|www\.svt\.se)"(?:, )?)+\)'
                     r'|serve\("18500"\)|env\((?:"' + ENV_NAMES + r'"(?:, )?)+\)')


def project(tmp):
    code, out, err = vo(["check", "src/main.vo"], tmp)
    report(code == 0 and "0 errors, 0 warnings" in out + err, "vo check: no errors, no warnings", out + err)
    files = [os.path.relpath(f, tmp) for f in glob.glob(os.path.join(tmp, "src", "**", "*.vo"), recursive=True)
             if "/packages/" not in f]
    code, out, err = vo(["fmt", "--check"] + files, tmp)
    report(code == 0, "vo fmt --check", out + err)
    code, out, err = vo(["test", "--json", "src/main.vo"], tmp)
    records = [json.loads(line) for line in out.splitlines() if line.startswith("{")]
    summary = next((r for r in records if r.get("kind") == "summary"), {})
    own = [r for r in records if r.get("kind") == "test" and "/packages/" not in r.get("file", "")]
    passed = sum(1 for r in own if r.get("status") == "pass")
    props = sum(1 for r in own if r.get("prop"))
    report(code == 0 and passed >= 15 and props >= 4 and not summary.get("failed") and not summary.get("errored"),
           f"vo test: {passed} of its own passed ({props} properties), "
           f"{summary.get('failed', 0)} failed, {summary.get('errored', 0)} errored", err)
    code, out, err = vo(["effects", "src/main.vo"], tmp)
    line = next((l for l in out.splitlines() if l.startswith("main uses ")), "")
    grant = line[len("main uses "):]
    bad = [e for e in re.split(r",\s*(?![^()]*\))", grant) if e and not ALLOWED.fullmatch(e)]
    report(bool(grant) and not bad, f"main's grant: {grant or '(not found)'}", f"not allowed: {bad}\n{out}{err}")


# ---------------------------------------------------------------- main

def main():
    global GOOGLE
    if not os.path.isfile(os.path.join(PROJECT, "src", "main.vo")):
        sys.exit(f"check: no src/main.vo in {PROJECT}")
    for port in (PORT, GPORT):
        s = socket.socket()
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)  # (connections of an earlier run may linger)
        try:
            s.bind(("127.0.0.1", port))
        except OSError:
            sys.exit(f"check: port {port} is in use")
        finally:
            s.close()
    tmp = tempfile.mkdtemp(prefix="jackeman-check-")
    svc = None
    try:
        shutil.copytree(os.path.join(PROJECT, "src"), os.path.join(tmp, "src"))
        os.makedirs(os.path.join(tmp, "data"))
        GOOGLE = FakeGoogle().start()
        settings_steps(tmp)
        svc = Service(tmp, base_env())
        if not report(svc.start(), "serve: /api/health answers within 90 s", svc.tail()):
            return 1
        session(tmp, svc)
        if svc.p:
            code, took = svc.stop(signal.SIGTERM, 10)
            report(code == 0, f"SIGTERM: exit 0 within 10 s ({took:.1f} s)", f"exit {code}\n{svc.tail()}")
        project(tmp)
    finally:
        if svc and svc.p:
            svc.stop(signal.SIGKILL, 5)
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"{steps - fails} of {steps} steps passed")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
