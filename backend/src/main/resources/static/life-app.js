'use strict';
/* Unified shell: primary/secondary pill navigation, hash routing, auth, settings, saving and reminders. */
(() => {
const GROUPS = [
  {id: 'overview', label: 'Overview', tabs: [
    ['overview', 'Overview']
  ]},
  {id: 'plan', label: 'Plan', tabs: [
    ['today', 'Today'], ['calendar', 'Calendar'], ['work', 'Work'], ['goals', 'Goals'], ['vision', 'Vision Board']
  ]},
  {id: 'wellbeing', label: 'Wellbeing', tabs: [
    ['fitness', 'Fitness'], ['selfcare', 'Self-care'], ['groceries', 'Groceries']
  ]},
  {id: 'money', label: 'Money', tabs: [
    ['money', 'Money'], ['bank', 'Bank accounts'], ['stocks', 'Stocks'], ['crypto', 'Crypto'],
    ['staking', 'Crypto staking'], ['fund', 'Mutual funds'], ['loans', 'Loans'], ['legacy-investments', 'Legacy investments'],
    ['legacy-receivable', 'Money to receive'], ['legacy-payable', 'Money to repay'], ['legacy-asset', 'Other assets']
  ]},
  {id: 'notebook', label: 'Notebook', tabs: [
    ['notebook', 'Notebook']
  ]},
  {id: 'workspace', label: 'Workspace', tabs: [
    ['family', 'Family sharing'], ['profile', 'Profile'], ['workbooks', 'Import / export'], ['connections', 'API connections'], ['study', 'Study & reports']
  ]},
  {id: 'assistant', label: 'Assistant', tabs: [['assistant', 'Assistant']]}
];
const TAB_LABELS = Object.fromEntries(GROUPS.flatMap(g => g.tabs));
const ROUTES = new Set(Object.keys(TAB_LABELS));
const $ = id => document.getElementById(id);
const dialog = $('dialog');
let installPrompt = null, noticeTimer = null, shown = '', renderSeq = 0;

// A non-secret, tab-local preference lets startup errors use the previously
// selected language even when the server cannot return the planner yet.
const supportedLanguages = ['en', 'hi', 'es'];
const savedLanguage = sessionStorage.getItem('portfolio_language');
const browserLanguage = navigator.language.split('-')[0];
Life.uiLanguage = supportedLanguages.includes(savedLanguage) ? savedLanguage
  : supportedLanguages.includes(browserLanguage) ? browserLanguage : 'en';
Life.date = today();
Life.calView = 'month';
Life.scope = 'mine';
Life.views = Life.views || {};

Life.route = () => {
  let r = location.hash.slice(1);
  try { r = decodeURIComponent(r); } catch (e) { /* keep raw */ }
  return ROUTES.has(r) ? r : 'overview';
};
Life.go = view => {
  if (!ROUTES.has(view)) return;
  if (Life.route() === view) Life.render();
  else location.hash = view;
};
Life.error = (text, options = {}) => {
  clearTimeout(noticeTimer);
  Life.notice = text; Life.noticeRetry = options.retry || null; Life.noticeRole = options.success ? 'status' : 'alert';
  drawBanner();
  if (!options.retry && !store.blocked) noticeTimer = setTimeout(() => { Life.notice = ''; Life.noticeRetry = null; drawBanner(); }, 8000);
};
Life.clearSaveNotice = retry => { if (Life.noticeRetry === retry) { Life.noticeRetry = null; Life.notice = null; drawBanner(); } };
Life.changed = () => { store.queue(); Life.render(); };

function normaliseHash() {
  if (ROUTES.has(location.hash.slice(1))) return;
  try { history.replaceState(null, '', '#overview'); }
  catch (e) { location.hash = 'overview'; }
}

function drawBanner() {
  const items = [];
  if (Life.notice) items.push(h('div', {className: 'note', role: Life.noticeRole || 'alert'}, t(Life.notice), store.blocked ? btn(tr('Reload'), () => location.reload()) : Life.noticeRetry ? btn(tr('Try again'), () => Life.noticeRetry()) : null));
  if (Life.data?.sample) items.push(h('div', {className: 'note'}, tr('You’re looking at sample data.'), btn(tr('Start my own'), () => {
    if (confirm(tr('Clear the sample data and start with a blank planner?'))) replace({...blank(Life.data.name, Life.data.currency), onboarded: true});
  })));
  $('banner').replaceChildren(...items);
  $('banner').hidden = !items.length;
}

function drawChrome(view) {
  const activeNav = document.activeElement?.dataset?.nav;
  const group = GROUPS.find(g => g.tabs.some(([id]) => id === view)) || GROUPS[0];
  $('primaryNav').replaceChildren(...GROUPS.map(g => h('button', {
    type: 'button', 'data-nav': 'group-' + g.id, className: g === group ? 'on' : '', 'aria-current': g === group ? 'page' : null,
    onclick: () => { if (g === group) Life.render(); else Life.go(g.tabs[0][0]); }
  }, t(g.label))));
  const hideSubNav = group.tabs.length < 2;
  $('subNav').hidden = hideSubNav;
  $('subNav').replaceChildren(...(hideSubNav ? [] : group.tabs.map(([id, label]) => h('button', {
    type: 'button', 'data-nav': 'route-' + id, className: id === view ? 'on' : '', 'aria-current': id === view ? 'page' : null,
    onclick: () => Life.go(id)
  }, tr(label)))));
  if (activeNav) [...document.querySelectorAll('[data-nav]')].find(el => el.dataset.nav === activeNav)?.focus({preventScroll:true});
}

/* Render waits for async views and ignores stale responses after a newer navigation. */
Life.render = async () => {
  if (!Life.data) return;
  const view = Life.route(), freshView = view !== shown, y = freshView ? 0 : window.scrollY;
  shown = view;
  const seq = ++renderSeq;
  document.documentElement.classList.toggle('dark', Life.data.dark);
  Life.uiLanguage = Life.data.lang;
  if (supportedLanguages.includes(Life.uiLanguage)) sessionStorage.setItem('portfolio_language', Life.uiLanguage);
  document.documentElement.lang = Life.data.lang;
  $('lang').value = Life.data.lang;
  for (const [id,label] of [['darkBtn','Dark mode'],['settingsBtn','Settings'],['logout','Sign out']]) {
    $(id).querySelector('.label').textContent = tr(label);
  }
  $('topMenu').querySelector('.menuRow .label').textContent = tr('Language');
  for (const [id,label] of [['menuBtn','Open menu'],['lang','Language'],['darkBtn','Switch dark mode'],['settingsBtn','Open settings'],['logout','Sign out'],['primaryNav','Primary'],['subNav','Section views']]) $(id).setAttribute('aria-label', tr(label));
  $('vaultTitle').textContent=tr('Password vault');
  $('vaultDialog').querySelector('.close').setAttribute('aria-label',tr('Close'));
  store.status(store.statusText || '');
  $('plannerName').textContent = Life.data.name ? Life.data.name + ' · ' + tr('My planner') : tr('My planner');
  $('avatar').textContent = (Life.data.name || Life.profile?.name || 'M').trim().charAt(0).toUpperCase() || 'M';
  drawChrome(view);
  document.title = tr(TAB_LABELS[view] || 'Today') + ' · Portfolio';
  const viewEl = $('view');
  delete viewEl.dataset.renderedRoute;
  viewEl.setAttribute('aria-busy', 'true');
  if (freshView || !viewEl.childElementCount) viewEl.replaceChildren(card(h('p', {role:'status', className:'muted'}, t('Loading…'))));
  let nodes;
  try {
    nodes = await Life.views[view]();
  } catch (e) {
    if (seq !== renderSeq) return;
    if (e.status === 401) return;
    viewEl.removeAttribute('aria-busy');
    viewEl.replaceChildren(card(h('h2', {}, tr('Could not open this view')), muted(e.message || tr('Please try again.')),
      h('div', {className: 'form'}, btn(tr('Try again'), () => Life.render(), 'primary'))));
    drawBanner();
    window.scrollTo(0, y);
    return;
  }
  if (seq !== renderSeq) return;
  viewEl.removeAttribute('aria-busy');
  viewEl.replaceChildren(...[nodes].flat(Infinity).filter(Boolean));
  viewEl.dataset.renderedRoute = view;
  drawBanner();
  window.scrollTo(0, y);
};

function replace(data) {
  dialog.oncancel = null;
  Life.data = normalise(data);
  store.blocked = false;
  if (dialog.open) dialog.close();
  Life.changed();
}

/* ---------- session lifecycle ---------- */
function resetSession() {
  renderSeq++;
  shown = '';
  Life.data = null;
  Life.profile = null;
  Life.scope = 'mine';
  Life.entryQuery = '';
  Life.date = today();
  Life.calView = 'month';
  Life.notice = ''; Life.noticeRetry = null;
  clearTimeout(noticeTimer);
  noticeTimer = null;
  store.reset(); Life.resetRequests();
  if (Life.book?.reset) Life.book.reset();
  if (Life.resetFinance) Life.resetFinance();
  if (Life.resetOverview) Life.resetOverview();
  if (Life.assistant?.reset) Life.assistant.reset();
  if (typeof window.lockVault === 'function') window.lockVault();
  document.querySelectorAll('dialog[open]').forEach(d => { d.oncancel = null; d.close(); });
  document.documentElement.classList.remove('dark');
  document.documentElement.lang = language();
  document.querySelectorAll('[data-i18n]').forEach(el => {
    if (el.dataset.i18n === 'Your wealth, your days.' && language() === 'en') el.replaceChildren('Your wealth,', document.createElement('br'), 'your days.');
    else el.textContent = tr(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = tr(el.dataset.i18nPlaceholder); });
  $('app').hidden = true;
  $('login').hidden = false;
  $('view').replaceChildren();
  delete $('view').dataset.renderedRoute;
  $('view').removeAttribute('aria-busy');
  $('primaryNav').replaceChildren();
  $('subNav').replaceChildren();
  $('banner').replaceChildren();
  $('banner').hidden = true;
  $('sessionRecovery').hidden = true;
  $('register').hidden = true; $('loginForm').hidden = false; $('register').reset();
  $('passwordReset').hidden = true; $('passwordReset').reset(); $('resetStatus').textContent = '';
  $('loginForm').reset();
  $('loginError').textContent = '';
  document.title = tr('Portfolio | Plans, notes and family finance');
}

function showLogin(message) {
  resetSession();
  if (message) $('loginError').textContent = tr(message);
}

Life.onUnauthorized = () => { resetSession(); };

function showSessionRecovery(failed) {
  $('app').hidden = true;
  $('login').hidden = false;
  $('loginForm').hidden = true;
  $('sessionRecoveryTitle').textContent = tr(failed ? 'Could not open your workspace' : 'Opening your workspace…');
  $('sessionRecoveryStatus').textContent = tr(failed
    ? 'Your session has not been cleared. Check your connection and retry, or sign out.'
    : 'Checking your session…');
  $('retrySession').hidden = !failed;
  $('sessionRecovery').hidden = false;
  if (failed) $('retrySession').focus();
}

function showWorkspace() {
  $('sessionRecovery').hidden = true;
  $('login').hidden = true;
  $('app').hidden = false;
}

async function startApp(session) {
  const identity = await api('/me');
  if (session !== token) return;
  $('menuBtn').hidden = $('brand').hidden = identity.admin;
  if (identity.admin) {
    await Life.admin();
    if (session === token) showWorkspace();
    return;
  }
  const [saved, me] = await Promise.all([api('/planner/state'), api('/profile')]);
  if (session !== token) return;
  Life.profile = me;
  store.version = saved.version;
  let parsed = null;
  if (saved.data) {
    try { parsed = JSON.parse(saved.data); } catch (e) { parsed = null; }
  }
  Life.data = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? normalise(parsed)
    : blank(me.name || '', (me.currency || 'INR').trim());
  if (!Life.data.currency) Life.data.currency = (me.currency || 'INR').trim();
  store.status('');
  normaliseHash();
  showWorkspace();
  await Life.render();
  if (session === token && Life.data && !Life.data.onboarded) welcome();
}

async function loadSession() {
  const session = token;
  if (!session) { showLogin(); return false; }
  // Keep credentials, but never leave stale private data visible while the
  // server is unreachable or before the current session has been validated.
  resetSession();
  showSessionRecovery(false);
  try {
    await startApp(session);
    return session === token;
  } catch (e) {
    if (session !== token || e.status === 401) return false;
    // Only a current-session 401 (handled by api) or explicit sign-out can
    // discard the token. A failed read is not an authentication decision.
    resetSession();
    showSessionRecovery(true);
    return false;
  }
}

$('retrySession').onclick = () => loadSession();

$('loginForm').onsubmit = async e => {
  e.preventDefault();
  const form = e.target, errEl = $('loginError');
  errEl.textContent = '';
  const username = form.elements.username.value.trim(), password = form.elements.password.value;
  if (!username || !password) { errEl.textContent = tr('Enter your username and password.'); return; }
  const submitBtn = form.querySelector('button[type=submit]');
  if (submitBtn) submitBtn.disabled = true;
  try {
    let r;
    try {
      r = await fetch('/api/login', {method: 'POST', cache: 'no-store', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({username, password})});
    } catch (e) {
      throw new Error(tr('Could not reach the server. Check your connection and try again.'));
    }
    if (!r.ok) {
      let detail = '';
      try { const data = await r.json(); detail = data?.detail || data?.message || data?.error || ''; } catch (e) { /* non-JSON */ }
      throw new Error(r.status === 401 ? 'Invalid username or password.' : r.status === 429 ? 'Too many attempts. Try again later.' : detail || 'Sign in failed. Please try again.');
    }
    const data = await r.json();
    if (!data?.token) throw new Error('Sign in failed. Please try again.');
    token = data.token;
    sessionStorage.setItem('portfolio_token', token);
    form.elements.password.value = '';
    await loadSession();
  } catch (e) {
    errEl.textContent = tr(e.message) || tr('Sign in failed. Please try again.');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
};

async function signOut() {
  const current = token;
  // Local sign-out must work even if the network/server never responds.
  token = null;
  sessionStorage.removeItem('portfolio_token');
  sessionStorage.removeItem('accountDeleteFlow');
  showLogin();
  if (!current) return;
  try {
    await fetch('/api/logout', {method: 'POST', cache: 'no-store', keepalive: true, headers: {Authorization: 'Bearer ' + current}});
  } catch (e) { /* Local sign-out still proceeds; server revocation requires connectivity. */ }
}
$('logout').onclick = signOut;
$('signOutSession').onclick = signOut;

/* ---------- legacy planner data import/export ---------- */
async function importOld() {
  const [tasks, goals, habits] = await Promise.all([api('/planner/tasks'), api('/planner/goals'), api('/planner/habits')]);
  const d = Life.data, have = new Set([...d.tasks, ...d.goals, ...d.habits].map(i => i.id));
  const day = v => v ? String(v).slice(0, 10) : '';
  let n = 0;
  for (const k of tasks) if (!have.has('old-t' + k.id) && k.status !== 'CANCELLED') {
    const at = k.start_at ? new Date(k.start_at) : null;
    d.tasks.push({id: 'old-t' + k.id, title: k.title, cat: ({WORK: 'work', HEALTH: 'fitness', FAMILY: 'home'})[k.category] || 'personal', date: day(k.due_date) || (at ? iso(at) : ''),
      time: at ? at.toTimeString().slice(0, 5) : '', done: k.status === 'DONE', priority: ({URGENT: 'High', HIGH: 'High', LOW: 'Low'})[k.priority] || 'Medium', projectId: ''}); n++;
  }
  for (const g of goals) if (!have.has('old-g' + g.id)) {
    const ms = await api('/planner/goals/' + g.id + '/milestones');
    d.goals.push({id: 'old-g' + g.id, title: g.title, deadline: day(g.target_date), progress: g.progress || 0, milestones: ms.map(m => ({id: uid(), title: m.title, done: m.completed}))}); n++;
  }
  for (const hb of habits) if (!have.has('old-h' + hb.id)) { d.habits.push({id: 'old-h' + hb.id, name: hb.name, log: hb.done_today ? {[today()]: true} : {}}); n++; }
  return n;
}
async function exportJson() {
  await Life.book.flush();
  const notes = (await api('/notes')).map(n => ({title: n.title, body: n.body, pinned: n.pinned}));
  const url = URL.createObjectURL(new Blob([JSON.stringify({planner: Life.data, notes}, null, 2)], {type: 'application/json'}));
  h('a', {href: url, download: 'life-planner-' + today() + '.json'}).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importJson() {
  h('input', {type: 'file', accept: 'application/json,.json', onchange: async e => {
    try {
      const file = e.target.files[0];
      if (!file || file.size > 5e6) throw new Error(tr('Choose a backup file under 5 MB.'));
      const raw = JSON.parse(await file.text());
      if (!raw?.planner || raw.planner.schema !== 1) throw new Error(tr('This is not a Life Planner backup.'));
      if (!confirm(tr('Replace your current planner with this backup? Notes in the backup are added, not replaced.'))) return;
      await Life.book.flush();
      replace({...raw.planner, onboarded: true});
      const have = new Set((await api('/notes')).map(n => n.title + '\u0000' + n.body));
      for (const n of raw.notes || []) if (!have.has(n.title + '\u0000' + n.body)) await api('/notes', 'POST', {title: n.title || '', body: n.body || '', pinned: !!n.pinned});
      if (Life.book.reset) Life.book.reset();
      Life.render();
      Life.error(tr('Backup restored.'));
    } catch (err) { Life.error(err instanceof SyntaxError ? tr('That file is not valid JSON.') : err.message); }
  }}).click();
}

/* ---------- settings and onboarding ---------- */
function settings() {
  const d = Life.data;
  if (!d) return;
  const run = fn => async () => { try { await fn(); } catch (e) { if (dialog.open) dialog.close(); Life.error(e.message); } };
  dialog.oncancel = null;
  dialog.replaceChildren(h('form', {onsubmit: e => {
      e.preventDefault();
      const f = new FormData(e.target);
      d.name = String(f.get('name') || '').trim();
      d.waterGoal = Math.min(20, Math.max(1, Math.round(Number(f.get('water')) || 6)));
      d.categories.forEach(c => { c.name = String(f.get('name-' + c.id) || '').trim() || c.name; c.color = String(f.get('color-' + c.id) || c.color); });
      dialog.close(); Life.changed();
    }}, h('div', {className: 'head'}, h('h2', {}, t('Settings')), btn('✕', () => dialog.close(), 'ghost', 'Close')),
    labelled(tr('Your name'), input('name', '', {value: d.name, maxLength: 60})),
    labelled(tr('Water goal (glasses)'), input('water', '', {type: 'number', min: 1, max: 20, value: d.waterGoal})),
    h('h3', {}, tr('Categories and colours')),
    d.categories.map(c => h('div', {className: 'row'}, input('color-' + c.id, '', {type: 'color', value: c.color, 'aria-label': msg('%1 colour',categoryLabel(c))}), h('span', {className: 'grow'}, input('name-' + c.id, '', {value: c.name, maxLength: 30, 'aria-label': msg('%1 name',categoryLabel(c))})))),
    h('div', {className: 'form'}, btn(t('Cancel'), () => dialog.close()), h('button', {className: 'primary'}, t('Save'))),
    h('h3', {}, tr('Your data')),
    muted(tr('Your planner is saved privately in your Portfolio account. Export a copy now and then.')),
    h('div', {className: 'form'}, btn(tr('Export JSON'), run(exportJson)), btn(tr('Import JSON'), importJson),
      btn(tr('Import from old planner'), run(async () => { const n = await importOld(); dialog.close(); Life.changed(); Life.error(msg('%1 items copied from the old planner.',n)); })),
      btn(tr('Add to Home Screen'), run(async () => { if (installPrompt) { installPrompt.prompt(); installPrompt = null; } else { dialog.close(); Life.error('Use your browser menu → “Add to Home Screen” or “Install”.'); } })),
      btn(tr('Reset demo data'), () => { if (confirm(tr('Replace your whole planner with sample data? This cannot be undone.'))) replace(sample(d.name, d.currency)); }, 'danger'),
      btn(tr('Start with a blank planner'), () => { if (confirm(tr('Erase your whole planner? Notes are kept. This cannot be undone.'))) replace({...blank(d.name, d.currency), onboarded: true}); }, 'danger'))));
  prepareDialog(dialog);
}

function welcome() {
  const d = Life.data;
  if (!d) return;
  const start = withSample => {
    const name = String(dialog.querySelector('[name=name]')?.value || '').trim();
    const currency = dialog.querySelector('[name=currency]')?.value || d.currency || 'INR';
    replace(withSample ? sample(name, currency) : {...blank(name, currency), onboarded: true});
  };
  const currencies = [...new Set([Life.profile?.currency || 'INR', 'INR', 'USD', 'EUR'].filter(Boolean))];
  dialog.oncancel = e => { if (!Life.data?.onboarded) e.preventDefault(); };
  dialog.replaceChildren(h('form', {onsubmit: e => { e.preventDefault(); start(false); }},
    h('h2', {}, tr('Your calm, organized day')), muted(tr('Private to your Portfolio account.')),
    labelled(tr('Your name'), input('name', '', {value: d.name, maxLength: 60})),
    labelled(tr('Currency'), select('currency', currencies.map(c => [c, c]), d.currency || currencies[0])),
    h('div', {className: 'form'}, h('button', {className: 'primary'}, tr('Start my planner')), btn(tr('Look around with sample data'), () => start(true))),
    h('div', {className: 'form'}, btn(tr('I have a backup file'), importJson, 'ghost'))));
  prepareDialog(dialog);
}

/* Reminders work while this page is open. */
Life.reminders = async () => {
  if (!('Notification' in window)) return Life.error('This browser does not support notifications.');
  const p = await Notification.requestPermission();
  Life.error(p === 'granted' ? 'Reminders are on while the planner is open.' : 'Notification permission was not granted.');
};
setInterval(() => {
  if (!Life.data || !('Notification' in window) || Notification.permission !== 'granted') return;
  const now = new Date().toTimeString().slice(0, 5);
  for (const k of Life.data.tasks) {
    const key = 'life-reminder-' + k.id + '-' + today() + now;
    if (!k.done && k.date === today() && k.time === now && !sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      try { new Notification(tr('Reminder'), {body: k.title}); } catch (e) { Life.error(msg('Reminder: %1',k.title)); }
    }
  }
}, 20000);

/* ---------- wiring ---------- */
/* Phone header menu: one button shows language, dark mode, settings and sign out. */
function showMenu(open, focus = false) {
  $('topMenu').classList.toggle('open', open);
  $('menuBtn').setAttribute('aria-expanded', String(open));
  if (focus && $('menuBtn').getClientRects().length) (open ? $('lang') : $('menuBtn')).focus();
}
$('menuBtn').onclick = () => showMenu(!$('topMenu').classList.contains('open'), true);
document.addEventListener('click', e => {
  if (e.target.closest('#topMenu button') || !e.target.closest('#topMenu, #menuBtn')) showMenu(false);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('topMenu').classList.contains('open')) { e.preventDefault(); showMenu(false, true); } });
$('lang').addEventListener('change', () => showMenu(false, true));
$('vaultDialog').querySelector('.close').onclick = () => $('vaultDialog').close();
$('lang').onchange = e => { if (Life.data) { Life.data.lang = e.target.value; Life.changed(); } };
$('darkBtn').onclick = () => { if (Life.data) { Life.data.dark = !Life.data.dark; Life.changed(); } };
$('settingsBtn').onclick = $('brand').onclick = () => { if (Life.data) settings(); };
window.addEventListener('hashchange', () => {
  void (async () => {
    normaliseHash();
    if (Life.data) {
      if (Life.route() === 'notebook') {
        try { await Life.book.flush(); } catch (e) { /* flush reports errors */ }
        Life.book.notes = null;
      } else {
        Life.book.flush();
      }
    }
    Life.render();
  })();
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { Life.book.flush(); store.flush(); } });
window.addEventListener('beforeunload', e => { if (store.dirty || store.busy || Life.book.pending) e.preventDefault(); });
window.addEventListener('pagehide', () => { if (Life.book.pending) Life.book.flush(); });

Life.finishAccountDeletion = lang => {
  Life.uiLanguage = lang;
  history.replaceState({}, '', '/');
  showLogin('Account deleted. You have been signed out.');
};
Life.resumeDeletionFailure = async message => {
  if (token) { if (await loadSession()) Life.error(message); }
  else showLogin(message);
};
const callbackParams=new URLSearchParams(location.search);
const deletionCallback=sessionStorage.getItem('accountDeleteFlow') &&
  (callbackParams.has('state') || callbackParams.has('error'));
if (deletionCallback) {
  showLogin();
  Life.handleDeletionCallback(callbackParams).finally(()=>Life.setupSignIn());
} else {
  Life.setupSignIn();
  if (token) loadSession();
  else showLogin();
}
})();
