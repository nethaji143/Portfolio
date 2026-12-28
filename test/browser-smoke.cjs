// Requires Playwright + Chromium; run against a disposable test environment only.
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const dialog=page.locator('#dialog');
  const primary=name=>page.locator('#primaryNav').getByRole('button',{name,exact:true});
  const secondary=name=>page.locator('#subNav').getByRole('button',{name,exact:true});
  const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
  await page.goto(process.env.PORTFOLIO_TEST_URL||'http://127.0.0.1:18080');
  await page.locator('#loginForm [name=username]').fill('admin');await page.locator('#loginForm [name=password]').fill(process.env.PORTFOLIO_TEST_ADMIN_PASSWORD);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.locator('#primaryNav button').first().waitFor();
  try{await dialog.waitFor({state:'visible',timeout:1500});const start=button(dialog,'Start my planner');if(await start.count()){await start.click();await dialog.waitFor({state:'hidden'})}}catch{}
  // Money module: add a bank account and verify the live calculation preview.
  await primary('Money').click();
  await secondary('Bank accounts').click();
  await page.locator('#view').getByRole('heading',{name:'Bank accounts',exact:true}).waitFor();
  await button(page.locator('#view'),'Add bank account').click();
  await dialog.locator('[name=label]').fill('Browser test bank');
  await dialog.locator('[name=balance]').fill('1234.50');
  await button(dialog,'Calculate preview').click();
  await dialog.locator('.calcGrid').getByText(/1,234.50/).first().waitFor();
  await button(dialog,'Save').click();
  await dialog.waitFor({state:'hidden'});
  await page.locator('#view').getByText('Browser test bank',{exact:true}).waitFor();
  // Study & reports keeps the legacy planner tabs and task creation.
  await primary('Workspace').click();
  await secondary('Study & reports').click();
  await page.locator('.plannerTabs').getByRole('button',{name:'Tasks',exact:true}).click();
  await button(page.locator('#view'),'+ New task').click();
  await dialog.locator('[name=title]').fill('Browser planner task');
  await dialog.locator('[name=dueDate]').fill(new Date().toISOString().slice(0,10));
  await button(dialog,'Save').click();
  await dialog.waitFor({state:'hidden'});
  await page.locator('#view .financeCard').filter({hasText:'Browser planner task'}).waitFor();
  await page.locator('.plannerTabs').getByRole('button',{name:'Calendar',exact:true}).click();
  await page.locator('#view').getByRole('heading',{name:'Calendar',exact:true}).waitFor();
  // Merged Notebook: auto-save and link a note to the old planner task.
  await primary('Notebook').click();
  await secondary('Notebook').click();
  const created=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/notes'&&r.request().method()==='POST'&&r.ok());
  await button(page.locator('#view'),'New note').click();
  await page.locator('.notes .title').fill('Planner linked note');
  await page.locator('.notes textarea').fill('A note linked to a planner task.');
  await created;
  await page.locator('#noteState').filter({hasText:'Saved ✓'}).waitFor({timeout:8000});
  const plannerTaskId=await page.evaluate(async()=>{const t=sessionStorage.getItem('portfolio_token');const r=await fetch('/api/planner/tasks',{headers:{Authorization:'Bearer '+t}});return (await r.json()).find(x=>x.title==='Browser planner task').id;});
  await page.locator('.notes select[name=task_id]').selectOption(String(plannerTaskId));
  await page.locator('#noteState').filter({hasText:'Saved ✓'}).waitFor({timeout:8000});
  await page.waitForFunction(async id=>{const t=sessionStorage.getItem('portfolio_token');const r=await fetch('/api/notes',{headers:{Authorization:'Bearer '+t}});const n=(await r.json()).find(x=>x.title==='Planner linked note');return n?.task_id===Number(id)},plannerTaskId);
  // Password vault: create, encrypt, save, lock and unlock with client-side crypto.
  await button(page.locator('#view'),'Password vault').click();
  await page.locator('#vaultDialog [name=master]').fill('dummy master passphrase test');
  await page.locator('#vaultDialog [name=confirm]').fill('dummy master passphrase test');
  await page.getByRole('button',{name:'Create vault'}).click();
  await page.getByRole('button',{name:'Add login'}).click();
  await page.locator('#vaultDialog [name=name]').fill('Dummy site');
  await page.locator('#vaultDialog [name=password]').fill('dummy-never-real');
  await page.getByRole('button',{name:'Encrypt & save'}).click();
  await page.locator('#vaultDialog').getByText('Dummy site',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Lock',exact:true}).click();
  await page.getByRole('button',{name:'Unlock',exact:true}).click();
  await page.locator('#vaultDialog [name=master]').fill('dummy master passphrase test');
  await page.getByRole('button',{name:'Unlock',exact:true}).click();
  await page.locator('#vaultDialog').getByText('Dummy site',{exact:true}).waitFor();
  const encrypted=await page.evaluate(async()=>{const t=sessionStorage.getItem('portfolio_token');return await(await fetch('/api/vault',{headers:{Authorization:'Bearer '+t}})).text()});
  assert.ok(!encrypted.includes('dummy-never-real'));assert.ok(!encrypted.includes('Dummy site'));assert.deepEqual(errors,[]);
  console.log('PASS: unified login/tabs, bank create/calculation, Study & reports task/calendar, Notebook auto-save/link, dummy vault encryption, lock/reopen, no plaintext in API, no JS errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
