import os, urllib.request, urllib.error, json, pathlib
base=os.environ['PORTFOLIO_TEST_URL']
t=(pathlib.Path(os.environ['QA_PRIVATE'])/'restart-token').read_text()
try:
    urllib.request.urlopen(urllib.request.Request(base+'/api/me',headers={'Authorization':'Bearer '+t}),timeout=10)
except urllib.error.HTTPError as e:
    assert e.code==401,e.code
    print('PASS: restart invalidates previous session token')
else: raise AssertionError('Old token survived restart')
d=json.dumps({'username':'ownerqa','password':os.environ['PORTFOLIO_TEST_ADMIN_PASSWORD']}).encode()
t=json.load(urllib.request.urlopen(urllib.request.Request(base+'/api/login',data=d,headers={'Content-Type':'application/json'}),timeout=15))['token']
r=json.load(urllib.request.urlopen(urllib.request.Request(base+'/api/entries',headers={'Authorization':'Bearer '+t}),timeout=15))
assert any(x['title']=='Legacy asset test' for x in r)
print('PASS: data and original login remain after restart')
