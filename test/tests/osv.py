import re, json, os, urllib.request, pathlib, sys
out=pathlib.Path(os.environ['QA_OUTPUT'])
tree=(out/'maven-tree.log').read_text()
# Standard Maven dependency:tree text includes group:artifact:type[:classifier]:version:scope.
coords=set()
for line in tree.splitlines():
    m=re.search(r'\[INFO\]\s+(?:(?:[| ]{3})*[+\\]-\s+)([^\s]+)',line)
    if not m:continue
    x=m.group(1).split(':')
    if len(x) not in (5,6) or x[-1] not in ('compile','runtime','provided','system','test'):continue
    coords.add((x[0]+':'+x[1],x[-2],x[-1]))
if not coords:raise SystemExit('No resolved Maven dependencies parsed; scan blocked')
results=[]
lst=sorted(coords)
for i in range(0,len(lst),100):
    part=lst[i:i+100]
    query={'queries':[{'package':{'ecosystem':'Maven','name':name},'version':version} for name,version,_ in part]}
    req=urllib.request.Request('https://api.osv.dev/v1/querybatch',data=json.dumps(query).encode(),headers={'Content-Type':'application/json'})
    reply=json.load(urllib.request.urlopen(req,timeout=45))['results']
    assert len(part)==len(reply)
    for (name,version,scope),r in zip(part,reply):
        results.append({'name':name,'version':version,'scope':scope,'advisories':[v['id'] for v in r.get('vulns',[])]})
(out/'dependency-advisories.json').write_text(json.dumps(results,indent=2))
hits=[x for x in results if x['advisories']]
print('Scanned',len(results),'resolved Maven coordinates;',len(hits),'with published advisory matches.')
for x in hits:print(x['name'],x['version'],x['scope'],', '.join(x['advisories']))
print('Matches do not establish application exploitability; container and Flutter dependencies not included.')
if hits:sys.exit(1)
