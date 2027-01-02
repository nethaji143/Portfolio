"""Read-only pre-upgrade check against two isolated synthetic QA databases."""
import os
import pathlib
import subprocess

project = os.environ["QA_PROJECT"]
assert project.startswith("portfolio-qa-")
here = pathlib.Path(__file__).resolve().parent
source = pathlib.Path(os.environ["QA_SOURCE"]).resolve()
compose = ["docker", "compose", "--env-file", "/dev/null", "--project-name", project,
           "--project-directory", str(here), "-f", str(here / "compose.qa.yaml")]
env = dict(os.environ, COMPOSE_PROJECT_NAME=project, COMPOSE_FILE=str(here / "compose.qa.yaml"),
           ENV_FILE="/dev/null")
script = source / "scripts/check-admin-personal-data.sh"
current = "portfolio_qa_admin_current"
legacy = "portfolio_qa_admin_legacy"
tables = {"entries", "personal_notes", "financial_items", "api_connections",
          "planner_topics", "planner_goals", "planner_tasks", "planner_habits",
          "planner_habit_logs", "planner_sessions", "planner_goal_milestones", "planner_state"}
marker = "QA_PRIVATE_CONTENT_MUST_NOT_APPEAR"
credential = "QA_CREDENTIAL_MUST_NOT_APPEAR"
warning = "WARNING: Admin accounts own personal rows."
error = "ERROR: Admin personal-data check could not complete."

def dc(*args, input=None):
    result = subprocess.run(compose + ["exec", "-T", "db", *args],
                            input=input, text=True, capture_output=True, timeout=90)
    assert result.returncode == 0, "isolated QA database operation failed"
    return result.stdout

def sql(database, query):
    return dc("psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1",
              "-U", "portfolio", "-d", database, input=query)

def snapshot(database):
    # Includes schema, table rows and sequence positions; exclude only pg_dump's
    # randomly generated psql restrict/unrestrict tokens. No dump goes to logs.
    dump = dc("pg_dump", "-U", "portfolio", "--no-owner", "--no-privileges", database)
    return tuple(line for line in dump.splitlines()
                 if not line.startswith(("\\restrict ", "\\unrestrict ")))

def check(database, expected, code):
    before = snapshot(database)
    result = subprocess.run(["bash", str(script), "--database", database],
                            env=env, text=True, capture_output=True, timeout=90)
    assert result.returncode == code, ("unexpected check status", result.returncode, code)
    assert marker not in result.stdout + result.stderr and credential not in result.stdout + result.stderr
    assert result.stdout.splitlines() == [f"{t}|{n}" for t, n in sorted(expected.items())]
    assert result.stderr.startswith(warning) if code == 1 else result.stderr == ""
    assert snapshot(database) == before, "pre-upgrade check changed DB"

def failed(database, override=None):
    result = subprocess.run(["bash", str(script), "--database", database],
                            env=dict(env, **(override or {})), text=True,
                            capture_output=True, timeout=90)
    assert result.returncode == 2 and result.stdout == "" and result.stderr.startswith(error)
    assert marker not in result.stderr and credential not in result.stderr

def members(database):
    sql(database, f"""
      INSERT INTO members(id,username,display_name,pass_hash,admin) VALUES
      (1,'qa-admin-one','{marker}','{credential}',true),
      (2,'qa-user','{marker}','{credential}',false),
      (3,'qa-admin-two','{marker}','{credential}',true);
      """)

def personal(database, owner, modern=True):
    sql(database, f"""
      INSERT INTO entries(owner_id,kind,title,amount) VALUES({owner},'ASSET','{marker}',1);
      INSERT INTO personal_notes(owner_id,title,body) VALUES({owner},'{marker}','{marker}');
      """)
    if not modern:
        return
    sql(database, f"""
      INSERT INTO financial_items(owner_id,module,currency,label,data) VALUES({owner},'BANK','INR','{marker}','{{"balance":2}}');
      INSERT INTO api_connections(owner_id,provider,label,secret_envelope) VALUES({owner},'ZERODHA','{marker}','{credential}');
      INSERT INTO planner_topics(owner_id,name) VALUES({owner},'{marker}');
      INSERT INTO planner_goals(owner_id,title) VALUES({owner},'{marker}');
      INSERT INTO planner_goal_milestones(owner_id,goal_id,title) SELECT {owner},id,'{marker}' FROM planner_goals WHERE owner_id={owner};
      INSERT INTO planner_tasks(owner_id,title) VALUES({owner},'{marker}');
      INSERT INTO planner_habits(owner_id,name) VALUES({owner},'{marker}');
      INSERT INTO planner_habit_logs(owner_id,habit_id,log_date) SELECT {owner},id,current_date FROM planner_habits WHERE owner_id={owner};
      INSERT INTO planner_sessions(owner_id,title,started_at,ended_at) VALUES({owner},'{marker}',now()-interval '1 hour',now());
      INSERT INTO planner_state(owner_id,data) VALUES({owner},'{{}}');
      """)

dc("createdb", "-U", "portfolio", current)
dc("createdb", "-U", "portfolio", legacy)
try:
    sql(current, (source / "backend/src/main/resources/schema.sql").read_text())
    members(current)
    check(current, dict.fromkeys(tables, 0), 0)
    print("PASS: empty admin and normal workspaces")
    personal(current, 2)
    check(current, dict.fromkeys(tables, 0), 0)
    print("PASS: normal-user data excluded across every table")
    personal(current, 1)
    personal(current, 3)
    check(current, dict.fromkeys(tables, 2), 1)
    print("PASS: all admin-owned rows counted across every table, including multiple admins")
    sql(current, """CREATE TABLE planner_future (owner_id bigint REFERENCES members(id));
                    INSERT INTO planner_future VALUES (1),(2);""")
    check(current, {**dict.fromkeys(tables, 2), "planner_future": 1}, 1)
    print("PASS: newly introduced planner table discovered")
    sql(legacy, (source / "test/fixtures/v0.2-schema.sql").read_text())
    members(legacy)
    personal(legacy, 2, modern=False)
    check(legacy, {"entries": 0, "personal_notes": 0}, 0)
    personal(legacy, 1, modern=False)
    check(legacy, {"entries": 1, "personal_notes": 1}, 1)
    print("PASS: genuine v0.2 schema with missing later tables, no migration")
    failed("portfolio_qa_admin_missing")
    # A configuration error can contain arbitrary details or secrets. The
    # wrapper must suppress raw diagnostics, even if they include this marker.
    failed(current, {"ENV_FILE": "/nonexistent/" + credential})
    failed("postgresql://user:" + credential + "@invalid/portfolio")
    sql(current, "CREATE TABLE planner_unhandled (unexpected integer);")
    before = snapshot(current)
    failed(current)
    assert snapshot(current) == before
    print("PASS: invalid database/config/schema fail closed, no partial counts or credentials")
    print("PASS: complete snapshots unchanged by every successful or warning check")
finally:
    dc("dropdb", "-U", "portfolio", current)
    dc("dropdb", "-U", "portfolio", legacy)
