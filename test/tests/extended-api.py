import os, urllib.request, urllib.error, json, uuid, base64, pathlib
base=os.environ['PORTFOLIO_TEST_URL'];pw=os.environ['PORTFOLIO_TEST_ADMIN_PASSWORD']
results=[]
def test(name,fn):
    try:fn(); print('PASS:',name,flush=True);results.append(['PASS',name])
    except Exception as e: print('FAIL:',name,str(e)[:350],flush=True);results.append(['FAIL',name])
def call(path,t=None,method='GET',data=None,expect=200):
    h={'Content-Type':'application/json'};h.update({'Authorization':'Bearer '+t} if t else {})
    try:
        with urllib.request.urlopen(urllib.request.Request(base+path,headers=h,data=json.dumps(data).encode() if data is not None else None,method=method),timeout=15) as r:
            assert r.status==expect,(path,r.status,expect)
            return json.loads(r.read()),dict(r.headers)
    except urllib.error.HTTPError as e:
        assert e.code==expect,(path,e.code,expect,e.read().decode()[:200])
        return json.loads(e.read() or b'{}') if False else {},dict(e.headers)
def login(u,p):return call('/api/login',method='POST',data={'username':u,'password':p})[0]['token']
a=login('admin',pw)
u='apiqa-'+uuid.uuid4().hex[:5];pww='qa dummy api test password'
call('/api/members',a,'POST',{'name':'API QA User','username':u,'password':pww})
b=login(u,pww)
uid=call('/api/me',b)[0]['id'];aid=call('/api/me',a)[0]['id']
item={'module':'BANK','label':'API admin QA bank','provider':'TEST','data':{'balance':'20000'}}
id_=call('/api/finance/items',a,'POST',item)[0]['id']
def unauthorized():
    for path in ['/api/finance/items','/api/connections','/api/notes','/api/vault','/api/members','/api/audit','/api/profile']:call(path,expect=401)
    call('/api/me','not-a-real-token',expect=401)
test('All private API routes reject missing/invalid token',unauthorized)
def role():
    call('/api/members/'+str(uid)+'/permissions',b,'PUT',{'familyView':True,'blocked':False},403)
    call('/api/audit',b,expect=403)
    call('/api/members',b,'POST',{'name':'X','username':'thirdqa','password':pww},403)
test('Non-admin cannot grant permission, create members or read audit',role)
def view():
    assert not any(x['id']==id_ for x in call('/api/finance/items?scope=family',b)[0])
    call('/api/members/'+str(uid)+'/permissions',a,'PUT',{'familyView':True,'blocked':False})
    assert any(x['id']==id_ for x in call('/api/finance/items?scope=family',b)[0])
    assert not any(x['id']==id_ for x in call('/api/finance/items?scope=mine',b)[0])
    call('/api/finance/items/'+str(id_),b,'PUT',item,404)
    call('/api/finance/items/'+str(id_),b,'DELETE',expect=404)
    call('/api/members/'+str(uid)+'/permissions',a,'PUT',{'familyView':False,'blocked':False})
    assert not any(x['id']==id_ for x in call('/api/finance/items?scope=family',b)[0])
test('Family permission grant/revoke, own scope, cross-owner update/delete refused',view)
def notes():
    n=call('/api/notes',b,'POST',{'title':'Dummy note','body':'Dummy only','pinned':False},201)[0]['id']
    call('/api/notes/'+str(n),b,'PUT',{'title':'Updated dummy','body':'Dummy only','pinned':True})
    assert any(x['id']==n and x['title']=='Updated dummy' for x in call('/api/notes',b)[0])
    assert not any(x['id']==n for x in call('/api/notes',a)[0])
    call('/api/notes/'+str(n),a,'PUT',{'title':'Wrong','body':'Bad','pinned':False},404)
    call('/api/notes/'+str(n),a,'DELETE',expect=404)
    call('/api/notes/'+str(n),b,'DELETE')
    assert not any(x['id']==n for x in call('/api/notes',b)[0])
test('Notes own create/update/delete and admin cross-user privacy',notes)
def conn():
    c={'provider':'ZERODHA','label':'TEST encrypted connection','apiKey':'dummy-qa-key-only','apiSecret':'dummy-qa-secret-only','enabled':True}
    i=call('/api/connections',b,'POST',c)[0]['id']
    rows=call('/api/connections',b)[0];s=json.dumps(rows)
    assert 'dummy-qa-key-only' not in s and 'dummy-qa-secret-only' not in s
    assert not any(x['id']==i for x in call('/api/connections',a)[0])
    call('/api/connections/'+str(i),a,'DELETE',expect=404)
    call('/api/connections/'+str(i),a,'PUT',c,404)
    call('/api/connections/'+str(i)+'/login-url',a,expect=404)
    call('/api/connections/'+str(i),b,'PUT',dict(c,enabled=False,apiKey='',apiSecret=''))
    call('/api/connections/'+str(i)+'/login-url',b,expect=409)
    call('/api/connections/'+str(i),b,'PUT',dict(c,enabled=True,apiKey='',apiSecret=''))
    url=call('/api/connections/'+str(i)+'/login-url',b)[0]['url']
    assert 'dummy-qa-key-only' in url and 'dummy-qa-secret-only' not in url
    # leave one synthetic row for database verification, create/delete a second connection
    j=call('/api/connections',b,'POST',dict(c,label='Delete dummy'))[0]['id']
    call('/api/connections/'+str(j),b,'DELETE');assert not any(x['id']==j for x in call('/api/connections',b)[0])
test('Connection create/edit/disable/re-enable/delete; owner isolation and masked credentials',conn)
def vault():
    env=json.dumps({'v':1,'salt':base64.b64encode(b'0'*16).decode(),'iv':base64.b64encode(b'1'*12).decode(),'ciphertext':base64.b64encode(b'2'*32).decode()})
    call('/api/vault',b,'PUT',{'revision':0,'envelope':'plaintext'},400)
    assert call('/api/vault',b)[0]['revision']==0
    assert call('/api/vault',b,'PUT',{'revision':0,'envelope':env})[0]['revision']==1
    call('/api/vault',b,'PUT',{'revision':0,'envelope':env},409)
    assert call('/api/vault',a)[0]['envelope']!=env
test('Vault API rejects plaintext, guards revisions, isolates each owner',vault)
def headers():
    _,h=call('/api/finance/items',expect=401);h={k.lower():v for k,v in h.items()}
    assert h.get('cache-control')=='no-store' and h.get('x-content-type-options')=='nosniff' and h.get('x-frame-options')=='DENY' and h.get('referrer-policy')=='no-referrer' and "frame-ancestors 'none'" in h.get('content-security-policy','')
test('Security headers on protected API and no-store',headers)
def block():
    second=login(u,pww)
    call('/api/members/'+str(uid)+'/permissions',a,'PUT',{'familyView':False,'blocked':True})
    call('/api/me',b,expect=401)
    call('/api/login',method='POST',data={'username':u,'password':pww},expect=401)
    call('/api/members/'+str(uid)+'/permissions',a,'PUT',{'familyView':False,'blocked':False})
    call("/api/me",second,expect=401)
    new=login(u,pww);call('/api/me',new)
    try:call('/api/me',b,expect=401);print('PASS: blocked session permanently revoked',flush=True);results.append(['PASS','Blocked session permanently revoked'])
    except AssertionError: print('FAIL: old blocked token becomes valid after unblocking',flush=True);results.append(['FAIL','Blocked session becomes valid again after unblocking'])
    call('/api/logout',new,'POST');call('/api/me',new,expect=401)
test('Block denies active session and login; unblock permits new login; logout revokes new token',block)
# preserve a synthetic token for a restart test; it should fail afterward.
path=pathlib.Path(os.environ['QA_PRIVATE'])/'restart-token';path.write_text(a);path.chmod(0o600)
def rate():
    got429=False
    for _ in range(12):
        req=urllib.request.Request(base+'/api/login',data=json.dumps({'username':'dummy-invalid','password':'invalid-dummy-do-not-use'}).encode(),headers={'Content-Type':'application/json'},method='POST')
        try:urllib.request.urlopen(req,timeout=10)
        except urllib.error.HTTPError as e:
            if e.code==429:got429=True;break
            assert e.code==401,e.code
        else:raise AssertionError('invalid login accepted')
    assert got429
test('Login rate limiter returns HTTP 429 after repeated attempts',rate)
(pathlib.Path(os.environ['QA_OUTPUT'])/'api-results.json').write_text(json.dumps(results,indent=2))

if any(status=='FAIL' for status,_ in results): raise SystemExit(1)
