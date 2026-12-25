// Requires Playwright + Chromium; run against a disposable test environment only.
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.PORTFOLIO_TEST_URL||'http://127.0.0.1:18080');
  await page.locator('#loginForm [name=username]').fill('admin');await page.locator('#loginForm [name=password]').fill(process.env.PORTFOLIO_TEST_ADMIN_PASSWORD);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.locator('#financeNav').getByRole('button',{name:'Bank accounts'}).click();
  await page.locator('#v3Panel').getByRole('button',{name:'Add bank account'}).click();
  await page.locator('#v3Dialog [name=label]').fill('Browser test bank');
  await page.locator('#v3Dialog [name=balance]').fill('1234.50');
  await page.getByRole('button',{name:'Calculate preview'}).click();
  await page.locator('#v3Dialog').getByText(/1,234.50/).waitFor();
  await page.locator('#v3Dialog').getByRole('button',{name:'Save',exact:true}).click();
  await page.getByText('Browser test bank',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Notes',exact:true}).click();
  await page.getByRole('button',{name:'Password vault',exact:true}).click();
  await page.locator('#vaultDialog [name=master]').fill('dummy master passphrase test');
  await page.locator('#vaultDialog [name=confirm]').fill('dummy master passphrase test');
  await page.getByRole('button',{name:'Create vault'}).click();
  await page.getByRole('button',{name:'Add login'}).click();
  await page.locator('#vaultDialog [name=name]').fill('Dummy site');
  await page.locator('#vaultDialog [name=password]').fill('dummy-never-real');
  await page.getByRole('button',{name:'Encrypt & save'}).click();
  await page.getByText('Dummy site',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Lock',exact:true}).click();
  await page.getByRole('button',{name:'Unlock',exact:true}).click();
  await page.locator('#vaultDialog [name=master]').fill('dummy master passphrase test');
  await page.getByRole('button',{name:'Unlock',exact:true}).click();
  await page.getByText('Dummy site',{exact:true}).waitFor();
  const encrypted=await page.evaluate(async()=>{const t=sessionStorage.getItem('portfolio_token');return await(await fetch('/api/vault',{headers:{Authorization:'Bearer '+t}})).text()});
  assert.ok(!encrypted.includes('dummy-never-real'));assert.ok(!encrypted.includes('Dummy site'));assert.deepEqual(errors,[]);
  console.log('PASS: browser login, bank create/calculation, dummy vault encryption, lock/reopen, no plaintext in API, no JS errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
