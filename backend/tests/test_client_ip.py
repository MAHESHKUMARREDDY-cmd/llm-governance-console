"""Client-address resolution behind a trusted reverse proxy.

Rate limits key on the client address. Behind nginx the direct peer is the
proxy, so the app reads ``X-Forwarded-For`` - but only when the peer is a
configured trusted proxy, and only the hop the proxy itself appended.
"""

import ipaddress
import os
import uuid

from fastapi.testclient import TestClient
from starlette.requests import Request

os.environ.setdefault("AUTH_ENABLED", "false")

import app.main as main
import app.security as security


def _request(peer: str, forwarded: str | None = None) -> Request:
    headers = []
    if forwarded is not None:
        headers.append((b"x-forwarded-for", forwarded.encode()))
    return Request({"type": "http", "client": (peer, 12345), "headers": headers})


def _trust(monkeypatch, *cidrs: str):
    monkeypatch.setattr(
        main, "TRUSTED_PROXY_NETWORKS", tuple(ipaddress.ip_network(c) for c in cidrs)
    )


def test_header_is_ignored_when_no_proxy_is_trusted(monkeypatch):
    _trust(monkeypatch)
    assert main._client_ip(_request("10.0.0.5", "1.2.3.4")) == "10.0.0.5"


def test_device_facing_caller_cannot_spoof_the_header(monkeypatch):
    _trust(monkeypatch, "10.0.0.0/8")
    # Peer is not a trusted proxy, so its header is not believed.
    assert main._client_ip(_request("198.51.100.5", "1.2.3.4")) == "198.51.100.5"


def test_proxy_chain_skips_trusted_hops(monkeypatch):
    _trust(monkeypatch, "10.0.0.0/8")
    # Real client, then an internal proxy hop, then the peer we see.
    header = "9.9.9.9, 203.0.113.7, 10.1.2.3"
    assert main._client_ip(_request("10.0.0.5", header)) == "203.0.113.7"


def test_unparsable_hops_are_skipped(monkeypatch):
    _trust(monkeypatch, "10.0.0.0/8")
    assert main._client_ip(_request("10.0.0.5", "unknown, 203.0.113.7")) == "203.0.113.7"


def test_missing_header_falls_back_to_the_peer(monkeypatch):
    _trust(monkeypatch, "10.0.0.0/8")
    assert main._client_ip(_request("10.0.0.5")) == "10.0.0.5"
    assert main._client_ip(_request("10.0.0.5", "10.2.2.2")) == "10.0.0.5"


def _enable_auth(monkeypatch) -> None:
    monkeypatch.setattr(security, "AUTH_ENABLED", True)
    monkeypatch.setattr(security, "AUTH_TOKEN_SECRET", "test-client-ip-secret")
    for name in [
        "ADMIN_AUTH_TOKEN", "VIEWER_AUTH_TOKEN", "GLOBAL_ADMIN_AUTH_TOKEN",
        "SUPER_ADMIN_AUTH_TOKEN", "SYSTEM_ADMIN_AUTH_TOKEN",
        "STANDARD_ADMIN_AUTH_TOKEN", "STANDARD_USER_AUTH_TOKEN", "PARTNER_AUTH_TOKEN",
    ]:
        monkeypatch.setattr(security, name, "")
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_EMAIL", 100)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_IP", 1)
    main.LOGIN_RATE_LIMIT_EMAIL.clear()
    main.LOGIN_RATE_LIMIT_IP.clear()


def _attempt(proxy: TestClient, forwarded: str, email: str):
    """One sign-in attempt from behind the proxy, one bucket per address."""
    return proxy.post(
        "/api/auth/login",
        json={"email": email, "password": "Wrong-Pass-1234"},
        headers={"X-Forwarded-For": forwarded},
    )


def test_two_forwarded_clients_get_separate_buckets(monkeypatch):
    """Different real clients behind one proxy must not share a limit."""
    _trust(monkeypatch, "10.0.0.0/8")
    _enable_auth(monkeypatch)
    email = f"proxy-a-{uuid.uuid4().hex[:8]}@example.com"
    proxy = TestClient(main.app, client=("10.0.0.5", 50000))

    assert _attempt(proxy, "203.0.113.7", email).status_code == 401
    # Same client again: over its own limit of 1, even through the proxy peer.
    assert _attempt(proxy, "203.0.113.7", email).status_code == 429
    # A second client has its own bucket, so it is still served.
    assert _attempt(proxy, "203.0.113.8", email).status_code == 401


def test_spoofed_left_entry_does_not_create_a_second_bucket(monkeypatch):
    """Changing the caller-written part of the header must not dodge a limit."""
    _trust(monkeypatch, "10.0.0.0/8")
    _enable_auth(monkeypatch)
    email = f"proxy-b-{uuid.uuid4().hex[:8]}@example.com"
    proxy = TestClient(main.app, client=("10.0.0.5", 50000))

    # nginx appends 203.0.113.7 in both cases; only the fake left entry differs.
    assert _attempt(proxy, "198.51.100.99, 203.0.113.7", email).status_code == 401
    assert _attempt(proxy, "192.0.2.55, 203.0.113.7", email).status_code == 429
    # A different real client is a different bucket.
    assert _attempt(proxy, "192.0.2.55, 203.0.113.8", email).status_code == 401


def test_peer_that_is_not_a_proxy_cannot_pick_a_bucket(monkeypatch):
    """A direct caller's own header is ignored, so it uses the peer bucket."""
    _trust(monkeypatch, "10.0.0.0/8")
    _enable_auth(monkeypatch)
    email = f"proxy-c-{uuid.uuid4().hex[:8]}@example.com"
    direct = TestClient(main.app, client=("198.51.100.5", 50000))

    assert _attempt(direct, "203.0.113.7", email).status_code == 401
    assert _attempt(direct, "203.0.113.8", email).status_code == 429


def test_network_parsing_skips_bad_entries(monkeypatch, capsys):
    networks = main._parse_networks(" 10.0.0.0/8 , not-an-ip , 127.0.0.1 ")
    assert [str(n) for n in networks] == ["10.0.0.0/8", "127.0.0.1/32"]
    assert "Ignoring invalid TRUSTED_PROXIES entry" in capsys.readouterr().out
