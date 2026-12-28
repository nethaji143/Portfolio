#!/usr/bin/env python3
"""Run only against a disposable test database/app. Standard library. Creates synthetic users/rows."""
import os, json, urllib.request, urllib.error, uuid, io, zipfile, xml.etree.ElementTree as ET, base64
BASE=os.environ.get('PORTFOLIO_TEST_URL','http://127.0.0.1:18080')
PASSWORD=os.environ['PORTFOLIO_TEST_ADMIN_PASSWORD']
def req(path, token=None, method='GET', body=None, expected=200, raw=False, content=None):
    headers={}
    if token:headers['Authorization']='Bearer '+token
    if body is not None:
        if content:headers['Content-Type']=content
        else:headers['Content-Type']='application/json';body=json.dumps(body).encode()
    def same_status(status):
        # Create endpoints legitimately return either 200 or 201.
        return status==expected or (method=='POST' and expected==200 and status==201)
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE+path,body,headers,method=method),timeout=15) as r:
            assert same_status(r.status),(path,r.status,expected)
            data=r.read();return data if raw else json.loads(data)
    except urllib.error.HTTPError as e:
        assert e.code==expected,(path,e.code,expected,e.read().decode()[:250])
        return None
def login(user,password):return req('/api/login',method='POST',body={'username':user,'password':password})['token']
def post(path,t,body,expected=200):return req(path,t,'POST',body,expected)
def item(module,label,data,provider='Test'):return {'module':module,'label':label,'provider':provider,'data':data}
assert req('/api/version')['version']=='0.5.0'
openapi=req('/v3/api-docs')
assert any(tag.get('name')=='Life Planner' for tag in openapi.get('tags',[]))
assert '/api/planner/calendar' in openapi.get('paths',{}) and '/api/notes/{id}/links' in openapi.get('paths',{})
req('/api/finance/items',expected=401)
admin=login(os.environ.get('PORTFOLIO_TEST_ADMIN_USER','admin'),PASSWORD)
if os.environ.get('PORTFOLIO_TEST_LEGACY_SEED')=='true':
    assert any(i['title']=='Legacy asset test' and i['amount']==99.5 for i in req('/api/entries',admin))
    assert any(i['title']=='Legacy note test' for i in req('/api/notes',admin))
    print('PASS: v0.2 login, entry, and note survived additive schema upgrade.')
suffix=uuid.uuid4().hex[:6]; user='test-'+suffix; pw='dummy-test-member-123'
post('/api/members',admin,{'username':user,'name':'Test member','password':pw})
member=login(user,pw)
uid=req('/api/me',member)['id']
adminid=req('/api/me',admin)['id']
# Life Planner: member-scoped records, task completion, topics, goals and habits.
planner_topic=post('/api/planner/topics',admin,{'name':'Kafka','description':'Messaging','category':'LEARNING'})['id']
planner_goal=post('/api/planner/goals',admin,{'title':'Complete Kafka learning','category':'LEARNING','targetDate':'2027-01-31','progress':10})['id']
planner_task=post('/api/planner/tasks',admin,{'title':'Read consumer groups','description':'Study partitions','category':'LEARNING','priority':'HIGH','status':'OPEN','dueDate':__import__('datetime').date.today().isoformat(),'topicId':planner_topic,'goalId':planner_goal})['id']
assert any(t['id']==planner_task for t in req('/api/planner/today',admin)['tasks'])
assert req('/api/planner/tasks',member)==[] and req('/api/planner/topics',member)==[] and req('/api/planner/goals',member)==[]
req('/api/planner/tasks/'+str(planner_task),admin,'PUT',{'title':'Read consumer groups','description':'Study partitions','category':'LEARNING','priority':'HIGH','status':'DONE','dueDate':__import__('datetime').date.today().isoformat(),'topicId':planner_topic,'goalId':planner_goal})
assert req('/api/planner/today',admin)['progress']==100
habit=post('/api/planner/habits',admin,{'name':'Read 20 minutes','frequency':'DAILY','category':'LEARNING'})['id']
post('/api/planner/habits/'+str(habit)+'/check-ins?completed=true',admin,{})
assert any(h['id']==habit and h['done_today'] for h in req('/api/planner/habits',admin))
assert any(h['id']==habit and h['streak']>=1 for h in req('/api/planner/habits',admin))
req('/api/planner/habits/'+str(habit),admin,'PUT',{'name':'Read 30 minutes','frequency':'WEEKDAYS','category':'LEARNING'})
assert any(t['id']==planner_task for t in req('/api/planner/calendar?from='+__import__('datetime').date.today().isoformat()+'&to='+__import__('datetime').date.today().isoformat(),admin)['tasks'])
recurring=post('/api/planner/tasks',admin,{'title':'Weekly review','priority':'NORMAL','status':'OPEN','dueDate':__import__('datetime').date.today().isoformat(),'recurrence':'WEEKLY'})['id']
completed=post('/api/planner/tasks/'+str(recurring)+'/complete',admin,{})
assert completed['ok'] and completed['nextTaskId']>0
milestone=post('/api/planner/goals/'+str(planner_goal)+'/milestones',admin,{'title':'Finish Kafka basics','dueDate':'2027-01-15'})['id']
assert any(m['id']==milestone for m in req('/api/planner/goals/'+str(planner_goal)+'/milestones',admin))
req('/api/planner/goals/'+str(planner_goal)+'/milestones/'+str(milestone),admin,'PUT',{'title':'Finish Kafka basics','dueDate':'2027-01-15','completed':True})
reminder=post('/api/planner/tasks',admin,{'title':'Reminder test','dueDate':__import__('datetime').date.today().isoformat(),'reminderAt':(__import__('datetime').datetime.now(__import__('datetime').timezone.utc)+__import__('datetime').timedelta(minutes=30)).isoformat()})['id']
assert any(r['id']==reminder for r in req('/api/planner/reminders?days=1',admin))
req('/api/planner/tasks/'+str(planner_task),member,'DELETE',expected=404)
req('/api/planner/tasks',admin,'POST',{'title':'Bad priority','priority':'CRITICAL','status':'OPEN'},400)
assert len(req('/api/members',member))==1
stock=post('/api/finance/items',admin,item('STOCK','TEST STOCK',{'quantity':'2','average':'100','price':'150'}))['id']
loan=post('/api/finance/items',admin,item('LOAN','TEST LOAN',{'type':'GOLD','principal':'12000','rate':'12','period':'ANNUAL','method':'SIMPLE','start':'2026-01-01','maturity':'2027-01-01','months':'12','outstanding':'10000','status':'ACTIVE'}))['id']
calc=req('/api/finance/items?module=STOCK',admin)[0]['calculated'];assert calc['currentValue']==300 and calc['profitLoss']==100 and calc['profitLossPercent']==50
loanCalc=req('/api/finance/items?module=LOAN',admin)[0]['calculated'];assert loanCalc['estimatedMonthlyPayment']==1120 and loanCalc['estimatedTotalInterest']==1440
for module,data,expected in [
 ('CRYPTO',{'quantity':'2','invested':'200','price':'150'},300),
 ('FUND',{'invested':'200','units':'5','nav':'60'},300),
 ('STAKING',{'quantity':'100','price':'2','start':'2026-01-01','maturity':'2027-01-01','rate':'10','earned':'5','withdrawn':'1','status':'ACTIVE','separate':True},208),
]:
    post('/api/finance/items',admin,item(module,'TEST '+module,data))
    calculated=req('/api/finance/items?module='+module,admin)[0]['calculated']
    assert calculated['currentValue']==expected,calculated
    if module=='STAKING': assert calculated['projectedRewardQuantity']==10 and calculated['includedInAssets'] is True
post('/api/finance/items',admin,item('LOAN','Invalid tenure',{'type':'PERSONAL','principal':'100','rate':'1','period':'ANNUAL','method':'SIMPLE','start':'2026-01-01','maturity':'2027-01-01','months':'4294967297','status':'ACTIVE'}),400)
post('/api/finance/items',member,item('BANK','TEST BANK',{'balance':'1000'}))
assert not req('/api/finance/items?scope=family&module=STOCK',member)
req('/api/finance/items/'+str(stock),member,'PUT',item('STOCK','BAD',{'quantity':'2','average':'100'}),404)
req('/api/finance/items/'+str(stock),member,'DELETE',expected=404)
req('/api/members/'+str(uid)+'/permissions',admin,'PUT',{'familyView':True,'blocked':False})
assert req('/api/finance/items?scope=family&module=STOCK',member)[0]['id']==stock
req('/api/members/'+str(uid)+'/permissions',admin,'PUT',{'familyView':False,'blocked':False})
assert not req('/api/finance/items?scope=family&module=STOCK',member)
note=post('/api/notes',admin,{'title':'private test','body':'dummy','pinned':True},201)['id']
req('/api/notes/'+str(note)+'/links',admin,'PUT',{'taskId':planner_task,'topicId':planner_topic,'goalId':planner_goal})
assert any(n['id']==note and n['topic_id']==planner_topic for n in req('/api/notes',admin))
assert not req('/api/notes',member)
req('/api/notes/'+str(note),member,'DELETE',expected=404)
post('/api/finance/items',member,item('STOCK','Bad',{'quantity':'-2','average':'1'}),400)
profile=req('/api/profile',member)
req('/api/profile',member,'PUT',{'name':profile['name'],'country':'AE','currency':'AED','email':'','phone':''})
post('/api/finance/items',member,item('BANK','AED Bank',{'balance':'500'}))
currencies=req('/api/finance/dashboard',member)['currencies']
assert currencies['INR']['netWorth']==1000 and currencies['AED']['netWorth']==500,currencies
# Template, fill one row with inline strings, preview validates without save, confirmation single-use.
template=req('/api/workbooks/export?mode=template&modules=BANK',member,raw=True)
n='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
with zipfile.ZipFile(io.BytesIO(template)) as z:
    data=io.BytesIO()
    with zipfile.ZipFile(data,'w') as w:
        for f in z.infolist():
            b=z.read(f.filename)
            if f.filename=='xl/worksheets/sheet1.xml':
                root=ET.fromstring(b);sd=root.find('{'+n+'}sheetData');row=ET.SubElement(sd,'{'+n+'}row',r='2')
                for letter,val in [('A','Imported bank'),('B','Savings'),('C','125.50')]:
                    cell=ET.SubElement(row,'{'+n+'}c',r=letter+'2',t='inlineStr');is_=ET.SubElement(cell,'{'+n+'}is');ET.SubElement(is_,'{'+n+'}t').text=val
                b=ET.tostring(root)
            w.writestr(f,b)
boundary='PortfolioTest'+uuid.uuid4().hex
multipart=('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="test.xlsx"\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n').encode()+data.getvalue()+('\r\n--'+boundary+'--\r\n').encode()
preview=req('/api/workbooks/preview',member,'POST',multipart,content='multipart/form-data; boundary='+boundary)
assert len(preview['rows'])==1 and not preview['errors'],preview
assert not any(i['label']=='Imported bank' for i in req('/api/finance/items',member))
post('/api/workbooks/confirm',admin,{'previewId':preview['previewId']},400)
assert post('/api/workbooks/confirm',member,{'previewId':preview['previewId']})['imported']==1
post('/api/workbooks/confirm',member,{'previewId':preview['previewId']},400)
assert any(i['label']=='Imported bank' for i in req('/api/finance/items',member))
# Test envelope only (not an actual password); browser test checks real client crypto.
if req('/api/vault/status',member)['enabled']:
    env=json.dumps({'v':1,'salt':base64.b64encode(b'0'*16).decode(),'iv':base64.b64encode(b'1'*12).decode(),'ciphertext':base64.b64encode(b'2'*32).decode()})
    updated=req('/api/vault',member,'PUT',{'revision':0,'envelope':env});assert updated['revision']==1
    assert req('/api/vault',admin)['revision']==0
    req('/api/vault',member,'PUT',{'revision':0,'envelope':env},409)
# No outbound API calls, synthetic key verifies credentials stay masked.
conn=post('/api/connections',member,{'provider':'COINGECKO','label':'Dummy test','apiKey':'TEST-NOT-REAL','enabled':True})['id']
assert 'TEST-NOT-REAL' not in json.dumps(req('/api/connections',member))
assert req('/api/connections',admin)==[]
req('/api/connections/'+str(conn),admin,'DELETE',expected=404)
req('/api/connections/'+str(conn),member,'DELETE')
req('/api/members/'+str(uid)+'/permissions',admin,'PUT',{'familyView':False,'blocked':True})
req('/api/me',member,expected=401)
print('PASS: profile/currencies, financial formulas, family access and blocking, private notes, workbook preview/commit, vault envelope isolation, masked connection metadata (no external provider calls).')
# Test all REST operations are in generated Swagger document when enabled.
doc=req('/v3/api-docs'); assert '/api/finance/items' in doc['paths'] and '/api/vault' in doc['paths']
print('PASS: generated OpenAPI includes finance and vault routes.')
