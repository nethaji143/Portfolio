const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE);
const assert=require('node:assert/strict'), fs=require('node:fs/promises'), path=require('node:path'), {randomBytes}=require('node:crypto');
const base=process.env.PORTFOLIO_TEST_URL, output=process.env.QA_OUTPUT;
const engine=process.argv[2]||'chromium', impl={chromium,webkit}[engine];
const uid='qaui-'+engine+'-'+randomBytes(3).toString('hex');
const pw='dummy-ui-member-password-only', master='dummy vault QA master passphrase';
const results=[];let browser, context, admin, member, errors=[];
const text=(p,s)=>p.getByText(s,{exact:true});
const button=(p,s)=>p.getByRole('button',{name:s,exact:true});
async function test(name,p,fn){
 try{await fn();results.push({status:'PASS',name});console.log('PASS:',name);return true}
 catch(e){results.push({status:'FAIL',name,error:String(e.message).slice(0,600)});console.log('FAIL:',name,String(e.message).slice(0,300));try{await p.screenshot({path:path.join(output,engine+'-failure-'+results.length+'.png'),fullPage:true})}catch{}return false}
}
async function api(p,url,method='GET',body){return p.evaluate(async ({url,method,body})=>{
 const h={Authorization:'Bearer '+sessionStorage.getItem('portfolio_token')};if(body!==undefined)h['Content-Type']='application/json';
 const r=await fetch('/api'+url,{method,headers:h,...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};
},{url,method,body})}
async function login(p,u,pass){
 await p.goto(base);await p.locator('#loginForm [name=username]').fill(u);await p.locator('#loginForm [name=password]').fill(pass);await button(p,'Sign in').click();await button(p.locator('#financeNav'),'Bank accounts').waitFor();
}
async function close(p,id){const d=p.locator(id);if(await d.evaluate(x=>x.open))await d.locator('.close').click()}
async function addBank(p,label,balance){
 await button(p.locator('#financeNav'),'Bank accounts').click();await button(p,'Add bank account').click();
 const d=p.locator('#v3Dialog');await d.locator('[name=label]').fill(label);await d.locator('[name=balance]').fill(String(balance));
 await button(d,'Calculate preview').click();await d.locator('.calcGrid').waitFor();await button(d,'Save').click();await text(p,label).waitFor();
}
async function savePermissions(p,id,on){
 const row=p.locator('#members > div').filter({hasText:uid});await row.waitFor();
 await row.getByLabel('Can view family finances').setChecked(on);
 const wait=p.waitForResponse(r=>r.url().endsWith('/members/'+id+'/permissions')&&r.request().method()==='PUT');
 await button(row,'Save permissions').click();assert.equal((await wait).status(),200);
 // Wait for the GET re-render and verify persisted state via API.
 const list=await api(p,'/members');assert.equal(list.data.find(x=>x.id===id).family_view,on);
}
(async()=>{
try{
 browser=await impl.launch({executablePath:engine==='chromium'?process.env.QA_CHROMIUM_PATH:undefined,headless:process.env.QA_HEADLESS!=='0'});
 context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 admin=await context.newPage();admin.setDefaultTimeout(12000);admin.on('pageerror',e=>errors.push(e.message));
 const a=await test('Admin UI login',admin,()=>login(admin,'admin',process.env.PORTFOLIO_TEST_ADMIN_PASSWORD));
 if(!a)throw Error('Cannot continue without admin login');
 const b=await test('Bank create and calculation through UI',admin,()=>addBank(admin,'QA admin '+uid,20000));
 await test('Bank edit and delete through UI',admin,async()=>{
  await addBank(admin,'QA edit '+uid,100);let c=admin.locator('.financeCard').filter({hasText:'QA edit '+uid});await button(c,'Edit').click();
  let d=admin.locator('#v3Dialog');await d.locator('[name=balance]').fill('125');await button(d,'Save').click();await c.getByText(/Current balance: 125/).waitFor();
  await button(c,'Edit').click();admin.once('dialog',x=>x.accept());await button(d,'Delete').click();await c.waitFor({state:'detached'});
 });
 await close(admin,'#v3Dialog');
 let userReady=await test('Create family member via UI',admin,async()=>{
  await button(admin,'Family & admin').click();const f=admin.locator('#memberForm');await f.locator('[name=name]').fill('QA '+uid);await f.locator('[name=username]').fill(uid);await f.locator('[name=password]').fill(pw);
  await button(f,'Create member').click();await admin.locator('#members > div').filter({hasText:uid}).waitFor();
 });
 if(!userReady)throw Error('Cannot continue without test family member');
 const members=await api(admin,'/members');const id=members.data.find(x=>x.username===uid).id;
 const granted=await test('Save family permissions: HTTP PUT and persisted setting',admin,()=>savePermissions(admin,id,true));
 await test('Save permissions: visible success feedback',admin,async()=>{
  await admin.locator('#memberDialog').getByText(/permissions saved|saved successfully/i).first().waitFor({timeout:3000});
 });
 if(!granted){const r=await api(admin,'/members/'+id+'/permissions','PUT',{familyView:true,blocked:false});assert.equal(r.status,200)}
 await close(admin,'#memberDialog');
 // Separate browser context isolates session and foreground tabs.
 const ctx2=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 member=await ctx2.newPage();member.setDefaultTimeout(12000);member.on('pageerror',e=>errors.push(e.message));
 if(!await test('Normal-user UI login',member,()=>login(member,uid,pw)))throw Error('Cannot continue without member login');
 await test('Normal-user bank creation',member,()=>addBank(member,'QA own '+uid,10000));
 await close(member,'#v3Dialog');
 await test('Own scope, family scope and read-only other-member record',member,async()=>{
  await button(member,'My portfolio').click();await button(member.locator('#financeNav'),'Bank accounts').click();
  await text(member,'QA own '+uid).waitFor();assert.equal(await text(member,'QA admin '+uid).count(),0);
  await button(member,'Family portfolio').click();if(!b)throw Error('Admin bank fixture had failed');await text(member,'QA admin '+uid).waitFor();
  assert.equal(await button(member.locator('.financeCard').filter({hasText:'QA admin '+uid}),'Edit').count(),0);
  assert.equal(await button(member.locator('.financeCard').filter({hasText:'QA own '+uid}),'Edit').count(),1);
 });
 await test('Admin revoke permission via UI, member loses family read',member,async()=>{
  await button(admin,'Family & admin').click();await savePermissions(admin,id,false);await close(admin,'#memberDialog');
  await button(member,'My portfolio').click();await button(member,'Family portfolio').click();
  const data=await api(member,'/finance/items?scope=family&module=BANK');assert.ok(!data.data.some(x=>x.label==='QA admin '+uid));
  await text(member,'QA admin '+uid).waitFor({state:'detached'});
 });
 await close(admin,'#memberDialog');
 await test('Notes UI create, edit, search and delete',member,async()=>{
  await button(member,'Notes').click();await member.locator('#newNote').click();
  const f=member.locator('#noteForm');await f.locator('[name=title]').fill('Dummy QA note');await f.locator('[name=body]').fill('Dummy only');await button(f,'Save note').click();
  const list=member.locator('#noteList');await button(list,'Dummy QA note').click();await f.locator('[name=title]').fill('Updated QA note');await button(f,'Save note').click();
  await member.locator('#noteSearch').fill('Updated');await button(list,'Updated QA note').click();member.once('dialog',x=>x.accept());await member.locator('#deleteNote').click();await text(list,'No matching notes.').waitFor();
 });
 await close(member,'#notesDialog');
 const v=member.locator('#vaultDialog');const dummy='dummy-saved-secret-only-123';let leaks=[];
 member.on('request',r=>{const body=r.postData()||'';if(r.url().includes('/api/vault')&&(body.includes(master)||body.includes(dummy)))leaks.push(true)});
 const ready=await test('Vault UI create and encrypt dummy login; HTTP payload excludes plaintext',member,async()=>{
  await button(member,'Notes').click();await button(member,'Password vault').click();
  await v.locator('[name=master]').fill(master);await v.locator('[name=confirm]').fill(master);await button(v,'Create vault').click();await button(v,'Add login').click();
  await v.locator('[name=name]').fill('Dummy QA site');await v.locator('[name=url]').fill('https://example.invalid');await v.locator('[name=username]').fill('dummy-user');await v.locator('[name=password]').fill(dummy);await button(v,'Encrypt & save').click();await text(v,'Dummy QA site').waitFor();
  const r=await api(member,'/vault');assert.equal(r.status,200);assert.ok(r.data.revision>0);assert.ok(!JSON.stringify(r.data).includes(dummy));assert.ok(!JSON.stringify(r.data).includes('Dummy QA site'));assert.equal(leaks.length,0);
 });
 if(ready){
  await test('Vault generated password and save edit',member,async()=>{await button(v,'Edit').click();await button(v,'Generate password').click();assert.equal((await v.locator('[name=password]').inputValue()).length,24);await button(v,'Encrypt & save').click();await text(v,'Dummy QA site').waitFor()});
  await test('Vault lock, wrong master rejected, correct master unlocks',member,async()=>{
   await button(v,'Lock').click();await text(v,'Vault locked.').waitFor();await button(v,'Unlock').click();await v.locator('[name=master]').fill('wrong dummy master passphrase');await button(v,'Unlock').click();await v.getByText(/Unlock failed/).waitFor();
   await button(v,'Unlock').click();await v.locator('[name=master]').fill(master);await button(v,'Unlock').click();await text(v,'Dummy QA site').waitFor();
  });
  await test('Vault CSV preview, duplicate skip and encrypted import',member,async()=>{
   const buf=Buffer.from('name,url,username,password,note\nNew QA site,https://example.org,dummy-new,dummy-csv-password,QA\nDummy QA site,https://example.invalid,dummy-user,dummy-duplicate,QA');
   await v.locator('input[type=file]').setInputFiles({name:'dummy.csv',mimeType:'text/csv',buffer:buf});await button(v,'Preview CSV').click();await text(v,'1 new logins; duplicates skipped.').waitFor();await button(v,'Confirm encrypted import').click();await text(v,'New QA site').waitFor();
  });
  await test('Vault encrypted export',member,async()=>{const d=member.waitForEvent('download');await button(v,'Encrypted export').click();const f=await d;const body=await fs.readFile(await f.path(),'utf8');assert.equal(JSON.parse(body).v,1);assert.ok(!body.includes('New QA site'));assert.ok(!body.includes('dummy-csv-password'))});
  await test('Vault hide/close clears key, re-unlock verifies persisted data',member,async()=>{await close(member,'#vaultDialog');await button(member,'Notes').click();await button(member,'Password vault').click();await v.locator('[name=master]').fill(master);await button(v,'Unlock').click();await text(v,'Dummy QA site').waitFor()});
  await test('Vault owner isolation',member,async()=>{let a=await api(member,'/vault'),b=await api(admin,'/vault');assert.notEqual(a.data.envelope,b.data.envelope)});
  await test('Vault auto lock after 3 minutes (simulated browser clock)',member,async()=>{await member.clock.install();await button(v,'Lock').click();await button(v,'Unlock').click();await v.locator('[name=master]').fill(master);await button(v,'Unlock').click();await text(v,'Dummy QA site').waitFor();await member.clock.fastForward(181000);await text(v,'Vault locked.').waitFor();await member.clock.resume()});
  await test('Vault delete saved login',member,async()=>{await button(v,'Unlock').click();await v.locator('[name=master]').fill(master);await button(v,'Unlock').click();await text(v,'New QA site').waitFor();await button(v.locator('.vaultRow').filter({hasText:'New QA site'}),'Edit').click();member.once('dialog',d=>d.accept());await button(v,'Delete').click();await text(v,'New QA site').waitFor({state:'detached'})});
 }
 await close(member,'#vaultDialog');await close(member,'#notesDialog');
 await test('Excel template download, filled workbook preview and confirmed import through UI',member,async()=>{
  await button(member,'Import / export').click();const modal=member.locator('#v3Dialog');
  const checks=modal.locator('input[type=checkbox]');for(let i=0;i<await checks.count();i++)await checks.nth(i).uncheck();
  await modal.getByLabel('Bank accounts',{exact:true}).check();
  const download=member.waitForEvent('download');await button(modal,'Download XLSX').click();const f=await download;const file=path.join(process.env.QA_PRIVATE,engine+'-template.xlsx');await f.saveAs(file);const buf=await fs.readFile(file);assert.equal(buf.subarray(0,2).toString(),'PK');
  const filled=path.join(process.env.QA_PRIVATE,engine+'-filled.xlsx');require('node:child_process').execFileSync('python3',[path.join(__dirname,'fill-template.py'),file,filled]);
  await modal.locator('input[type=file]').setInputFiles(filled);await button(modal,'Preview file').click();await modal.getByText(/1 valid rows/).waitFor();
  let rows=await api(member,'/finance/items?module=BANK');assert.ok(!rows.data.some(x=>x.label==='Imported QA UI bank'));
  member.once('dialog',d=>d.accept());await button(modal,'Confirm import valid rows').click();await modal.getByText(/Imported 1 rows/).waitFor();rows=await api(member,'/finance/items?module=BANK');assert.ok(rows.data.some(x=>x.label==='Imported QA UI bank'));await close(member,'#v3Dialog');
 });
 await close(member,'#v3Dialog');
 await test('API connection UI create, masked key, edit, delete',member,async()=>{await button(member,'API connections').click();await button(member,'Add connection').click();const d=member.locator('#v3Dialog');await d.locator('[name=provider]').selectOption('COINGECKO');await d.locator('[name=label]').fill('Dummy UI connection');await d.locator('[name=apiKey]').fill('dummy-provider-api-key-only');await button(d,'Save connection').click();await text(d,'Dummy UI connection · COINGECKO').waitFor();assert.ok(!(await d.innerText()).includes('dummy-provider-api-key-only'));await button(d,'Edit').click();await d.locator('[name=label]').fill('Updated dummy UI connection');await button(d,'Save connection').click();await text(d,'Updated dummy UI connection · COINGECKO').waitFor();member.once('dialog',x=>x.accept());await button(d,'Delete').click();await text(d,'Updated dummy UI connection · COINGECKO').waitFor({state:'detached'});await close(member,'#v3Dialog')});
 await close(member,'#v3Dialog');
 await test('Financial module navigation, data entry forms and mandatory fields',member,async()=>{
  for(const name of ['Stocks','Crypto','Crypto staking','Mutual funds','Loans']){
   await button(member.locator('#financeNav'),name).click();await member.locator('#v3Panel').getByRole('heading',{name,exact:true}).waitFor();
   await member.locator('#v3Panel').getByRole('button',{name:/^Add /}).click();const d=member.locator('#v3Dialog');assert.ok(await d.locator('input[name=label]').evaluate(e=>e.required));assert.ok(await d.locator('.requiredStar').count()>0);await close(member,'#v3Dialog');
  }
 });
 await test('Profile country and currency settings via UI',member,async()=>{
  await button(member,'Profile').click();const d=member.locator('#v3Dialog');await d.locator('[name=country]').fill('AE');await d.locator('[name=currency]').fill('AED');await button(d,'Save profile').click();await d.waitFor({state:'hidden'});const p=await api(member,'/profile');assert.equal(p.data.country,'AE');assert.equal(p.data.currency,'AED');
 });
 await test('Dashboard and native navigation active highlight',member,async()=>{await button(member.locator('#financeNav'),'Bank accounts').click();assert.ok(await button(member.locator('#financeNav'),'Bank accounts').evaluate(e=>e.classList.contains('active')),'Bank accounts not highlighted')});
 await test('Responsive phone viewport and navigation',member,async()=>{await member.setViewportSize({width:390,height:844});await button(member,'Overview').click();await text(member,'Portfolio overview').waitFor();const dimensions=await member.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(dimensions.scroll<=dimensions.width+2,'horizontal overflow');await member.screenshot({path:path.join(output,engine+'-mobile.png'),fullPage:true})});
 await test('No unhandled JS errors',member,async()=>assert.deepEqual(errors,[]));
 await test('Logout UI',member,async()=>{await button(member,'Sign out').click();await button(member,'Sign in').waitFor()});
} catch(e){results.push({status:'BLOCKED',name:'Browser suite could not continue',error:String(e.message).slice(0,600)});console.log('BLOCKED:',e.message)}
finally{if(browser)await browser.close().catch(()=>{});await fs.writeFile(path.join(output,engine+'-ui-results.json'),JSON.stringify(results,null,2));if(results.some(r=>r.status!=='PASS'))process.exitCode=1}
})()
