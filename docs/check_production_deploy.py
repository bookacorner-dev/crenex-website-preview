#!/usr/bin/env python3
"""Read-only, bounded verification of the deployed bundle. Standard library only.

The report belongs outside the bundle. This verifies served bytes, not whether a
webhook fired. No deploy request, form submission, or redirect crawl is performed.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.parse import quote, urljoin, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

ORIGIN = "https://crenex.io"
DEMO_ENDPOINT = "api/demo-request.php"
DEMO_GET_BODY = b"Method not allowed.\n"
REQUIRED_HASH_TYPES = {".html", ".css", ".js", ".xml", ".txt", ".json", ".vtt", ".webmanifest"}
SMALL_FILE_LIMIT = 256 * 1024
PRIVATE_PATHS = (
    "/docs/analytics.md", "/docs/seo-migration-baseline.json",
    "/.github/workflows/deploy-build.yml", "/.claude/skills/deploy-crenex/SKILL.md",
    "/README.md",
)
RETIRED_PATHS = (
    "/how-data-is-transforming-casual-mall-leasing/",
    "/why-are-pop-up-stores-successful-wherever-they-go/",
    "/anuncia-tu-espacio-pop-up/", "/implementacion/",
)
EXCLUDED_ROOTS = {
    "docs", ".github", ".claude", ".openai", ".git", "node_modules",
    "__pycache__", "README.md", ".gitignore",
}


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def digest(value):
    return hashlib.sha256(value).hexdigest()


class References(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.urls = []
        self.feed(text)

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        for key in ("href", "src", "poster", "data-src", "data-screen-base"):
            if attrs.get(key):
                self.urls.append(attrs[key])
        if attrs.get("srcset") and not attrs["srcset"].startswith("data:"):
            self.urls.extend(item.strip().split()[0] for item in attrs["srcset"].split(",") if item.strip())


def validate_php_endpoints(bundle):
    endpoint = bundle / DEMO_ENDPOINT
    if not endpoint.is_file() or endpoint.is_symlink():
        raise ValueError("Missing or nonregular demo handler: " + DEMO_ENDPOINT)
    for path in bundle.rglob("*"):
        if path.suffix.lower() == ".php" and path != endpoint:
            raise ValueError("Undeclared PHP path in bundle: " + path.relative_to(bundle).as_posix())


def build_manifest(bundle, base_url):
    """Hash text/runtime files and other files <=256 KiB; range-check six films."""
    bundle = Path(bundle).resolve()
    if not (bundle / "index.html").is_file():
        raise ValueError("Bundle has no index.html")
    leaked = sorted(p.name for p in bundle.iterdir() if p.name in EXCLUDED_ROOTS)
    if leaked:
        raise ValueError("Private paths in bundle: " + ", ".join(leaked))
    validate_php_endpoints(bundle)
    references = {}
    for html in bundle.rglob("*.html"):
        for ref in References(html.read_text()).urls:
            parts = urlsplit(ref)
            if parts.scheme not in ("", "http", "https") or parts.netloc not in ("", "crenex.io"):
                continue
            if parts.path.startswith("/"):
                references.setdefault(parts.path[1:], set()).add(parts.query)
    resources, skipped = [], []
    for path in sorted(bundle.rglob("*")):
        if not path.is_file():
            continue
        relative = path.relative_to(bundle).as_posix()
        if any(part.startswith(".") for part in path.relative_to(bundle).parts):
            continue  # .htaccess is checked by the existing routing gates, not served.
        size = path.stat().st_size
        if relative == DEMO_ENDPOINT:
            resources.append({"kind": "demo_endpoint", "path": relative, "url": base_url + "/" + relative})
        elif path.suffix.lower() == ".mp4":
            with path.open("rb") as stream:
                prefix = stream.read(32)
            resources.append({
                "kind": "video", "path": relative, "size": size,
                "url": base_url + "/" + quote(relative, safe="/"),
                "prefix_sha256": digest(prefix),
            })
        elif path.suffix.lower() in REQUIRED_HASH_TYPES or size <= SMALL_FILE_LIMIT:
            sha = digest(path.read_bytes())
            request_path = "/" if relative == "index.html" else "/" + quote(relative, safe="/")
            for query in sorted(references.get(relative, {""})):
                resources.append({
                    "kind": "hash", "path": relative, "size": size, "sha256": sha,
                    "url": base_url + request_path + ("?" + query if query else ""),
                })
        else:
            skipped.append({"path": relative, "size": size, "reason": "large non-runtime asset"})
    if sum(r["kind"] == "video" for r in resources) != 6:
        raise ValueError("Expected the six approved MP4 files in the bundle")
    if sum(r["kind"] == "hash" and r["path"].endswith(".vtt") for r in resources) != 6:
        raise ValueError("Expected the six caption files in the bundle")
    resources.extend({"kind": "private", "path": p, "url": base_url + p} for p in PRIVATE_PATHS)
    resources.extend({"kind": "retired", "path": p, "url": base_url + p} for p in RETIRED_PATHS)
    return {"resources": resources, "skipped_large_assets": skipped}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def read_bounded(response, limit, deadline, clock=time.monotonic):
    """Limit bytes and check the deadline between individual buffered reads."""
    chunks, count = [], 0
    reader = getattr(response, "read1", response.read)
    while count < limit:
        if clock() >= deadline:
            raise TimeoutError("Verification deadline reached while reading response")
        chunk = reader(min(65536, limit - count))
        if not chunk:
            break
        chunks.append(chunk)
        count += len(chunk)
    return b"".join(chunks)


def check_resource(resource, deadline, request_timeout=10):
    result = {"url": resource["url"], "path": resource["path"], "kind": resource["kind"], "ok": False}
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        result["error"] = "Verification deadline reached before request"
        return result
    headers = {"User-Agent": "Crenex-Production-Guard/1.0", "Accept-Encoding": "identity"}
    if resource["kind"] == "video":
        headers["Range"] = "bytes=0-31"
    try:
        opener = build_opener(NoRedirect())
        try:
            response = opener.open(Request(resource["url"], headers=headers), timeout=min(request_timeout, remaining))
        except HTTPError as error:
            response = error
        with response:
            result["status"] = response.status
            result["headers"] = {
                key: value for key, value in response.headers.items()
                if key.lower() in ("content-type", "content-range", "last-modified", "etag", "cache-control", "location", "allow")
            }
            if resource["kind"] == "private":
                result["ok"] = response.status in (403, 404)
                return result
            if resource["kind"] == "demo_endpoint":
                content_type = response.headers.get("Content-Type", "").split(";")[0].strip().lower()
                directives = [part.strip().lower() for part in response.headers.get("Cache-Control", "").split(",")]
                if (response.status == 405 and response.headers.get("Allow", "").strip() == "POST"
                        and content_type == "text/plain" and "no-store" in directives):
                    body = read_bounded(response, len(DEMO_GET_BODY) + 1, deadline)
                    result["ok"] = body == DEMO_GET_BODY
                return result
            limit = 32 if resource["kind"] == "video" else resource.get("size", 65536) + 1
            body = read_bounded(response, limit, deadline)
            result.update({"bytes_read": len(body), "sha256": digest(body)})
            if resource["kind"] == "video":
                result["ok"] = (
                    response.status == 206
                    and response.headers.get("Content-Type", "").split(";")[0] == "video/mp4"
                    and response.headers.get("Content-Range") == f"bytes 0-31/{resource['size']}"
                    and len(body) == 32 and b"ftyp" in body
                    and digest(body) == resource["prefix_sha256"]
                )
            elif resource["kind"] == "retired":
                text = body.decode("utf-8", errors="replace")
                result["ok"] = response.status == 404 and "noindex" in text.lower() and not re.search(
                    r"""<link\b[^>]*rel\s*=\s*["']canonical["']""", text, re.I)
            else:
                result["ok"] = response.status == 200 and len(body) == resource["size"] and digest(body) == resource["sha256"]
    except Exception as error:
        # Exception messages contain public URLs/status only; request headers are never logged.
        result["error"] = f"{type(error).__name__}: {error}"
    return result


def github_ref(repository, branch, deadline, request_timeout=10):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError("Verification deadline reached before GitHub ref lookup")
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "Crenex-Production-Guard/1.0"}
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = "Bearer " + token
    url = f"https://api.github.com/repos/{repository}/git/ref/heads/{branch}"
    with build_opener(NoRedirect()).open(Request(url, headers=headers), timeout=min(request_timeout, remaining)) as response:
        payload = json.loads(read_bounded(response, 65536, deadline))
    sha = payload["object"]["sha"]
    if not re.fullmatch(r"[a-f0-9]{40}", sha):
        raise ValueError("GitHub returned an invalid ref SHA")
    return sha


def verify(resources, expected_sha, head_reader, checker=check_resource, *,
           timeout=240, interval=15, workers=4, clock=time.monotonic, sleep=time.sleep):
    """Poll failures only, then require a fresh full pass; never replay deploys."""
    start = clock()
    deadline = start + timeout
    pending = list(resources)
    latest, attempts = {}, []
    head_error = None

    def superseded():
        nonlocal head_error
        try:
            current = head_reader(deadline)
            head_error = None
            return current if current != expected_sha else None
        except Exception as error:
            head_error = f"{type(error).__name__}: {error}"
            return None

    def finish(state, **extra):
        return {
            "state": state, "elapsed_seconds": round(clock() - start, 3),
            "attempts": attempts, "last_results": list(latest.values()),
            "main_lookup_error": head_error, **extra,
        }

    while clock() < deadline:
        current = superseded()
        if current:
            return finish("superseded", current_main=current)
        if head_error:
            attempts.append({"phase": "main_lookup", "error": head_error})
            sleep(min(interval, max(0, deadline - clock())))
            continue
        full_pass = len(pending) == len(resources)
        with ThreadPoolExecutor(max_workers=workers) as pool:
            results = list(pool.map(lambda item: checker(item, deadline), pending))
        latest.update((r["url"], r) for r in results)
        failed_urls = {r["url"] for r in results if not r["ok"]}
        attempts.append({
            "phase": "full" if full_pass else "pending",
            "checked": len(results), "matched": len(results) - len(failed_urls),
            "failed_urls": sorted(failed_urls),
        })
        # A newer main wins over both a mismatch and an apparent successful pass.
        current = superseded()
        if current:
            return finish("superseded", current_main=current)
        if not failed_urls and full_pass and not head_error:
            return finish("verified")
        if not failed_urls:
            pending = list(resources)  # Reconfirm previously matched files together.
        else:
            pending = [r for r in pending if r["url"] in failed_urls]
        if clock() < deadline:
            sleep(min(interval, deadline - clock()))
    # One final short lookup distinguishes a stale run from a deployment timeout.
    try:
        current = head_reader(clock() + 10)
        if current != expected_sha:
            return finish("superseded", current_main=current)
        head_error = None
    except Exception as error:
        head_error = f"{type(error).__name__}: {error}"
    return finish("timed_out" if not head_error else "verification_error")


def write_summary(report):
    target = os.environ.get("GITHUB_STEP_SUMMARY")
    if not target:
        return
    verification = report.get("verification", {})
    state = verification.get("state", "verification_error")
    with open(target, "a") as summary:
        heading = "Source freshness" if report.get("phase") == "prepublish" else "Production verification"
        summary.write(f"## {heading}: {state}\n\n")
        summary.write(f"- Expected source: {report.get('source_sha', 'unknown')}\n")
        if report.get("build_sha"):
            summary.write(f"- Build ref observed after publication: {report['build_sha']}\n")
        summary.write(f"- Checked for: {verification.get('elapsed_seconds', 0)} seconds\n")
        summary.write("- Full evidence is in the production-verification artifact, outside the public bundle.\n")
        summary.write("- Matching bytes do not prove that the automatic webhook fired, especially for docs-only changes.\n")
        if state == "superseded":
            summary.write(f"- A newer main ({verification['current_main']}) superseded this run; no production success is claimed.\n")
        for result in verification.get("last_results", []):
            if not result["ok"]:
                summary.write(f"- Mismatch: {result['path']} (HTTP {result.get('status', 'unavailable')})\n")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", type=Path)
    parser.add_argument("--source-only", action="store_true", help="Check main before publishing; emit current=true/false to GITHUB_OUTPUT")
    parser.add_argument("--source-sha", required=True)
    parser.add_argument("--repository", default=os.environ.get("GITHUB_REPOSITORY"))
    parser.add_argument("--base-url", default=ORIGIN)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--timeout-seconds", type=float, default=240)
    parser.add_argument("--interval-seconds", type=float, default=15)
    args = parser.parse_args(argv)
    bundle = args.bundle.resolve() if args.bundle else None
    report_path = args.report.resolve()
    if not args.source_only and bundle is None:
        parser.error("--bundle is required for public verification")
    if bundle and (report_path == bundle or bundle in report_path.parents):
        parser.error("Evidence must be written outside the public bundle")
    if not args.repository or not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", args.repository):
        parser.error("A valid GitHub owner/repository is required")
    if not re.fullmatch(r"[a-f0-9]{40}", args.source_sha):
        parser.error("--source-sha must be a full commit SHA")
    if not 0 < args.timeout_seconds <= 300 or not 0 < args.interval_seconds <= 30:
        parser.error("Timeout must be <=300 seconds and interval <=30 seconds")
    if args.base_url != ORIGIN:
        parser.error("This guard is restricted to https://crenex.io")
    report = {"started_at_utc": utc_now(), "source_sha": args.source_sha, "repository": args.repository}
    try:
        if args.source_only:
            report["phase"] = "prepublish"
            current = github_ref(args.repository, "main", time.monotonic() + 10)
            if bundle and current == args.source_sha:
                validate_php_endpoints(bundle)
            report["verification"] = {
                "state": "ready_to_publish" if current == args.source_sha else "superseded",
                "current_main": current,
            }
            output = os.environ.get("GITHUB_OUTPUT")
            if output:
                with open(output, "a") as stream:
                    stream.write("current=" + ("true" if current == args.source_sha else "false") + "\n")
            return finish_report(report, report_path)
        report["manifest"] = build_manifest(bundle, args.base_url)
        report["manifest_sha256"] = digest(json.dumps(report["manifest"], sort_keys=True).encode())
        resources = report["manifest"]["resources"]
        report["manifest_totals"] = {
            "http_resources": len(resources),
            "hash_resources": sum(r["kind"] == "hash" for r in resources),
            "hash_bytes_per_full_pass": sum(r.get("size", 0) for r in resources if r["kind"] == "hash"),
            "video_range_bytes_per_full_pass": sum(32 for r in resources if r["kind"] == "video"),
        }
        try:
            report["build_sha"] = github_ref(args.repository, "build", time.monotonic() + 10)
            report["build_ref_observed_at_utc"] = utc_now()
        except Exception as error:
            report["build_lookup_error"] = f"{type(error).__name__}: {error}"
        report["verification"] = verify(
            resources, args.source_sha,
            lambda deadline: github_ref(args.repository, "main", deadline),
            timeout=args.timeout_seconds, interval=args.interval_seconds,
        )
    except Exception as error:
        report["verification"] = {"state": "verification_error", "error": f"{type(error).__name__}: {error}"}
    return finish_report(report, report_path)


def finish_report(report, report_path):
    report["finished_at_utc"] = utc_now()
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2) + "\n")
    write_summary(report)
    state = report["verification"]["state"]
    print(json.dumps({"state": state, "report": str(report_path)}, indent=2))
    return 0 if state in ("verified", "superseded", "ready_to_publish") else 1


if __name__ == "__main__":
    raise SystemExit(main())
