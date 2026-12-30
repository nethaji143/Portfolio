"""Verify disposable legacy fixture passwords before running PostgreSQL seed."""
import base64
import hashlib
import hmac
import re
from pathlib import Path

FIXTURE = Path(__file__).parent / "fixtures" / "v0.2-dummy-rows.sql"
EXPECTED = {"admin", "ownerqa", "memberqa", "apiqa", "qaui-chromium", "qaui-webkit", "qaui-firefox"}
DUMMY_PASSWORD = b"dummy-test-password-123"
rows = re.findall(r"\('([^']+)','[^']+','([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)'(?:,true)?\)", FIXTURE.read_text())
assert len(rows) == len(EXPECTED), "Expected exactly seven synthetic member rows"
assert {name for name, _, _ in rows} == EXPECTED, "Unexpected fixture member set"
salts = set()
for name, salt64, hash64 in rows:
    salt = base64.b64decode(salt64, validate=True)
    expected = base64.b64decode(hash64, validate=True)
    assert len(salt) == 16 and len(expected) == 32, f"{name}: invalid hash format"
    assert salt not in salts, f"{name}: duplicate password salt"
    salts.add(salt)
    actual = hashlib.pbkdf2_hmac("sha256", DUMMY_PASSWORD, salt, 600_000, 32)
    assert hmac.compare_digest(actual, expected), f"{name}: incorrect dummy-password hash"
print("PASS: all seven fixture accounts have distinct salts and matching PBKDF2 hashes")
