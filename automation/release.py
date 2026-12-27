"""Build the lab and atomically deploy a static snapshot to a local test directory."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.request import ProxyHandler, build_opener


REPO = Path(__file__).resolve().parents[1]
LAB = REPO / "lab"
FILES = ("index.html", "app.js", "style.css", "NOTICES.txt")
WEBAPP = ("manifest.webmanifest", "kart-icon-192.png", "kart-icon-512.png")
PAIRING = ("family-connect.html", "family-gate.js", "family-peer.js", "verified-link.js")
LIMIT = 25_000_000
# Only report the file, never a matching credential.
SENSITIVE = re.compile(
    rb"-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[a-z0-9]{30,}|github_pat_[a-z0-9_]{30,}"
    rb"|(?:https?|wss?)://[^/\s]+:[^/\s]+@|bearer\s+[a-z0-9._~-]{16,}"
    rb"""|(?:api[_-]?key|secret|password|token)["']?\s*[:=]\s*["'][^"'\s]{8,}["']""",
    re.I,
)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def manifest(directory):
    names={p.name for p in directory.iterdir()}
    if directory.is_symlink() or not set(FILES)<=names or any(
        not re.fullmatch(r"wk-[A-Z0-9]{8}\.(mp3|js)", n) for n in names-set(FILES + PAIRING + WEBAPP)
    ):
        raise ValueError("Expected only static game assets")
    result = {}
    for name in sorted(names):
        path = directory / name
        if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size <= LIMIT:
            raise ValueError(f"Invalid file or size: {name}")
        data = path.read_bytes()
        if SENSITIVE.search(data):
            raise ValueError(f"Potential secret in {name}")
        if name == "index.html" and not all(asset.encode() in data for asset in FILES[1:]):
            raise ValueError("Missing script, style or license reference")
        result[name] = sha(data)
    # Only permit chunks actually reachable from the entry point.
    found=set(FILES)
    html=(directory/"index.html").read_text(encoding="utf-8")
    if './manifest.webmanifest' in html:
        if not set(WEBAPP)<=names:
            raise ValueError("Missing web app assets")
        app=json.loads((directory/WEBAPP[0]).read_text(encoding="utf-8"))
        if app.get("scope")!="./" or app.get("start_url")!="./" or app.get("display")!="standalone":
            raise ValueError("Invalid project-local app manifest")
        if {i.get("src","").removeprefix("./") for i in app.get("icons",[])} != set(WEBAPP[1:]):
            raise ValueError("Invalid app icons")
        found.update(WEBAPP)
    pending=["app.js"]
    while pending:
        js=(directory/pending.pop()).read_bytes()
        # 6.5+ navigates to a separate pairing gate. Pre-gate snapshots
        # must remain valid for local rollback without allowing orphan assets.
        if b'./family-connect.html' in js:
            if not set(PAIRING)<=names:
                raise ValueError("Missing pairing assets")
            found.update(PAIRING)
        for asset in re.findall(rb'["\']\./(wk-[A-Z0-9]{8}\.(?:mp3|js))["\']',js):
            key=asset.decode()
            if key not in names:
                raise ValueError("Missing chunk")
            if key not in found and key.endswith(".js"):
                pending.append(key)
            found.add(key)
    if PAIRING[0] in found:
        for parent, children in [(PAIRING[0], PAIRING[1:3]), (PAIRING[1], PAIRING[3:])]:
            page = (directory / parent).read_text(encoding="utf-8")
            if any(f"./{key}?v={result[key][:12]}" not in page for key in children):
                raise ValueError(f"Stale or missing pairing resource in {parent}")
    if found!=names:
        raise ValueError("Unreferenced file in snapshot")
    return result


def revision(hashes):
    return sha(json.dumps(hashes, sort_keys=True).encode())


def verify():
    subprocess.run(["npm", "run", "build"], cwd=LAB, check=True)
    subprocess.run(["npm", "test"], cwd=LAB, check=True)
    hashes = manifest(LAB / "dist")
    print(json.dumps({"revision": revision(hashes), "sha256": hashes}, indent=2))
    return hashes


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def health(current, hashes):
    """Read through the active symlink over a temporary, loopback-only HTTP server."""
    handler = partial(QuietHandler, directory=str(current))
    client = build_opener(ProxyHandler({}))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, args=(0.02,))
        thread.start()
        try:
            for name, expected in hashes.items():
                path = "" if name == "index.html" else name
                with client.open(f"http://127.0.0.1:{server.server_port}/{path}", timeout=5) as r:
                    if r.status != 200 or sha(r.read(LIMIT + 1)) != expected:
                        raise ValueError(f"HTTP check failed: {name}")
        finally:
            server.shutdown()
            thread.join()


def target(link):
    name = os.readlink(link)
    if not re.fullmatch("[0-9a-f]{64}", name):
        raise ValueError("Unexpected release link")
    return name


def point(link, name):
    with tempfile.TemporaryDirectory(dir=link.parent) as tmp:
        pending = Path(tmp) / "pending"
        pending.symlink_to(name)
        pending.replace(link)


def deploy(root, action, source=None, hashes=None):
    site = root.resolve() / "test"
    if site.is_symlink() or site.is_relative_to(REPO):
        raise ValueError("Use a dedicated directory outside the repository")
    site.mkdir(parents=True, exist_ok=True)
    current, previous = site / "current", site / "previous"
    with (site / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if any(link.exists() and not link.is_symlink() for link in (current, previous)):
            raise ValueError("Refusing to replace unrelated data")
        old = target(current) if current.is_symlink() else None
        if action == "stage":
            new = revision(hashes)
            if not (site / new).exists():
                with tempfile.TemporaryDirectory(dir=site) as tmp:
                    copy = Path(tmp) / "snapshot"
                    shutil.copytree(source, copy, symlinks=True)
                    if manifest(copy) != hashes:
                        raise ValueError("Build changed during deployment")
                    copy.rename(site / new)
        elif action == "rollback":
            new = target(previous)
        elif action == "health":
            new = target(current)
        else:
            raise ValueError("Only local test deployments are supported")

        try:
            expected = manifest(site / new)
        except (OSError, ValueError) as exc:
            raise ValueError("Damaged snapshot") from exc
        if revision(expected) != new:
            raise ValueError("Damaged snapshot")
        if new != old:
            point(current, new)
        try:
            health(current, expected)
            if old and old != new:
                point(previous, old)
        except BaseException:
            if new != old:
                if old:
                    point(current, old)
                else:
                    current.unlink()
            raise
        print(f"{action} OK, HTTP and SHA-256 verified: {new}")
        return new


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("verify")
    for command in ("stage", "rollback", "health"):
        commands.add_parser(command).add_argument("--root", type=Path, required=True)
    args = parser.parse_args()
    if args.action == "verify":
        verify()
    elif args.action == "stage":
        deploy(args.root, args.action, LAB / "dist", verify())
    else:
        deploy(args.root, args.action)
