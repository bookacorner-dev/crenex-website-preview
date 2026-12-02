#!/usr/bin/env python3
"""Rebuild the approved MP4 files from byte-preserving, verified source parts."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile


PART_SIZE_LIMIT = 6 * 1024 * 1024
READ_SIZE = 1024 * 1024
REPOSITORY_ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIRECTORY = Path(__file__).resolve().parent / "video-source"
MANIFEST_PATH = SOURCE_DIRECTORY / "manifest.json"
SHA256_PATTERN = re.compile(r"[0-9a-f]{64}\Z")
TARGET_PATTERN = re.compile(r"/media/[A-Za-z0-9][A-Za-z0-9._-]*\.mp4\Z")
PART_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*\.bin\Z")


def positive_integer(value):
    return type(value) is int and value > 0


def load_manifest(path=MANIFEST_PATH):
    manifest = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(manifest, dict) or manifest.get("format_version") != 1:
        raise ValueError("Unsupported video manifest format")
    if manifest.get("part_size_limit") != PART_SIZE_LIMIT:
        raise ValueError("The manifest must use the 6 MiB source-part limit")
    entries = manifest.get("files")
    if not isinstance(entries, list) or not entries:
        raise ValueError("The video manifest has no files")
    targets = set()
    part_names = set()
    for entry in entries:
        if not isinstance(entry, dict):
            raise ValueError("Invalid video entry")
        target = entry.get("target", "")
        if not isinstance(target, str) or not TARGET_PATTERN.fullmatch(target):
            raise ValueError("Video targets must be safe /media/*.mp4 paths")
        if target in targets:
            raise ValueError(f"Duplicate video target: {target}")
        targets.add(target)
        if not positive_integer(entry.get("bytes")):
            raise ValueError(f"Invalid byte count: {target}")
        if not isinstance(entry.get("sha256"), str) or not SHA256_PATTERN.fullmatch(entry["sha256"]):
            raise ValueError(f"Invalid final SHA256: {target}")
        parts = entry.get("parts")
        if not isinstance(parts, list) or not parts:
            raise ValueError(f"No source parts: {target}")
        total_bytes = 0
        for part in parts:
            if not isinstance(part, dict):
                raise ValueError(f"Invalid source part: {target}")
            filename = part.get("file", "")
            if not isinstance(filename, str) or not PART_PATTERN.fullmatch(filename):
                raise ValueError("Source-part names must be safe relative .bin filenames")
            if filename in part_names:
                raise ValueError(f"Duplicate source part: {filename}")
            part_names.add(filename)
            if not positive_integer(part.get("bytes")) or part["bytes"] > PART_SIZE_LIMIT:
                raise ValueError(f"Invalid source-part size: {filename}")
            if not isinstance(part.get("sha256"), str) or not SHA256_PATTERN.fullmatch(part["sha256"]):
                raise ValueError(f"Invalid source-part SHA256: {filename}")
            total_bytes += part["bytes"]
        if total_bytes != entry["bytes"]:
            raise ValueError(f"Source-part sizes do not equal the video size: {target}")
    return entries


def file_identity(path):
    digest = hashlib.sha256()
    total = 0
    with path.open("rb") as source:
        while chunk := source.read(READ_SIZE):
            total += len(chunk)
            digest.update(chunk)
    return total, digest.hexdigest()


def read_verified_parts(entry, source_directory, destination=None):
    """Check every part and the concatenation, optionally writing the same bytes."""
    full_digest = hashlib.sha256()
    full_size = 0
    for part in entry["parts"]:
        path = source_directory / part["file"]
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"Missing or nonregular source part: {part['file']}")
        if path.stat().st_size != part["bytes"]:
            raise ValueError(f"Source-part size mismatch: {part['file']}")
        part_digest = hashlib.sha256()
        part_size = 0
        with path.open("rb") as source:
            while chunk := source.read(READ_SIZE):
                part_digest.update(chunk)
                full_digest.update(chunk)
                part_size += len(chunk)
                full_size += len(chunk)
                if destination is not None:
                    destination.write(chunk)
        if (part_size, part_digest.hexdigest()) != (part["bytes"], part["sha256"]):
            raise ValueError(f"Source-part SHA256 mismatch: {part['file']}")
    if (full_size, full_digest.hexdigest()) != (entry["bytes"], entry["sha256"]):
        raise ValueError(f"Assembled video SHA256 mismatch: {entry['target']}")


def assemble(entry, source_directory, output_root, check_only=False):
    target = output_root / entry["target"].lstrip("/")
    if target.parent.is_symlink() or target.is_symlink():
        raise ValueError(f"Video output must not be a symlink: {target}")
    if target.exists() and not target.is_file():
        raise ValueError(f"Video output is not a regular file: {target}")
    expected = (entry["bytes"], entry["sha256"])
    if target.is_file() and file_identity(target) == expected:
        read_verified_parts(entry, source_directory)
        return "verified, unchanged"
    if check_only:
        raise ValueError(f"Missing or changed output video: {entry['target']}")
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb", prefix=f".{target.name}.", suffix=".tmp",
            dir=target.parent, delete=False
        ) as destination:
            temporary_path = Path(destination.name)
            read_verified_parts(entry, source_directory, destination)
            destination.flush()
            os.fsync(destination.fileno())
        temporary_path.chmod(0o644)
        os.replace(temporary_path, target)
        temporary_path = None
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)
    return "assembled and verified"


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output-root", type=Path, default=REPOSITORY_ROOT,
        help="Repository/output root; videos are written under its media/ directory."
    )
    parser.add_argument(
        "--check", action="store_true",
        help="Verify source parts and existing outputs without changing any output."
    )
    args = parser.parse_args(argv)
    try:
        entries = load_manifest()
        output_root = args.output_root.resolve()
        for entry in entries:
            result = assemble(entry, SOURCE_DIRECTORY, output_root, args.check)
            print(f"{entry['target']}: {result} ({entry['bytes']} bytes)")
    except (OSError, ValueError, TypeError) as error:
        print(f"Media assembly failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
