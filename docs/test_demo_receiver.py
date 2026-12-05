"""Exercise the public demo receiver with private temporary storage and a local mail sink."""
import contextlib
import http.client
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
from urllib.parse import urlencode


HANDLER = Path(__file__).resolve().parents[1] / "api" / "demo-request.php"
REFERENCE = "1234567890abcdef" * 2
ENQUIRY = dict(name="Demo QA", company="Test company", email="demo@example.com",
               operation="data-centres", request_id=REFERENCE)


@contextlib.contextmanager
def receiver(mail_exit=0):
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        public = root / "public_html"
        (public / "api").mkdir(parents=True)
        shutil.copyfile(HANDLER, public / "api" / HANDLER.name)
        sink = root / "sendmail"
        sink.write_text(f'#!/bin/sh\ncat >> "{root / "mailbox"}"\nexit {mail_exit}\n')
        sink.chmod(0o700)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        env = dict(os.environ, CRENEX_DEMO_STORAGE=str(root / "private"))
        server = subprocess.Popen(
            ["php", "-d", f"sendmail_path={sink}", "-S", f"127.0.0.1:{port}", "-t", str(public)],
            env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )

        def request(method="POST", fields=None):
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=4)
            try:
                body = urlencode(fields if fields is not None else ENQUIRY) if method == "POST" else None
                conn.request(method, "/api/demo-request.php", body,
                             {"Content-Type": "application/x-www-form-urlencoded"})
                response = conn.getresponse()
                return response.status, dict(response.getheaders()), response.read()
            finally:
                conn.close()

        try:
            for _ in range(80):
                if server.poll() is not None:
                    raise RuntimeError("PHP server stopped during startup")
                try:
                    request("HEAD")
                    break
                except OSError:
                    time.sleep(0.025)
            yield root, request
        finally:
            server.terminate()
            server.wait(timeout=5)


class DemoReceiver(unittest.TestCase):
    def test_persists_before_confirming_and_notifies_once(self):
        with receiver() as (root, send):
            status, headers, _ = send()
            self.assertEqual(status, 303)
            self.assertEqual(headers["Location"], f"/demo.html?submission={REFERENCE}#demo-confirmation")
            self.assertIn(REFERENCE, headers["Set-Cookie"])
            path = root / "private" / "requests" / f"{REFERENCE}.json"
            record = json.loads(path.read_text())
            self.assertEqual(record["fields"]["email"], ENQUIRY["email"])
            self.assertEqual(record["notification"]["status"], "accepted_by_mail_transport")
            self.assertEqual(path.stat().st_mode & 0o077, 0)
            original = (root / "mailbox").read_bytes()
            self.assertIn(b"gaston@crenex.io", original)
            self.assertEqual(send(fields=dict(ENQUIRY, Website_source="demo_qa"))[0], 303)
            self.assertEqual((root / "mailbox").read_bytes(), original)
            self.assertEqual(send(fields=dict(ENQUIRY, company="Different company"))[0], 409)
            self.assertEqual(json.loads(path.read_text())["fields"]["company"], ENQUIRY["company"])

    def test_mail_failure_preserves_request_and_retry_status(self):
        with receiver(mail_exit=1) as (root, send):
            self.assertEqual(send()[0], 303)
            record = json.loads((root / "private" / "requests" / f"{REFERENCE}.json").read_text())
            self.assertEqual(record["notification"]["status"], "failed")
            self.assertEqual(record["reference"], REFERENCE)

    def test_native_submission_without_javascript(self):
        with receiver() as (root, send):
            native = dict(ENQUIRY, request_id="")
            status, _, body = send(fields=native)
            self.assertEqual(status, 201)
            self.assertIn(b"Your reference:", body)
            self.assertEqual(send(fields=native)[0], 201)
            self.assertEqual(len(list((root / "private" / "requests").glob("*.json"))), 1)

    def test_invalid_input_never_saves(self):
        with receiver() as (root, send):
            self.assertEqual(send("GET")[0], 405)
            self.assertEqual(send(fields=dict(ENQUIRY, email="invalid"))[0], 422)
            self.assertEqual(send(fields=dict(ENQUIRY, operation="unknown"))[0], 422)
            self.assertFalse((root / "private").exists())


if __name__ == "__main__":
    unittest.main()
