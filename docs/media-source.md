# Approved video sources

The six MP4 files supplied with the approved Crenex v23 website remain the
video sources for this release. They are the existing files named below,
copied with the approved website assets. Splitting and joining their bytes
does not transcode, compress, edit or change their quality.

The GitHub upload tool accepts requests up to 16 MiB. Encoding an entire
14–22 MB MP4 for a blob request would exceed that limit. The repository
therefore stores binary source parts of at most **6 MiB (6,291,456 bytes)**,
under `docs/video-source/`. Their base64 representation also fits the request
limit. This is a transport representation; the deployed filenames and MP4
contents remain unchanged.

## Manifest and outputs

`docs/video-source/manifest.json` records each public target path, its exact
byte count and SHA256, and the ordered, relative filenames, byte counts and
SHA256 values of its source parts. Parts have safe filenames without directory
components. Each public target is restricted to `/media/<filename>.mp4`.

| Original and published MP4 | Bytes |
| --- | ---: |
| `/media/coworking-v5.mp4` | 18,880,576 |
| `/media/data-centres-v1.mp4` | 18,145,582 |
| `/media/gpu-v1.mp4` | 14,532,481 |
| `/media/home-v9.mp4` | 21,688,691 |
| `/media/marinas-v5.mp4` | 15,902,287 |
| `/media/specialty-leasing-v5.mp4` | 16,663,115 |

The root `.gitignore` ignores exactly these six generated MP4 paths. Other
media, subtitles and posters are unaffected. The manifest, all 20 source
parts and the assembly script are committed as source files.

## Reproduce or verify

From the repository root, using Python 3.8 or later and its standard library:

```bash
python3 docs/assemble_media.py
python3 docs/assemble_media.py --check
```

The first command verifies each part and the complete joined video. It writes
to a temporary file in the destination directory and replaces the final file
only after all sizes and hashes match. An interrupted or failed assembly
cannot replace a previous video with a partial one. Outputs already matching
their declared SHA256 are left unchanged; their source parts are still checked.
The `--check` command verifies existing outputs without changing them.

To assemble in a separate location without touching the working media:

```bash
python3 docs/assemble_media.py --output-root /tmp/crenex-media-check
python3 docs/assemble_media.py --output-root /tmp/crenex-media-check --check
```

The script uses no network access, external Python packages or credentials.
The workflows must run `python3 docs/assemble_media.py` after checkout and
**before** their SEO/release checks or deployment bundle generation.

## Update an approved video

1. Obtain the approved replacement MP4 and put it at its intended `media/`
   path. Keep a separate copy of the source until the integrity comparison
   succeeds. Do not edit the existing source parts directly.
2. Run the following from the repository root after changing `video_name`
   to the approved filename. It splits the source into the same maximum size,
   calculates all checksums, and replaces that video's manifest entry.

```bash
python3 - <<'PY'
from pathlib import Path
import hashlib
import json
import re

video_name = "home-v9.mp4"
assert re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*\.mp4", video_name)
source = Path("media") / video_name
directory = Path("docs/video-source")
manifest_path = directory / "manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
target = "/media/" + video_name
previous = next((f for f in manifest["files"] if f["target"] == target), None)
digest = hashlib.sha256()
size = 0
parts = []
with source.open("rb") as video:
    number = 1
    while chunk := video.read(6 * 1024 * 1024):
        filename = f"{video_name}.part-{number:03d}.bin"
        (directory / filename).write_bytes(chunk)
        parts.append({"file": filename, "bytes": len(chunk),
                      "sha256": hashlib.sha256(chunk).hexdigest()})
        digest.update(chunk)
        size += len(chunk)
        number += 1
assert size > 0
entry = {"target": target, "bytes": size,
         "sha256": digest.hexdigest(), "parts": parts}
manifest["files"] = [f for f in manifest["files"] if f["target"] != target] + [entry]
manifest["files"].sort(key=lambda f: f["target"])
manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
retained = {p["file"] for f in manifest["files"] for p in f["parts"]}
for part in (previous or {}).get("parts", []):
    if part["file"] not in retained:
        (directory / part["file"]).unlink(missing_ok=True)
print(target, size, digest.hexdigest())
PY
```

3. Assemble into a separate output root, verify with `--check`, and compare
   the original MP4 and reconstructed file, for example:

```bash
python3 docs/assemble_media.py --output-root /tmp/crenex-media-check
python3 docs/assemble_media.py --output-root /tmp/crenex-media-check --check
cmp media/home-v9.mp4 /tmp/crenex-media-check/media/home-v9.mp4
```

4. Review the manifest and source-part changes before committing. For a new
   filename, update its exact generated-file entry in `.gitignore` and the
   website references deliberately; do not introduce a wildcard ignore.
   Update the table above if a video's size or filename changes.

## Why `docs/` is excluded from deployment

The production pipeline already excludes `docs/` from the generated `build`
branch. Source parts, manifests and build utilities belong in the repository,
not in the public website. Assembly runs before bundling so `media/*.mp4`
contains the verified final videos when the website is copied. The public
website needs only those final MP4s, alongside its posters and subtitles;
it must not publish the source pieces or build documentation.
