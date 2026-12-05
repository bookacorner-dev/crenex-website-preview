"""Offline behavioral checks for the production guard; no external requests."""
import io
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

import check_production_deploy as guard

SOURCE = "a" * 40
NEW_SOURCE = "b" * 40


class Clock:
    def __init__(self):
        self.value = 0

    def __call__(self):
        return self.value

    def sleep(self, seconds):
        self.value += seconds


def resource(path):
    return {"kind": "hash", "path": path, "url": "https://crenex.io/" + path}


def result(item, ok):
    return {"url": item["url"], "path": item["path"], "kind": item["kind"], "ok": ok, "status": 200}


class DeploymentWaitTests(unittest.TestCase):
    def test_old_rerun_is_skipped_before_publication(self):
        with tempfile.TemporaryDirectory() as folder:
            report = Path(folder) / "prepublish.json"
            output = Path(folder) / "outputs"
            with patch.object(guard, "github_ref", return_value=NEW_SOURCE), \
                    patch.dict(os.environ, {"GITHUB_OUTPUT": str(output), "GITHUB_STEP_SUMMARY": ""}), \
                    patch("sys.stdout", new_callable=io.StringIO):
                code = guard.main([
                    "--source-only", "--source-sha", SOURCE,
                    "--repository", "owner/repo", "--report", str(report),
                ])
            self.assertEqual(code, 0)
            self.assertEqual(output.read_text(), "current=false\n")
            self.assertEqual(json.loads(report.read_text())["verification"]["state"], "superseded")

    def test_waits_for_mismatch_then_rechecks_entire_release(self):
        clock = Clock()
        resources = [resource("index.html"), resource("page.html")]
        calls = []

        def checker(item, deadline):
            calls.append(item["path"])
            return result(item, item["path"] == "index.html" or calls.count("page.html") > 1)

        report = guard.verify(
            resources, SOURCE, lambda deadline: SOURCE, checker,
            timeout=10, interval=1, workers=1, clock=clock, sleep=clock.sleep)
        self.assertEqual(report["state"], "verified")
        self.assertEqual([a["phase"] for a in report["attempts"]], ["full", "pending", "full"])
        self.assertEqual([a["checked"] for a in report["attempts"]], [2, 1, 2])
        self.assertEqual(calls.count("index.html"), 2)

    def test_times_out_without_deployment_or_unbounded_polling(self):
        clock = Clock()
        report = guard.verify(
            [resource("page.html")], SOURCE, lambda deadline: SOURCE,
            lambda item, deadline: result(item, False),
            timeout=3, interval=1, workers=1, clock=clock, sleep=clock.sleep)
        self.assertEqual(report["state"], "timed_out")
        self.assertEqual(len(report["attempts"]), 3)
        self.assertEqual(clock.value, 3)
        self.assertFalse(report["last_results"][0]["ok"])

    def test_superseded_before_http_does_not_claim_success_or_failure(self):
        clock = Clock()

        def no_request(item, deadline):
            self.fail("A superseded release must not start public requests")

        report = guard.verify(
            [resource("page.html")], SOURCE, lambda deadline: NEW_SOURCE, no_request,
            clock=clock, sleep=clock.sleep)
        self.assertEqual(report["state"], "superseded")
        self.assertEqual(report["current_main"], NEW_SOURCE)
        self.assertEqual(report["attempts"], [])

    def test_new_main_after_http_wins_over_both_match_and_mismatch(self):
        for matched in (True, False):
            with self.subTest(matched=matched):
                clock = Clock()
                heads = iter([SOURCE, NEW_SOURCE])
                report = guard.verify(
                    [resource("page.html")], SOURCE, lambda deadline: next(heads),
                    lambda item, deadline: result(item, matched),
                    clock=clock, sleep=clock.sleep)
                self.assertEqual(report["state"], "superseded")
                self.assertEqual(report["current_main"], NEW_SOURCE)

    def test_unavailable_main_is_not_reported_as_production_verified(self):
        clock = Clock()

        def unavailable(deadline):
            raise OSError("GitHub temporarily unavailable")

        def no_request(item, deadline):
            self.fail("Wait for a readable source ref before checking production")

        report = guard.verify(
            [resource("page.html")], SOURCE, unavailable, no_request,
            timeout=2, interval=1, workers=1, clock=clock, sleep=clock.sleep)
        self.assertEqual(report["state"], "verification_error")
        self.assertEqual(report["last_results"], [])


class Response(io.BytesIO):
    def __init__(self, status, body, headers=None):
        super().__init__(body)
        self.status = status
        self.headers = headers or {}


class HTTPResultTests(unittest.TestCase):
    def probe(self, item, response):
        with patch.object(guard, "build_opener") as opener:
            opener.return_value.open.return_value = response
            return guard.check_resource(item, time.monotonic() + 10)

    def test_a_200_with_old_bytes_is_not_a_match(self):
        item = {**resource("page.html"), "size": 3, "sha256": guard.digest(b"new")}
        report = self.probe(item, Response(200, b"old"))
        self.assertFalse(report["ok"])
        self.assertEqual(report["sha256"], guard.digest(b"old"))

    def test_demo_get_requires_the_method_error_and_headers(self):
        item = {"kind": "demo_endpoint", "path": guard.DEMO_ENDPOINT,
                "url": guard.ORIGIN + "/" + guard.DEMO_ENDPOINT}
        headers = {"Content-Type": "text/plain; charset=UTF-8", "Allow": "POST",
                   "Cache-Control": "private, no-store"}
        body = b"Method not allowed.\n"
        cases = [
            (405, headers, body, True),
            (200, headers, b"<?php", False),
            (405, headers, body + b"x", False),
            (405, headers, b"Invalid method", False),
            (405, {**headers, "Allow": "POST, GET"}, body, False),
            (405, {**headers, "Content-Type": "text/html"}, body, False),
            (405, {**headers, "Cache-Control": "no-cache"}, body, False),
        ]
        for status, actual_headers, actual_body, ok in cases:
            with self.subTest(status=status, headers=actual_headers, body=actual_body):
                report = self.probe(item, Response(status, actual_body, actual_headers))
                self.assertEqual(report["ok"], ok)
                self.assertNotIn("sha256", report)

    def test_range_requires_206_and_does_not_download_the_whole_movie(self):
        prefix = b"\x00\x00\x00\x20ftyp" + b"\x00" * 24
        item = {
            "kind": "video", "path": "media/film.mp4", "url": "https://crenex.io/media/film.mp4",
            "size": 10000000, "prefix_sha256": guard.digest(prefix),
        }
        for status, expected in ((206, True), (200, False)):
            with self.subTest(status=status):
                response = Response(status, prefix + b"extra", {
                    "Content-Type": "video/mp4", "Content-Range": "bytes 0-31/10000000",
                })
                report = self.probe(item, response)
                self.assertEqual(report["ok"], expected)
                self.assertEqual(report["bytes_read"], 32)

    def test_private_403_is_denied_but_retired_route_requires_404(self):
        private = {"kind": "private", "path": "/.github/workflows/deploy-build.yml",
                   "url": "https://crenex.io/.github/workflows/deploy-build.yml"}
        self.assertTrue(self.probe(private, Response(403, b"Forbidden"))["ok"])
        retired = {"kind": "retired", "path": "/retired/", "url": "https://crenex.io/retired/"}
        self.assertFalse(self.probe(retired, Response(403, b"Forbidden"))["ok"])


class DemoManifestTests(unittest.TestCase):
    def test_only_the_declared_php_endpoint_is_probed_by_behavior(self):
        with tempfile.TemporaryDirectory() as folder:
            bundle = Path(folder)
            endpoint = bundle / guard.DEMO_ENDPOINT
            endpoint.parent.mkdir()
            (bundle / "index.html").write_text("<title>Demo</title>")
            for index in range(6):
                (bundle / f"{index}.mp4").write_bytes(b"ftyp")
                (bundle / f"{index}.vtt").write_text("WEBVTT")
            with self.assertRaisesRegex(ValueError, "Missing or nonregular"):
                guard.build_manifest(bundle, guard.ORIGIN)
            endpoint.write_text("<?php")
            static_path = endpoint.parent / "status.txt"
            static_path.write_text("static")
            resources = guard.build_manifest(bundle, guard.ORIGIN)["resources"]
            self.assertIn({"kind": "demo_endpoint", "path": guard.DEMO_ENDPOINT,
                           "url": guard.ORIGIN + "/" + guard.DEMO_ENDPOINT}, resources)
            self.assertTrue(any(r["kind"] == "hash" and r["path"] == "api/status.txt" for r in resources))
            self.assertFalse(any("sha256" in r for r in resources if r["path"] == guard.DEMO_ENDPOINT))
            (endpoint.parent / "another.PHP").write_text("<?php")
            with self.assertRaisesRegex(ValueError, "Undeclared PHP"):
                guard.build_manifest(bundle, guard.ORIGIN)


if __name__ == "__main__":
    unittest.main()
