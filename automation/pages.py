"""Check a built project site over loopback HTTPS and optionally export its static files."""
import argparse
from datetime import datetime, timezone
from functools import partial
from html.parser import HTMLParser
from http.server import ThreadingHTTPServer
from pathlib import Path
import shutil
import ssl
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urljoin
from urllib.request import HTTPSHandler, ProxyHandler, build_opener

from release import FILES, WEBAPP, LAB, LIMIT, REPO, QuietHandler, manifest, revision, sha


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        if tag == 'base':
            raise ValueError('Base URL would override project paths')
        for name, value in attrs:
            if not value or name not in ('src', 'href', 'xlink:href'):
                continue
            if value.startswith(('#', 'data:')):
                continue
            if tag == 'a' and name == 'href' and value in ('?lab=1', './'):
                self.paths.add(value)
                continue
            if value.removeprefix('./').split('?')[0] not in FILES + WEBAPP:
                raise ValueError('Expected a relative path to a packaged resource')
            self.paths.add(value)


def check_site(root, hashes):
    site = root / 'www' / 'Wonder-Kart'
    paths = Resources()
    paths.feed((site / 'index.html').read_text(encoding='utf-8'))
    paths.close()
    if not set(FILES[1:]) <= {p.removeprefix('./').split('?')[0] for p in paths.paths}:
        raise ValueError('Missing stylesheet, script or notice link')

    # The short-lived test certificate and key stay outside the document root.
    key, cert = root / 'key.pem', root / 'cert.pem'
    subprocess.run([
        'openssl', 'req', '-x509', '-newkey', 'ec', '-pkeyopt',
        'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1',
        '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1',
        '-keyout', key, '-out', cert
    ], check=True, stderr=subprocess.DEVNULL)
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.load_cert_chain(cert, key)
    client = build_opener(ProxyHandler({}), HTTPSHandler(context=ssl.create_default_context(cafile=cert)))
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=root / 'www')) as server:
        server.socket = tls.wrap_socket(server.socket, server_side=True)
        thread = Thread(target=server.serve_forever, args=(0.05,))
        thread.start()
        try:
            base = f'https://127.0.0.1:{server.server_port}/Wonder-Kart/'
            for link in ['', *sorted(paths.paths), *sorted(set(hashes)-set(FILES))]:
                name = 'index.html' if link in ('', './', '?lab=1') else link.removeprefix('./').split('?')[0]
                url = urljoin(base, link)
                with client.open(url, timeout=5) as r:
                    data = r.read(LIMIT + 1)
                    if r.status != 200 or r.geturl() != url or sha(data) != hashes[name]:
                        raise ValueError(f'HTTPS check failed: {name}')
                    print(f'200 /Wonder-Kart/{link.removeprefix("./")} {len(data)} B {hashes[name]}')
        finally:
            server.shutdown()
            thread.join()


def check(output, expected=None):
    source = LAB / 'dist'
    hashes = manifest(source)
    if expected is not None and revision(hashes) != expected:
        raise ValueError("Build snapshot differs from the approved digest")
    print(datetime.now(timezone.utc).isoformat(), 'loopback HTTPS with temporary test CA')
    with TemporaryDirectory() as folder:
        root = Path(folder)
        site = root / 'www' / 'Wonder-Kart'
        site.mkdir(parents=True)
        for name in hashes:
            shutil.copyfile(source / name, site / name)
        if manifest(site) != hashes:
            raise ValueError('Build changed during copy')
        check_site(root, hashes)
        if output:
            if output.resolve().is_relative_to(REPO):
                raise ValueError('Use an unused output path outside the checkout')
            shutil.copytree(site, output)
            if manifest(output) != hashes:
                raise ValueError('Export changed during copy')
            print('Verified packaged files',len(hashes))
    print('PASS project subpath, snapshot', revision(hashes))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, help='New export directory outside this checkout')
    parser.add_argument('--expected', help='Require this exact reviewed snapshot digest before export')
    args = parser.parse_args()
    check(args.output, args.expected)
