"""Disposable SMTP protocol acceptance tests using Python's standard library."""
import json
import os
import smtplib
import socket
import ssl
import urllib.request
from email.message import EmailMessage

host = "mailpit"
port = 465
recipient = "fixture@example.test"
password = os.environ["FIXTURE_SMTP_PASSWORD"]
context = ssl.create_default_context(cafile="/fixture/smtp.crt")


def connect():
    return smtplib.SMTP_SSL(host, port, timeout=5, context=context)


def reject(action, expected):
    try:
        action()
    except expected:
        return
    raise AssertionError("Unexpected acceptance")


# Trust and DNS name are checked independently; never disable verification.
reject(
    lambda: smtplib.SMTP_SSL(host, port, timeout=5, context=ssl.create_default_context()),
    ssl.SSLCertVerificationError,
)
with socket.create_connection((host, port), timeout=5) as raw:
    reject(
        lambda: context.wrap_socket(raw, server_hostname="wrong.fixture.test"),
        ssl.SSLCertVerificationError,
    )
reject(
    lambda: smtplib.SMTP(host, port, timeout=2),
    (smtplib.SMTPException, OSError),
)
with connect() as client:
    code, _ = client.mail(recipient)
    assert code >= 400
with connect() as client:
    reject(
        lambda: client.login("staging", "wrong-fixture"),
        smtplib.SMTPAuthenticationError,
    )
with connect() as client:
    client.login("staging", password)
    assert client.mail(recipient)[0] == 250
    assert client.rcpt("outside@example.test")[0] >= 400
    client.rset()
    message = EmailMessage()
    message["From"] = recipient
    message["To"] = recipient
    message["Subject"] = "Disposable authenticated SMTPS probe"
    message.set_content("Synthetic transport acceptance")
    assert client.send_message(message) == {}

with urllib.request.urlopen("http://mailpit:8025/api/v1/messages", timeout=5) as response:
    inbox = json.load(response)
assert inbox["total"] == 1
assert inbox["messages"][0]["Subject"] == "Disposable authenticated SMTPS probe"
assert [x["Address"] for x in inbox["messages"][0]["To"]] == [recipient]
print("Authenticated SMTPS PASS: trust, hostname, plaintext refusal, missing/wrong auth, recipient refusal, exact captured message.")
