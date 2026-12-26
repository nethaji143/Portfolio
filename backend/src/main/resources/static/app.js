'use strict';
const $=id=>document.getElementById(id), kinds={INVESTMENT:'Investment',RECEIVABLE:'Money to receive',PAYABLE:'Money to repay',ASSET:'Other asset'}, fmt=(n,c='INR')=>new Intl.NumberFormat('en-IN',{style:'currency',currency:c,maximumFractionDigits:2}).format(n);
let token=sessionStorage.getItem('portfolio_token'), me=null, entries=[], scope='mine', kind='ALL', editing=null;
async function api(path,method='GET',body){const ownerToken=token;let r=await fetch('/api'+path,{method,cache:'no-store',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(ownerToken!==token)throw Error('Session changed.');if(!r.ok){if(r.status===401&&path!='/login'){token=null;sessionStorage.removeItem('portfolio_token');showLogin();}throw Error(({400:'Check the information entered.',401:'Invalid credentials or session expired.',403:'Permission denied.',404:'Record not found.',409:'Conflicting changes. Refresh and retry.',429:'Too many attempts. Try again later.'})[r.status]||'Request failed (HTTP '+r.status+'). Please retry.');}return r.json();}
function el(tag,txt,cl){let e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cl)e.className=cl;return e;}
function selectPage(page){
 document.querySelectorAll('nav [data-kind], #financeNav button').forEach(x=>{
   x.classList.toggle('active',x===page);
   if(x===page)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');
 });
 $('error').textContent='';
}
let scopeRevision=0;
function showLogin(){
 scopeRevision++;scope='mine';kind='ALL';editing=null;
 $('mine').classList.add('selected');$('family').classList.remove('selected');
 $('search').value='';$('heading').textContent='Overview';
 $('legacyPanel').hidden=false;$('add').hidden=false;
 selectPage(document.querySelector('[data-kind="ALL"]'));
 resetNotes();entries=[];me=null;$('records').replaceChildren();$('members').replaceChildren();$('entryForm').reset();$('memberForm').reset();document.querySelectorAll("dialog[open]").forEach(d=>d.close());if(window.clearV3)window.clearV3();$('app').hidden=true;$('login').hidden=false;}
async function start(){me=await api('/me');$('login').hidden=true;$('app').hidden=false;$('greeting').textContent='Welcome, '+me.name;$('memberForm').hidden=!me.admin;await load();if(window.startV3)await window.startV3();}
async function load(){const rev=scopeRevision,data=await api('/entries?scope='+scope);if(rev===scopeRevision){entries=data;render();}}
function render(){let sum=k=>entries.filter(e=>e.kind===k).reduce((n,e)=>n+Number(e.amount),0);let i=sum('INVESTMENT'),r=sum('RECEIVABLE'),p=sum('PAYABLE');$('net').textContent=fmt(i+r+sum('ASSET')-p);$('invest').textContent=fmt(i);$('receive').textContent=fmt(r);$('pay').textContent=fmt(p);
let q=$('search').value.toLowerCase();let list=entries.filter(e=>(kind==='ALL'||e.kind===kind)&&[e.title,e.platform,e.owner_name,e.notes].join(' ').toLowerCase().includes(q));$('recordCount').textContent=list.length+' records · '+(scope==='mine'?'Your private workspace':'Records visible under your family permissions');let root=$('records');root.replaceChildren();if(!list.length){root.append(el('div','No manual records here. Bank accounts and holdings appear in their own sections.','empty'));return;}for(let e of list){let row=el('div',undefined,'record');row.append(el('div',{'INVESTMENT':'↗','RECEIVABLE':'↓','PAYABLE':'↑','ASSET':'◆'}[e.kind],'symbol'));let info=el('div');info.append(el('strong',e.title),el('div',[e.platform,e.owner_name,e.shared?'Legacy shared marker':'',e.due_date?'Due '+e.due_date:''].filter(Boolean).join(' · '),'muted'));row.append(info,el('div',kinds[e.kind],'category muted'),el('div',fmt(e.amount,e.currency||'INR'),'money'));if(e.owner_id===me.id){let b=el('button','Edit');b.onclick=()=>openEntry(e);row.append(b);}root.append(row);}}
function openEntry(e){editing=e?.id||null;let f=$('entryForm');f.reset();$('entryHeading').textContent=e?'Edit record':'Add record';$('delete').hidden=!e;f.querySelector('.formError').textContent='';if(e){for(let k of ['kind','title','platform','amount','invested','notes'])f.elements[k].value=e[k]??'';f.elements.dueDate.value=e.due_date??'';f.elements.shared.checked=e.shared;}else f.elements.kind.value=kind==='ALL'?'INVESTMENT':kind;$('entryDialog').showModal();}
$('loginForm').onsubmit=async e=>{e.preventDefault();$('loginError').textContent='';try{let d=Object.fromEntries(new FormData(e.target));let r=await api('/login','POST',d);token=r.token;sessionStorage.setItem('portfolio_token',token);e.target.reset();await start();}catch(x){$('loginError').textContent=x.message;}};
$('logout').onclick=async()=>{try{await api('/logout','POST');}catch{}token=null;sessionStorage.removeItem('portfolio_token');entries=[];showLogin();};
$('entryForm').onsubmit=async e=>{e.preventDefault();let f=e.target,d=Object.fromEntries(new FormData(f));d.shared=f.elements.shared.checked;d.dueDate=d.dueDate||null;d.invested=d.invested||null;try{await api('/entries'+(editing?'/'+editing:''),editing?'PUT':'POST',d);$('entryDialog').close();await load();if(window.refreshV3)await window.refreshV3();}catch(x){f.querySelector('.formError').textContent=x.message;}};
$('delete').onclick=async()=>{if(!confirm('Delete this record permanently?'))return;try{await api('/entries/'+editing,'DELETE');$('entryDialog').close();await load();if(window.refreshV3)await window.refreshV3();}catch(x){$('entryForm').querySelector('.formError').textContent=x.message;}};
$('add').onclick=()=>openEntry(null);$('search').oninput=render;
document.querySelectorAll('nav [data-kind]').forEach(b=>b.onclick=()=>{selectPage(b);kind=b.dataset.kind;$('heading').textContent=b.textContent;if(window.showLegacy)window.showLegacy();render();if(window.refreshV3)window.refreshV3().catch(e=>$('error').textContent=e.message);});
for(let s of ['mine','family'])$(s).onclick=async()=>{const rev=++scopeRevision;scope=s;entries=[];$('records').replaceChildren();$('recordCount').textContent='';$('v3Panel').replaceChildren();$('error').textContent='';for(let t of ['mine','family'])$(t).classList.toggle('selected',t===s);try{await load();if(rev!==scopeRevision)return;if(window.refreshV3)await window.refreshV3();}catch(x){$('error').textContent=x.message;}};
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
async function listMembers(){let data=await api('/members');$('members').replaceChildren(...data.map(m=>{let box=el('div');box.append(el('strong',m.display_name+' · '+m.username+(m.admin?' · Admin':'')));if(me.admin&&!m.admin){let view=document.createElement('input');view.type='checkbox';view.checked=m.family_view;let block=document.createElement('input');block.type='checkbox';block.checked=m.blocked;let v=el('label','Can view family finances','check'),b=el('label','Block login','check');v.prepend(view);b.prepend(block);let save=el('button','Save permissions');save.type='button';
 const status=el('p','');status.setAttribute('role','status');
 view.onchange=block.onchange=()=>status.textContent='';
 save.onclick=async()=>{
   save.disabled=view.disabled=block.disabled=true;
   status.textContent='Saving…';
   try{
     await api('/members/'+m.id+'/permissions','PUT',{familyView:view.checked,blocked:block.checked});
     status.textContent='Permissions saved.';
   }catch(e){status.textContent=e.message;}
   finally{save.disabled=view.disabled=block.disabled=false;}
 };
 box.append(v,b,save,status);}return box;}));}
$('familyBtn').onclick=async()=>{try{$('error').textContent='';await listMembers();$('memberDialog').showModal();}catch(x){$('error').textContent=x.message;}};
$('memberForm').onsubmit=async e=>{e.preventDefault();try{await api('/members','POST',Object.fromEntries(new FormData(e.target)));e.target.reset();await listMembers();}catch(x){e.target.querySelector('.formError').textContent=x.message;}};
let personalNotes = [];
let plannerLinks = {tasks:[],topics:[],goals:[]};
let selectedNote = null;
let notesBusy = false;

function resetNotes() {
 const dialog = $('notesDialog');
 if (dialog.open) dialog.close();
 personalNotes = [];
 selectedNote = null;
 $('noteForm').reset();
 plannerLinks={tasks:[],topics:[],goals:[]};
 $('noteForm').hidden = true;
 $('noteSearch').value = '';
 $('notesError').textContent = '';
 $('noteList').replaceChildren();
}

function renderNotes() {
 const query = $('noteSearch').value.trim().toLowerCase();
 const matches = personalNotes.filter(note =>
  [note.title, note.body].some(value => value.toLowerCase().includes(query))
 );
 const buttons = matches.map(note => {
  const label = note.title || note.body.trim().split(/\r?\n/)[0].slice(0, 80) || 'Untitled';
  const button = el('button', (note.pinned ? 'Pinned · ' : '') + label);
  button.type = 'button';
  button.onclick = () => editNote(note);
  return button;
 });
 $('noteList').replaceChildren(...(buttons.length ? buttons : [el('p', 'No matching notes.')]));
}

function editNote(note) {
 if (notesBusy) return;
 selectedNote = note;
 const form = $('noteForm');
 form.reset();
 form.elements.title.value = note?.title ?? '';
 form.elements.body.value = note?.body ?? '';
 form.elements.pinned.checked = note?.pinned ?? false;
 for(const [key,items,label,source] of [['taskId',plannerLinks.tasks,'title','task_id'],['topicId',plannerLinks.topics,'name','topic_id'],['goalId',plannerLinks.goals,'title','goal_id']]){const select=form.elements[key];select.replaceChildren(new Option('None',''),...items.map(item=>new Option(item[label],String(item.id))));select.value=note?.[source]!=null?String(note[source]):'';}
 $('deleteNote').hidden = !note;
 $('notesError').textContent = '';
 form.hidden = false;
 form.elements.title.focus();
}

async function loadNotes() {
 const session = token;
 const [result,tasks,topics,goals] = await Promise.all([api('/notes'),api('/planner/tasks'),api('/planner/topics'),api('/planner/goals')]);
 if (session !== token || !$('notesDialog').open) return;
 personalNotes = result; plannerLinks={tasks,topics,goals};
 renderNotes();
}

async function performNoteAction(action) {
 if (notesBusy) return;
 notesBusy = true;
 const form = $('noteForm');
 for (const field of form.elements) field.disabled = true;
 $('notesError').textContent = '';
 try {
  await action();
 } catch (error) {
  if ($('notesDialog').open) $('notesError').textContent = error.message;
 } finally {
  for (const field of form.elements) field.disabled = false;
  notesBusy = false;
 }
}

$('notesBtn').onclick = () => {
 if (notesBusy) return;
 resetNotes();
 $('notesDialog').showModal();
 performNoteAction(loadNotes);
};
$('notesDialog').onclose = () => {
 if (!$('notesDialog').open) resetNotes();
};
$('noteSearch').oninput = renderNotes;
$('newNote').onclick = () => editNote(null);
$('noteForm').onsubmit = event => {
 event.preventDefault();
 const {title, body, pinned} = event.target.elements;
 if (!title.value.trim() && !body.value.trim()) {
  $('notesError').textContent = 'Enter a title or note.';
  return;
 }
 const id = selectedNote?.id;
 const payload = {title: title.value, body: body.value, pinned: pinned.checked};
 performNoteAction(async () => {
  const saved = await api(id ? '/notes/' + id : '/notes', id ? 'PUT' : 'POST', payload);
  const noteId = id || saved.id;
  const linkValue = key => event.target.elements[key].value ? Number(event.target.elements[key].value) : null;
  await api('/notes/' + noteId + '/links', 'PUT', {taskId:linkValue('taskId'),topicId:linkValue('topicId'),goalId:linkValue('goalId')});
  $('noteForm').reset();
  $('noteForm').hidden = true;
  selectedNote = null;
  await loadNotes();
 });
};
$('deleteNote').onclick = () => {
 if (notesBusy || !selectedNote || !confirm('Delete this note permanently?')) return;
 const id = selectedNote.id;
 performNoteAction(async () => {
  await api('/notes/' + id, 'DELETE');
  $('noteForm').reset();
  $('noteForm').hidden = true;
  selectedNote = null;
  await loadNotes();
 });
};

if(token)start().catch(()=>showLogin());else showLogin();
