"""Destructive restore/expiry QA using only the disposable QA project."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import time
import urllib.error
import urllib.request

project=os.environ["QA_PROJECT"]
assert project.startswith("portfolio-qa-")
here=Path(__file__).resolve().parent
private=Path(os.environ["QA_PRIVATE"])
f=json.loads((private/"backup-safety-fixture.json").read_text())
ops=private/"backup-ops"
env=dict(os.environ,COMPOSE_FILE=str(here/"compose.qa.yaml"),COMPOSE_PROJECT_NAME=project,
         COMPOSE_DISABLE_ENV_FILE="1",PORTFOLIO_BACKUP_KEY_FILE=str(private/"backup-safety-key"),
         PORTFOLIO_BACKUP_OFFSITE_DIR="")
compose=["docker","compose","--env-file","/dev/null","-p",project,"--project-directory",str(here),"-f",str(here/"compose.qa.yaml")]
def run(args,**kwargs):
    return subprocess.run(args,check=True,text=True,capture_output=True,**kwargs).stdout.strip()
def sql(query,db="portfolio"):
    return run(compose+["exec","-T","db","psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","portfolio","-d",db],input=query)
def shell(script):
    return run(compose+["run","--rm","--no-deps","-T","--entrypoint","bash","app","-ec",script])
def restore(path,*args,success=True):
    result=subprocess.run(["bash",str(ops/"scripts"/"restore.sh"),str(path),*args],cwd=ops,env=env,text=True,capture_output=True)
    if not success:
        assert result.returncode!=0,"Unsafe restore succeeded"
        return
    assert result.returncode==0,result.stderr[-2000:]
    match=re.search(r"Restored to separate database (portfolio_restore_[0-9]+_[0-9]+)",result.stdout)
    assert match,result.stdout
    return match.group(1)
def snapshot(db,where):
    parts=[("members","id"),("audit_events","actor_id")]+[(t,"owner_id") for t in f["tables"]]
    return {t:json.loads(sql(f"SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),'[]'::jsonb)::text FROM {t} x WHERE {col} {where}",db)) for t,col in parts}
def check(db,reused,legacy_sessions=False):
    if legacy_sessions:
        assert sql("SELECT to_regclass('public.auth_sessions') IS NULL",db)=="t"
    else:
        assert sql("SELECT count(*) FROM auth_sessions",db)=="0"
    a,b,c=f["a"],f["b"],f["c"]
    assert sql(f"SELECT count(*) FROM members WHERE account_uuid='{f['old_uuid']}'",db)=="0"
    assert sql(f"SELECT count(*) FROM deleted_accounts WHERE account_uuid='{f['old_uuid']}'",db)=="1"
    assert snapshot(db,f"IN ({b},{c})")==f["other_rows"]
    grants=json.loads(sql("SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),'[]'::jsonb)::text FROM family_access x",db))
    assert grants==f["other_grants"]
    if reused:
        assert sql(f"SELECT account_uuid FROM members WHERE id={a}",db)==f["new_uuid"]
        assert snapshot(db,f"= {a}")==f["reused_rows"]
    else:
        assert all(not rows for rows in snapshot(db,f"= {a}").values())
def count_restores():
    return sql("SELECT count(*) FROM pg_database WHERE datname LIKE 'portfolio_restore_%'", "postgres")

# A running app makes restore unsafe: no implicit stop, no automatic switch.
restore(f["old_backup"],success=False)
run(compose+["stop","app"])
old=restore(f["old_backup"]);check(old,False)
new=restore(f["reused_backup"]);check(new,True)
print("PASS: actual encrypted restore removes old identity, retains reused numeric ID and all other owned rows; no restored session rows",flush=True)

# Construct a real pre-session schema encrypted snapshot from the original
# pre-delete backup. Only the isolated clone is altered, never the live source.
legacy_db="portfolio_qa_pre_sessions"
run(compose+["exec","-T","db","createdb","-U","portfolio",legacy_db])
try:
    source_dump=subprocess.check_output(["gpg","--batch","--pinentry-mode","loopback",
        "--passphrase-file",str(private/"backup-safety-key"),"--decrypt",f["old_backup"]])
    subprocess.run(compose+["exec","-T","db","pg_restore","--exit-on-error","-U","portfolio","-d",legacy_db],
                   input=source_dump,check=True,capture_output=True)
    saved_token_hash=hashlib.sha256((private/"restore-session-token").read_text().encode()).hexdigest()
    assert sql(f"SELECT count(*) FROM auth_sessions WHERE token_hash='{saved_token_hash}'",legacy_db)=="1"
    sql("""DROP TRIGGER revoke_member_auth_sessions ON members;
        DROP FUNCTION revoke_member_auth_sessions();
        DROP TABLE auth_sessions;
        DELETE FROM schema_releases WHERE version='0.9.0';""",legacy_db)
    assert sql(f"SELECT count(*) FROM members WHERE account_uuid='{f['old_uuid']}'",legacy_db)=="1"
    legacy_dump=private/"pre-sessions.dump"
    with legacy_dump.open("wb") as out:
        subprocess.run(compose+["exec","-T","db","pg_dump","-U","portfolio","-Fc",legacy_db],
                       stdout=out,check=True)
    legacy_sessions_backup=private/"pre-sessions.gpg"
    run(["gpg","--batch","--yes","--pinentry-mode","loopback","--passphrase-file",str(private/"backup-safety-key"),
         "--symmetric","--cipher-algo","AES256","-o",str(legacy_sessions_backup),str(legacy_dump)])
    pre_sessions=restore(legacy_sessions_backup)
    check(pre_sessions,False,legacy_sessions=True)
finally:
    run(compose+["exec","-T","db","dropdb","-U","portfolio",legacy_db])
print("PASS: pre-session backup restores safely with UUID journal still enforced",flush=True)

# Boot a separate disposable app pointed only at each verified isolated
# restore. This is a test, never automatic promotion by the restore script.
base=os.environ["PORTFOLIO_TEST_URL"]
assert base.startswith("http://127.0.0.1:") and not base.endswith(":8080")
saved_token=(private/"restore-session-token").read_text()
def verify_restored_auth(db):
    container=run(compose+["run","--rm","-d","--no-deps","--service-ports",
                         "-e",f"SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/{db}","app"])
    assert re.fullmatch(r"[0-9a-f]{64}",container)
    def api(path,token=None,data=None,expected=200):
        headers={"Content-Type":"application/json"}
        if token:headers["Authorization"]="Bearer "+token
        try:
            with urllib.request.urlopen(urllib.request.Request(base+"/api/"+path,headers=headers,
                    data=json.dumps(data).encode() if data is not None else None),timeout=5) as response:
                assert response.status==expected
                return json.load(response)
        except urllib.error.HTTPError as exc:
            assert exc.code==expected
    try:
        for _ in range(60):
            try:
                api("version")
                break
            except (OSError, AssertionError):time.sleep(1)
        else:raise AssertionError("Isolated restored app did not start")
        api("me",saved_token,expected=401)
        fresh=api("login",data={"username":"deleteqa-b","password":os.environ["PORTFOLIO_TEST_ADMIN_PASSWORD"]})["token"]
        assert api("me",fresh)["username"]=="deleteqa-b"
        assert sql("SELECT count(*) FROM auth_sessions",db)=="1"
    finally:
        run(["docker","stop",container])
for restored in (old,pre_sessions):
    verify_restored_auth(restored)
print("PASS: restored tokens rejected via HTTP for current and pre-session backups; fresh login works",flush=True)

def backup_degraded(override, expected):
    # The command must alert the scheduler but still leave a complete encrypted
    # database dump. The old backup script failed before creating anything.
    time.sleep(1.1)
    before=set((ops/"backups").glob("*.dump.gpg"))
    result=subprocess.run(["bash",str(ops/"scripts"/"backup.sh")],cwd=ops,
                          env=dict(env,**override),text=True,capture_output=True)
    assert result.returncode!=0 and expected in result.stderr, result.stderr[-2000:]
    created=set((ops/"backups").glob("*.dump.gpg"))-before
    assert len(created)==1 and "Local encrypted backup saved:" in result.stdout
    path=created.pop()
    decrypted=subprocess.check_output(["gpg","--batch","--pinentry-mode","loopback",
        "--passphrase-file",str(private/"backup-safety-key"),"--decrypt",str(path)])
    assert decrypted.startswith(b"PGDMP")
    listing=subprocess.run(compose+["exec","-T","db","pg_restore","--list"],input=decrypted,
                           check=True,capture_output=True)
    assert b"TABLE" in listing.stdout and b"members" in listing.stdout
    return path

# Off-site failure must not prevent a real local encrypted capture.
unmounted=private/"unmounted-offsite";unmounted.mkdir()
backup_degraded({"PORTFOLIO_BACKUP_OFFSITE_DIR":str(unmounted)},"off-site backup failed")
assert not list(unmounted.iterdir())
print("PASS: unmounted off-site backup fails nonzero after valid local encrypted dump",flush=True)

# Explicitly unconfigured path on a disposable one-shot app container; do not
# change the live QA service or enable a production local fallback.
empty_config=private/"journal-unconfigured.yaml"
empty_config.write_text('services:\n  app:\n    environment:\n      PORTFOLIO_DELETION_JOURNAL_PATH: ""\n')
backup_degraded({"COMPOSE_FILE":env["COMPOSE_FILE"]+":"+str(empty_config)},
                "deletion journal verification failed")
print("PASS: unconfigured journal still produces encrypted backup with warning",flush=True)

# Failed restore must not leave a usable database.
before=count_restores()
shell("mv /deletion-journal/journal.log /deletion-journal/journal.log.saved")
try:
    degraded=backup_degraded({},"deletion journal verification failed")
    restore(degraded,success=False)
    restore(f["old_backup"],success=False)
    assert count_restores()==before
finally:
    shell("mv /deletion-journal/journal.log.saved /deletion-journal/journal.log")
print("PASS: missing journal allows encrypted capture but refuses restore before creating database",flush=True)
shell("cp -p /deletion-journal/journal.log /deletion-journal/journal.log.saved; printf invalid >> /deletion-journal/journal.log")
try:
    degraded=backup_degraded({},"deletion journal verification failed")
    restore(degraded,success=False)
    restore(f["old_backup"],success=False)
    assert count_restores()==before
finally:
    shell("mv /deletion-journal/journal.log.saved /deletion-journal/journal.log")
print("PASS: corrupt journal allows encrypted capture but refuses restore before creating database",flush=True)

# Model the exact crash window: the committed C record reached storage, but
# journal.head still describes the prefix ending in P. No process kill/NFS.
cli=compose+["run","--rm","--no-deps","-T","app","--backup-safety"]
def cli_refuses(*args):
    result=subprocess.run(cli+list(args),capture_output=True)
    assert result.returncode!=0
def hashes():
    return shell("cat /deletion-journal/journal.head"),shell("sha256sum /deletion-journal/journal.log").split()[0]
candidate=shell("cat /deletion-journal/journal.head")
assert shell("tail -n 1 /deletion-journal/journal.log").startswith("C ")
stale=shell("head -n -1 /deletion-journal/journal.log | sha256sum").split()[0]
shell(f"printf '%s\\n' {stale} > /deletion-journal/journal.head")
assert hashes()==(stale,candidate)
cli_refuses("verify")
restore(f["old_backup"],success=False)
cli_refuses("repair-checkpoint",stale,candidate) # no approval
cli_refuses("repair-checkpoint","--owner-approved","0"*64,candidate)
cli_refuses("repair-checkpoint","--owner-approved",stale,"0"*64)
assert hashes()==(stale,candidate)
run(cli+["repair-checkpoint","--owner-approved",stale,candidate])
assert hashes()==(candidate,candidate)
assert run(cli+["verify"])==candidate
check(restore(f["old_backup"]),False)
print("PASS: stale head repair needs explicit approval and both hashes; verified commit and restore",flush=True)

# A complete record with matching hashes is not enough: pending deletion of
# an unknown UUID has neither tombstone nor live-member evidence.
import uuid
unknown=str(uuid.uuid4())
shell(f"cp -p /deletion-journal/journal.log /deletion-journal/journal.log.saved; printf 'P %s 2027-01-01T00:00:00Z\\n' {unknown} >> /deletion-journal/journal.log")
try:
    bad_head,bad_log=hashes()
    cli_refuses("repair-checkpoint","--owner-approved",bad_head,bad_log)
    assert hashes()==(bad_head,bad_log)
finally:
    shell("mv /deletion-journal/journal.log.saved /deletion-journal/journal.log")
assert run(cli+["verify"])==candidate

# A pending intent for a still-existing account must reconcile to abort,
# without deleting that account or creating a tombstone.
shell(f"printf 'P %s 2027-01-01T00:00:00Z\\n' {f['new_uuid']} >> /deletion-journal/journal.log")
stale,pending=hashes()
run(cli+["repair-checkpoint","--owner-approved",stale,pending])
assert shell("tail -n 1 /deletion-journal/journal.log").startswith("A "+f["new_uuid"])
run(cli+["verify"])
check(restore(f["reused_backup"]),True)
print("PASS: inconsistent repair refused without mutation; pending intent reconciled against live account",flush=True)
before=count_restores()

legacy=private/"pre-uuid.gpg"
run(["gpg","--batch","--yes","--pinentry-mode","loopback","--passphrase-file",str(private/"backup-safety-key"),
     "--symmetric","--cipher-algo","AES256","-o",str(legacy),str(private/"pre-uuid.dump")])
restore(legacy,success=False)
assert count_restores()==before
print("PASS: pre-UUID snapshot is quarantined/rejected",flush=True)

# Simulate losing the authoritative database, leaving the independently stored
# journal available. In QA both are separate disposable Docker volumes.
checkpoint=shell("cat /deletion-journal/journal.head")
assert re.fullmatch(r"[0-9a-f]{64}",checkpoint)
sql("ALTER DATABASE portfolio RENAME TO portfolio_qa_live_held","postgres")
try:
    restore(f["old_backup"],success=False)
    restore(f["old_backup"],"--disaster-approved","0"*64,success=False)
    disaster=restore(f["old_backup"],"--disaster-approved",checkpoint)
    check(disaster,False)
finally:
    sql("ALTER DATABASE portfolio_qa_live_held RENAME TO portfolio","postgres")
print("PASS: lost live DB has no automatic fallback; explicit matching independently checked checkpoint required",flush=True)

# Retention operates on exact known filenames only; use independent synthetic
# directory for each filesystem. Test local mount refusal separately.
local=ops/"backups"; remote=private/"expiry-offsite";remote.mkdir()
for directory in (local,remote):
    for name,old_age in [("portfolio-20010101-000000.dump.gpg",True),
                        ("portfolio-20010101-000000.dump.gpg.part",True),
                        ("portfolio-20010101-000001.dump.gpg",False),
                        ("unrelated.txt",True)]:
        p=directory/name;p.write_text("synthetic")
        if old_age:os.utime(p,(time.time()-31*86400,)*2)
    symlink=directory/"portfolio-20010101-000002.dump.gpg"
    symlink.symlink_to(directory/"unrelated.txt")
    # Use the same expiry implementation in both locations; no fake remote claim.
    run(["bash","-c",'source "$1"; expire "$2"','expiry',str(ops/"scripts"/"expire-backups.sh"),str(directory)],cwd=ops,env=env)
    assert not (directory/"portfolio-20010101-000000.dump.gpg").exists()
    assert not (directory/"portfolio-20010101-000000.dump.gpg.part").exists()
    assert (directory/"portfolio-20010101-000001.dump.gpg").exists()
    assert (directory/"unrelated.txt").exists() and symlink.is_symlink()
bad=dict(env,PORTFOLIO_BACKUP_OFFSITE_DIR=str(remote))
assert subprocess.run(["bash",str(ops/"scripts"/"expire-backups.sh")],cwd=ops,env=bad,capture_output=True).returncode!=0
print("PASS: 30-day expiry in both synthetic directories; fresh files, unrelated files and symlinks preserved; local off-site fallback refused",flush=True)

for directory in (local,remote):
    stale_dir=directory/"stale-only";stale_dir.mkdir()
    old=stale_dir/"portfolio-20010101-000000.dump.gpg";old.write_bytes(b"synthetic")
    os.utime(old,(time.time()-31*86400,)*2)
    # Recent partial, empty complete file and symlink must not falsely count.
    (stale_dir/"portfolio-20010101-000001.dump.gpg.part").write_bytes(b"partial")
    (stale_dir/"portfolio-20010101-000002.dump.gpg").touch()
    (stale_dir/"portfolio-20010101-000003.dump.gpg").symlink_to(old)
    result=subprocess.run(["bash","-c",'source "$1"; expire "$2"',"expiry",
        str(ops/"scripts"/"expire-backups.sh"),str(stale_dir)],cwd=ops,env=env,capture_output=True,text=True)
    assert result.returncode!=0 and "no completed nonempty backup from the last 2 days" in result.stderr
    assert old.exists()
print("PASS: expiry refuses stale-only destinations and retains old copies when no fresh complete file exists",flush=True)
