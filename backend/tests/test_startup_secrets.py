"""Startup secret checks.

A real deployment must not start with no signing secret or with a value that
already shipped in a repo. Local development (AUTH_ENABLED=false) is exempt
because authentication is bypassed on purpose there.
"""

import os
import secrets
from pathlib import Path

import pytest
from cryptography.fernet import Fernet

os.environ.setdefault("AUTH_ENABLED", "false")

import app.main as main
import app.security as security


def _production(monkeypatch) -> None:
    monkeypatch.setattr(security, "AUTH_ENABLED", True)
    for name in ("AUTH_TOKEN_SECRET", "LLM_SECRET_KEY", "BOOTSTRAP_ADMIN_PASSWORD"):
        monkeypatch.delenv(name, raising=False)


def test_refuses_to_start_without_a_signing_secret(monkeypatch):
    _production(monkeypatch)
    with pytest.raises(RuntimeError, match="AUTH_TOKEN_SECRET is not set"):
        main._check_production_secrets()


def test_refuses_the_old_compose_default(monkeypatch):
    _production(monkeypatch)
    monkeypatch.setenv("AUTH_TOKEN_SECRET", "dev-secret-key-for-local-development-only")
    with pytest.raises(RuntimeError, match="too weak"):
        main._check_production_secrets()


def test_refuses_a_short_secret(monkeypatch):
    _production(monkeypatch)
    monkeypatch.setenv("AUTH_TOKEN_SECRET", "short-secret")
    with pytest.raises(RuntimeError, match="too weak"):
        main._check_production_secrets()


def test_accepts_a_long_random_secret(monkeypatch):
    _production(monkeypatch)
    monkeypatch.setenv("AUTH_TOKEN_SECRET", secrets.token_urlsafe(48))
    main._check_production_secrets()


def test_llm_secret_key_can_sign_tokens(monkeypatch):
    _production(monkeypatch)
    monkeypatch.setenv("LLM_SECRET_KEY", Fernet.generate_key().decode())
    main._check_production_secrets()


def test_refuses_a_weak_bootstrap_admin_password(monkeypatch):
    _production(monkeypatch)
    monkeypatch.setenv("AUTH_TOKEN_SECRET", secrets.token_urlsafe(48))
    monkeypatch.setenv("BOOTSTRAP_ADMIN_PASSWORD", "Admin@123")
    with pytest.raises(RuntimeError, match="BOOTSTRAP_ADMIN_PASSWORD"):
        main._check_production_secrets()


def test_local_development_needs_no_secret(monkeypatch):
    monkeypatch.setattr(security, "AUTH_ENABLED", False)
    for name in ("AUTH_TOKEN_SECRET", "LLM_SECRET_KEY", "BOOTSTRAP_ADMIN_PASSWORD"):
        monkeypatch.delenv(name, raising=False)
    main._check_production_secrets()


def test_compose_file_ships_no_credentials():
    compose = Path(__file__).resolve().parents[2] / "docker-compose.yml"
    text = compose.read_text(encoding="utf-8").lower()
    assert "admin@123" not in text
    assert "dev-secret-key-for-local-development-only" not in text
