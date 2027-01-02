"""Destructive tests ONLY against the isolated QA Compose project."""
import base64
import hashlib
import json
import os
import pathlib
import secrets
import shutil
import time
import uuid
import subprocess
import urllib.error
import urllib.request

project = os.environ["QA_PROJECT"]
base = os.environ["PORTFOLIO_TEST_URL"]
assert project.startswith("portfolio-qa-") and base.startswith("http://127.0.0.1:") and not base.endswith(":8080")
here = pathlib.Path(__file__).resolve().parent
compose = ["docker", "compose", "--env-file", "/dev/null", "--project-name", project,
           "--project-directory", str(here), "-f", str(here / "compose.qa.yaml")]
def sql(query):
    return subprocess.run(compose + ["exec", "-T", "db", "psql", "-X", "-qAt",
                          "-v", "ON_ERROR_STOP=1", "-U", "portfolio", "-d", "portfolio"],
                          input=query, text=True, check=True, capture_output=True).stdout.strip()
def api(path, token=None, method="GET", data=None, status=200):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(base + "/api" + path, headers=headers, method=method,
                                 data=json.dumps(data).encode() if data is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            assert resp.status == status, (path, resp.status, status)
            return json.loads(resp.read())
    except urllib.error.HTTPError as exc:
        assert exc.code == status, (path, exc.code, status)
        return None
pw = os.environ["PORTFOLIO_TEST_ADMIN_PASSWORD"]
def login(user):
    return api("/login", method="POST", data={"username": user, "password": pw})["token"]
def new_member(user):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 600000, dklen=32)
    saved = ":".join(base64.b64encode(v).decode() for v in (salt, digest))
    return int(sql(f"INSERT INTO members(username,display_name,pass_hash) VALUES('{user}','Synthetic QA','{saved}') RETURNING id;"))
a, b, c = (new_member(name) for name in ("deleteqa-a", "deleteqa-b", "deleteqa-c"))
tables = ["entries", "personal_notes", "financial_items", "api_connections", "vault_envelopes",
          "planner_topics", "planner_goals", "planner_tasks", "planner_habits", "planner_habit_logs",
          "planner_sessions", "planner_goal_milestones", "planner_state"]
for owner in (a, b, c):
    sql(f"""
    INSERT INTO entries(owner_id,kind,title,amount) VALUES({owner},'ASSET','QA legacy',1);
    INSERT INTO financial_items(owner_id,module,currency,label,data) VALUES({owner},'BANK','INR','QA bank','{{"balance":2}}');
    INSERT INTO api_connections(owner_id,provider,label,secret_envelope) VALUES({owner},'ZERODHA','QA connection','synthetic-envelope');
    INSERT INTO vault_envelopes(owner_id,revision,envelope) VALUES({owner},1,'synthetic-envelope');
    INSERT INTO planner_state(owner_id,data) VALUES({owner},'{{"tasks":[],"onboarded":true}}');
    INSERT INTO planner_topics(owner_id,name) VALUES({owner},'QA topic');
    INSERT INTO planner_topics(owner_id,parent_id,name) SELECT {owner},id,'QA child' FROM planner_topics WHERE owner_id={owner} AND name='QA topic';
    INSERT INTO planner_goals(owner_id,title) VALUES({owner},'QA goal');
    INSERT INTO planner_goal_milestones(owner_id,goal_id,title) SELECT {owner},id,'QA milestone' FROM planner_goals WHERE owner_id={owner};
    INSERT INTO planner_tasks(owner_id,title,topic_id,goal_id) SELECT {owner},'QA parent',t.id,g.id FROM planner_topics t JOIN planner_goals g ON t.owner_id=g.owner_id WHERE t.owner_id={owner} AND t.name='QA topic';
    INSERT INTO planner_tasks(owner_id,title,recurrence_parent_id) SELECT {owner},'QA recurrence',id FROM planner_tasks WHERE owner_id={owner} AND title='QA parent';
    INSERT INTO personal_notes(owner_id,title,body,task_id,topic_id,goal_id) SELECT {owner},'QA note','dummy body',id,topic_id,goal_id FROM planner_tasks WHERE owner_id={owner} AND title='QA parent';
    INSERT INTO planner_habits(owner_id,name) VALUES({owner},'QA habit');
    INSERT INTO planner_habit_logs(owner_id,habit_id,log_date) SELECT {owner},id,current_date FROM planner_habits WHERE owner_id={owner};
    INSERT INTO planner_sessions(owner_id,topic_id,title,started_at,ended_at) SELECT {owner},id,'QA study',now()-interval '1 hour',now() FROM planner_topics WHERE owner_id={owner} AND name='QA topic';
    INSERT INTO audit_events(actor_id,action,target) VALUES({owner},'QA_TEST','');
    """)
ta, ta2, tb, tc, admin = (login(name) for name in ("deleteqa-a","deleteqa-a","deleteqa-b","deleteqa-c","admin"))
def grant(token, recipient_token, username):
    code = api("/sharing", token, "POST", {"username": username, "sections": ["NOTES","PLAN","PORTFOLIO"]})["code"]
    api("/sharing/claim", recipient_token, "POST", {"code": code})
grant(ta,tb,"deleteqa-b")
grant(tb,ta,"deleteqa-a")
grant(tb,tc,"deleteqa-c")
# Pending grant involving A; unrelated B -> C is already active.
api("/sharing",tc,"POST",{"username":"deleteqa-a","sections":["TODAY"]})
assert api(f"/sharing/{a}/NOTES",tb)["Notes"]
assert api(f"/sharing/{b}/NOTES",ta)["Notes"]
assert api("/account-deletion",ta)=={"google":False,"available":True}
export=api("/account-deletion/export",ta)
assert export["profile"]["username"]=="deleteqa-a"
assert "secret_envelope" not in export["api_connections"][0] and "vault_envelopes" not in export
assert export["planner_tasks"] and all(row["owner_id"]==a for row in export["planner_tasks"])
api("/account-deletion",admin,"POST",{"password":pw,"confirmation":"DELETE"},403)

def snapshot(where):
    parts = [("members", "id"), ("audit_events", "actor_id")] + [(t,"owner_id") for t in tables]
    return {t: json.loads(sql(f"SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),'[]'::jsonb)::text FROM {t} x WHERE {col} {where};")) for t,col in parts}
def sharing(where):
    return json.loads(sql(f"SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),'[]'::jsonb)::text FROM family_access x WHERE {where};"))
def anonymous():
    return int(sql("SELECT count(*) FROM audit_events WHERE action='ACCOUNT_DELETE' AND actor_id IS NULL AND target='';"))
# Session last-used timestamps may legitimately change during authentication;
# compare the immutable credential metadata and ownership separately.
def session_snapshot(where):
    return sql(f"SELECT COALESCE(jsonb_agg(to_jsonb(s)-'last_used_at' ORDER BY token_hash),'[]'::jsonb)::text FROM auth_sessions s WHERE member_id {where}")
before_a_sessions=session_snapshot(f"= {a}")
before_bc_sessions=session_snapshot(f"IN ({b},{c})")
assert len(json.loads(before_a_sessions))==2 and len(json.loads(before_bc_sessions))==2
before_a=snapshot(f"= {a}")
before_bc=snapshot(f"IN ({b},{c})")
before_grants=sharing("true")
other_grants=sharing(f"owner_id <> {a} AND recipient_id <> {a}")
before_anonymous=anonymous()
# Back up the exact pre-delete ownership graph through the shipped backup script,
# working in a private scratch directory and targeting only the isolated QA DB.
private=pathlib.Path(os.environ["QA_PRIVATE"])
ops=private/"backup-ops"
(ops/"scripts").mkdir(parents=True)
for script in ("backup.sh","restore.sh","expire-backups.sh"):
    shutil.copy2(here.parent/"scripts"/script,ops/"scripts"/script)
key=private/"backup-safety-key"
key.write_text(secrets.token_hex(32))
key.chmod(0o600)
ops_env=dict(os.environ,COMPOSE_FILE=str(here/"compose.qa.yaml"),
             COMPOSE_PROJECT_NAME=project,COMPOSE_DISABLE_ENV_FILE="1",
             PORTFOLIO_BACKUP_KEY_FILE=str(key),PORTFOLIO_BACKUP_OFFSITE_DIR="")
def encrypted_backup():
    before=set((ops/"backups").glob("*.dump.gpg"))
    subprocess.run(["bash",str(ops/"scripts"/"backup.sh")],cwd=ops,env=ops_env,check=True)
    created=set((ops/"backups").glob("*.dump.gpg"))-before
    assert len(created)==1
    return str(created.pop())
account_uuid=sql(f"SELECT account_uuid FROM members WHERE id={a};")
assert str(uuid.UUID(account_uuid))==account_uuid
assert sql("SELECT count(*)=count(DISTINCT account_uuid) AND count(*)=count(account_uuid) FROM members;")=="t"
try:
    sql(f"UPDATE members SET account_uuid=gen_random_uuid() WHERE id={a};")
    raise AssertionError("UUID changed")
except subprocess.CalledProcessError: pass
assert sql(f"SELECT account_uuid FROM members WHERE id={a};")==account_uuid
old_backup=encrypted_backup()
# The only token retained for the restore-authentication test is a synthetic
# QA credential, stored outside artifacts and protected by the private directory.
restore_token=private/"restore-session-token"
restore_token.write_text(tb)
restore_token.chmod(0o600)

def unchanged(owned=before_a):
    assert snapshot(f"= {a}")==owned, "Deleting account changed on failure"
    assert session_snapshot(f"= {a}")==before_a_sessions
    assert session_snapshot(f"IN ({b},{c})")==before_bc_sessions
    assert snapshot(f"IN ({b},{c})")==before_bc, "Other user's rows changed"
    assert sharing("true")==before_grants, "Sharing changed on failure"
    assert anonymous()==before_anonymous, "Failed deletion wrote anonymous audit"
    assert sql(f"SELECT count(*) FROM deleted_accounts WHERE account_uuid='{account_uuid}';")=="0", "Failed deletion wrote a tombstone"
def delete(status=200,password=pw):
    return api("/account-deletion",ta,"POST",{"password":password,"confirmation":"DELETE"},status)

delete(403,"wrong synthetic password")
unchanged()
api("/me",ta2)
print("PASS: wrong password and last admin blocked, all rows retained",flush=True)

# Schema evolution guard must reject an unhandled FK even if it has CASCADE.
sql("CREATE TABLE qa_unhandled_members(id bigint REFERENCES members(id) ON DELETE CASCADE);")
try:
    sql(f"INSERT INTO qa_unhandled_members VALUES({a});")
    delete(409);unchanged()
    assert sql("SELECT count(*) FROM qa_unhandled_members;")=="1"
finally:
    sql("DROP TABLE qa_unhandled_members;")
print("PASS: unknown members foreign key blocks deletion",flush=True)

# Malformed legacy link across owners: deleting A must not null B's link.
old_task=sql(f"SELECT task_id FROM personal_notes WHERE owner_id={b};")
sql(f"UPDATE personal_notes SET task_id=(SELECT min(id) FROM planner_tasks WHERE owner_id={a}) WHERE owner_id={b};")
cross_snapshot=snapshot(f"IN ({b},{c})")
try:
    delete(409)
    assert snapshot(f"= {a}")==before_a and snapshot(f"IN ({b},{c})")==cross_snapshot
    assert sharing("true")==before_grants and anonymous()==before_anonymous
finally:
    sql(f"UPDATE personal_notes SET task_id={old_task} WHERE owner_id={b};")
unchanged()
print("PASS: cross-owner FK protection",flush=True)

# Fail at the final member delete after child deletes have executed.
sql(f"""CREATE FUNCTION qa_account_delete_failure() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF OLD.id={a} THEN RAISE EXCEPTION 'synthetic deletion rollback'; END IF; RETURN OLD; END $$;
CREATE TRIGGER qa_account_delete_failure BEFORE DELETE ON members FOR EACH ROW EXECUTE FUNCTION qa_account_delete_failure();""")
try:
    delete(409)
    unchanged()
    api("/me",ta);api("/me",ta2)
finally:
    sql("DROP TRIGGER qa_account_delete_failure ON members; DROP FUNCTION qa_account_delete_failure();")
print("PASS: database rollback after dependent deletions; sessions remain valid",flush=True)

assert delete()=={"ok":True}
assert all(not rows for rows in snapshot(f"= {a}").values())
assert sql(f"SELECT count(*) FROM auth_sessions WHERE member_id={a}")=="0"
assert session_snapshot(f"IN ({b},{c})")==before_bc_sessions
assert snapshot(f"IN ({b},{c})")==before_bc, "Unrelated records were changed"
assert sharing("true")==other_grants
assert anonymous()==before_anonymous+1
assert sql(f"SELECT count(*) FROM audit_events WHERE actor_id={a};")=="0"
for tok in (ta,ta2):
    api("/me",tok,status=401)
    api("/logout",tok,"POST",status=401)
    api("/profile",tok,status=401)
api("/me",tb);api("/me",tc)
api(f"/sharing/{a}/NOTES",tb,status=403)
assert anonymous()==before_anonymous+1
assert snapshot(f"IN ({b},{c})")==before_bc
print("PASS: every owned table deleted, both sessions immediately invalid, anonymous audit exactly once, all unrelated rows byte-equivalent as JSON",flush=True)

assert sql(f"SELECT count(*) FROM deleted_accounts WHERE account_uuid='{account_uuid}';")=="1"
# Reuse only the numeric ID, never the UUID. This is a new, unrelated user.
salt=secrets.token_bytes(16)
digest=hashlib.pbkdf2_hmac("sha256",pw.encode(),salt,600000,dklen=32)
saved=":".join(base64.b64encode(v).decode() for v in (salt,digest))
sql(f"INSERT INTO members(id,username,display_name,pass_hash) VALUES({a},'deleteqa-reused','Synthetic new identity','{saved}');")
reused_uuid=sql(f"SELECT account_uuid FROM members WHERE id={a};")
assert reused_uuid!=account_uuid
sql(f"INSERT INTO personal_notes(owner_id,title,body) VALUES({a},'Reused ID note','Keep this');")
try:
    sql(f"INSERT INTO members(username,display_name,pass_hash,account_uuid) VALUES('forbidden-reuse','QA','{saved}','{account_uuid}');")
    raise AssertionError("Deleted UUID reused")
except subprocess.CalledProcessError: pass
reused_snapshot=snapshot(f"= {a}")
# Backup filename has a one-second timestamp; keep the two snapshots distinct.
time.sleep(1.1)
reused_backup=encrypted_backup()
(private/"backup-safety-fixture.json").write_text(json.dumps({
    "a":a,"b":b,"c":c,"old_uuid":account_uuid,"new_uuid":reused_uuid,
    "old_backup":old_backup,"reused_backup":reused_backup,
    "other_rows":before_bc,"other_grants":other_grants,
    "reused_rows":reused_snapshot,"tables":tables
}))
print("PASS: tombstone, immutable UUID, deleted UUID reuse rejection and encrypted pre/post-deletion backups",flush=True)
