"""Email delivery helpers for OTP verification.

A delivery failure raises, so the caller can refuse the request instead of
handing out a code nobody can receive. OTP codes are credentials: they are
never written to the console unless this is a local development process that
explicitly asked for it (see :func:`_dev_logging_allowed`).
"""

from __future__ import annotations

import os

from . import security as _security


def _flag(name: str) -> bool:
    return os.getenv(name, "false").lower() in {"1", "true", "yes", "on"}


def _dev_logging_allowed() -> bool:
    """Console delivery is for local development only.

    It needs an explicit ``DEV_LOG_EMAILS=true``. With authentication on, a
    second explicit switch, ``ALLOW_OTP_IN_LOGS=true``, is also required, so a
    flag copied from a development .env file alone cannot write a code to a
    production log.
    """
    if not _flag("DEV_LOG_EMAILS"):
        return False
    if not _security.AUTH_ENABLED:
        return True
    return _flag("ALLOW_OTP_IN_LOGS")


def send_email(to: str, subject: str, body: str) -> None:
    """Deliver one message over SMTP, or raise.

    Raises ``RuntimeError`` when no SMTP server is configured and console
    delivery is not allowed for this process.
    """
    smtp_host = os.getenv("SMTP_HOST")
    smtp_port = os.getenv("SMTP_PORT")
    smtp_user = os.getenv("SMTP_USER")
    smtp_pass = os.getenv("SMTP_PASS")

    if smtp_host and smtp_port and smtp_user and smtp_pass:
        _send_smtp(to, subject, body, smtp_host, int(smtp_port), smtp_user, smtp_pass)
    elif _dev_logging_allowed():
        if _security.AUTH_ENABLED:
            print(
                "WARNING: ALLOW_OTP_IN_LOGS is on: one-time codes are written "
                "to this process log. Do not run this way in production."
            )
        print(f"\n{'='*60}")
        print(f"[DEV EMAIL] To: {to}")
        print(f"[DEV EMAIL] Subject: {subject}")
        print(f"[DEV EMAIL] Body: {body}")
        print(f"{'='*60}\n")
    else:
        raise RuntimeError(
            "SMTP is not configured and development email logging is disabled. "
            "Set SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS, or use "
            "DEV_LOG_EMAILS=true with AUTH_ENABLED=false for local development only."
        )


def _send_smtp(
    to: str,
    subject: str,
    body: str,
    host: str,
    port: int,
    user: str,
    password: str,
) -> None:
    """Send a real email via SMTP (optional, when env vars are set)."""
    import smtplib
    from email.message import EmailMessage

    msg = EmailMessage()
    msg["From"] = user
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)

    with smtplib.SMTP(host, port, timeout=10) as server:
        server.starttls()
        server.login(user, password)
        server.send_message(msg)
