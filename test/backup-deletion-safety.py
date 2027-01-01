"""Destructive restore/expiry QA using only the disposable QA project."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import time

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
def check(db,reused):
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
print("PASS: actual encrypted restore removes old identity, retains reused numeric ID and all other owned rows",flush=True)

# Failed restore must not leave a usable database.
before=count_restores()
shell("mv /deletion-journal/journal.log /deletion-journal/journal.log.saved")
try:
    restore(f["old_backup"],success=False)
    assert count_restores()==before
finally:
    shell("mv /deletion-journal/journal.log.saved /deletion-journal/journal.log")
print("PASS: missing remote journal refuses before creating restore database",flush=True)
shell("cp -p /deletion-journal/journal.log /deletion-journal/journal.log.saved; printf invalid >> /deletion-journal/journal.log")
try:
    restore(f["old_backup"],success=False)
    assert count_restores()==before
finally:
    shell("mv /deletion-journal/journal.log.saved /deletion-journal/journal.log")
print("PASS: corrupt journal/checkpoint refuses before creating restore database",flush=True)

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
