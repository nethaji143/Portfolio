'use strict';
/* Owner-only deletion. Never call logout after successful deletion. */
(() => {
  const endpoint='/account-deletion';
  const policy=()=>'/privacy.html?lang='+encodeURIComponent(language())+'&theme='+(Life.data?.dark?'dark':'light');
  const complete=()=>{
    const lang=language();
    token=null;
    sessionStorage.removeItem('portfolio_token');
    sessionStorage.removeItem('accountDeleteFlow');
    sessionStorage.removeItem('googleFlow');
    for(const key of Object.keys(sessionStorage))if(key.startsWith('life-reminder-'))sessionStorage.removeItem(key);
    Life.finishAccountDeletion(lang);
  };
  Life.accountDeletionCard=()=>{
    const status=h('p',{role:'status',className:'muted'});
    const error=h('p',{role:'alert',className:'formError'});
    const panel=h('div',{});
    const exportBtn=btn(tr('Export my data'),async()=>{
      status.textContent=tr('Downloading export…');error.textContent='';
      try{
        await Life.book.flush();await store.flush();
        if(store.dirty||store.busy||Life.book.pending)throw Error(tr('Not saved'));
        const data=await api(endpoint+'/export');
        const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
        const a=h('a',{href:url,download:'portfolio-personal-data.json'});
        a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        status.textContent=tr('Export downloaded.');
      }catch(e){error.textContent=tr(e.message);status.textContent='';}
    });
    const open=btn(tr('Delete account'),async()=>{
      error.textContent='';
      try{
        const options=await api(endpoint);
        if(!options.available)throw Error(tr('Google unavailable'));
        const password=h('input',{name:'password',type:'password',required:!options.google,autocomplete:'current-password',maxLength:128});
        const confirmation=h('input',{name:'confirmation',required:true,autocomplete:'off',maxLength:6});
        const local=h('p',{className:'formError',role:'alert'});
        const submit=h('button',{type:'submit',className:'danger action-delete'},tr(options.google?'Verify with Google and delete':'Permanently delete account'));
        const cancel=btn(tr('Cancel'),()=>{panel.replaceChildren();open.hidden=false;open.focus();});
        const form=h('form',{onsubmit:async ()=>{
          local.textContent='';
          if(confirmation.value!=='DELETE'){local.textContent=tr('Type DELETE to confirm');confirmation.focus();return;}
          submit.disabled=cancel.disabled=true;
          exportBtn.disabled=true;
          try{
            if(options.google){
              const info=await api(endpoint+'/google/start','POST',{confirmation:confirmation.value});
              sessionStorage.setItem('accountDeleteFlow',JSON.stringify({state:info.state,lang:language()}));
              location.assign('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({
                client_id:info.client,redirect_uri:info.redirect,response_type:'code',scope:'openid email',
                code_challenge:info.challenge,code_challenge_method:'S256',state:info.state,prompt:'select_account'}));
              return;
            }
            status.textContent=tr('Deleting account…');
            await api(endpoint,'POST',{confirmation:confirmation.value,password:password.value});
            complete();
          }catch(e){
            status.textContent='';
            local.textContent=e.status===403&&!options.google?tr('Incorrect password'):
              e.status===409?tr('Account deletion failed. No changes were saved.'):
              e.status===429?tr('Too many attempts. Try again later.'):tr(e.message);
          }finally{password.value='';submit.disabled=cancel.disabled=exportBtn.disabled=false;}
        }},
        options.google?muted(tr('Google verification required')):labelled('Current password',password,true),
        labelled('Type DELETE to confirm',confirmation,true),local,
        h('div',{className:'form deletionActions'},cancel,submit));
        open.hidden=true;panel.replaceChildren(form);
        (options.google?confirmation:password).focus();
      }catch(e){error.textContent=tr(e.message);}
    },'danger');
    return card(h('h2',{},tr('Delete account')),
      muted(tr('Your account and personal records will be permanently deleted. Your family\'s own records will not be deleted.')),
      muted(tr('Before deleting, download your personal records. The export excludes credentials and the vault.')),
      exportBtn,
      muted(tr('Older encrypted backups may retain your data. Backup expiry and deletion-safe restoration are not yet implemented.')),
      muted(tr('Revoke any external provider keys separately.')),
      h('p',{},h('a',{href:policy(),className:'privacyLink'},tr('Privacy policy'))),
      error,status,open,panel);
  };

  // Handle the same registered root redirect URI without entering normal sign-up.
  Life.handleDeletionCallback=async(params)=>{
    let flow;
    try{flow=JSON.parse(sessionStorage.getItem('accountDeleteFlow')||'null');}catch { /* Invalid stored flow is rejected below. */ }
    sessionStorage.removeItem('accountDeleteFlow');
    history.replaceState({},'', '/#profile');
    Life.uiLanguage=flow?.lang||'en';
    try{
      if(!token||!flow||flow.state!==params.get('state')||!params.has('code'))
        throw Error('Google deletion verification cancelled or expired.');
      await api(endpoint+'/google/complete','POST',{state:flow.state,code:params.get('code')});
      complete();
    }catch(e){await Life.resumeDeletionFailure(e.message);}
  };
})();
