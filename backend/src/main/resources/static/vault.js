'use strict';
/* Experimental client-side encrypted password vault. UI is styled for the unified Life app. */
let vaultKey=null,vaultSalt=null,vaultRevision=0,vaultEnvelope='',vaultRows=[],vaultTimer=null,vaultGeneration=0;
const vault=$('vaultDialog'),vb=$('vaultBody'),ve=$('vaultError');
const b64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);};
const unb64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
async function derive(password,salt){const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
function lockVault(){vaultGeneration++;clearTimeout(vaultTimer);vaultKey=null;vaultSalt=null;vaultRows=[];vaultRevision=0;vaultEnvelope='';vb.replaceChildren();ve.textContent='';if(vault.open)vb.append(vaultEl('p',tr('Vault locked.')),vaultAction(tr('Unlock'),unlockForm));}
function touchVault(){clearTimeout(vaultTimer);if(vaultKey)vaultTimer=setTimeout(lockVault,180000);}
vault.addEventListener('pointerdown',touchVault);vault.addEventListener('keydown',touchVault);vault.addEventListener('close',lockVault);document.addEventListener('visibilitychange',()=>{if(document.hidden&&vaultKey)lockVault();});
window.addEventListener('pagehide',lockVault);
window.lockVault=lockVault;

function vaultEl(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function vaultField(form,key,label,type='text',required=false,value=''){
  const l=vaultEl('label');l.append(vaultEl('span',tr(label)));
  if(required)l.firstChild.append(vaultEl('span',' *','requiredStar'));
  const i=document.createElement('input');i.name=key;i.type=type;i.required=required;i.autocomplete='off';if(value!==undefined&&value!==null)i.value=value;
  l.append(i);form.append(l);return i;
}
function vaultValues(form){const d={};for(const i of form.elements)if(i.name){if(i.type==='checkbox')d[i.name]=i.checked;else if(i.value.trim()!=='')d[i.name]=i.value.trim();}return d;}
function vaultFormButton(form,text,fn){
  const b=vaultEl('button',tr(text),'primary');b.type='submit';form.append(b);
  form.onsubmit=async e=>{e.preventDefault();b.disabled=true;ve.textContent='';try{await fn();}catch(err){ve.textContent=tr(err.message);}finally{b.disabled=false;}};
}
function vaultAction(text,fn,cls=''){
  const b=vaultEl('button',tr(text),cls);b.type='button';
  b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){ve.textContent=tr(e.message);}finally{b.disabled=false;}};
  return b;
}
async function unlockForm(){
  lockVault();vb.replaceChildren();ve.textContent='';
  if(!window.isSecureContext||!crypto.subtle){vb.append(vaultEl('p',tr('Requires localhost or trusted HTTPS.')));return;}
  const status=await api('/vault/status');if(!status.enabled){vb.append(vaultEl('p',tr('Experimental password vault disabled. Enable only for testing with dummy credentials until independent security review.')));return;}
  const saved=await api('/vault');const generation=vaultGeneration,session=token;
  const f=vaultEl('form');vb.append(vaultEl('p',tr('Experimental: use dummy credentials only. Your master password cannot be recovered.'),'muted'),f);
  const pw=vaultField(f,'master',saved.envelope?'Master password':'Create master password (12+ characters)','password',true);pw.minLength=12;pw.maxLength=256;
  if(!saved.envelope)vaultField(f,'confirm','Repeat master password','password',true);
  vaultFormButton(f,saved.envelope?'Unlock':'Create vault',async()=>{
    const password=pw.value;if(password.length<12||(!saved.envelope&&password!==f.elements.confirm.value))throw Error(tr('Passwords must match and contain 12+ characters'));
    f.reset();try{
      let env=saved.envelope?JSON.parse(saved.envelope):null;
      let salt=env?unb64(env.salt):crypto.getRandomValues(new Uint8Array(16));
      let key=await derive(password,salt);let rows=[];
      if(env){if(env.v!==1)throw Error();let decoded=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(env.iv)},key,unb64(env.ciphertext));rows=JSON.parse(new TextDecoder().decode(decoded));if(!Array.isArray(rows))throw Error();}
      if(generation!==vaultGeneration||token!==session||!vault.open)return;
      vaultKey=key;vaultSalt=salt;vaultRevision=saved.revision;vaultEnvelope=saved.envelope;vaultRows=rows;if(!env)await persistVault([]);showVault();
    }catch(e){lockVault();ve.textContent=tr('Unlock failed, or vault changed. Retry with your master password.');}
  });
}
async function persistVault(rows){
  if(!vaultKey)throw Error(tr('Vault locked'));
  const generation=vaultGeneration,iv=crypto.getRandomValues(new Uint8Array(12)),key=vaultKey,salt=vaultSalt,revision=vaultRevision;
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(rows)));
  if(generation!==vaultGeneration)throw Error(tr('Vault locked'));
  const envelope=JSON.stringify({v:1,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(ciphertext))});
  const saved=await api('/vault','PUT',{revision,envelope});if(generation!==vaultGeneration)return;
  vaultRows=rows;vaultRevision=saved.revision;vaultEnvelope=saved.envelope;touchVault();
}
function securePassword(){const chars='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*+-=?';let out='';while(out.length<24){for(let x of crypto.getRandomValues(new Uint8Array(32)))if(x<Math.floor(256/chars.length)*chars.length&&out.length<24)out+=chars[x%chars.length];}return out;}
function csvRows(s){
  let rows=[],row=[],field='',quoted=false;
  for(let i=0;i<s.length;i++){let c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){field+='"';i++;}else quoted=false;}else field+=c;}else if(c==='"'&&!field)quoted=true;else if(c===','){row.push(field);field='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}
  if(quoted)throw Error(tr('Unclosed CSV quote'));if(field||row.length){row.push(field);rows.push(row);}return rows;
}
function editVault(item=null){
  if(!vaultKey)return;vb.replaceChildren();let f=vaultEl('form');vb.append(f);
  for(const [key,label,type,required] of [['name','Website name','text',true],['url','Website URL','url',false],['username','Username / email','text',false],['password','Password','password',true],['note','Secure note','text',false]])vaultField(f,key,label,type,required,item?.[key]??'');
  f.append(vaultAction(tr('Generate password'),()=>{f.elements.password.value=securePassword();}));
  vaultFormButton(f,'Encrypt & save',async()=>{
    let d=vaultValues(f);d.password=f.elements.password.value;d.id=item?.id||crypto.randomUUID();
    if(Object.values(d).some(x=>String(x).length>8000))throw Error(tr('Field too long'));
    let rows=vaultRows.filter(x=>x.id!==d.id).concat(d);await persistVault(rows);if(vaultKey)showVault();
  });
  if(item)f.append(vaultAction(tr('Delete'),async()=>{if(confirm(tr('Delete this saved login?'))){await persistVault(vaultRows.filter(x=>x.id!==item.id));if(vaultKey)showVault();}},'danger'));
  f.append(vaultAction(tr('Cancel'),showVault,'ghost'));
}
function showVault(){
  if(!vaultKey)return;touchVault();vb.replaceChildren();ve.textContent='';
  let controls=vaultEl('div',undefined,'vaultControls');
  controls.append(vaultAction(tr('Add login'),()=>editVault()),vaultAction(tr('Lock'),lockVault,'ghost'),vaultAction(tr('Encrypted export'),()=>{
    let url=URL.createObjectURL(new Blob([vaultEnvelope],{type:'application/json'}));let a=document.createElement('a');a.href=url;a.download='Portfolio-vault.encrypted.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }));
  vb.append(controls);
  let search=document.createElement('input');search.type='search';search.className='vaultSearch';search.placeholder='Search website or username';search.setAttribute('aria-label','Search website or username');vb.append(search);
  let list=vaultEl('div');vb.append(list);
  function render(){list.replaceChildren();for(let row of vaultRows.filter(x=>[x.name,x.url,x.username].join(' ').toLowerCase().includes(search.value.toLowerCase()))){
    let line=vaultEl('div',undefined,'vaultRow');let label=vaultEl('strong',row.name);
    line.append(label,vaultEl('span',row.username||'','muted'),
      vaultAction(tr('Copy password'),async()=>{await navigator.clipboard.writeText(row.password);ve.textContent=tr('Copied. Clear clipboard after use.');}),
      vaultAction(tr('Edit'),()=>editVault(row)));
    list.append(line);
  }}
  search.oninput=render;render();
  let file=document.createElement('input');file.type='file';file.accept='.csv';vb.append(vaultEl('h3',tr('Import Chrome / Google Password Manager CSV')),vaultEl('p',tr('Plaintext CSV stays in this browser. Delete the exported file securely after importing.'),'muted'),file);
  const preview=vaultEl('div');vb.append(preview);
  vb.append(vaultAction(tr('Preview CSV'),async()=>{
    if(!file.files[0]||file.files[0].size>1_000_000)throw Error(tr('Select CSV under 1 MB'));
    const raw=await file.files[0].text();file.value='';
    let rows=csvRows(raw.replace(/^\uFEFF/,''));let headers=rows.shift()?.map(s=>s.trim().toLowerCase())||[];
    if(!headers.includes('url')||!headers.includes('username')||!headers.includes('password'))throw Error(tr('Expected Chrome CSV headers'));
    let known=new Set(vaultRows.map(x=>x.url+'|'+x.username)),incoming=[];
    for(let r of rows){let get=k=>r[headers.indexOf(k)]||'';if(!get('password')||!get('url'))continue;let id=get('url')+'|'+get('username');if(known.has(id))continue;known.add(id);incoming.push({id:crypto.randomUUID(),name:get('name')||get('url'),url:get('url'),username:get('username'),password:get('password'),note:get('note')});}
    preview.replaceChildren(vaultEl('p',msg('%1 new logins; duplicates skipped.',incoming.length)));
    for(let x of incoming)preview.append(vaultEl('p',x.name+' · '+x.username));
    preview.append(vaultAction(tr('Confirm encrypted import'),async()=>{await persistVault(vaultRows.concat(incoming));if(vaultKey)showVault();}));
  }));
}
async function openVault(){
  if(!vault||typeof vault.showModal!=='function')return;
  if(!vault.open)vault.showModal();
  try{await unlockForm();}catch(e){ve.textContent=tr(e.message);}
}
window.openVault=openVault;
