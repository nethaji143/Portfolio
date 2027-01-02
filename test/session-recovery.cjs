'use strict';
// Real browser + app scripts, with a disposable API fixture. Never use a real account/token.
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE);
const assert=require('node:assert/strict'),{randomBytes}=require('node:crypto');
const engine=process.argv[2]||'chromium',impl={chromium,webkit}[engine];
const base=process.env.PORTFOLIO_TEST_URL;
const url=new URL('/#work',base).href;
const labels={
 en:{retry:'Retry',signOut:'Sign out',heading:'Could not open your workspace'},
 hi:{retry:'फिर कोशिश करें',signOut:'साइन आउट',heading:'आपका कार्यक्षेत्र नहीं खुल सका'},
 es:{retry:'Reintentar',signOut:'Cerrar sesión',heading:'No se pudo abrir tu espacio de trabajo'}
};
let browser,failed=0,passed=0;
async function scenario(name,lang,fn){
 const context=await browser.newContext({viewport:{width:320,height:800},locale:'en-US',serviceWorkers:'block'});
 try{
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  const fixture={fault:null,requests:[],unexpected:0,badAuth:0,logins:0};
  const dummyToken=randomBytes(32).toString('hex');
  await page.route('**/api/**',async route=>{
   const req=route.request(),endpoint=new URL(req.url()).pathname,method=req.method();
   fixture.requests.push({endpoint,method});
   if(endpoint==='/api/signup')return route.fulfill({json:{email:false,client:'',redirect:''}});
   if(endpoint==='/api/login'&&method==='POST'){
    fixture.logins++;
    return route.fulfill({json:{token:dummyToken}});
   }
   if(await req.headerValue('authorization')!=='Bearer '+dummyToken){
    fixture.badAuth++;
    return route.fulfill({status:401,json:{error:'Sign in'}});
   }
   if(fixture.fault?.endpoint===endpoint){
    if(fixture.fault.status==='network')return route.abort('failed');
    return route.fulfill({status:fixture.fault.status,json:{error:'Synthetic request failure'}});
   }
   if(endpoint==='/api/me')return route.fulfill({json:{id:1,name:'Synthetic QA owner',admin:false}});
   if(endpoint==='/api/profile')return route.fulfill({json:{name:'Synthetic QA owner',currency:'INR'}});
   if(endpoint==='/api/planner/state'&&method==='GET'){
    return route.fulfill({json:{version:1,data:JSON.stringify({lang,onboarded:true,name:'Synthetic QA owner',currency:'INR',
     tasks:[{id:'qa-task',title:'Synthetic private task',cat:'work',date:'2027-01-01',done:false,priority:'Medium',projectId:''}]})}});
   }
   if(endpoint==='/api/logout'&&method==='POST')return route.fulfill({json:{ok:true}});
   fixture.unexpected++;
   return route.fulfill({status:500,json:{error:'Unexpected fixture request'}});
  });
  const sameToken=()=>page.evaluate(expected=>sessionStorage.getItem('portfolio_token')===expected,dummyToken);
  const rendered=()=>page.locator('#view[data-rendered-route="work"]').waitFor();
  const privateTask=page.getByText('Synthetic private task',{exact:true});
  const recover=async()=>{
   // Accept either the old login failure or the new recovery panel as the
   // settled state, so the unpatched source fails on the token assertion.
   await page.waitForFunction(()=>{
    const retry=document.getElementById('retrySession');
    return !document.getElementById('login').hidden&&document.getElementById('app').hidden&&
     (!!document.getElementById('loginError').textContent.trim()||
      (retry&&!document.getElementById('sessionRecovery').hidden&&!retry.hidden));
   });
   assert.ok(await sameToken(),'Startup failure discarded the existing session token');
   const panel=page.locator('#sessionRecovery');
   await panel.getByRole('heading',{name:labels[lang].heading,exact:true}).waitFor();
   await panel.getByRole('button',{name:labels[lang].retry,exact:true}).waitFor();
   await panel.getByRole('button',{name:labels[lang].signOut,exact:true}).waitFor();
   assert.equal(await page.locator('#loginForm').isVisible(),false,'Sign-in form visible during session recovery');
   assert.ok(await page.evaluate(()=>!Life.data&&!Life.profile&&!document.querySelector('#view').childElementCount),
    'Private workspace data left available during recovery');
   assert.equal(await page.locator('html').getAttribute('lang'),lang,'Recovery did not use the selected planner language');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Recovery overflows at 320px');
   for(const b of await panel.getByRole('button').all()){
    const box=await b.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44,'Recovery action smaller than 44px');
   }
  };
  const signedOut=async()=>{
   await page.waitForFunction(()=>!sessionStorage.getItem('portfolio_token')&&
    !document.getElementById('login').hidden&&!document.getElementById('loginForm').hidden&&document.getElementById('app').hidden);
   assert.equal(await page.locator('#sessionRecovery').isVisible(),false);
   assert.ok(await page.evaluate(()=>!Life.data&&!Life.profile&&!document.querySelector('#view').childElementCount),
    'Private workspace data left available after sign-out');
  };
  await page.goto(url);
  await page.locator('#loginForm [name=username]').fill('dummy-qa');
  await page.locator('#loginForm [name=password]').fill('dummy-password-only');
  await page.locator('#loginForm button[type=submit]').click();
  await rendered();await privateTask.waitFor();
  assert.ok(await sameToken(),'Initial sign-in did not store the synthetic session');
  await fn({page,fixture,recover,sameToken,rendered,privateTask,signedOut});
  assert.equal(fixture.logins,1,'Recovery unexpectedly submitted another login');
  assert.equal(fixture.badAuth,0,'An authenticated request did not carry the original synthetic token');
  assert.equal(fixture.unexpected,0,'Unexpected API request during recovery');
  console.log('PASS:',name);passed++;
 }catch(e){console.error('FAIL:',name,e.message);failed++}
 finally{await context.close()}
}
(async()=>{
 try{
  browser=await impl.launch({headless:true,executablePath:engine==='chromium'?process.env.QA_CHROMIUM_PATH:undefined});
  for(const [lang,endpoint,status] of [['en','/api/me','network'],['hi','/api/planner/state',503],['es','/api/profile',500]]){
   await scenario(lang+' startup '+status+' at '+endpoint+' retains session and retries safely',lang,async({page,fixture,recover,sameToken,rendered,privateTask})=>{
    fixture.fault={endpoint,status};
    await page.reload();await recover();
    const before=fixture.requests.filter(r=>r.endpoint===endpoint).length;
    // Keyboard activation also verifies access to the explicit Retry action.
    const retry=page.locator('#retrySession');
    await retry.focus();await page.keyboard.press('Enter');await recover();
    assert.equal(fixture.requests.filter(r=>r.endpoint===endpoint).length,before+1,'Retry did not make exactly one fresh request');
    fixture.fault=null;
    await retry.click();await rendered();await privateTask.waitFor();
    assert.ok(await sameToken(),'Retry replaced or removed the original session');
    assert.equal(new URL(page.url()).hash,'#work','Retry lost the deep link');
    assert.equal(await page.locator('#sessionRecovery').isVisible(),false);
    assert.equal(fixture.requests.filter(r=>r.method==='POST').length,1,'Retry replayed a write');
   });
  }
  await scenario('Explicit sign-out clears local session even when logout request fails','en',async({page,fixture,recover,signedOut})=>{
   fixture.fault={endpoint:'/api/me',status:'network'};
   await page.reload();await recover();
   fixture.fault={endpoint:'/api/logout',status:'network'};
   const attempted=page.waitForRequest(r=>new URL(r.url()).pathname==='/api/logout'&&r.method()==='POST');
   await page.locator('#signOutSession').click();await attempted;await signedOut();
   await page.reload();await signedOut();
  });
  await scenario('401 on initial page load still signs out','en',async({page,fixture,signedOut})=>{
   fixture.fault={endpoint:'/api/me',status:401};
   const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/me'&&r.status()===401);
   await page.reload();await response;await signedOut();
  });
  await scenario('401 on retry after a temporary failure still signs out','es',async({page,fixture,recover,signedOut})=>{
   fixture.fault={endpoint:'/api/profile',status:503};
   await page.reload();await recover();
   fixture.fault={endpoint:'/api/profile',status:401};
   await page.locator('#retrySession').click();await signedOut();
  });
  console.log(engine+': '+passed+' passed, '+failed+' failed');
  if(failed)process.exitCode=1;
 }finally{if(browser)await browser.close()}
})().catch(e=>{console.error(engine+' blocked:',e.message);process.exitCode=1});
