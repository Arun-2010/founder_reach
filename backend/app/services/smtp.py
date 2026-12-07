import re
import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage

from email_validator import EmailNotValidError, validate_email

from ..config import settings


@dataclass(frozen=True)
class MailConfig:
    mode: str
    recipient: str
    sender: str
    host: str
    port: int
    username: str
    password: str


def configuration() -> MailConfig | None:
    mode = settings.mail_mode
    if mode == "disabled":
        return None
    local = mode == "mailpit"
    if local and settings.smtp_host not in {"localhost", "127.0.0.1", "::1"}:
        return None
    if not local and (not settings.smtp_username or not settings.smtp_password or not settings.smtp_host):
        return None
    try:
        recipient = validate_email(settings.test_email_to, check_deliverability=False, test_environment=local).ascii_email
        sender = validate_email(settings.smtp_from, check_deliverability=False, test_environment=local).ascii_email
    except EmailNotValidError:
        return None
    if not sender or not recipient:
        return None
    if not local and any(address.rsplit("@", 1)[1].endswith((".test", ".example", ".invalid", ".localhost"))
                         for address in (sender, recipient)):
        return None
    return MailConfig(mode, recipient, sender, settings.smtp_host, settings.smtp_port,
                      settings.smtp_username, settings.smtp_password)


def test_subject(subject: str):
    return "[TEST] " + re.sub(r"(?i)^\[test\]\s*", "", subject, count=1)


def deliver(config: MailConfig, subject: str, body: str):
    message = EmailMessage()
    message["From"] = config.sender
    message["To"] = config.recipient
    message["Subject"] = test_subject(subject)
    message.set_content(body)
    smtp = None
    submitted = False
    try:
        if config.mode == "self-test SMTP" and config.port == 465:
            smtp = smtplib.SMTP_SSL(config.host, config.port, timeout=8, context=ssl.create_default_context())
        else:
            smtp = smtplib.SMTP(config.host, config.port, timeout=8)
        if config.mode == "self-test SMTP":
            if config.port != 465:
                smtp.starttls(context=ssl.create_default_context())
            smtp.login(config.username, config.password)
        submitted = True
        refused = smtp.send_message(message, from_addr=config.sender, to_addrs=[config.recipient])
        if refused:
            return "failed", "The configured test recipient was refused."
        return ("captured" if config.mode == "mailpit" else "accepted"), None
    except (smtplib.SMTPRecipientsRefused, smtplib.SMTPResponseException):
        return "failed", "The SMTP service rejected the test message or connection."
    except (smtplib.SMTPException, OSError):
        if submitted:
            return "unknown", "SMTP disconnected during submission. Check the test inbox before taking further action."
        return "failed", "Could not connect or authenticate to the configured SMTP service."
    finally:
        if smtp is not None:
            try:
                smtp.close()
            except OSError:
                pass
