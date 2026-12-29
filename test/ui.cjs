const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE);
const assert=require('node:assert/strict'), fs=require('node:fs/promises'), path=require('node:path'), {randomBytes}=require('node:crypto');
const base=process.env.PORTFOLIO_TEST_URL, output=process.env.QA_OUTPUT;
const engine=process.argv[2]||'chromium', impl={chromium,webkit}[engine];
const uid='qaui-'+engine+'-'+randomBytes(3).toString('hex');
const pw='dummy-ui-member-password-only', master='dummy vault QA master passphrase';
const results=[];let browser, context, admin, member, errors=[];
const text=(p,s)=>p.getByText(s,{exact:true});
const button=(p,s)=>p.getByRole('button',{name:s,exact:true});
const primary=(p,name)=>p.locator('#primaryNav').getByRole('button',{name,exact:true});
const secondary=(p,name)=>p.locator('#subNav').getByRole('button',{name,exact:true});
const dialog=(p)=>p.locator('#dialog[open]');
async function test(name,p,fn){
 try{await fn();results.push({status:'PASS',name});console.log('PASS:',name);return true}
 catch(e){results.push({status:'FAIL',name,error:String(e.message).slice(0,600)});console.log('FAIL:',name,String(e.message).slice(0,300));try{await p.screenshot({path:path.join(output,engine+'-failure-'+results.length+'.png'),fullPage:true})}catch{}return false}
}
async function api(p,url,method='GET',body){return p.evaluate(async ({url,method,body})=>{
 const h={Authorization:'Bearer '+sessionStorage.getItem('portfolio_token')};if(body!==undefined)h['Content-Type']='application/json';
 const r=await fetch('/api'+url,{method,headers:h,...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};
},{url,method,body})}
async function goto(p,group,tab){
 const pg=primary(p,group);
 if(await pg.count()===0)await p.locator('#primaryNav button').first().waitFor();
 if((await pg.getAttribute('aria-current'))!=='page')await pg.click();
 if(!tab){
  await p.waitForFunction(g=>document.querySelector('#primaryNav button[aria-current="page"]')?.textContent===g,group);
  return;
 }
 const sb=secondary(p,tab);await sb.waitFor();
 if((await sb.getAttribute('aria-current'))!=='page')await sb.click();
 await p.waitForFunction(({group,tab})=>{
  const a=document.querySelector('#primaryNav button[aria-current="page"]');
  const b=document.querySelector('#subNav button[aria-current="page"]');
  return a?.textContent===group&&b?.textContent===tab;
 },{group,tab});
}
async function dismissWelcome(p){
 const dlg=dialog(p);
 try{await dlg.waitFor({state:'visible',timeout:1500})}catch{return}
 const start=dlg.getByRole('button',{name:'Start my planner',exact:true});
 if(await start.count()){await start.click();await dlg.waitFor({state:'hidden'})}
}
async function login(p,u,pass){
 await p.goto(base);
 await p.locator('#loginForm [name=username]').fill(u);
 await p.locator('#loginForm [name=password]').fill(pass);
 await button(p,'Sign in').click();
 await p.locator('#primaryNav button').first().waitFor();
 await p.locator('#view h1').first().waitFor();
 await dismissWelcome(p);
}
async function closeVault(p){const d=p.locator('#vaultDialog');if(await d.evaluate(x=>x.open)){await d.locator('.close').click();await d.waitFor({state:'hidden'})}}
async function openModule(p,tab){await goto(p,'Money',tab);await p.locator('#view').getByRole('heading',{name:tab,exact:true}).waitFor()}
async function addBank(p,label,balance){
 await openModule(p,'Bank accounts');
 await button(p.locator('#view'),'Add bank account').click();
 const d=dialog(p);await d.locator('[name=label]').fill(label);await d.locator('[name=balance]').fill(String(balance));
 await button(d,'Calculate preview').click();await d.locator('.calcGrid').waitFor();await button(d,'Save').click();
 await d.waitFor({state:'hidden'});
 await text(p.locator('#view'),label).waitFor();
}
async function savePermissions(p,id,on){
 await goto(p,'Workspace','Family & admin');
 const row=p.locator('#members > .memberRow').filter({hasText:uid});
 await row.waitFor();
 const cb=row.getByLabel('Can view family finances');
 if((await cb.isChecked())!==on)await cb.setChecked(on);
 const wait=p.waitForResponse(r=>r.url().endsWith('/members/'+id+'/permissions')&&r.request().method()==='PUT');
 await button(row,'Save permissions').click();assert.equal((await wait).status(),200);
 await row.getByText('Permissions saved.').waitFor();
 const list=await api(p,'/members');assert.equal(list.data.find(x=>x.id===id).family_view,on);
}
async function unlockVault(v,pass){const m=v.locator('[name=master]');await m.waitFor();await m.fill(pass);await button(v,'Unlock').click()}
(async()=>{
try{
 browser=await impl.launch({executablePath:engine==='chromium'?process.env.QA_CHROMIUM_PATH:undefined,headless:process.env.QA_HEADLESS!=='0'});
 context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 admin=await context.newPage();admin.setDefaultTimeout(12000);admin.on('pageerror',e=>errors.push(e.message));
 const a=await test('Admin UI login and unified pill tabs',admin,async()=>{
  await login(admin,'admin',process.env.PORTFOLIO_TEST_ADMIN_PASSWORD);
  for(const g of ['Overview','Plan','Wellbeing','Money','Notebook','Workspace'])assert.equal(await primary(admin,g).count(),1);
  assert.equal(await admin.locator('#view h1').innerText(),'Portfolio overview');
  await primary(admin,'Plan').click();
  await admin.waitForFunction(()=>document.querySelector('#primaryNav button[aria-current="page"]')?.textContent==='Plan');
  assert.deepEqual((await admin.locator('#subNav button').allInnerTexts()).map(s=>s.trim()),['Today','Calendar','Work','Goals','Vision Board','Assistant']);
 });
 if(!a)throw Error('Cannot continue without admin login');
 const b=await test('Bank create and calculation through UI',admin,()=>addBank(admin,'QA admin '+uid,20000));
 await test('Bank edit and delete through UI',admin,async()=>{
  await addBank(admin,'QA edit '+uid,100);let c=admin.locator('.financeCard').filter({hasText:'QA edit '+uid});await button(c,'Edit').click();
  let d=dialog(admin);await d.locator('[name=balance]').fill('125');await button(d,'Save').click();await d.waitFor({state:'hidden'});await c.getByText(/Current balance: \D*125/).waitFor();
  await button(c,'Edit').click();admin.once('dialog',x=>x.accept());await button(d,'Delete').click();await c.waitFor({state:'detached'});
 });
 let userReady=await test('Create family member via UI',admin,async()=>{
  await goto(admin,'Workspace','Family & admin');const f=admin.locator('#memberForm');await f.locator('[name=name]').fill('QA '+uid);await f.locator('[name=username]').fill(uid);await f.locator('[name=password]').fill(pw);
  await button(f,'Create member').click();await admin.locator('#members > .memberRow').filter({hasText:uid}).waitFor();
 });
 if(!userReady)throw Error('Cannot continue without test family member');
 const members=await api(admin,'/members');const id=members.data.find(x=>x.username===uid).id;
 const granted=await test('Save family permissions: HTTP PUT and persisted setting',admin,()=>savePermissions(admin,id,true));
 await test('Save permissions: visible success feedback',admin,async()=>{
  const row=admin.locator('#members > .memberRow').filter({hasText:uid});
  await row.getByText(/permissions saved|saved successfully/i).first().waitFor({timeout:3000});
 });
 if(!granted){const r=await api(admin,'/members/'+id+'/permissions','PUT',{familyView:true,blocked:false});assert.equal(r.status,200)}
 // Separate browser context isolates session and foreground tabs.
 const ctx2=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 member=await ctx2.newPage();member.setDefaultTimeout(12000);member.on('pageerror',e=>errors.push(e.message));
 if(!await test('Normal-user UI login and onboarding start',member,()=>login(member,uid,pw)))throw Error('Cannot continue without member login');
 await test('Normal-user bank creation',member,()=>addBank(member,'QA own '+uid,10000));
 await test('Own scope, family scope and read-only other-member record',member,async()=>{
  await button(member,'My portfolio').click();
  await openModule(member,'Bank accounts');
  await text(member,'QA own '+uid).waitFor();assert.equal(await text(member,'QA admin '+uid).count(),0);
  await button(member,'Family portfolio').click();
  await member.locator('.scopeToggle button.on').filter({hasText:'Family portfolio'}).waitFor();
  if(!b)throw Error('Admin bank fixture had failed');
  await text(member,'QA admin '+uid).waitFor();
  assert.equal(await button(member.locator('.financeCard').filter({hasText:'QA admin '+uid}),'Edit').count(),0);
  assert.equal(await button(member.locator('.financeCard').filter({hasText:'QA own '+uid}),'Edit').count(),1);
 });
 await test('Admin revoke permission via UI, member loses family read',member,async()=>{
  await savePermissions(admin,id,false);
  await button(member,'My portfolio').click();
  await member.locator('.scopeToggle button.on').filter({hasText:'My portfolio'}).waitFor();
  await button(member,'Family portfolio').click();
  await member.locator('.scopeToggle button.on').filter({hasText:'Family portfolio'}).waitFor();
  const data=await api(member,'/finance/items?scope=family&module=BANK');assert.ok(!data.data.some(x=>x.label==='QA admin '+uid));
  await text(member,'QA admin '+uid).waitFor({state:'detached'});
 });
 await test('Merged Notebook UI auto-save, edit, search and delete',member,async()=>{
  await goto(member,'Notebook','Notebook');
  const created=member.waitForResponse(r=>new URL(r.url()).pathname==='/api/notes'&&r.request().method()==='POST'&&r.ok());
  await button(member,'New note').click();
  await member.locator('.notes .title').fill('Dummy QA note');
  await member.locator('.notes textarea').fill('Dummy only');
  await created;
  await member.locator('#noteState').filter({hasText:'Saved ✓'}).waitFor();
  const updated=member.waitForResponse(r=>/\/api\/notes\/\d+$/.test(new URL(r.url()).pathname)&&r.request().method()==='PUT'&&r.ok());
  await member.locator('.notes .title').fill('Updated QA note');
  await updated;
  await member.locator('#noteState').filter({hasText:'Saved ✓'}).waitFor();
  await member.locator('.notes input[type=search]').fill('Updated');
  const list=member.locator('.noteList');
  await button(list,'Updated QA note').click();
  member.once('dialog',x=>x.accept());
  await button(member.locator('.notes'),'Delete').click();
  await member.getByText('Create your first note.').waitFor();
  const notes=await api(member,'/notes');assert.ok(!notes.data.some(x=>x.title==='Updated QA note'));
 });
 const v=member.locator('#vaultDialog');const dummy='dummy-saved-secret-only-123';let leaks=[];
 member.on('request',r=>{const body=r.postData()||'';if(r.url().includes('/api/vault')&&(body.includes(master)||body.includes(dummy)))leaks.push(true)});
 const ready=await test('Vault UI create and encrypt dummy login; HTTP payload excludes plaintext',member,async()=>{
  await button(member.locator('.head'),'Password vault').click();
  await v.locator('[name=master]').fill(master);await v.locator('[name=confirm]').fill(master);await button(v,'Create vault').click();await button(v,'Add login').click();
  await v.locator('[name=name]').fill('Dummy QA site');await v.locator('[name=url]').fill('https://example.invalid');await v.locator('[name=username]').fill('dummy-user');await v.locator('[name=password]').fill(dummy);await button(v,'Encrypt & save').click();await text(v,'Dummy QA site').waitFor();
  const r=await api(member,'/vault');assert.equal(r.status,200);assert.ok(r.data.revision>0);assert.ok(!JSON.stringify(r.data).includes(dummy));assert.ok(!JSON.stringify(r.data).includes('Dummy QA site'));assert.equal(leaks.length,0);
 });
 if(ready){
  await test('Vault generated password and save edit',member,async()=>{await button(v,'Edit').click();await button(v,'Generate password').click();assert.equal((await v.locator('[name=password]').inputValue()).length,24);await button(v,'Encrypt & save').click();await text(v,'Dummy QA site').waitFor()});
  await test('Vault lock, wrong master rejected, correct master unlocks',member,async()=>{
   await button(v,'Lock').click();await text(v,'Vault locked.').waitFor();await button(v,'Unlock').click();await v.locator('[name=master]').waitFor();await v.locator('[name=master]').fill('wrong dummy master passphrase');await button(v,'Unlock').click();await v.getByText(/Unlock failed/).waitFor();
   await button(v,'Unlock').click();await unlockVault(v,master);await text(v,'Dummy QA site').waitFor();
  });
  await test('Vault CSV preview, duplicate skip and encrypted import',member,async()=>{
   const buf=Buffer.from('name,url,username,password,note\nNew QA site,https://example.org,dummy-new,dummy-csv-password,QA\nDummy QA site,https://example.invalid,dummy-user,dummy-duplicate,QA');
   await v.locator('input[type=file]').setInputFiles({name:'dummy.csv',mimeType:'text/csv',buffer:buf});await button(v,'Preview CSV').click();await text(v,'1 new logins; duplicates skipped.').waitFor();await button(v,'Confirm encrypted import').click();await text(v,'New QA site').waitFor();
  });
  await test('Vault encrypted export',member,async()=>{const d=member.waitForEvent('download');await button(v,'Encrypted export').click();const f=await d;const body=await fs.readFile(await f.path(),'utf8');assert.equal(JSON.parse(body).v,1);assert.ok(!body.includes('New QA site'));assert.ok(!body.includes('dummy-csv-password'))});
  await test('Vault hide/close clears key, re-unlock verifies persisted data',member,async()=>{await closeVault(member);await button(member.locator('.head'),'Password vault').click();await unlockVault(v,master);await text(v,'Dummy QA site').waitFor()});
  await test('Vault owner isolation',member,async()=>{let a=await api(member,'/vault'),b=await api(admin,'/vault');assert.notEqual(a.data.envelope,b.data.envelope)});
  await test('Vault auto lock after 3 minutes (simulated browser clock)',member,async()=>{await member.clock.install();await button(v,'Lock').click();await button(v,'Unlock').click();await unlockVault(v,master);await text(v,'Dummy QA site').waitFor();await member.clock.fastForward(181000);await text(v,'Vault locked.').waitFor();await member.clock.resume()});
  await test('Vault delete saved login',member,async()=>{await button(v,'Unlock').click();await unlockVault(v,master);await text(v,'New QA site').waitFor();await button(v.locator('.vaultRow').filter({hasText:'New QA site'}),'Edit').click();member.once('dialog',d=>d.accept());await button(v,'Delete').click();await text(v,'New QA site').waitFor({state:'detached'})});
 }
 await closeVault(member);
 await test('Excel template download, filled workbook preview and confirmed import through UI',member,async()=>{
  await goto(member,'Workspace','Import / export');
  const exportCard=member.locator('.card').filter({has:member.getByRole('button',{name:'Download XLSX',exact:true})});
  const checks=exportCard.locator('input[type=checkbox]');for(let i=0;i<await checks.count();i++)await checks.nth(i).uncheck();
  await exportCard.getByLabel('Bank accounts',{exact:true}).check();
  const download=member.waitForEvent('download');await button(exportCard,'Download XLSX').click();const f=await download;const file=path.join(process.env.QA_PRIVATE,engine+'-template.xlsx');await f.saveAs(file);const buf=await fs.readFile(file);assert.equal(buf.subarray(0,2).toString(),'PK');
  const filled=path.join(process.env.QA_PRIVATE,engine+'-filled.xlsx');require('node:child_process').execFileSync('python3',[path.join(__dirname,'fill-template.py'),file,filled]);
  const importCard=member.locator('.card').filter({has:member.getByRole('button',{name:'Preview file',exact:true})});
  await importCard.locator('input[type=file]').setInputFiles(filled);await button(importCard,'Preview file').click();await importCard.getByText(/1 valid rows/).waitFor();
  let rows=await api(member,'/finance/items?module=BANK');assert.ok(!rows.data.some(x=>x.label==='Imported QA UI bank'));
  member.once('dialog',d=>d.accept());await button(importCard,'Confirm import valid rows').click();await importCard.getByText(/Imported 1 rows/).waitFor();rows=await api(member,'/finance/items?module=BANK');assert.ok(rows.data.some(x=>x.label==='Imported QA UI bank'));
 });
 await test('API connection UI create, masked key, edit, delete',member,async()=>{
  await goto(member,'Workspace','API connections');await button(member.locator('#view'),'Add connection').click();const d=dialog(member);
  await d.locator('[name=provider]').selectOption('COINGECKO');await d.locator('[name=label]').fill('Dummy UI connection');await d.locator('[name=apiKey]').fill('dummy-provider-api-key-only');await button(d,'Save connection').click();await d.waitFor({state:'hidden'});
  await text(member.locator('#view'),'Dummy UI connection · COINGECKO').waitFor();assert.ok(!(await member.locator('body').innerText()).includes('dummy-provider-api-key-only'));
  const conns=await api(member,'/connections');assert.ok(!JSON.stringify(conns.data).includes('dummy-provider-api-key-only'));
  let card=member.locator('.financeCard').filter({hasText:'Dummy UI connection · COINGECKO'});await button(card,'Edit').click();
  await d.locator('[name=label]').fill('Updated dummy UI connection');await button(d,'Save connection').click();await d.waitFor({state:'hidden'});
  await text(member.locator('#view'),'Updated dummy UI connection · COINGECKO').waitFor();
  card=member.locator('.financeCard').filter({hasText:'Updated dummy UI connection · COINGECKO'});member.once('dialog',x=>x.accept());await button(card,'Delete').click();await text(member,'Updated dummy UI connection · COINGECKO').waitFor({state:'detached'});
 });
 await test('Financial module navigation, data entry forms and mandatory fields',member,async()=>{
  for(const name of ['Stocks','Crypto','Crypto staking','Mutual funds','Loans']){
   await openModule(member,name);
   await button(member.locator('#view'),/^Add /).click();const d=dialog(member);assert.ok(await d.locator('input[name=label]').evaluate(e=>e.required));assert.ok(await d.locator('.requiredStar').count()>0);await button(d,'Close').click();await d.waitFor({state:'hidden'});
  }
 });
 await test('Profile country and currency settings via UI',member,async()=>{
  await goto(member,'Workspace','Profile');const form=member.locator('#view form');
  await form.locator('[name=country]').fill('AE');await form.locator('[name=currency]').fill('AED');
  const saved=member.waitForResponse(r=>r.url().endsWith('/api/profile')&&r.request().method()==='PUT');
  await button(member.locator('#view'),'Save profile').click();assert.equal((await saved).status(),200);
  await member.locator('#view').getByText('Profile saved.').waitFor();
  const p=await api(member,'/profile');assert.equal(p.data.country,'AE');assert.equal(p.data.currency,'AED');
 });
 await test('Dashboard and navigation active highlight',member,async()=>{
  await openModule(member,'Bank accounts');
  const sb=button(member.locator('#subNav'),'Bank accounts');
  assert.ok(await sb.evaluate(e=>e.classList.contains('on')),'Bank accounts not highlighted');
  assert.equal(await sb.getAttribute('aria-current'),'page');
  await goto(member,'Overview');await text(member.locator('#view'),'Portfolio overview').waitFor();
  assert.equal(await button(member.locator('.scopeToggle'),'Family portfolio').count(),1);
  const overview=await member.locator('#view').innerText();
  for(const section of ['Plan','Wellbeing','Money','Budget','Accounts','Legacy records']){
   assert.ok(overview.includes(section),'Overview missing '+section+' details');
  }
  assert.ok(overview.includes('QA own '+uid),'Overview missing financial record details');
 });
 await test('Overview gauge, quick toggles, filters, search, collapse and quick jump links',member,async()=>{
  await goto(member,'Overview');await member.locator('#ov-wellbeing').waitFor();
  await member.locator('#settingsBtn').click();
  const settings=dialog(member);await settings.getByRole('button',{name:'Reset demo data',exact:true}).waitFor();
  const saved=member.waitForResponse(r=>new URL(r.url()).pathname==='/api/planner/state'&&r.request().method()==='PUT'&&r.ok());
  member.once('dialog',d=>d.accept());
  await settings.getByRole('button',{name:'Reset demo data',exact:true}).click();
  assert.equal((await saved).status(),200);await settings.waitFor({state:'hidden'});
  await member.locator('#saveState').filter({hasText:'Saved ✓'}).waitFor();
  const gauge=member.locator('#ov-wellbeing');await gauge.waitFor();
  assert.equal(await gauge.locator('h2').innerText(),'Wellbeing gauge');
  for(const label of ['Mood','Energy','Water','Routines'])assert.equal(await gauge.locator('.ovMetric').filter({hasText:label}).count(),1,label+' gauge metric missing');
  await member.waitForFunction(()=>document.querySelector('.ovGaugeCenter strong')?.textContent.trim()==='52%');
  assert.ok((await gauge.locator('.ovMetric').filter({hasText:'Mood'}).innerText()).includes('80%'));
  assert.ok((await gauge.locator('.ovMetric').filter({hasText:'Energy'}).innerText()).includes('60%'));
  assert.ok((await gauge.locator('.ovMetric').filter({hasText:'Water'}).innerText()).includes('67%'));
  assert.ok((await gauge.locator('.ovMetric').filter({hasText:'Routines'}).innerText()).includes('0%'));
  await gauge.locator('.ovMetric').filter({hasText:'Mood'}).click();
  await member.waitForFunction(()=>document.querySelector('.ovGaugeCenter strong')?.textContent.trim()==='80%'&&document.querySelector('.ovGaugeCenter small')?.textContent.trim()==='Mood');
  assert.equal(await gauge.locator('.ovMetric').filter({hasText:'Mood'}).getAttribute('aria-pressed'),'true');
  await gauge.locator('.ovMetric').filter({hasText:'Mood'}).click();
  await member.waitForFunction(()=>document.querySelector('.ovGaugeCenter strong')?.textContent.trim()==='52%'&&document.querySelector('.ovGaugeCenter small')?.textContent.includes('balance'));
  await member.getByRole('checkbox',{name:'Mark done: Drink a glass of water',exact:true}).click();
  await member.getByRole('checkbox',{name:'Mark not done: Drink a glass of water',exact:true}).waitFor();
  await member.waitForFunction(()=>document.querySelector('.ovGaugeCenter strong')?.textContent.trim()==='56%');
  assert.ok((await gauge.locator('.ovMetric').filter({hasText:'Routines'}).innerText()).includes('17%'));
  const filterBar=member.locator('#ov-plan .ovFilterBar');
  const allTasksFold=member.locator('#ov-plan .overviewFold').filter({has:member.locator('summary',{hasText:'All tasks'})});
  await filterBar.getByRole('button',{name:'Open',exact:true}).click();
  await member.waitForFunction(()=>document.querySelector('#ov-plan .ovFilterBar button.on')?.textContent==='Open');
  assert.equal(await allTasksFold.getByText('Reply to client feedback',{exact:true}).count(),0);
  assert.ok(await allTasksFold.getByText('Outline content plan',{exact:true}).count()>0);
  await filterBar.getByRole('button',{name:'Done',exact:true}).click();
  await member.waitForFunction(()=>document.querySelector('#ov-plan .ovFilterBar button.on')?.textContent==='Done');
  assert.ok(await allTasksFold.getByText('Reply to client feedback',{exact:true}).count()>0);
  assert.equal(await allTasksFold.getByText('Outline content plan',{exact:true}).count(),0);
  await filterBar.getByRole('button',{name:'All',exact:true}).click();
  await member.waitForFunction(()=>document.querySelector('#ov-plan .ovFilterBar button.on')?.textContent==='All');
  await member.getByRole('button',{name:'Collapse all',exact:true}).click();
  assert.equal(await member.locator('.overviewFold[open]').count(),0);
  await member.getByRole('button',{name:'Expand all',exact:true}).click();
  assert.ok(await member.locator('.overviewFold[open]').count()>0);
  const search=member.locator('#ovDetails input[type=search]');
  await search.fill('Vision board');
  assert.equal(await member.locator('#ov-budget').isVisible(),false);
  assert.ok(await member.locator('#ov-plan .overviewFold').filter({has:member.locator('summary',{hasText:'Vision board'})}).isVisible());
  assert.ok(await member.locator('#ov-plan .overviewFold').filter({has:member.locator('summary',{hasText:'Projects'})}).isVisible()===false);
  assert.ok((await member.locator('[data-ov-search-status]').innerText()).includes('1 matching section'));
  await search.fill('');
  assert.equal(await member.locator('[data-ov-search-status]').innerText(),'');
  assert.ok(await member.locator('#ov-budget').isVisible());
  assert.ok(await member.locator('#ov-plan .overviewFold').filter({has:member.locator('summary',{hasText:'Projects'})}).isVisible());
  assert.deepEqual((await member.locator('.ovQuickNav button').allInnerTexts()).map(s=>s.trim()),['Plan','Wellbeing','Money','Budget','Assistant']);
  await member.evaluate(()=>window.scrollTo(0,0));
  await member.locator('.ovQuickNav').getByRole('button',{name:'Budget',exact:true}).click();
  await member.waitForFunction(()=>{const r=document.getElementById('ov-budget').getBoundingClientRect();return r.top>=0&&r.top<innerHeight-100;});
 });
 await test('Overview budget month navigation and chart interaction',member,async()=>{
  await goto(member,'Overview');const widget=member.locator('.ovBudgetWidget');await widget.waitFor();
  const currentMonth=(await widget.locator('.ovMonthText').innerText()).trim();
  assert.ok((await widget.locator('.donutSegment').count())>0);
  await widget.getByRole('button',{name:'Previous month',exact:true}).click();
  await member.waitForFunction(prev=>{const el=document.querySelector('.ovBudgetWidget .ovMonthText');return !!el&&el.textContent.trim()!==prev;},currentMonth);
  await widget.getByRole('button',{name:'This month',exact:true}).waitFor();
  assert.ok((await widget.innerText()).includes('Set a budget or add an expense'));
  await widget.getByRole('button',{name:'This month',exact:true}).click();
  await member.waitForFunction(month=>document.querySelector('.ovBudgetWidget .ovMonthText')?.textContent.trim()===month,currentMonth);
  await member.waitForFunction(()=>document.querySelectorAll('.ovBudgetWidget .donutSegment').length>0);
  const food=widget.locator('.legendItem').filter({hasText:'Food'});
  await food.click();
  assert.equal((await widget.locator('.donutCenter small').innerText()).trim(),'Food');
  assert.ok((await widget.locator('.donutCenter strong').innerText()).includes('2,450'));
  assert.equal(await food.getAttribute('aria-pressed'),'true');
  await widget.locator('.donutSegment').first().dispatchEvent('click');
  await member.waitForFunction(()=>document.querySelector('.ovBudgetWidget .donutCenter small')?.textContent.trim()==='Bills');
  assert.equal(await food.getAttribute('aria-pressed'),'false');
 });
 await test('Overview assistant chat creates items and shares session with Assistant tab',member,async()=>{
  await goto(member,'Overview');const widget=member.locator('#ov-assistant');await widget.waitFor();
  const greeting='Hi! Tell me what to add, or ask me to plan your day.';
  assert.ok((await widget.locator('.ovChatLog').innerText()).includes(greeting));
  await widget.locator('input[name=message]').fill('Add QA milk to groceries');
  await widget.getByRole('button',{name:'Send',exact:true}).click();
  await widget.locator('.ovChatLog').getByText('Added QA milk to groceries.',{exact:true}).waitFor();
  assert.ok((await widget.locator('.ovChatLog').innerText()).includes('Add QA milk to groceries'));
  await member.locator('#ov-wellbeing-details').getByText('QA milk',{exact:true}).waitFor();
  await widget.getByRole('button',{name:'Open Assistant',exact:true}).click();
  await member.waitForFunction(()=>document.querySelector('#primaryNav button[aria-current="page"]')?.textContent==='Plan'&&document.querySelector('#subNav button[aria-current="page"]')?.textContent==='Assistant');
  await member.locator('#view').getByRole('heading',{name:'Assistant',exact:true}).waitFor();
  assert.ok((await member.locator('#view .chat').innerText()).includes('Added QA milk to groceries.'));
  await goto(member,'Overview');await member.locator('#ov-assistant').waitFor();
  assert.ok((await member.locator('#ov-assistant .ovChatLog').innerText()).includes('Added QA milk to groceries.'));
  await member.locator('#ov-assistant').getByRole('button',{name:'Clear',exact:true}).click();
  await member.waitForFunction(()=>!document.querySelector('#ov-assistant .ovChatLog')?.textContent.includes('QA milk'));
  assert.ok((await member.locator('#ov-assistant .ovChatLog').innerText()).includes(greeting));
  assert.equal(await member.locator('#ov-assistant').getByRole('button',{name:'Clear',exact:true}).count(),0);
 });
 await test('Study & reports tabs render',member,async()=>{
  await goto(member,'Workspace','Study & reports');
  for(const tab of ['Today','Calendar','Tasks','Topics','Goals','Habits','Learning','Reports']){
   await member.locator('.plannerTabs').getByRole('button',{name:tab,exact:true}).click();
   await member.waitForTimeout(300);
   const text=await member.locator('#view').innerText();
   assert.ok(!text.includes('Could not open this view'),tab+' failed to render');
   assert.ok(text.length>30,tab+' rendered empty');
  }
 });
 await test('All primary and secondary routes render without overflow',member,async()=>{
  const groups=['Overview','Plan','Wellbeing','Money','Notebook','Workspace'];
  for(const width of [1280,390]){
   await member.setViewportSize({width,height:900});
   for(const group of groups){
    await primary(member,group).click();
    await member.waitForFunction(g=>document.querySelector('#primaryNav button[aria-current="page"]')?.textContent===g,group);
    const tabs=(await member.locator('#subNav button').allInnerTexts()).map(s=>s.trim());
    const targets=tabs.length?tabs:[null];
    for(const tab of targets){
     if(tab){
      const pill=secondary(member,tab);
      if((await pill.getAttribute('aria-current'))!=='page')await pill.click();
      await member.waitForFunction(t=>document.querySelector('#subNav button[aria-current="page"]')?.textContent===t,tab);
     }
     await member.waitForTimeout(300);
     await member.locator('#view h1, #view .card').first().waitFor();
     const info=await member.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,text:document.getElementById('view').innerText}));
     assert.ok(!info.text.includes('Could not open this view'),group+' > '+(tab||group)+' failed to render');
     assert.ok(info.scroll<=info.width+2,group+' > '+(tab||group)+' overflows at '+width+'px');
    }
   }
  }
  await member.setViewportSize({width:1440,height:900});
 });
 await test('Responsive phone viewport and navigation',member,async()=>{
  await member.setViewportSize({width:390,height:844});await goto(member,'Overview');await text(member.locator('#view'),'Portfolio overview').waitFor();
  const dimensions=await member.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(dimensions.scroll<=dimensions.width+2,'horizontal overflow');
  await goto(member,'Notebook','Notebook');await member.locator('.notes').waitFor();const n=await member.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(n.scroll<=n.width+2,'notebook horizontal overflow');
  await member.screenshot({path:path.join(output,engine+'-mobile.png'),fullPage:true});
 });
 await test('No unhandled JS errors',member,async()=>assert.deepEqual(errors,[]));
 await test('Logout UI clears Overview and assistant session state',member,async()=>{
  await goto(member,'Overview');
  const gauge=member.locator('#ov-wellbeing');await gauge.waitFor();
  await gauge.locator('.ovMetric').filter({hasText:'Mood'}).click();
  await member.waitForFunction(()=>document.querySelector('.ovGaugeCenter small')?.textContent.trim()==='Mood');
  await member.locator('#ov-assistant .ovChatSuggestions').getByRole('button',{name:'Help',exact:true}).click();
  await member.waitForFunction(()=>document.querySelectorAll('#ov-assistant .ovChatLog .me').length===1);
  if(await member.locator('#menuBtn').isVisible())await member.locator('#menuBtn').click();
  await button(member,'Sign out').click();await button(member,'Sign in').waitFor();
  await login(member,uid,pw);
  await goto(member,'Overview');await member.locator('#ov-wellbeing').waitFor();
  await member.waitForFunction(()=>document.querySelector('.ovGaugeCenter small')?.textContent.includes('balance'));
  assert.equal(await member.locator('#ov-assistant .ovChatLog .me').count(),0);
  assert.ok((await member.locator('#ov-assistant .ovChatLog').innerText()).includes('Hi! Tell me what to add, or ask me to plan your day.'));
 });
} catch(e){results.push({status:'BLOCKED',name:'Browser suite could not continue',error:String(e.message).slice(0,600)});console.log('BLOCKED:',e.message)}
finally{if(browser)await browser.close().catch(()=>{});await fs.writeFile(path.join(output,engine+'-ui-results.json'),JSON.stringify(results,null,2));if(results.some(r=>r.status!=='PASS'))process.exitCode=1}
})()
