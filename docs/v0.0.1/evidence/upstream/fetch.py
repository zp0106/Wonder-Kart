"""Fetch only the pinned upstream demo and its root license into an empty scratch directory."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import subprocess

REPO = "godotengine/godot-demo-projects"
REV = "64e8cd6dd1495acf1dfa1461d632b9b18abeab0e"
data = json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/git/trees/{REV}?recursive=1"]))
if data.get("truncated") or data["sha"] != REV:
    raise ValueError("Missing or unexpected tree")


def fetch(entry):
    path = entry["path"]
    if entry["type"] != "blob" or not (
        path.startswith("3d/truck_town/") or path in ("LICENSE.md", "README.md")
    ):
        return 0
    dest = Path(path)
    if ".." in dest.parts or not dest.resolve().is_relative_to(Path.cwd()):
        raise ValueError(path)
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists():
        url = f"https://raw.githubusercontent.com/{REPO}/{REV}/{path}"
        subprocess.run(["curl", "-fsSL", "--max-time", "30", "--retry", "2", url, "-o", path], check=True)
    raw = dest.read_bytes()
    if hashlib.sha1(f"blob {len(raw)}\0".encode() + raw).hexdigest() != entry["sha"]:
        raise ValueError(f"Git blob mismatch: {path}")
    return 1


with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    print("Git blobs verified:", sum(pool.map(fetch, data["tree"])))
