"""Persistent session regression against the isolated QA Compose project only."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import urllib.error
import urllib.request

base = os.environ['PORTFOLIO_TEST_URL']
project = os.environ['QA_PROJECT']
assert project.startswith('portfolio-qa-') and base.startswith('http://127.0.0.1:') and not base.endswith(':8080')
here = pathlib.Path(__file__).resolve().parent
compose = ['docker', 'compose', '--env-file', '/dev/null', '--project-name', project,
           '--project-directory', str(here), '-f', str(here / 'compose.qa.yaml')]
pw = os.environ['PORTFOLIO_TEST_ADMIN_PASSWORD']

def sql(query):
    return subprocess.run(compose + ['exec', '-T', 'db', 'psql', '-X', '-qAt',
                          '-v', 'ON_ERROR_STOP=1', '-U', 'portfolio', '-d', 'portfolio'],
                          input=query, text=True, check=True, capture_output=True).stdout.strip()

def api(path, token=None, method='GET', data=None, expected=200):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    try:
        with urllib.request.urlopen(urllib.request.Request(base + '/api/' + path,
                headers=headers, method=method, data=json.dumps(data).encode() if data is not None else None),
                timeout=15) as response:
            assert response.status == expected, (path, response.status, expected)
            return json.load(response)
    except urllib.error.HTTPError as exc:
        assert exc.code == expected, (path, exc.code, expected)

def login(user):
    return api('login', method='POST', data={'username': user, 'password': pw})['token']

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def count(token):
    return sql(f"SELECT count(*) FROM auth_sessions WHERE token_hash='{digest(token)}'")

private = pathlib.Path(os.environ['QA_PRIVATE'])
t = (private / 'restart-token').read_text()
owner = api('me', t)
assert owner['username'] == 'ownerqa'
assert any(x['title'] == 'Legacy asset test' for x in api('entries', t))
assert re.fullmatch(r'[A-Za-z0-9_-]{43}', t)
assert sql(f"""SELECT count(*) FROM auth_sessions WHERE token_hash='{digest(t)}'
 AND member_id={int(owner['id'])} AND expires_at=created_at+interval '8 hours'
 AND last_used_at>=created_at AND last_used_at<expires_at""") == '1'
assert sql("SELECT count(*) FROM auth_sessions WHERE token_hash !~ '^[0-9a-f]{64}$'") == '0'
print('PASS: original session and records survive restart; only SHA-256 hashes stored; eight-hour absolute expiry')

# Exercise actual expiry at a deterministic database deadline without waiting eight hours.
expired = login('ownerqa')
sql(f"""UPDATE auth_sessions SET created_at=now()-interval '9 hours',
 last_used_at=now()-interval '9 hours', expires_at=now()-interval '1 hour'
 WHERE token_hash='{digest(expired)}'""")
api('me', expired, expected=401)
api('me', t)
print('PASS: expired token rejected; separate valid token unaffected')

logged_out = login('ownerqa')
api('logout', logged_out, 'POST')
api('me', logged_out, expected=401)
assert count(logged_out) == '0'
api('me', t)
print('PASS: logout removes only its session')

# No public block/unblock endpoint exists. Exercise the operator's existing
# members.blocked column using real PostgreSQL and verify both tokens disappear.
blocked1, blocked2 = login('apiqa'), login('apiqa')
member_id = int(api('me', blocked1)['id'])
sql(f'UPDATE members SET blocked=true WHERE id={member_id}')
for token in (blocked1, blocked2):
    api('me', token, expected=401)
    assert count(token) == '0'
sql(f'UPDATE members SET blocked=false WHERE id={member_id}')
for token in (blocked1, blocked2):
    api('me', token, expected=401)
api('me', t)
print('PASS: blocking removes all that member’s sessions; unblocking cannot resurrect them')

# The password-reset API is tested with synthetic email in JUnit. Exercise
# its exact epoch-change mechanism against the real database here, including
# two pre-reset sessions and a new post-reset login.
reset1, reset2 = login('apiqa'), login('apiqa')
sql(f'UPDATE members SET session_epoch=session_epoch+1 WHERE id={member_id}')
for token in (reset1, reset2):
    api('me', token, expected=401)
    assert count(token) == '0'
new = login('apiqa')
api('me', new)
api('me', t)
print('PASS: password-reset epoch update revokes all old sessions without affecting other members or new sign-in')
