"""Regression coverage for security audit fixes."""

import pytest
from pydantic import ValidationError

import app.security as security
from app.email import send_email
from app.main import OllamaServerCreate


@pytest.mark.parametrize(
    "url",
    [
        "http://169.254.169.254/latest/meta-data",
        "http://[fe80::1]/api",
    ],
)
def test_ollama_url_rejects_link_local_metadata_ranges(url):
    with pytest.raises(ValidationError):
        OllamaServerCreate(name="metadata", url=url)


def test_ollama_url_allows_private_target():
    server = OllamaServerCreate(name="private", url="http://192.168.1.15:11434/")
    assert server.url == "http://192.168.1.15:11434"


def test_email_does_not_log_otp_without_explicit_opt_in(monkeypatch, capsys):
    for variable in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.delenv("DEV_LOG_EMAILS", raising=False)
    monkeypatch.delenv("ALLOW_OTP_IN_LOGS", raising=False)

    with pytest.raises(RuntimeError, match="development email logging is disabled"):
        send_email("user@example.com", "Verification", "OTP code: 123456")

    assert "123456" not in capsys.readouterr().out


def test_email_logging_requires_explicit_development_opt_in(monkeypatch, capsys):
    for variable in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.setenv("DEV_LOG_EMAILS", "true")
    monkeypatch.delenv("ALLOW_OTP_IN_LOGS", raising=False)
    monkeypatch.setattr(security, "AUTH_ENABLED", False)

    send_email("user@example.com", "Verification", "OTP code: 123456")

    assert "123456" in capsys.readouterr().out


def test_email_logging_is_ignored_when_auth_is_enabled(monkeypatch, capsys):
    """A copied DEV_LOG_EMAILS flag must not leak codes in production."""
    for variable in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.setenv("DEV_LOG_EMAILS", "true")
    monkeypatch.delenv("ALLOW_OTP_IN_LOGS", raising=False)
    monkeypatch.setattr(security, "AUTH_ENABLED", True)

    with pytest.raises(RuntimeError, match="development email logging is disabled"):
        send_email("user@example.com", "Verification", "OTP code: 123456")

    assert "123456" not in capsys.readouterr().out


def test_email_logging_needs_both_switches_when_auth_is_enabled(monkeypatch):
    """ALLOW_OTP_IN_LOGS alone must not enable console delivery."""
    for variable in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "DEV_LOG_EMAILS"):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.setenv("ALLOW_OTP_IN_LOGS", "true")
    monkeypatch.setattr(security, "AUTH_ENABLED", True)

    with pytest.raises(RuntimeError, match="development email logging is disabled"):
        send_email("user@example.com", "Verification", "OTP code: 123456")


def test_email_logging_allowed_on_authenticated_local_stack(monkeypatch, capsys):
    """The local stack can read codes from its own log when SMTP is absent."""
    for variable in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.setenv("DEV_LOG_EMAILS", "true")
    monkeypatch.setenv("ALLOW_OTP_IN_LOGS", "true")
    monkeypatch.setattr(security, "AUTH_ENABLED", True)

    send_email("user@example.com", "Verification", "OTP code: 123456")

    out = capsys.readouterr().out
    assert "123456" in out
    assert "ALLOW_OTP_IN_LOGS is on" in out
