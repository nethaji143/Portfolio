'use strict';
let moduleSpecs=[], profile=null, activeModule=null, currentSnapshot=null;
const v3=$('v3Panel'), dialogs=$('v3Dialog'), body3=$('v3Body');
function action(text,fn,cls='plain'){const b=el('button',text,cls);b.type='button';b.onclick=async()=>{b.disabled=true;try{$('error').textContent='';await fn();}catch(e){$(dialogs.open?'v3Error':'error').textContent=e.message;}finally{b.disabled=false;}};return b;}
function field3(form,key,label,type='text',required=false,value='',choices=[]){
 const l=el('label');l.append(el('span',label));if(required)l.firstChild.append(el('span',' *','requiredStar'));
 const i=document.createElement(type==='select'?'select':'input');i.name=key;i.required=required;
 if(type==='select'){if(!required){let opt=new Option('Select','');i.add(opt);}for(let c of choices)i.add(new Option(c,c));i.value=value||choices[0]||'';}
 else if(type==='boolean'){i.type='checkbox';i.checked=value===true||value==='true';l.classList.add('check');}
 else{i.type=type==='money'||type==='decimal'||type==='integer'?'number':type;i.value=value??'';if(i.type==='number'){i.min='0';i.step=type==='money'?'.01':type==='integer'?'1':'any';}if(type==='password'){i.autocomplete='off';}}
 l.append(i);form.append(l);return i;
}
function dialog3(title){$('v3Title').textContent=title;body3.replaceChildren();$('v3Error').textContent='';if(!dialogs.open)dialogs.showModal();return body3;}
function formButton(f,text,fn){const b=el('button',text);f.append(b);f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await fn(f);}catch(err){(f.closest('#vaultDialog')?$('vaultError'):$('v3Error')).textContent=err.message;}finally{b.disabled=false;}};}
function inputValues(f){const d={};for(let i of f.elements)if(i.name){if(i.type==='checkbox')d[i.name]=i.checked;else if(i.value.trim()!=='')d[i.name]=i.value.trim();}return d;}
function currencyFormat(v,c){return v===null||v===undefined?'Not recorded':fmt(Number(v),c);}
function displayCalc(calc,c){let row=el('div',undefined,'calcGrid');for(let [key,value] of Object.entries(calc)){if(value===null||value===undefined||typeof value==='boolean')continue;const label=key.replace(/([A-Z])/g,' $1');const isAmount=['currentValue','invested','profitLoss','estimatedMonthlyPayment','estimatedTotalInterest','estimatedTotalRepayment','projectedMaturityValue'].includes(key);const card=el('div',undefined,'miniMetric');card.append(el('small',label),el('strong',isAmount?currencyFormat(value,c):String(value)+(key.endsWith('Percent')?'%':'')));row.append(card);}return row;}
async function startV3(){profile=await api('/profile');moduleSpecs=await api('/finance/modules');$('financeNav').replaceChildren(...moduleSpecs.map(m=>{const btn=action(m.title,()=>{selectPage(btn);return openModule(m)},'navItem');return btn;}));await refreshV3();}
window.startV3=startV3;
window.clearV3=()=>{activeModule=null;profile=null;currentSnapshot=null;v3.replaceChildren();v3.hidden=true;body3.replaceChildren();};
window.showLegacy=()=>{activeModule=null;$('legacyPanel').hidden=false;$('add').hidden=false;};
window.refreshV3=refreshV3;
async function refreshV3(){
 if(!token||!profile)return;
 $('legacyMetrics').hidden=true;
 if(activeModule){await renderModule();return;}
 if(kind!=='ALL'){v3.hidden=true;return;}
 const rev=scopeRevision;const dashboard=await api('/finance/dashboard?scope='+scope);if(rev!==scopeRevision||activeModule||kind!=='ALL')return;
 v3.hidden=false;v3.replaceChildren();
 const header=el('div',undefined,'sectionhead');header.append(el('h2','Portfolio overview'),el('small','Recorded values by currency'));v3.append(header);
 for(let [currency,t] of Object.entries(dashboard.currencies)){
  let group=el('section',undefined,'currencyGroup');group.append(el('h3',currency));let grid=el('div',undefined,'calcGrid');for(let k of ['netWorth','assets','liabilities','BANK','STOCK','CRYPTO','STAKING','FUND','LOAN']){if(t[k]===undefined)continue;let card=el('div',undefined,'miniMetric'+(k==='netWorth'?' heroMetric':''));const labels={netWorth:'Recorded net worth',BANK:'Banks',STOCK:'Stocks',CRYPTO:'Crypto',STAKING:'Staking',FUND:'Mutual funds',LOAN:'Loans'};card.append(el('small',labels[k]||k),el('strong',currencyFormat(t[k],currency)));grid.append(card);}group.append(grid);v3.append(group);}
 if(!Object.keys(dashboard.currencies).length)v3.append(el('p','No financial records yet.','empty'));
 if(dashboard.reminders?.length){let reminders=el('section',undefined,'financeCard');reminders.append(el('h3','Upcoming and overdue'));for(let r of dashboard.reminders)reminders.append(el('p',r.label+' · '+r.owner+' · '+r.kind.replace(/([A-Z])/g,' $1')+' · '+(r.days<0?Math.abs(r.days)+' days overdue':r.days+' days remaining'),'detailsLine'));v3.append(reminders);}
 v3.append(el('p',dashboard.unvaluedItems+' item(s) lack a current value. '+dashboard.notice,'muted'));
 // overview above legacy records
 $('legacyPanel').before(v3);
}
async function openModule(m){$('plannerBtn')?.classList.remove('active');activeModule=m;$('legacyPanel').hidden=true;$('add').hidden=true;$('heading').textContent=m.title;await renderModule();}
async function renderModule(){
 const m=activeModule;if(!m)return;
 const rev=scopeRevision;const rows=await api('/finance/items?scope='+scope+'&module='+m.key);if(rev!==scopeRevision||activeModule!==m)return;
 v3.hidden=false;v3.replaceChildren();const head=el('div',undefined,'sectionhead');head.append(el('h2',m.title),action('Add '+m.title.toLowerCase().replace(/s$/,''),()=>editFinance(m)));v3.append(head);
 if(m.key==='LOAN'||m.key==='STAKING')v3.append(el('p','Due dates appear on each record. Estimates are separate from confirmed balances.','muted'));
 if(!rows.length)v3.append(el('div','No records yet.','empty'));
 for(let item of rows){let card=el('article',undefined,'financeCard');let top=el('div',undefined,'sectionhead');let title=el('div');title.append(el('h3',item.label),el('small',[item.provider,item.owner_name,item.currency,item.source].filter(Boolean).join(' · '),'muted'));top.append(title);if(Number(item.owner_id)===Number(me.id))top.append(action('Edit',()=>editFinance(m,item)));card.append(top);
  let details=el('div',undefined,'detailsLine');for(let f of m.fields){if(item.data[f.key]===undefined)continue;details.append(el('span',f.label+': '+item.data[f.key]));}card.append(details,displayCalc(item.calculated,item.currency),el('small','Updated '+String(item.updated_at),'muted'));v3.append(card);}
}
function editFinance(m,item=null){
 const root=dialog3(item?.id?'Edit '+m.title:'Add '+m.title),form=el('form');root.append(form);
 field3(form,'label',m.label,'text',true,item?.label);field3(form,'provider',m.provider,'text',false,item?.provider);
 for(let f of m.fields)field3(form,f.key,f.label,f.type,f.required,item?.data[f.key],f.choices);
 const payload=()=>{const d=inputValues(form);const label=d.label,provider=d.provider||'';delete d.label;delete d.provider;return {module:m.key,label,provider,data:d};};
 const preview=el('div');form.append(action('Calculate preview',async()=>{if(form.reportValidity()){preview.replaceChildren(displayCalc(await api('/finance/calculate','POST',payload()),item?.currency||profile.currency));}}),preview);
 if(item?.id)form.append(action('Delete',async()=>{if(confirm('Delete this financial record?')){await api('/finance/items/'+item.id,'DELETE');dialogs.close();await refreshV3();}},'danger'));
 formButton(form,'Save',async()=>{await api('/finance/items'+(item?.id?'/'+item.id:''),item?.id?'PUT':'POST',payload());dialogs.close();await refreshV3();});
}
$('profileBtn').onclick=async()=>{try{profile=await api('/profile');let f=el('form');dialog3('Profile & regional settings').append(f,el('p','New records inherit your currency. Existing records retain their original currency. No automatic FX conversion.','muted'));
 for(let [key,label,val] of [['name','Name',profile.name],['email','Email',profile.email],['phone','Phone',profile.phone],['country','ISO country (IN, AE, US)',profile.country],['currency','Currency (INR, AED, USD)',profile.currency]])field3(f,key,label,'text',['name','country','currency'].includes(key),val);
 formButton(f,'Save profile',async()=>{profile=await api('/profile','PUT',inputValues(f));dialogs.close();await start();});}catch(e){$('error').textContent=e.message;}};
async function downloadWorkbook(params){const r=await fetch('/api/workbooks/export?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!r.ok)throw Error('Export failed');const url=URL.createObjectURL(await r.blob());let a=document.createElement('a');a.href=url;a.download='Portfolio-'+params.get('mode')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('workbookBtn').onclick=()=>{let root=dialog3('Excel import & export');root.append(el('h3','Export'),el('p','Choose modules and optional field names. Templates contain headers only. Data export includes only your own records.','muted'));let f=el('form');root.append(f);
 field3(f,'mode','Export type','select',true,'template',['template','data']);
 let checks=el('div');let selected=[];for(let m of moduleSpecs){let cb=document.createElement('input');cb.type='checkbox';cb.checked=true;let lab=el('label',m.title,'check');lab.prepend(cb);checks.append(lab);selected.push([m.key,cb]);}f.append(checks);field3(f,'fields','Optional comma-separated field keys (all if blank)');
 formButton(f,'Download XLSX',async()=>{let p=new URLSearchParams({mode:f.elements.mode.value});let picked=selected.filter(x=>x[1].checked);if(!picked.length)throw Error('Select a module');for(let [key] of picked)p.append('modules',key);for(let k of f.elements.fields.value.split(',').map(x=>x.trim()).filter(Boolean))p.append('fields',k);await downloadWorkbook(p);});
 root.append(el('h3','Import'),el('p','Use exported template; paste values, not formulas. Existing workbook layouts need mapping. Review rows before saving.','muted'));let file=document.createElement('input');file.type='file';file.accept='.xlsx';root.append(file);let preview=el('div');root.append(action('Preview file',async()=>{if(!file.files[0])throw Error('Select XLSX');let fd=new FormData();fd.append('file',file.files[0]);let r=await fetch('/api/workbooks/preview',{method:'POST',headers:{Authorization:'Bearer '+token},body:fd});if(!r.ok)throw Error('Preview failed');let d=await r.json();preview.replaceChildren(el('h3',d.rows.length+' valid rows · '+d.currency));for(let error of d.errors)preview.append(el('p',error,'formError'));for(let i of d.rows)preview.append(el('p',i.module+' · '+i.label+' · '+i.provider+' · '+JSON.stringify(i.data),'detailsLine'));if(d.rows.length)preview.append(action('Confirm import valid rows',async()=>{if(confirm('Import these '+d.rows.length+' rows?')){let result=await api('/workbooks/confirm','POST',{previewId:d.previewId});preview.replaceChildren(el('p','Imported '+result.imported+' rows.'));await refreshV3();}}));}));root.append(preview);
};
async function connections(){const root=dialog3('API connections');root.append(el('p','Free/read-only provider operations. Keep trading and withdrawal permissions off; live availability depends on provider.','muted'),action('Add connection',()=>editConnection()));for(let c of await api('/connections')){let box=el('article',undefined,'financeCard');box.append(el('h3',c.label+' · '+c.provider),el('p',(c.enabled?'Enabled':'Disabled')+' · '+c.status+' · Last sync '+(c.last_sync||'Never')+' · Expiry '+(c.expires_at||'Not reported'),'muted'),el('p',c.last_error||''));box.append(action('Edit',()=>editConnection(c)),action('Delete',async()=>{if(confirm('Delete connection? Revoke it at provider too.')){await api('/connections/'+c.id,'DELETE');await connections();}},'danger'));
  if(c.enabled){if(c.provider==='ZERODHA'){box.append(action('Get login link',async()=>{let d=await api('/connections/'+c.id+'/login-url');let link=el('a','Open Zerodha login');link.href=d.url;link.target='_blank';link.rel='noopener noreferrer';box.append(link);}),action('Authorize request token',()=>{let f=el('form');box.append(f);field3(f,'requestToken','Request token from your registered redirect','password',true);formButton(f,'Authorize',async()=>{await api('/connections/'+c.id+'/authorize','POST',inputValues(f));await connections();});}));}
   if(c.provider==='COINGECKO'){let f=el('form');box.append(f);field3(f,'instrument','CoinGecko coin ID (e.g. bitcoin)','text',true);field3(f,'currency','Fiat currency','text',true,profile.currency);formButton(f,'Fetch price',async()=>{let d=await api('/connections/'+c.id+'/price','POST',inputValues(f));box.append(el('p',currencyFormat(d.price,d.currency)+' · provider timestamp '+(d.providerUpdatedAt?new Date(d.providerUpdatedAt*1000).toISOString():'unknown')));});}
   box.append(action('Test / fetch snapshot',async()=>{let d=await api('/connections/'+c.id+'/sync','POST');let snap=el('div');snap.append(el('p',d.notice,'muted'));for(let row of d.rows){let line=el('div',undefined,'financeCard');line.append(el('strong',row.label+' · '+row.provider),el('p',JSON.stringify(row.data),'muted'),action('Review and add',()=>editFinance(moduleSpecs.find(m=>m.key===row.module),{...row,id:null,currency:profile.currency})));snap.append(line);}box.append(snap);}));
  }root.append(box);}
}
function editConnection(c){let root=dialog3(c?'Edit connection':'Add connection'),f=el('form');root.append(f);let p=field3(f,'provider','Provider','select',true,c?.provider||'ZERODHA',['ZERODHA','BINANCE','COINGECKO']);if(c)p.disabled=true;field3(f,'label','Connection name','text',true,c?.label);field3(f,'apiKey',c?'New API key (blank keeps existing)':'API key','password',!c);field3(f,'apiSecret','API secret (not needed for CoinGecko)','password');field3(f,'enabled','Enabled','boolean',false,c?.enabled??true);formButton(f,'Save connection',async()=>{const d=inputValues(f);d.provider=p.value;await api('/connections'+(c?'/'+c.id:''),c?'PUT':'POST',d);f.reset();await connections();});}
$('connectionsBtn').onclick=()=>connections().catch(e=>$('error').textContent=e.message);
document.querySelectorAll('form [required]').forEach(i=>{let l=i.closest('label');if(l&&!l.querySelector('.requiredStar')){const star=el('span','*','requiredStar');l.insertBefore(star,i);}});
if(token&&me)startV3().catch(e=>$('error').textContent=e.message);
