import json
import sys
import threading
import unittest
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from envvault import EnvVaultClient, EnvVaultError

TOKEN = "a" * 64

@contextmanager
def serve(status=200, rows=None, location=None):
    requests = []
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            requests.append((self.path, self.headers.get("Authorization")))
            self.send_response(status)
            if location:
                self.send_header("Location", location)
            self.end_headers()
            self.wfile.write(json.dumps({"secrets": rows, "private": TOKEN}).encode())
        def log_message(self, *_):
            pass
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}", requests
    finally:
        server.shutdown(); server.server_close(); worker.join()

class ClientTests(unittest.TestCase):
    def test_read(self):
        with serve(rows=[{"name": "DATABASE_URL", "value": "test"}]) as (url, requests):
            self.assertEqual(EnvVaultClient(url, TOKEN).get_environment(), {"DATABASE_URL": "test"})
            self.assertEqual(requests, [("/api/cli/secrets", "Bearer " + TOKEN)])
    def test_origin(self):
        for url in ["http://example.com", "https://user:pass@example.com", "https://example.com/path", "ftp://localhost"]:
            with self.assertRaises(EnvVaultError):
                EnvVaultClient(url, TOKEN)
    def test_redirect(self):
        with serve(status=302, location="/leak") as (url, requests):
            with self.assertRaises(EnvVaultError) as error:
                EnvVaultClient(url, TOKEN).get_secrets()
            self.assertEqual(len(requests), 1)
            self.assertNotIn(TOKEN, str(error.exception))
    def test_duplicates(self):
        with serve(rows=[{"name": "A", "value": "1"}, {"name": "A", "value": "2"}]) as (url, _):
            with self.assertRaises(EnvVaultError):
                EnvVaultClient(url, TOKEN).get_secrets()
    def test_error_status(self):
        with serve(status=401) as (url, _):
            with self.assertRaises(EnvVaultError) as error:
                EnvVaultClient(url, TOKEN).get_secrets()
            self.assertEqual(error.exception.status, 401)
            self.assertNotIn(TOKEN, str(error.exception))
