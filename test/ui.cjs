const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE);
const assert=require('node:assert/strict'), fs=require('node:fs/promises'), path=require('node:path'), {randomBytes}=require('node:crypto');
const base=process.env.PORTFOLIO_TEST_URL, output=process.env.QA_OUTPUT;
const engine=process.argv[2]||'chromium', impl={chromium,webkit}[engine];
const uid='qaui-'+engine;
const pw=process.env.PORTFOLIO_TEST_ADMIN_PASSWORD, master='dummy vault QA master passphrase';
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
async function unlockVault(v,pass){const m=v.locator('[name=master]');await m.waitFor();await m.fill(pass);await button(v,'Unlock').click()}
(async()=>{
try{
 browser=await impl.launch({executablePath:engine==='chromium'?process.env.QA_CHROMIUM_PATH:undefined,headless:process.env.QA_HEADLESS!=='0'});
 context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 admin=await context.newPage();admin.setDefaultTimeout(12000);admin.on('pageerror',e=>errors.push(e.message));
 await test('Password recovery form on 320px: generic response and server-confirmed reset',admin,async()=>{
  const recovery=await context.newPage();recovery.setDefaultTimeout(12000);
  try{
   await recovery.setViewportSize({width:320,height:780});
   await recovery.route('**/api/signup',route=>route.fulfill({json:{email:true,client:'',redirect:''}}));
   await recovery.route('**/api/password-reset/send',async route=>{
    assert.equal(route.request().postDataJSON().email,'dummy@example.test');
    await route.fulfill({json:{ok:true}});
   });
   let confirms=0;
   await recovery.route('**/api/password-reset/confirm',async route=>{
    confirms++;
    const body=route.request().postDataJSON();assert.equal(body.code,'12345678');
    await route.fulfill({status:confirms===1?400:200,json:confirms===1?{error:'Invalid reset code'}:{ok:true}});
   });
   await recovery.goto(base);
   await button(recovery,'Forgot password?').click();
   const form=recovery.locator('#passwordReset');
   await form.locator('[name=email]').fill('dummy@example.test');await button(form,'Send reset code').click();
   await text(form,'If this account can be reset, check your email for a code.').waitFor();
   await form.locator('[name=code]').fill('12345678');await form.locator('[name=password]').fill('dummy new password');
   await button(form,'Reset password').click();
   await text(form,'Invalid or expired reset code. Request a new code.').waitFor();
   await button(form,'Reset password').click();
   await text(recovery,'Password reset. Sign in with your new password.').waitFor();
   assert.equal(confirms,2);
   assert.equal(await recovery.evaluate(()=>sessionStorage.getItem('portfolio_token')),null);
  }finally{await recovery.close();}
 });

 const a=await test('Owner UI login and unified pill tabs',admin,async()=>{
  await login(admin,'ownerqa',process.env.PORTFOLIO_TEST_ADMIN_PASSWORD);
  assert.deepEqual(await admin.locator('#primaryNav button').allInnerTexts(),['Overview','Plan','Wellbeing','Money','Notebook','Workspace','Assistant']);
  assert.equal(await admin.locator('#view h1').innerText(),'Portfolio overview');
  await primary(admin,'Plan').click();
  await admin.waitForFunction(()=>document.querySelector('#primaryNav button[aria-current="page"]')?.textContent==='Plan');
  assert.deepEqual((await admin.locator('#subNav button').allInnerTexts()).map(s=>s.trim()),['Today','Calendar','Work','Goals','Vision Board']);
 });
 if(!a)throw Error('Cannot continue without admin login');
 const b=await test('Bank create and calculation through UI',admin,()=>addBank(admin,'QA admin '+uid,20000));
 await test('Bank edit and delete through UI',admin,async()=>{
  await addBank(admin,'QA edit '+uid,100);let c=admin.locator('.financeCard').filter({hasText:'QA edit '+uid});await button(c,'Edit').click();
  let d=dialog(admin);await d.locator('[name=balance]').fill('125');await button(d,'Save').click();await d.waitFor({state:'hidden'});await c.getByText(/Current balance: \D*125/).waitFor();
  await button(c,'Edit').click();admin.once('dialog',x=>x.accept());await button(d,'Delete').click();await c.waitFor({state:'detached'});
 });
 // Separate browser context isolates session and foreground tabs.
 const ctx2=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 member=await ctx2.newPage();member.setDefaultTimeout(12000);member.on('pageerror',e=>errors.push(e.message));
 if(!await test('Normal-user UI login and onboarding start',member,()=>login(member,uid,pw)))throw Error('Cannot continue without member login');
 await test('Normal-user bank creation',member,()=>addBank(member,'QA own '+uid,10000));
 await test('Owner can share and revoke a read-only section',member,async()=>{
  await goto(admin,'Workspace','Family sharing');
  await admin.getByLabel('Recipient username').fill(uid);
  await admin.getByLabel('Portfolio',{exact:true}).check();
  await button(admin,'Generate code').click();
  const code=await admin.locator('.metric').innerText();
  await goto(member,'Workspace','Family sharing');
  await member.getByLabel('Invitation code').fill(code);
  await button(member,'Add to my workspace').click();
  await member.getByRole('button',{name:'Portfolio',exact:true}).click();
  await member.locator('.shareBody').getByText('QA admin '+uid,{exact:true}).waitFor();
  await button(admin,'Refresh access').click();
  admin.once('dialog',d=>d.dismiss());
  await button(admin,'Revoke access').click();
  assert.equal(await button(admin,'Revoke access').count(),1);
  admin.once('dialog',d=>d.accept());
  await button(admin,'Revoke access').click();
  await admin.getByText('Only you have access.',{exact:true}).waitFor();
  await button(member,'Refresh access').click();
  await member.getByText('No one has shared with you yet.',{exact:true}).waitFor();
 });
 await test('Merged Notebook UI auto-save, edit, search and delete',member,async()=>{
  await goto(member,'Notebook');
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
  await d.locator('[name=provider]').selectOption('COINGECKO');await d.locator('[name=label]').fill('Dummy UI connection');await d.locator('[name=apiKey]').fill('dummy-provider-api-key-only');await button(d,'Save').click();await d.waitFor({state:'hidden'});
  await text(member.locator('#view'),'Dummy UI connection · COINGECKO').waitFor();assert.ok(!(await member.locator('body').innerText()).includes('dummy-provider-api-key-only'));
  const conns=await api(member,'/connections');assert.ok(!JSON.stringify(conns.data).includes('dummy-provider-api-key-only'));
  let card=member.locator('.financeCard').filter({hasText:'Dummy UI connection · COINGECKO'});await button(card,'Edit').click();
  await d.locator('[name=label]').fill('Updated dummy UI connection');await button(d,'Save').click();await d.waitFor({state:'hidden'});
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
  await button(member.locator('#view'),'Save').click();assert.equal((await saved).status(),200);
  await member.locator('#view').getByText('Profile saved.').waitFor();
  const p=await api(member,'/profile');assert.equal(p.data.country,'AE');assert.equal(p.data.currency,'AED');
 });
 await test('Dashboard and navigation active highlight',member,async()=>{
  await openModule(member,'Bank accounts');
  const sb=button(member.locator('#subNav'),'Bank accounts');
  assert.ok(await sb.evaluate(e=>e.classList.contains('on')),'Bank accounts not highlighted');
  assert.equal(await sb.getAttribute('aria-current'),'page');
  await goto(member,'Overview');await text(member.locator('#view'),'Portfolio overview').waitFor();
  assert.ok(await button(member.locator('#view'),'Family sharing').count()>=1);
  for (const id of ['quick','today','due','money','budget','wellbeing','goals','learning','notes','assistant'])
   await member.locator('#ov-'+id).waitFor();
  assert.equal(await member.locator('#ovDetails').count(),0);
  await member.locator('#ov-quick input[type=search]').fill('QA own '+uid);
  await member.locator('.ovResults button').filter({hasText:'QA own '+uid}).click();
  await member.locator('.financeCard').filter({hasText:'QA own '+uid}).waitFor();
 });
 await test('Overview gauge, quick toggles, search navigation and Plan filters',member,async()=>{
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
  await member.locator('.ovGroups button').filter({hasText:'Routines'}).click();
  await member.getByRole('checkbox',{name:'Mark done: Drink a glass of water',exact:true}).click();
  await member.getByRole('checkbox',{name:'Mark not done: Drink a glass of water',exact:true}).waitFor();
  await member.waitForFunction(()=>document.querySelector('.ovGaugeCenter strong')?.textContent.trim()==='56%');
  assert.ok((await gauge.locator('.ovMetric').filter({hasText:'Routines'}).innerText()).includes('17%'));
  const search=member.locator('#ov-quick input[type=search]');
  await search.fill('Outline content plan');
  await member.locator('.ovResults button').filter({hasText:'Outline content plan'}).click();
  const allTasksPanel=member.locator('.planTasks');
  const filterBar=allTasksPanel.locator('.head');
  await filterBar.getByRole('button',{name:'Open',exact:true}).click();
  await member.waitForFunction(()=>document.querySelector('.planTasks button.on')?.textContent==='Open');
  assert.equal(await allTasksPanel.getByText('Reply to client feedback',{exact:true}).count(),0);
  assert.ok(await allTasksPanel.getByText('Outline content plan',{exact:true}).count()>0);
  await filterBar.getByRole('button',{name:'Done',exact:true}).click();
  await member.waitForFunction(()=>document.querySelector('.planTasks button.on')?.textContent==='Done');
  assert.ok(await allTasksPanel.getByText('Reply to client feedback',{exact:true}).count()>0);
  assert.equal(await allTasksPanel.getByText('Outline content plan',{exact:true}).count(),0);
  await filterBar.getByRole('button',{name:'All',exact:true}).click();
  await member.waitForFunction(()=>document.querySelector('.planTasks button.on')?.textContent==='All');
  await goto(member,'Overview');
  await member.locator('#ov-today').waitFor();
  const bounds=await member.evaluate(()=>['ov-today','ov-assistant'].map(id=>document.getElementById(id).offsetTop));
  assert.equal(bounds[0],bounds[1]);
 });
 await test('Phase 1: project counts include all dates and categories; destructive actions confirm',member,async()=>{
  const saved=member.waitForResponse(r=>new URL(r.url()).pathname==='/api/planner/state'&&r.request().method()==='PUT'&&r.ok());
  await member.evaluate(()=>{
   Life.data.tasks.push({id:'phase1-mixed-project',title:'QA personal project task',cat:'personal',date:'2024-01-01',done:true,priority:'Medium',projectId:Life.data.projects[0].id});
   Life.changed();
  });
  await saved;
  await goto(member,'Plan','Work');
  const project=member.locator('.card').filter({has:member.getByRole('heading',{name:'Client work',exact:true})});
  await project.getByText('2/3 tasks done',{exact:true}).waitFor();
  await project.getByText('QA personal project task',{exact:true}).waitFor();
  const remove=project.locator('.row').filter({hasText:'QA personal project task'}).getByRole('button',{name:'Delete task',exact:true});
  member.once('dialog',d=>d.dismiss());await remove.click();
  await project.getByText('2/3 tasks done',{exact:true}).waitFor();
  member.once('dialog',d=>d.accept());await remove.click();
  await project.getByText('1/2 tasks done',{exact:true}).waitFor();
  await goto(member,'Wellbeing','Groceries');
  await member.getByRole('checkbox',{name:'Bananas',exact:true}).check();
  const clear=button(member,'Clear checked');await clear.waitFor();
  member.once('dialog',d=>d.dismiss());await clear.click();
  assert.equal(await member.getByText('Bananas',{exact:true}).count(),1);
  member.once('dialog',d=>d.accept());await clear.click();
  await member.getByText('Bananas',{exact:true}).waitFor({state:'detached'});
  await member.getByText('Paneer',{exact:true}).waitFor();
  await member.locator('#saveState').filter({hasText:'Saved ✓'}).waitFor();
 });
 await test('Phase 1: separate loan totals and dated countdowns; sample screenshots',member,async()=>{
  const profile=(await api(member,'/profile')).data;
  const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
  const addLoan=async (currency,country,label,outstanding,due)=>{
   const p=await api(member,'/profile','PUT',{...profile,currency,country});assert.equal(p.status,200);
   const r=await api(member,'/finance/items','POST',{module:'LOAN',label,provider:'QA lender',data:{
    type:'PERSONAL',principal:10000,rate:8,period:'ANNUAL',method:'REDUCING',start:day(-60),maturity:day(90),months:12,outstanding,due,status:'ACTIVE'
   }});assert.equal(r.status,200);
  };
  const before=(await api(member,'/finance/dashboard')).data.currencies;
  try{
   await addLoan('INR','IN','QA overdue loan '+uid,400,day(-2));
   await addLoan('AED','AE','QA upcoming loan '+uid,175,day(5));
  }finally{assert.equal((await api(member,'/profile','PUT',profile)).status,200);}
  const totals=(await api(member,'/finance/dashboard')).data.currencies;
  await goto(member,'Money','Money');
  const dashboard=member.locator('#money-recorded');await dashboard.waitFor();
  for(const [code,amount] of [['INR',400],['AED',175]]){
   const v=totals[code],old=before[code]||{};
   assert.equal(v.LOAN,(old.LOAN||0)+amount);
   assert.equal(v.liabilities,(old.liabilities||0)+amount);
   assert.equal(v.netWorth,v.assets-v.liabilities);
   const row=dashboard.locator('[data-currency="'+code+'"]');
   for (const [label,value] of [['Assets',v.assets],['Liabilities',v.liabilities],['Confirmed loans',v.LOAN],['Net worth',v.netWorth]]){
    const formatted=await member.evaluate(([n,c])=>moneyC(n,c),[value,code]);
    assert.equal(await row.locator('.ovFact').filter({has:member.getByText(label,{exact:true})}).locator('strong').innerText(),formatted);
   }
  }
  await member.setViewportSize({width:1280,height:900});
  await member.screenshot({path:path.join(output,engine+'-phase1-money-desktop.png'),fullPage:true});
  await goto(member,'Overview');const due=member.locator('#ov-due');await due.waitFor();
  for(const [label,date,countdown] of [['QA overdue loan '+uid,day(-2),'2 days overdue'],['QA upcoming loan '+uid,day(5),'5 days remaining']]){
   const row=due.locator('.ovLink').filter({hasText:label});await row.waitFor();
   assert.equal(await row.locator('time').getAttribute('datetime'),date);
   assert.ok((await row.innerText()).includes(countdown));
  }
  assert.ok((await due.innerText()).indexOf('QA overdue loan')<(await due.innerText()).indexOf('QA upcoming loan'));
  await member.screenshot({path:path.join(output,engine+'-phase1-desktop.png'),fullPage:true});
  await member.setViewportSize({width:320,height:850});
  await member.screenshot({path:path.join(output,engine+'-phase1-phone.png')});
  await goto(member,'Money','Money');await dashboard.waitFor();
  await member.screenshot({path:path.join(output,engine+'-phase1-money-phone.png')});
  await member.setViewportSize({width:1440,height:900});
 });
 await test('Phase 1: all seven main tabs fit and navigate at 320px',member,async()=>{
  try{
   await member.setViewportSize({width:320,height:850});
   const groups=['Overview','Plan','Wellbeing','Money','Notebook','Workspace','Assistant'];
   const nav=member.locator('#primaryNav');await nav.waitFor();
   assert.deepEqual(await nav.locator('button').allInnerTexts(),groups);
   const rects=await nav.locator('button').evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}}));
   for(const [i,r] of rects.entries()){
    assert.ok(r.w>=44&&r.h>=44&&r.x>=0&&r.right<=320&&r.y>=0&&r.bottom<=850,groups[i]+' target outside viewport or too small');
    for(const b of rects.slice(i+1))assert.ok(r.right<=b.x||b.right<=r.x||r.bottom<=b.y||b.bottom<=r.y,'navigation overlaps');
   }
   for(const group of groups){
    await goto(member,group);
    assert.equal(await primary(member,group).getAttribute('aria-current'),'page');
   }
   await member.locator('#view h1').filter({hasText:'Assistant'}).waitFor();
   assert.equal(await member.evaluate(()=>location.hash),'#assistant');
   assert.equal(await member.locator('#subNav button').count(),0);
  }finally{await member.setViewportSize({width:1440,height:900});}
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
  await goto(member,'Wellbeing','Groceries');
  await member.locator('#view').getByText('QA milk',{exact:true}).waitFor();
  await goto(member,'Overview');
  await widget.getByRole('button',{name:'Open Assistant',exact:true}).click();
  await member.waitForFunction(()=>document.querySelector('#primaryNav button[aria-current="page"]')?.textContent==='Assistant'&&!document.querySelector('#subNav button[aria-current="page"]'));
  await member.locator('#view').getByRole('heading',{name:'Assistant',exact:true}).waitFor();
  assert.ok((await member.locator('#view .chat').innerText()).includes('Added QA milk to groceries.'));
  await goto(member,'Overview');await member.locator('#ov-assistant').waitFor();
  assert.ok((await member.locator('#ov-assistant .ovChatLog').innerText()).includes('Added QA milk to groceries.'));
  member.once('dialog',d=>d.dismiss());
  await member.locator('#ov-assistant').getByRole('button',{name:'Clear',exact:true}).click();
  assert.ok((await member.locator('#ov-assistant .ovChatLog').innerText()).includes('QA milk'));
  member.once('dialog',d=>d.accept());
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
 await test('Every workspace hash route opens its own view without overflow',member,async()=>{
  // Independent inventory: a missing navigation entry or unregistered handler must fail,
  // rather than disappearing from a dynamically discovered test list.
  const groups={
   Overview:[['overview','Portfolio overview']],
   Plan:[['today',null,'Today'],['calendar','Calendar'],['work','Work'],['goals','Goals'],['vision','Vision Board']],
   Wellbeing:[['fitness','Fitness'],['selfcare','Self-care'],['groceries','Groceries']],
   Money:[['money','Money'],['bank','Bank accounts'],['stocks','Stocks'],['crypto','Crypto'],['staking','Crypto staking'],['fund','Mutual funds'],['loans','Loans'],['legacy-investments','Legacy investments'],['legacy-receivable','Money to receive'],['legacy-payable','Money to repay'],['legacy-asset','Other assets']],
   Notebook:[['notebook','Notebook']],
   Workspace:[['family','Family sharing'],['profile','Profile'],['workbooks','Import / export'],['connections','API connections'],['study','Study & reports']],
   Assistant:[['assistant','Assistant']]
  };
  // Keep only non-secret request metadata for the current and preceding deep
  // links. A login screen alone cannot tell us whether WebKit lost storage,
  // the server rejected a session, or startup failed before rendering.
  const trace=[];
  const remember=event=>{trace.push(event);if(trace.length>80)trace.shift()};
  const apiPath=request=>{
   const url=new URL(request.url());
   if(url.origin!==new URL(base).origin||!url.pathname.startsWith('/api/'))return null;
   // Fixed labels only: never log query parameters, record IDs or headers.
   return ['/api/me','/api/profile','/api/planner/state','/api/signup','/api/logout'].includes(url.pathname)
    ?url.pathname:'/api/other';
  };
  const requestLabels=new WeakMap();
  let currentRoute='before sweep';
  const requestStarted=request=>{
   const endpoint=apiPath(request);
   if(endpoint)requestLabels.set(request,{route:currentRoute,endpoint,method:request.method()});
  };
  const requestFinished=response=>{
   const meta=requestLabels.get(response.request());
   if(meta)remember({...meta,status:response.status()});
  };
  const requestFailed=request=>{
   const meta=requestLabels.get(request);
   if(meta)remember({...meta,failed:true});
  };
  member.on('request',requestStarted);
  member.on('response',requestFinished);
  member.on('requestfailed',requestFailed);
  await member.addInitScript(()=>{
   // Read presence, not the credential itself, before the application scripts.
   if(new URLSearchParams(location.search).has('qa-route')){
    window.__qaRouteSessionAtDocumentStart=!!sessionStorage.getItem('portfolio_token');
   }
  });
  const snapshot=()=>member.evaluate(()=>({
   tokenAtDocumentStart:window.__qaRouteSessionAtDocumentStart??null,
   tokenPresent:!!sessionStorage.getItem('portfolio_token'),
   loginVisible:document.getElementById('login')?.hidden===false,
   loginErrorPresent:!!document.getElementById('loginError')?.textContent.trim(),
   appVisible:document.getElementById('app')?.hidden===false,
   plannerLoaded:typeof Life!=='undefined'&&!!Life.data,
   activeNavigation:!!document.querySelector('#primaryNav button[aria-current="page"]')
  }));
  try{
   remember({route:currentRoute,state:await snapshot()});
   for(const width of [1280,390]){
    await member.setViewportSize({width,height:900});
    for(const [group,routes] of Object.entries(groups)){
     for(const [route,heading,tab=heading] of routes){
      const url=new URL(base);
      // Force a fresh document for each deep link. A stale previous view cannot
      // satisfy this check even if the new view fails to render asynchronously.
      url.searchParams.set('qa-route',width+'-'+route);
      url.hash=route;
      currentRoute=width+'px #'+route;
      await member.goto(url.href,{waitUntil:'domcontentloaded'});
      await member.locator('#primaryNav button[aria-current="page"]').waitFor();
      assert.equal(await member.evaluate(r=>typeof Life.views[r],route),'function','#'+route+' is not registered');
      await member.waitForFunction(({heading,route})=>{
       const view=document.querySelector('#view');
       if(!view)return false;
       return /Could not open this view|This finance module is unavailable/.test(view.innerText) ||
        (route==='today' ? !!view.querySelector('.planTasks') :
         Array.from(view.querySelectorAll('h1, h2')).some(el=>el.textContent.trim()===heading));
      },{heading,route});
      const info=await member.evaluate(()=>({
       route:location.hash.slice(1),scroll:document.documentElement.scrollWidth,width:innerWidth,
       text:document.querySelector('#view').innerText,
       group:document.querySelector('#primaryNav button[aria-current="page"]')?.textContent.trim(),
       tab:document.querySelector('#subNav button[aria-current="page"]')?.textContent.trim(),
       storageAtDocumentStart:window.__qaRouteSessionAtDocumentStart??null,
       storageAfterRender:!!sessionStorage.getItem('portfolio_token')
      }));
      remember({route:currentRoute,storageAtDocumentStart:info.storageAtDocumentStart,storageAfterRender:info.storageAfterRender});
      assert.equal(info.route,route,'Deep link did not stay on #'+route);
      assert.equal(info.group,group,'Wrong primary tab for #'+route);
      if(routes.length>1)assert.equal(info.tab,tab,'Wrong secondary tab for #'+route);
      assert.doesNotMatch(info.text,/Could not open this view|This finance module is unavailable/,'#'+route+' failed to render');
      assert.ok(info.scroll<=info.width+2,'#'+route+' overflows at '+width+'px');
      console.log('  route rendered: #'+route+' at '+width+'px');
     }
    }
   }
  }catch(error){
   let state;
   try{state=await snapshot()}catch{state={unavailable:true}}
   console.log('  Deep-link session diagnostics:',JSON.stringify({route:currentRoute,state,trace}));
   throw error; // Preserve the original assertion and failure.
  }finally{
   member.off('request',requestStarted);
   member.off('response',requestFinished);
   member.off('requestfailed',requestFailed);
   await member.setViewportSize({width:1440,height:900});
  }
 });
 await test('Phase 2 sample screenshots: desktop and 320px, light and dark',member,async()=>{
  async function open(route,lang,dark){
   await member.evaluate(async ({route,lang,dark})=>{
    Life.data.lang=lang;Life.data.dark=dark;Life.go(route);
   },{route,lang,dark});
   await member.waitForFunction(({route,lang,dark})=>document.querySelector('#view')?.dataset.renderedRoute===route &&
     document.documentElement.lang===lang && document.documentElement.classList.contains('dark')===dark &&
     !document.querySelector('#view').hasAttribute('aria-busy'),{route,lang,dark});
  }
  try {
   for(const width of [1280,320]){
    await member.setViewportSize({width,height:900});
    for(const dark of [false,true]){
     await open('overview','en',dark);
     await member.screenshot({path:path.join(output,engine+'-phase2-'+width+'-'+(dark?'dark':'light')+'.png'),fullPage:width!==320});
     await open('money','en',dark);
     await member.screenshot({path:path.join(output,engine+'-phase2-money-'+width+'-'+(dark?'dark':'light')+'.png'),fullPage:width!==320});
     if(width===320)for(const lang of ['hi','es'])for(const route of ['overview','assistant']){
      await open(route,lang,dark);
      await member.screenshot({path:path.join(output,engine+'-phase2-'+route+'-'+lang+'-320-'+(dark?'dark':'light')+'.png')});
     }
    }
   }
  }finally{await member.setViewportSize({width:1440,height:900});await open('overview','en',false)}
 });
 await test('Phase 2 text: localized categories and unclipped Overview search at 320px',member,async()=>{
  const original=await member.evaluate(()=>({data:Life.data,date:Life.date}));
  const locales=[
   ['en',['Work','Fitness','Self-care','Home','Personal'],'Search records','Bills','min'],
   ['hi',['काम','फिटनेस','स्व-देखभाल','घर','निजी'],'रिकॉर्ड खोजें','बिल','मिनट'],
   ['es',['Trabajo','Ejercicio','Autocuidado','Hogar','Personal'],'Buscar registros','Facturas','minutos']
  ];
  const open=async(route)=>{
   await member.evaluate(r=>Life.go(r),route);
   await member.waitForFunction(r=>document.querySelector('#view')?.dataset.renderedRoute===r&&!document.querySelector('#view').hasAttribute('aria-busy'),route);
  };
  try{
   await member.setViewportSize({width:320,height:900});
   await member.evaluate(()=>{
    Life.data=sample('Sample','INR');Life.date=today();Life.resetOverview();
    Life.data.categories.push({id:'custom-test',name:'Food',color:'#777777'});
    Life.data.tasks.push({id:'custom-task',title:'Bills',cat:'custom-test',date:today(),done:false});
   });
   for(const [lang,labels,placeholder,bills,minutes] of locales){
    for(const dark of [false,true]){
     await member.evaluate(({lang,dark})=>{Life.data.lang=lang;Life.data.dark=dark;Life.resetOverview()},{lang,dark});
     await open('overview');
     const field=member.locator('.ovSearch input');
     assert.equal(await field.getAttribute('placeholder'),placeholder);
     assert.equal(await field.getAttribute('aria-label'),await member.evaluate(()=>tr('Search tasks, events, goals or money')));
     const fit=await field.evaluate(async e=>{
      await document.fonts.ready;
      const style=getComputedStyle(e),placeholderStyle=getComputedStyle(e,'::placeholder');
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      ctx.font=[placeholderStyle.fontWeight||style.fontWeight,placeholderStyle.fontSize||style.fontSize,placeholderStyle.fontFamily||style.fontFamily].join(' ');
      const width=ctx.measureText(e.placeholder).width;
      const available=e.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-24;
      return {width,available,height:e.getBoundingClientRect().height,font:parseFloat(style.fontSize),scroll:document.documentElement.scrollWidth};
     });
     assert.ok(fit.width<=fit.available&&fit.height>=44&&fit.font>=14&&fit.scroll<=320,'search text clipped: '+JSON.stringify(fit));
     const today=member.locator('#ov-today');
     for(const label of [labels[0],labels[3],'Food'])assert.ok((await today.innerText()).includes(label),lang+' missing '+label);
     for(const query of [labels[0],'Work',labels[3],'Home','Food']){
      await field.fill(query);assert.ok(await member.locator('.ovResults button').count()>0,lang+' search '+query);
     }
     await field.fill('');
     // Every Quick add label is an intact line, not just a fitting outer box.
     const actions=await member.locator('#ov-quick .ovActions button').evaluateAll(els=>els.map(e=>{
      const range=document.createRange();range.selectNodeContents(e);
      const rect=range.getBoundingClientRect(),box=e.getBoundingClientRect();
      return {lines:range.getClientRects().length,fits:rect.left>=box.left&&rect.right<=box.right,
       font:parseFloat(getComputedStyle(e).fontSize),height:box.height,width:box.width};
     }));
     assert.ok(actions.length===3&&actions.every(a=>a.lines===1&&a.fits&&a.font>=14&&a.height>=44&&a.width>=44),'Quick add wraps '+JSON.stringify(actions));
     assert.ok((await today.innerText()).includes('Bills'),'user-authored task name was translated');
     const taskLayout=await today.locator('.ovTaskText').evaluateAll(els=>els.filter(e=>e.querySelector('.meta')).map(e=>{
      const name=e.querySelector('.grow').getBoundingClientRect(),meta=e.querySelector('.meta').getBoundingClientRect(),box=e.getBoundingClientRect();
      return {vertical:meta.top>=name.bottom-1,aligned:Math.abs(meta.left-name.left)<=1,fullWidth:name.width>=box.width-1};
     }));
     assert.ok(taskLayout.length>=2&&taskLayout.every(x=>x.vertical&&x.aligned&&x.fullWidth),'Today metadata not under task '+JSON.stringify(taskLayout));
     assert.ok((await member.locator('#ov-learning').innerText()).includes(' '+minutes),'learning unit not localized');
     const warning='Recorded totals only; reconcile legacy entries and overlapping holdings before relying on net worth.';
     const translated=await member.evaluate(s=>tr(s),warning);
     assert.ok((await member.locator('#ov-money').innerText()).includes(translated));
     if(lang!=='en')assert.notEqual(translated,warning);
     const ringFits=async(chart)=>{
      const metrics=await chart.evaluate(async e=>{
       await document.fonts.ready;
       const svg=e.querySelector('.donutSvg').getBoundingClientRect(),short=e.querySelector('.donutShort'),range=document.createRange();
       range.selectNodeContents(short);
       const text=range.getBoundingClientRect(),cx=svg.left+svg.width/2,cy=svg.top+svg.height/2;
       // Inner radius of a selected 17-unit stroke on the 42-unit ring.
       const radius=Math.min(svg.width,svg.height)*(42-17/2)/120;
       const inside=[text.left,text.right].every(x=>[text.top,text.bottom].every(y=>Math.hypot(x-cx,y-cy)<=radius+1));
       const caption=e.querySelector('.donutMobileCaption').getBoundingClientRect();
       return {inside,lines:range.getClientRects().length,font:parseFloat(getComputedStyle(short).fontSize),
        captionBelow:caption.top>=svg.bottom-1,captionFont:parseFloat(getComputedStyle(e.querySelector('.donutMobileCaption')).fontSize),
        width:document.documentElement.scrollWidth};
      });
      assert.ok(metrics.inside&&metrics.lines===1&&metrics.font===14&&metrics.captionBelow&&metrics.captionFont===14&&metrics.width<=320,'ring text overflows '+JSON.stringify(metrics));
     };
     const charts=[member.locator('#ov-money .donutLayout'),member.locator('#ov-budget .donutLayout')];
     for(const chart of charts)await ringFits(chart);
     assert.equal(await charts[1].locator('.legendLabel').filter({hasText:new RegExp('^'+bills+'$')}).count(),1);
     await member.evaluate(()=>{document.activeElement.blur();window.scrollTo(0,0)});
     await member.screenshot({path:path.join(output,engine+'-phase2-text-'+lang+'-320-'+(dark?'dark':'light')+'.png'),fullPage:true});
     // Select each segment with the legend: exact values remain visible outside
     // the ring, and the compact selection percentage is still within its hole.
     for(const chart of charts){
      const legend=chart.locator('.legendItem');
      for(let i=0;i<await legend.count();i++){
       const item=legend.nth(i),label=await item.locator('.legendLabel').innerText(),amount=await item.locator('.legendFigures strong').innerText();
       await item.click();
       assert.equal(await item.getAttribute('aria-pressed'),'true');
       await ringFits(chart);
       assert.equal(await chart.locator('.donutMobileCaption span').innerText(),label);
       assert.equal(await chart.locator('.donutMobileCaption strong').innerText(),amount);
      }
     }
     await member.evaluate(()=>{document.activeElement.blur();window.scrollTo(0,0)});
     await member.screenshot({path:path.join(output,engine+'-phase2-polish-'+lang+'-320-'+(dark?'dark':'light')+'.png'),fullPage:true});
    }
    await open('today');
    const options=await member.locator('select[name=cat] option').evaluateAll(els=>els.map(e=>[e.value,e.textContent]));
    assert.deepEqual(options,[...['work','fitness','selfcare','home','personal','custom-test'].map((id,i)=>[id,[...labels,'Food'][i]])]);
   }
  }finally{
   await member.setViewportSize({width:1440,height:900});
   await member.evaluate(({data,date})=>{Life.data=data;Life.date=date;Life.resetOverview()},original);
   await open('overview');
  }
 });
 await test('Phase 2: keyboard menu and labeled dialog',member,async()=>{
  await member.setViewportSize({width:320,height:850});
  try{
   await goto(member,'Overview');
   const menu=member.locator('#menuBtn');
   await menu.focus();await member.keyboard.press('Enter');
   assert.equal(await menu.getAttribute('aria-expanded'),'true');
   assert.equal(await member.evaluate(()=>document.activeElement.id),'lang');
   await member.keyboard.press('Escape');
   assert.equal(await menu.getAttribute('aria-expanded'),'false');
   assert.equal(await member.evaluate(()=>document.activeElement.id),'menuBtn');
   assert.ok(await menu.evaluate(e=>getComputedStyle(e).outlineStyle!=='none'));
   await member.locator('#primaryNav [data-nav="group-plan"]').focus();
   await member.keyboard.press('Enter');
   await member.waitForFunction(()=>document.querySelector('#view')?.dataset.renderedRoute==='today');
   const plan=member.locator('#view');
   const add=plan.getByRole('button',{name:'Add habit',exact:true});
   await add.focus();await member.keyboard.press('Enter');
   const d=dialog(member);await d.waitFor();
   assert.ok(await d.evaluate(e=>{const id=e.getAttribute('aria-labelledby');return !!id&&!!document.getElementById(id)?.textContent.trim()}));
   for(let i=0;i<12;i++){await member.keyboard.press('Tab');assert.ok(await d.evaluate(e=>e.contains(document.activeElement)||document.activeElement===document.body))}
   await member.keyboard.press('Escape');await d.waitFor({state:'hidden'});
  }finally{await member.setViewportSize({width:1440,height:900})}
 });
 await test('Phase 2: every route at 320px in Hindi and Spanish',member,async()=>{
  const routes=['overview','today','calendar','work','goals','vision','fitness','selfcare','groceries','money','bank','stocks','crypto','staking','fund','loans','legacy-investments','legacy-receivable','legacy-payable','legacy-asset','notebook','family','profile','workbooks','connections','study','assistant'];
  const failures=[];
  await member.setViewportSize({width:320,height:850});
  try{
   for(const lang of ['hi','es']){
    await member.evaluate(async lang=>{Life.data.lang=lang;await Life.render()},lang);
    assert.equal(await member.locator('html').getAttribute('lang'),lang);
    assert.notEqual(await member.locator('#primaryNav button').first().textContent(),'Overview');
    for(const route of routes){
     try{
      await member.evaluate(r=>Life.go(r),route);
      await member.waitForFunction(r=>document.querySelector('#view')?.dataset.renderedRoute===r,route,{timeout:10000});
      const dimensions=await member.evaluate(()=>({
       scroll:document.documentElement.scrollWidth,width:innerWidth,
       tabs:[...document.querySelectorAll('#primaryNav button')].map(b=>{
        const r=b.getBoundingClientRect(), range=document.createRange();
        range.selectNodeContents(b);
        const text=range.getBoundingClientRect();
        return {w:r.width,h:r.height,x:r.x,right:r.right,y:r.y,bottom:r.bottom,
         font:parseFloat(getComputedStyle(b).fontSize),lines:range.getClientRects().length,textFits:text.x>=r.x-1&&text.right<=r.right+1};
       }),
       content:document.querySelector('#view').innerText
      }));
      assert.ok(dimensions.scroll<=dimensions.width+2,'horizontal overflow '+dimensions.scroll);
      assert.ok(dimensions.tabs.length===7&&dimensions.tabs.every(r=>r.w>=44&&r.h>=44&&r.font>=14&&r.lines===1&&r.textFits&&r.x>=0&&r.right<=320),'navigation targets or broken labels '+JSON.stringify(dimensions.tabs));
      for(const [i,r] of dimensions.tabs.entries())for(const b of dimensions.tabs.slice(i+1))
       assert.ok(r.right<=b.x+0.1||b.right<=r.x+0.1||r.bottom<=b.y+0.1||b.bottom<=r.y+0.1,'navigation overlaps');
      assert.ok(new Set(dimensions.tabs.map(r=>Math.round(r.y))).size<=2,'navigation exceeds two rows');
      if(route==='assistant'||route==='overview'){
       const notice=await member.evaluate(()=>tr('Use the example buttons, or type commands in English. The assistant understands English commands only; its replies are translated.'));
       assert.ok(notice.includes(lang==='hi'?'अंग्रेज़ी':'inglés'),'localized command guidance');
       assert.ok(dimensions.content.includes(notice),'missing command guidance');
      }
      assert.ok(dimensions.content.trim().length>0,'empty render');
      if(route==='study'){
       for(let i=0;i<8;i++){
        await member.locator('.plannerTabs button').nth(i).click();
        await member.waitForFunction(()=>!document.querySelector('#view').hasAttribute('aria-busy'));
        assert.ok(await member.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Study tab '+i+' overflows');
       }
      }
      console.log('  localized route rendered: '+lang+' #'+route+' at 320px');
     }catch(e){failures.push(lang+' #'+route+': '+e.message);console.log('  localized route FAIL: '+lang+' #'+route+': '+e.message)}
    }
   }
  }finally{await member.setViewportSize({width:1440,height:900});await member.evaluate(async()=>{Life.data.lang='en';Life.data.dark=false;await Life.render()})}
  assert.deepEqual(failures,[]);
 });
 await test('Responsive phone viewport and navigation',member,async()=>{
  await member.setViewportSize({width:390,height:844});await goto(member,'Overview');await text(member.locator('#view'),'Portfolio overview').waitFor();
  await member.locator('.ovJump').click();
  await member.waitForFunction(()=>document.activeElement?.name==='message');
  assert.ok(await member.evaluate(()=>document.getElementById('ov-assistant').offsetTop>document.getElementById('ov-notes').offsetTop));
  const dimensions=await member.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(dimensions.scroll<=dimensions.width+2,'horizontal overflow');
  await goto(member,'Notebook');await member.locator('.notes').waitFor();const n=await member.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(n.scroll<=n.width+2,'notebook horizontal overflow');
  await member.screenshot({path:path.join(output,engine+'-mobile.png'),fullPage:true});
 });
 await test('Account deletion and privacy at 320px in three languages and themes',member,async()=>{
  const original=await member.evaluate(()=>({lang:Life.data.lang,dark:Life.data.dark}));
  const pub=await context.newPage();
  pub.on('pageerror',e=>errors.push(e.message));
  pub.setDefaultTimeout(12000);
  try{
   await pub.route('**/api/signup',route=>route.fulfill({json:{email:true,client:'',redirect:''}}));
   await pub.goto(base);
   await pub.locator('#loginForm a[href="/privacy.html"]').waitFor();
   await button(pub,'Create account').click();
   await pub.locator('#register a[href="/privacy.html"]').waitFor();
   await pub.locator('#register a[href="/privacy.html"]').click();
   await pub.locator('#privacyTitle').waitFor();
   assert.equal(await pub.evaluate(()=>sessionStorage.getItem('portfolio_token')),null);
   for(const width of [320,1280]){
    await member.setViewportSize({width,height:850});
    await pub.setViewportSize({width,height:850});
    for(const lang of (width===320?['en','hi','es']:['en'])){
     for(const dark of [false,true]){
      await member.evaluate(async ({lang,dark})=>{Life.data.lang=lang;Life.data.dark=dark;if(Life.route()==='profile')await Life.render();else Life.go('profile')},{lang,dark});
      await member.waitForFunction(()=>document.querySelector('#view')?.dataset.renderedRoute==='profile');
      const labels=await member.evaluate(()=>Object.fromEntries(['Delete account','Permanently delete account','Cancel','Type DELETE to confirm','Privacy policy'].map(k=>[k,tr(k)])));
      await button(member,labels['Delete account']).click();
      const input=member.locator('#view input[name=confirmation]');
      await input.waitFor();
      await member.locator('#view input[name=password]').fill('synthetic wrong password');
      await input.fill('WRONG');
      await button(member,labels['Permanently delete account']).click();
      await member.locator('#view .formError').filter({hasText:labels['Type DELETE to confirm']}).waitFor();
      await input.fill('DELETE');
      assert.ok(await member.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
      assert.ok(await button(member,labels['Permanently delete account']).evaluate(e=>e.getBoundingClientRect().height>=44&&parseFloat(getComputedStyle(e).fontSize)>=14));
      await member.screenshot({path:path.join(output,engine+'-account-deletion-'+lang+'-'+width+'-'+(dark?'dark':'light')+'.png'),fullPage:true});
      await button(member,labels.Cancel).click();
      assert.equal(await input.count(),0);
      await member.locator('#view a.privacyLink').waitFor();
      await pub.goto(base+'/privacy.html?lang='+lang+'&theme='+(dark?'dark':'light'));
      await pub.locator('#privacySections .card').last().waitFor();
      assert.equal(await pub.locator('html').getAttribute('lang'),lang);
      assert.ok(await pub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
      assert.ok((await pub.locator('#privacySections').innerText()).includes('[BACKUP RETENTION PERIOD]'));
      assert.equal(await pub.locator('#privacyTheme').getAttribute('aria-pressed'),String(dark));
      await pub.screenshot({path:path.join(output,engine+'-privacy-'+lang+'-'+width+'-'+(dark?'dark':'light')+'.png'),fullPage:true});
     }
    }
   }
   assert.equal((await api(member,'/me')).status,200);
  }finally{
   await pub.close();await member.setViewportSize({width:390,height:844});
   await member.evaluate(async original=>{Life.data.lang=original.lang;Life.data.dark=original.dark;await Life.render()},original);
  }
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
