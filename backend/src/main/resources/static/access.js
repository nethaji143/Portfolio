'use strict';
(() => {
const sections = {TODAY:'Today', PLAN:'Daily plan', PORTFOLIO:'Portfolio', LOANS:'Loans', NOTES:'Notes', WELLBEING:'Wellbeing'};
const grid = (...items) => h('div', {className:'accessGrid'}, ...items);
const title = (label, text) => h('div', {}, h('p',{className:'eyebrow'},tr(label)), h('h1',{},tr(text)));
const error = () => h('p',{className:'formError',role:'alert'});
const action = (label, fn, status, cls) => btn(label, async e => {
  const button=e.currentTarget;
  button.disabled=true;
  status.textContent='';
  try { await fn(); } catch (err) { status.textContent=tr(err.message); }
  finally { button.disabled=false; }
},cls);

Life.admin = async () => {
  const session=token;
  const summary=await api('/admin/summary');
  if(session!==token)return;
  const labels={users:'Registered users', finance:'Financial records', notes:'Notes', planners:'Planner documents', tasks:'Study tasks', shares:'Active shares'};
  const status=error();
  $('view').replaceChildren(
    h('div',{className:'head'},title('Portfolio / Administration','System overview'),
      btn(tr('Sign out'),()=>$('logout').click())),
    card(h('div',{className:'head'},h('h2',{},tr('Database connected')),
      h('span',{className:'tag'},tr(summary.primary_server?'Primary':'Recovery mode'))),
      muted(msg('%1 MB used · Checked %2',(summary.bytes/1048576).toFixed(1),new Date().toLocaleTimeString(locale()))),
      muted(msg('%1 invalid indexes · %2 unvalidated constraints',summary.invalid_indexes,summary.unchecked_constraints)),
      status,action(tr('Refresh'),Life.admin,status)),
    grid(...Object.entries(labels).map(([key,label])=>card(muted(tr(label)),h('strong',{className:'metric'},summary[key].toLocaleString())))),
    muted(tr('System totals only. Personal workspaces are private.')));
};

function details(value) {
  if (value===null || value===undefined) return '—';
  if (typeof value!=='object')return String(value);
  if (Array.isArray(value))return value.length ? value.map(v=>h('div',{className:'shareItem'},details(v))) : muted(tr('No records'));
  return h('dl',{},Object.entries(value).filter(([key])=>key!=='id').map(([key,v])=>{
    if(key==='details' && typeof v==='string'){try{v=JSON.parse(v);}catch { /* Not JSON; keep the original display string. */ }}
    return h('div',{},h('dt',{},tr(key.replaceAll('_',' '))),h('dd',{},details(v)));
  }));
}

Life.views.family = async () => {
  const grants=await api('/sharing'), status=error(), claimStatus=error(), output=h('div',{role:'status'});
  const recipient=h('input',{placeholder:tr('Recipient username'),'aria-label':tr('Recipient username'),autocomplete:'off'});
  const code=h('input',{placeholder:tr('8-digit code'),inputMode:'numeric',maxLength:8,'aria-label':tr('Invitation code')});
  const choices=Object.keys(sections).map(key=>h('input',{type:'checkbox',value:key}));
  const incoming=h('div',{}), outgoing=h('div',{});
  async function refresh(){
    const current=await api('/sharing');
    incoming.replaceChildren(); outgoing.replaceChildren();
    render(current);
  }
  function render(rows){
    for(const item of rows){
      const keys=item.sections.split(','), body=h('div',{className:'shareBody'}), local=error();
      const controls=item.outgoing ? action(tr(item.expires_at?'Cancel invitation':'Revoke access'),async()=>{
        if (!confirm(t(item.expires_at ? 'Cancel this invitation?' : 'Revoke this access?'))) return;
        await api('/sharing/'+item.id,'DELETE');output.replaceChildren();await refresh();
      },local) : keys.map(key=>action(tr(sections[key]),async()=>{
        body.replaceChildren();
        const records=await api('/sharing/'+item.id+'/'+key);
        body.replaceChildren(h('h3',{},tr(sections[key])),Object.keys(records).length?details(records):muted(tr('No records yet')),
          btn(tr('Close'),()=>body.replaceChildren()));
      },local));
      (item.outgoing?outgoing:incoming).append(card(h('div',{className:'head'},h('h3',{},item.username),
        h('span',{className:'tag'},tr(item.expires_at?'Pending':'Read only'))),
        item.outgoing?muted(keys.map(k=>tr(sections[k])).join(' · ')):null,
        h('div',{className:'form'},controls),local,body));
    }
    if(!incoming.childElementCount)incoming.append(muted(tr('No one has shared with you yet.')));
    if(!outgoing.childElementCount)outgoing.append(muted(tr('Only you have access.')));
  }
  render(grants);
  return [title(msg('My username · %1',Life.profile.username),'Family sharing'),
    grid(card(h('h2',{},tr('Share my data')), muted(tr('Give one person read-only access to selected sections and future updates.')),
      recipient,grid(...choices.map(c=>h('label',{className:'check'},c,tr(sections[c.value])))),
      btn(tr('Select all'),()=>choices.forEach(c=>c.checked=true)),
      muted(tr('Vault and connection secrets are excluded. A new invitation replaces any access for this recipient.')),
      action(tr('Generate code'),async()=>{
        const selected=choices.filter(c=>c.checked).map(c=>c.value);
        if(!selected.length||!recipient.value.trim())throw Error(tr('Enter a username and choose sections.'));
        const res=await api('/sharing','POST',{username:recipient.value.trim(),sections:selected});
        output.replaceChildren(h('strong',{className:'metric'},res.code),muted(tr('Single use · Valid for 10 minutes')));
        await refresh();
      },status,'primary'),output,status),
    card(h('h2',{},tr('Accept invitation')),muted(tr('Enter the code from the owner. Your own data stays private.')),code,
      action(tr('Add to my workspace'),async()=>{
        if(!/^[0-9]{8}$/.test(code.value))throw Error(tr('Enter eight digits.'));
        await api('/sharing/claim','POST',{code:code.value});code.value='';await refresh();
      },claimStatus,'primary'),claimStatus)),
    h('h2',{},tr('Shared with me')),incoming,h('div',{className:'head'},h('h2',{},tr('My invitations and access')),action(tr('Refresh access'),async()=>{output.replaceChildren();await refresh();},status)),outgoing];
};

Life.setupSignIn = async () => {
  const form=$('register'), status=$('verification');
  const reset=$('passwordReset'), resetStatus=$('resetStatus');
  const toggle=show=>{form.hidden=!show;reset.hidden=true;$('loginForm').hidden=show;};
  const finish=data=>{
    sessionStorage.setItem('portfolio_token',data.token);
    location.replace('/#overview'); location.reload();
  };
  const send=async(path,body)=>{
    const r=await fetch('/api/signup/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!r.ok)throw Error(r.status===409?'Account already exists. Use your original sign-in method.':r.status===429?'Too many attempts. Try later.':'Could not verify. Check your details and try again.');
    return r.json();
  };
  $('newAccount').onclick=()=>toggle(true);
  $('backLogin').onclick=()=>{form.reset();status.textContent='';toggle(false);};
  $('sendCode').onclick=async()=>{
    if(!form.elements.email.reportValidity())return;
    $('sendCode').disabled=true;
    try{await send('send',{email:form.elements.email.value});status.textContent=tr('Check your email. The code expires in 10 minutes.');}
    catch(e){status.textContent=tr(e.message);}finally{$('sendCode').disabled=false;}
  };
  form.onsubmit=guardedSubmit(async e=>{
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(form));
    try{finish(await send('verify',{...fields,name:fields.display}));}catch(err){status.textContent=tr(err.message);}
  });
  const resetRequest=async(path,body)=>{
    let r;
    try{r=await fetch('/api/password-reset/'+path,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});}
    catch{throw Error('Could not reset password. Try again later.');}
    if(!r.ok)throw Error(r.status===429?'Too many attempts. Try later.':r.status===400&&path==='confirm'?'Invalid or expired reset code. Request a new code.':'Could not reset password. Try again later.');
  };
  $('forgotPassword').onclick=()=>{
    const entered=$('loginForm').elements.username.value;
    toggle(false);$('loginForm').hidden=true;reset.hidden=false;
    reset.reset();resetStatus.textContent='';if(entered.includes('@'))reset.elements.email.value=entered;
    reset.elements.email.focus();
  };
  $('backFromReset').onclick=()=>{reset.reset();resetStatus.textContent='';toggle(false);$('forgotPassword').focus();};
  $('sendResetCode').onclick=async()=>{
    if(!reset.elements.email.reportValidity())return;
    $('sendResetCode').disabled=true;
    try{await resetRequest('send',{email:reset.elements.email.value});resetStatus.textContent=tr('If this account can be reset, check your email for a code.');}
    catch(e){resetStatus.textContent=tr(e.message);}finally{$('sendResetCode').disabled=false;}
  };
  reset.onsubmit=guardedSubmit(async e=>{
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(reset));
    try{
      await resetRequest('confirm',fields);
      reset.reset();resetStatus.textContent='';toggle(false);
      $('loginForm').elements.password.value='';
      $('loginError').textContent=tr('Password reset. Sign in with your new password.');
      $('loginForm').elements.username.focus();
    }catch(err){resetStatus.textContent=tr(err.message);}
  });
  const params=new URLSearchParams(location.search);
  if(params.has('state'))history.replaceState({},'', '/');
  try{
    const options=await (await fetch('/api/signup')).json();
    $('newAccount').hidden=!options.email;
    $('forgotPassword').hidden=!options.email;
    $('googleSign').hidden=!options.client;
    const encode=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
    $('googleSign').onclick=async()=>{
      sessionStorage.removeItem('accountDeleteFlow');
      const verifier=encode(crypto.getRandomValues(new Uint8Array(32)));
      const state=crypto.randomUUID();
      sessionStorage.setItem('googleFlow',JSON.stringify({state,verifier}));
      const challenge=encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
      location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({
        client_id:options.client,redirect_uri:options.redirect,response_type:'code',scope:'openid email profile',
        code_challenge:challenge,code_challenge_method:'S256',state,prompt:'select_account'}));
    };
    if(params.has('state')){
      const flow=JSON.parse(sessionStorage.getItem('googleFlow')||'null');
      sessionStorage.removeItem('googleFlow');
      if(!flow||flow.state!==params.get('state')||!params.has('code'))throw Error('Google sign-in cancelled or expired.');
      finish(await send('google',{code:params.get('code'),verifier:flow.verifier}));
    }
  }catch(e){$('loginError').textContent=tr(e.message);}
};
})();
