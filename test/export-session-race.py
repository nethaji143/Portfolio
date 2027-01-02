"""Reproduce concurrent export/session writes with real HTTP and PostgreSQL locks."""
import base64
import concurrent.futures
import hashlib
import json
import os
import pathlib
import secrets
import select
import subprocess
import time
import urllib.error
import urllib.request

project = os.environ["QA_PROJECT"]
base = os.environ["PORTFOLIO_TEST_URL"]
assert project.startswith("portfolio-qa-") and base.startswith("http://127.0.0.1:") and not base.endswith(":8080")
here = pathlib.Path(__file__).resolve().parent
compose = ["docker", "compose", "--env-file", "/dev/null", "--project-name", project,
           "--project-directory", str(here), "-f", str(here / "compose.qa.yaml")]
psql = compose + ["exec", "-T", "db", "psql", "-X", "-w", "-qAt",
                  "-v", "ON_ERROR_STOP=1", "-U", "portfolio", "-d", "portfolio"]
pw = os.environ["PORTFOLIO_TEST_ADMIN_PASSWORD"]

def sql(query):
    result = subprocess.run(psql, input=query, text=True, capture_output=True, timeout=15)
    assert result.returncode == 0, "isolated PostgreSQL query failed"
    return result.stdout.strip()

def api(path, token=None, method="GET", data=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(base + "/api/" + path, headers=headers, method=method,
                                 data=json.dumps(data).encode() if data is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=40) as resp:
            return resp.status, json.load(resp)
    except urllib.error.HTTPError as exc:
        # Never emit export, error body, bearer token or member records.
        return exc.code, None

def member(name):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 600000, dklen=32)
    saved = ":".join(base64.b64encode(v).decode() for v in (salt, digest))
    return int(sql(f"INSERT INTO members(username,display_name,pass_hash) VALUES('{name}','Synthetic QA','{saved}') RETURNING id"))

def login(name):
    status, body = api("login", method="POST", data={"username": name, "password": pw})
    assert status == 200, ("synthetic login failed", status)
    return body["token"]

owner, other = member("exportqa-owner"), member("exportqa-other")
sql(f"""
    INSERT INTO personal_notes(owner_id,title,body) VALUES
      ({owner},'QA export own note','QA own content'),({other},'QA export other note','QA unrelated content');
    INSERT INTO api_connections(owner_id,provider,label,secret_envelope) VALUES
      ({owner},'ZERODHA','QA export connection','QA_EXPORT_SECRET_ENVELOPE');
    INSERT INTO vault_envelopes(owner_id,revision,envelope) VALUES({owner},1,'QA_EXPORT_VAULT');
    """)
token = login("exportqa-owner")
digest = hashlib.sha256(token.encode()).hexdigest()
before = sql(f"SELECT created_at||'|'||expires_at||'|'||last_used_at FROM auth_sessions WHERE token_hash='{digest}'")
assert before

# Queue both HTTP requests behind a real row lock. Inspect pg_stat_activity,
# not elapsed sleeps, to prove each authentication UPDATE reached PostgreSQL.
# First /me obtains the lock after release and commits its new row version;
# export's conflicting REPEATABLE READ UPDATE already has an older snapshot.
def wait_for_blocked(expected):
    deadline = time.monotonic() + 12
    while time.monotonic() < deadline:
        count = int(sql("""SELECT count(*) FROM pg_stat_activity
            WHERE datname=current_database() AND wait_event_type='Lock'
              AND query LIKE 'UPDATE auth_sessions s SET last_used_at=%'
              AND cardinality(pg_blocking_pids(pid))>0"""))
        if count >= expected:
            return
        time.sleep(0.10)
    raise AssertionError(f"did not observe {expected} blocked session authentication statements")

holder = subprocess.Popen(psql, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, text=True)
try:
    holder.stdin.write(f"""BEGIN;
        SET LOCAL idle_in_transaction_session_timeout='35s';
        SELECT 'LOCKED' FROM auth_sessions WHERE token_hash='{digest}' FOR UPDATE;
        """)
    holder.stdin.flush()
    assert select.select([holder.stdout], [], [], 10)[0], "row lock was not acquired"
    assert holder.stdout.readline().strip() == "LOCKED", "session row lock missing"
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        try:
            me = pool.submit(api, "me", token)
            wait_for_blocked(1)
            export = pool.submit(api, "account-deletion/export", token)
            wait_for_blocked(2)
            print("Observed both same-token HTTP authentication statements blocked by PostgreSQL row locks", flush=True)
        finally:
            # Release on errors too, before joining either request.
            holder.stdin.write("COMMIT;\n\\q\n")
            holder.stdin.flush()
        me_status, me_body = me.result(timeout=45)
        export_status, export_body = export.result(timeout=45)
finally:
    if holder.poll() is None:
        holder.stdin.close()
        try:
            holder.wait(timeout=5)
        except subprocess.TimeoutExpired:
            holder.kill()
            holder.wait(timeout=5)

print(f"Concurrent HTTP status: /api/me={me_status}; /api/account-deletion/export={export_status}", flush=True)
if export_status != 200:
    logs = subprocess.run(compose + ["logs", "--no-color", "--tail=300", "app"],
                          text=True, capture_output=True, timeout=15).stdout
    if "could not serialize access due to concurrent update" in logs.lower():
        print("PostgreSQL reported: could not serialize access due to concurrent update", flush=True)
    if "40001" in logs:
        print("PostgreSQL serialization SQLSTATE 40001 appears in application logs", flush=True)
assert me_status == 200 and export_status == 200, "Concurrent same-token export must succeed without a serialization error"
assert me_body["id"] == owner and export_body["profile"]["username"] == "exportqa-owner"
assert {row["title"] for row in export_body["personal_notes"]} == {"QA export own note"}
assert all(row["owner_id"] == owner for row in export_body["personal_notes"])
assert "vault_envelopes" not in export_body and "secret_envelope" not in export_body["api_connections"][0]
assert "pass_hash" not in export_body["profile"] and "auth_sessions" not in export_body
assert "QA_EXPORT_SECRET_ENVELOPE" not in json.dumps(export_body) and "QA_EXPORT_VAULT" not in json.dumps(export_body)
after = sql(f"SELECT created_at||'|'||expires_at||'|'||last_used_at FROM auth_sessions WHERE token_hash='{digest}'")
assert before.rsplit("|",1)[0] == after.rsplit("|",1)[0] and before.rsplit("|",1)[1] < after.rsplit("|",1)[1]
assert api("account-deletion/export", token)[0] == 200
standalone = sql(f"SELECT created_at||'|'||expires_at||'|'||last_used_at FROM auth_sessions WHERE token_hash='{digest}'")
assert after.rsplit("|",1)[0] == standalone.rsplit("|",1)[0] and after.rsplit("|",1)[1] < standalone.rsplit("|",1)[1]
assert api("account-deletion/export")[0] == 401
assert api("account-deletion/export", login(os.environ["PORTFOLIO_TEST_ADMIN_USER"]))[0] == 403
assert api("logout", token, method="POST")[0] == 200
assert api("account-deletion/export", token)[0] == 401
print("PASS: concurrent export, ownership and secret masking, absolute expiry, last use and authorization")
