'use strict';
/* Finance, legacy records, family admin, profile, workbook import/export and API connections in the unified Life style. */
(() => {
const V = Life.views;
const KINDS = {INVESTMENT: 'Investment', RECEIVABLE: 'Money to receive', PAYABLE: 'Money to repay', ASSET: 'Other asset'};
const MODULE_ROUTES = {bank: 'BANK', stocks: 'STOCK', crypto: 'CRYPTO', staking: 'STAKING', fund: 'FUND', loans: 'LOAN'};
const LEGACY = {
  'legacy-investments': {kind: 'INVESTMENT', title: 'Legacy investments'},
  'legacy-receivable': {kind: 'RECEIVABLE', title: 'Money to receive'},
  'legacy-payable': {kind: 'PAYABLE', title: 'Money to repay'},
  'legacy-asset': {kind: 'ASSET', title: 'Other assets'}
};

let modulesCache = null;
async function modules() {
  if (!modulesCache) modulesCache = await api('/finance/modules');
  return modulesCache;
}
Life.resetFinance = () => { modulesCache = null; };

const scopeToggle = () => h('div', {className: 'scopeToggle', role: 'group', 'aria-label': 'Portfolio scope'},
  [['mine', 'My portfolio'], ['family', 'Family portfolio']].map(([value, label]) =>
    btn(label, () => { if (Life.scope !== value) { Life.scope = value; Life.render(); } }, Life.scope === value ? 'on' : '')));

const pretty = name => name.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
const currencyFormat = (value, currency) => value === null || value === undefined ? 'Not recorded' : moneyC(value, currency);
const AMOUNT_KEYS = new Set(['currentValue', 'invested', 'profitLoss', 'estimatedMonthlyPayment', 'estimatedTotalInterest', 'estimatedTotalRepayment', 'projectedMaturityValue']);

function displayCalc(calc, currency) {
  const cards = [];
  for (const [key, value] of Object.entries(calc || {})) {
    if (value === null || value === undefined || typeof value === 'boolean') continue;
    const isAmount = AMOUNT_KEYS.has(key);
    const label = pretty(key);
    const text = isAmount ? currencyFormat(value, currency) : String(value) + (key.endsWith('Percent') ? '%' : '');
    cards.push(h('div', {className: 'miniMetric'}, h('small', {}, label), h('strong', {}, text)));
  }
  return h('div', {className: 'calcGrid'}, cards);
}

function inputControl(field, value) {
  if (field.type === 'select') {
    const options = field.choices || [];
    const selectEl = h('select', {name: field.key, required: !!field.required},
      !field.required ? h('option', {value: ''}, 'Select') : null,
      options.map(c => h('option', {value: c}, c)));
    selectEl.value = value !== undefined && value !== null && value !== '' ? String(value) : (field.required ? (options[0] || '') : '');
    return selectEl;
  }
  if (field.type === 'boolean') {
    return h('input', {name: field.key, type: 'checkbox', checked: value === true || value === 'true'});
  }
  const type = ['money', 'decimal', 'integer'].includes(field.type) ? 'number' : field.type;
  const props = {name: field.key, type: type || 'text', value: value === undefined || value === null ? '' : String(value), required: !!field.required, maxLength: 200};
  if (type === 'number') {
    props.min = 0;
    props.step = field.type === 'money' ? '.01' : field.type === 'integer' ? '1' : 'any';
  }
  return h('input', props);
}

function editFinance(m, item = null) {
  const form = h('form');
  const labelInput = h('input', {name: 'label', value: item?.label || '', required: true, maxLength: 160});
  const providerInput = h('input', {name: 'provider', value: item?.provider || '', maxLength: 120});
  form.append(dialogHead(item?.id ? 'Edit ' + m.title : 'Add ' + m.title),
    labelled(m.label, labelInput, true),
    labelled(m.provider, providerInput));
  for (const field of m.fields) {
    const control = inputControl(field, item?.data ? item.data[field.key] : '');
    if (field.type === 'boolean') form.append(h('label', {className: 'check'}, control, h('span', {}, field.label)));
    else form.append(labelled(field.label, control, field.required));
  }
  const preview = h('div');
  const error = h('p', {className: 'formError', role: 'alert'});
  const payload = () => {
    const data = formValues(form), label = data.label || '', provider = data.provider || '';
    delete data.label; delete data.provider;
    return {module: m.key, label, provider, data};
  };
  const calcBtn = btn('Calculate preview', async () => {
    error.textContent = '';
    if (!form.reportValidity()) return;
    calcBtn.disabled = true;
    try {
      const calc = await api('/finance/calculate', 'POST', payload());
      preview.replaceChildren(displayCalc(calc, item?.currency || Life.profile?.currency || 'INR'));
    } catch (e) { error.textContent = e.message; }
    finally { calcBtn.disabled = false; }
  });
  const footer = h('div', {className: 'form'});
  if (item?.id) footer.append(btn('Delete', async () => {
    if (!confirm('Delete this financial record?')) return;
    try { await api('/finance/items/' + item.id, 'DELETE'); closeDialog(); Life.render(); }
    catch (e) { error.textContent = e.message; }
  }, 'danger'));
  footer.append(btn('Cancel', closeDialog), h('button', {className: 'primary'}, 'Save'));
  form.append(h('div', {className: 'form'}, calcBtn), preview, error, footer);
  form.onsubmit = async e => {
    e.preventDefault();
    error.textContent = '';
    if (!form.reportValidity()) return;
    const saveBtn = form.querySelector('button.primary');
    if (saveBtn) saveBtn.disabled = true;
    try {
      await api('/finance/items' + (item?.id ? '/' + item.id : ''), item?.id ? 'PUT' : 'POST', payload());
      closeDialog();
      Life.render();
    } catch (err) {
      error.textContent = err.message;
      if (saveBtn) saveBtn.disabled = false;
    }
  };
  showDialog(form);
}

function financeCard(m, item) {
  const owner = Number(item.owner_id) === Number(Life.profile?.id);
  const titleWrap = h('div', {},
    h('h3', {}, item.label),
    h('small', {className: 'muted'}, [item.provider, item.owner_name, item.currency, item.source].filter(Boolean).join(' · ')));
  const top = h('div', {className: 'head'}, titleWrap, owner ? btn('Edit', () => editFinance(m, item), 'ghost') : null);
  const details = h('div', {className: 'detailsLine'});
  for (const field of m.fields) {
    if (item.data && item.data[field.key] !== undefined) details.append(h('span', {}, field.label + ': ' + item.data[field.key]));
  }
  return h('article', {className: 'card financeCard'}, top, details,
    displayCalc(item.calculated, item.currency),
    h('small', {className: 'muted'}, 'Updated ' + String(item.updated_at || '')));
}

async function moduleView(key) {
  const specs = await modules();
  const m = specs.find(x => x.key === key);
  if (!m) return [card(muted('This finance module is unavailable.'))];
  const rows = await api('/finance/items?scope=' + Life.scope + '&module=' + m.key);
  const out = [
    h('div', {className: 'head'},
      h('div', {}, h('h1', {}, m.title),
        muted(m.key === 'LOAN' || m.key === 'STAKING'
          ? 'Due dates appear on each record. Estimates are separate from confirmed balances.'
          : Life.scope === 'mine' ? 'Your private records' : 'Family records visible under your permissions')),
      btn('Add ' + m.title.toLowerCase().replace(/s$/, ''), () => editFinance(m), 'primary')),
    scopeToggle()
  ];
  if (!rows.length) out.push(card(muted('No records yet.')));
  else out.push(h('div', {className: 'cols1'}, rows.map(item => financeCard(m, item))));
  return out;
}

V.overview = async () => {
  const data = await api('/finance/dashboard?scope=' + Life.scope);
  const out = [h('div', {className: 'head'},
    h('div', {}, h('h1', {}, 'Portfolio overview'), muted('Recorded values by currency')),
    scopeToggle())];
  const entries = Object.entries(data.currencies || {});
  if (!entries.length) out.push(card(muted('No financial records yet. Bank accounts and holdings appear in their own sections.')));
  const metricKeys = [['netWorth', 'Recorded net worth'], ['assets', 'Assets'], ['liabilities', 'Liabilities'], ['BANK', 'Banks'], ['STOCK', 'Stocks'], ['CRYPTO', 'Crypto'], ['STAKING', 'Staking'], ['FUND', 'Mutual funds'], ['LOAN', 'Loans']];
  for (const [currency, totals] of entries) {
    const grid = h('div', {className: 'calcGrid'}, metricKeys.filter(([k]) => totals[k] !== undefined).map(([k, label]) =>
      h('div', {className: 'miniMetric' + (k === 'netWorth' ? ' heroMetric' : '')},
        h('small', {}, label), h('strong', {}, currencyFormat(totals[k], currency)))));
    out.push(card(h('div', {className: 'head'}, h('h2', {}, currency), muted('Recorded currency totals')), grid));
  }
  if (data.reminders?.length) {
    out.push(card(h('div', {className: 'head'}, h('h2', {}, 'Upcoming and overdue')),
      data.reminders.map(r => h('p', {className: 'detailsLine'}, r.label + ' · ' + r.owner + ' · ' + r.kind.replace(/([A-Z])/g, ' $1') + ' · ' + (r.days < 0 ? Math.abs(r.days) + ' days overdue' : r.days + ' days remaining')))));
  }
  out.push(card(muted(data.unvaluedItems + ' item(s) lack a current value. ' + data.notice)));
  return out;
};

Object.entries(MODULE_ROUTES).forEach(([route, key]) => { V[route] = () => moduleView(key); });

function entryDialog(definition, entry = null) {
  const kindSelect = h('select', {name: 'kind', required: true}, Object.entries(KINDS).map(([k, label]) => h('option', {value: k}, label)));
  kindSelect.value = entry?.kind || definition.kind;
  const titleInput = h('input', {name: 'title', required: true, maxLength: 120, value: entry?.title || ''});
  const platformInput = h('input', {name: 'platform', maxLength: 100, placeholder: 'e.g. Zerodha', value: entry?.platform || ''});
  const amountInput = h('input', {name: 'amount', type: 'number', step: '.01', min: 0, required: true, value: entry?.amount ?? ''});
  const investedInput = h('input', {name: 'invested', type: 'number', step: '.01', min: 0, value: entry?.invested ?? ''});
  const dueInput = h('input', {name: 'dueDate', type: 'date', value: entry?.due_date || ''});
  const notesInput = h('textarea', {name: 'notes', maxLength: 2000, value: entry?.notes || ''});
  const sharedInput = h('input', {name: 'shared', type: 'checkbox', checked: !!entry?.shared});
  const error = h('p', {className: 'formError', role: 'alert'});
  const form = h('form', {onsubmit: async e => {
    e.preventDefault();
    error.textContent = '';
    const data = formValues(form);
    data.shared = sharedInput.checked;
    data.invested = data.invested || null;
    data.dueDate = data.dueDate || null;
    try {
      await api('/entries' + (entry?.id ? '/' + entry.id : ''), entry?.id ? 'PUT' : 'POST', data);
      closeDialog();
      Life.render();
    } catch (err) { error.textContent = err.message; }
  }},
  dialogHead(entry?.id ? 'Edit record' : 'Add record'),
  labelled('Category', kindSelect, true),
  labelled('Name / description', titleInput, true),
  labelled('Platform / person', platformInput),
  h('div', {className: 'cols2'},
    labelled('Current / outstanding value', amountInput, true),
    labelled('Original investment', investedInput)),
  labelled('Due date (optional)', dueInput),
  labelled('Notes', notesInput),
  h('label', {className: 'check'}, sharedInput, h('span', {}, 'Legacy sharing marker (admin permissions control access)')),
  error,
  h('div', {className: 'form'},
    entry?.id ? btn('Delete', async () => {
      if (!confirm('Delete this record permanently?')) return;
      try { await api('/entries/' + entry.id, 'DELETE'); closeDialog(); Life.render(); }
      catch (err) { error.textContent = err.message; }
    }, 'danger') : null,
    btn('Cancel', closeDialog),
    h('button', {className: 'primary'}, 'Save record')));
  showDialog(form);
}

Object.entries(LEGACY).forEach(([route, definition]) => {
  V[route] = async () => {
    const entries = await api('/entries?scope=' + Life.scope);
    const list = entries.filter(e => e.kind === definition.kind);
    const totals = {};
    list.forEach(e => { const c = e.currency || 'INR'; totals[c] = (totals[c] || 0) + Number(e.amount || 0); });
    const recordBox = h('div', {id: 'records', className: 'cols1'});
    const count = h('span', {}, '');
    const empty = () => muted('No records here yet.');
    const entryRow = e => {
      const owner = Number(e.owner_id) === Number(Life.profile?.id);
      const meta = [e.platform, e.owner_name, e.shared ? 'Legacy shared marker' : '', e.due_date ? 'Due ' + e.due_date : ''].filter(Boolean).join(' · ');
      return h('div', {className: 'row'},
        h('span', {className: 'tag'}, KINDS[e.kind]),
        h('span', {className: 'grow'}, h('strong', {}, e.title), meta ? h('small', {className: 'meta muted'}, meta) : null),
        h('strong', {}, moneyC(e.amount, e.currency || 'INR')),
        owner ? btn('Edit', () => entryDialog(definition, e), 'ghost') : null);
    };
    const draw = () => {
      const q = (Life.entryQuery || '').trim().toLowerCase();
      const filtered = list.filter(e => [e.title, e.platform, e.owner_name, e.notes].join(' ').toLowerCase().includes(q));
      count.textContent = filtered.length + ' record' + (filtered.length === 1 ? '' : 's') + ' · ' + (Life.scope === 'mine' ? 'Your private workspace' : 'Visible under your family permissions');
      recordBox.replaceChildren(...(filtered.length ? filtered.map(entryRow) : [empty()]));
    };
    const search = h('input', {type: 'search', placeholder: 'Search records', 'aria-label': 'Search records', value: Life.entryQuery || '',
      oninput: e => { Life.entryQuery = e.target.value; draw(); }});
    draw();
    const out = [
      h('div', {className: 'head'},
        h('div', {}, h('h1', {}, definition.title), count),
        btn('Add record', () => entryDialog(definition), 'primary')),
      scopeToggle()
    ];
    if (Object.keys(totals).length) {
      out.push(card(h('h3', {}, 'Total'), h('div', {className: 'calcGrid'}, Object.entries(totals).map(([currency, value]) =>
        h('div', {className: 'miniMetric'}, h('small', {}, currency), h('strong', {}, moneyC(value, currency)))))));
    }
    out.push(card(h('div', {className: 'head'}, h('h2', {}, 'Records'), search), recordBox));
    return out;
  };
});

V.family = async () => {
  const members = await api('/members');
  const isAdmin = !!Life.profile?.admin;
  const membersBox = h('div', {id: 'members'}, members.map(m => {
    const row = h('div', {className: 'memberRow'});
    row.append(h('div', {className: 'head'},
      h('strong', {}, m.display_name + ' · ' + m.username),
      m.admin ? h('span', {className: 'tag'}, 'Admin') : null));
    if (isAdmin && !m.admin) {
      const viewCb = h('input', {type: 'checkbox', checked: !!m.family_view});
      const blockCb = h('input', {type: 'checkbox', checked: !!m.blocked});
      const status = h('p', {className: 'muted', role: 'status'});
      const save = btn('Save permissions', async () => {
        save.disabled = viewCb.disabled = blockCb.disabled = true;
        status.textContent = 'Saving…';
        try {
          await api('/members/' + m.id + '/permissions', 'PUT', {familyView: viewCb.checked, blocked: blockCb.checked});
          status.textContent = 'Permissions saved.';
        } catch (e) { status.textContent = e.message; }
        finally { save.disabled = viewCb.disabled = blockCb.disabled = false; }
      });
      viewCb.onchange = blockCb.onchange = () => { status.textContent = ''; };
      row.append(
        h('label', {className: 'check'}, viewCb, h('span', {}, 'Can view family finances')),
        h('label', {className: 'check'}, blockCb, h('span', {}, 'Block login')),
        save, status);
    }
    return row;
  }));
  const out = [
    h('div', {className: 'head'}, h('div', {}, h('h1', {}, 'Family & admin'), muted('Manage members and who can view family finances.')))
  ];
  out.push(card(h('div', {className: 'head'}, h('h2', {}, 'Family members')), membersBox));
  if (!isAdmin) out.push(card(muted('Only a family administrator can create members or change permissions.')));
  if (isAdmin) {
    const form = h('form', {id: 'memberForm', onsubmit: async e => {
      e.preventDefault();
      const err = e.target.querySelector('.formError');
      err.textContent = '';
      try {
        await api('/members', 'POST', Object.fromEntries(new FormData(e.target)));
        await Life.render();
      } catch (x) { err.textContent = x.message; }
    }},
    h('h3', {}, 'Add family member'),
    labelled('Display name', h('input', {name: 'name', required: true, maxLength: 100}), true),
    labelled('Username', h('input', {name: 'username', required: true, autocomplete: 'off', pattern: '[A-Za-z0-9_.-]{3,64}'}), true),
    labelled('Temporary password', h('input', {name: 'password', type: 'password', minLength: 12, maxLength: 128, required: true, autocomplete: 'new-password'}), true),
    h('p', {className: 'formError', role: 'alert'}),
    h('div', {className: 'form'}, h('button', {className: 'primary'}, 'Create member')));
    out.push(card(form));
  }
  return out;
};

V.profile = async () => {
  const profile = await api('/profile');
  Life.profile = profile;
  const status = h('p', {className: 'muted', role: 'status'});
  const error = h('p', {className: 'formError', role: 'alert'});
  const form = h('form', {onsubmit: async e => {
    e.preventDefault();
    error.textContent = ''; status.textContent = '';
    try {
      const saved = await api('/profile', 'PUT', formValues(e.target));
      Life.profile = saved;
      e.target.elements.name.value = saved.name || '';
      e.target.elements.email.value = saved.email || '';
      e.target.elements.phone.value = saved.phone || '';
      e.target.elements.country.value = saved.country || '';
      e.target.elements.currency.value = saved.currency || '';
      status.textContent = 'Profile saved.';
    } catch (x) { error.textContent = x.message; }
  }},
  labelled('Name', h('input', {name: 'name', required: true, value: profile.name || ''}), true),
  labelled('Email', h('input', {name: 'email', type: 'email', value: profile.email || ''})),
  labelled('Phone', h('input', {name: 'phone', value: profile.phone || ''})),
  labelled('ISO country (IN, AE, US)', h('input', {name: 'country', required: true, value: profile.country || ''}), true),
  labelled('Currency (INR, AED, USD)', h('input', {name: 'currency', required: true, value: profile.currency || ''}), true),
  muted('New records inherit your currency. Existing records retain their original currency. No automatic FX conversion.'),
  error, status,
  h('div', {className: 'form'}, h('button', {className: 'primary'}, 'Save profile')));
  return [
    h('div', {className: 'head'}, h('div', {}, h('h1', {}, 'Profile'), muted('Your account, region and default currency.'))),
    card(form)
  ];
};

async function downloadWorkbook(params) {
  const r = await fetch('/api/workbooks/export?' + params.toString(), {headers: {Authorization: 'Bearer ' + token}, cache: 'no-store'});
  if (!r.ok) throw new Error('Export failed');
  const url = URL.createObjectURL(await r.blob());
  const a = h('a', {href: url, download: 'Portfolio-' + params.get('mode') + '.xlsx'});
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

V.workbooks = async () => {
  const specs = await modules();
  const exportError = h('p', {className: 'formError', role: 'alert'});
  const mode = h('select', {name: 'mode'}, h('option', {value: 'template'}, 'Template (headers only)'), h('option', {value: 'data'}, 'Data'));
  const fieldsInput = h('input', {name: 'fields', placeholder: 'Optional comma-separated field keys (all if blank)'});
  const checks = specs.map(m => { const cb = h('input', {type: 'checkbox', checked: true}); return [m, cb]; });
  const exportForm = h('form', {onsubmit: async e => {
    e.preventDefault();
    exportError.textContent = '';
    const picked = checks.filter(([, cb]) => cb.checked);
    if (!picked.length) { exportError.textContent = 'Select a module'; return; }
    const params = new URLSearchParams({mode: mode.value});
    for (const [m] of picked) params.append('modules', m.key);
    for (const key of fieldsInput.value.split(',').map(x => x.trim()).filter(Boolean)) params.append('fields', key);
    try { await downloadWorkbook(params); }
    catch (err) { exportError.textContent = err.message; }
  }},
  h('h3', {}, 'Export'),
  muted('Choose modules and optional field names. Templates contain headers only. Data export includes only your own records.'),
  labelled('Export type', mode, true),
  h('div', {className: 'checks'}, checks.map(([m, cb]) => h('label', {className: 'check'}, cb, h('span', {}, m.title)))),
  labelled('Optional comma-separated field keys (all if blank)', fieldsInput),
  exportError,
  h('div', {className: 'form'}, h('button', {className: 'primary'}, 'Download XLSX')));

  const fileInput = h('input', {type: 'file', accept: '.xlsx'});
  const preview = h('div');
  const importError = h('p', {className: 'formError', role: 'alert'});
  const previewBtn = btn('Preview file', async () => {
    importError.textContent = '';
    preview.replaceChildren();
    if (!fileInput.files[0]) { importError.textContent = 'Select XLSX'; return; }
    const fd = new FormData();
    fd.append('file', fileInput.files[0]);
    const r = await fetch('/api/workbooks/preview', {method: 'POST', headers: {Authorization: 'Bearer ' + token}, body: fd});
    if (!r.ok) { importError.textContent = 'Preview failed'; return; }
    const data = await r.json();
    preview.append(h('h3', {}, data.rows.length + ' valid rows · ' + data.currency));
    for (const error of data.errors || []) preview.append(h('p', {className: 'formError'}, error));
    for (const row of data.rows) preview.append(h('p', {className: 'detailsLine'}, row.module + ' · ' + row.label + ' · ' + (row.provider || '') + ' · ' + JSON.stringify(row.data)));
    if (data.rows.length) preview.append(btn('Confirm import valid rows', async () => {
      if (!confirm('Import these ' + data.rows.length + ' rows?')) return;
      try {
        const result = await api('/workbooks/confirm', 'POST', {previewId: data.previewId});
        preview.replaceChildren(h('p', {}, 'Imported ' + result.imported + ' rows.'));
      } catch (err) { importError.textContent = err.message; }
    }, 'primary'));
  });
  const importCard = card(
    h('h3', {}, 'Import'),
    muted('Use an exported template; paste values, not formulas. Review valid rows and errors before saving.'),
    h('div', {className: 'form'}, fileInput, previewBtn), importError, preview);

  return [
    h('div', {className: 'head'}, h('div', {}, h('h1', {}, 'Import / export'), muted('Excel workbooks for finance modules.'))),
    card(exportForm), importCard
  ];
};

function connectionCard(c, profile) {
  const cardEl = h('article', {className: 'card financeCard'});
  cardEl.append(
    h('div', {className: 'head'},
      h('div', {}, h('h3', {}, c.label + ' · ' + c.provider),
        h('small', {className: 'muted'}, (c.enabled ? 'Enabled' : 'Disabled') + ' · ' + c.status + ' · Last sync ' + (c.last_sync || 'Never') + ' · Expiry ' + (c.expires_at || 'Not reported'))),
      h('div', {className: 'chips'},
        btn('Edit', () => editConnection(c), 'ghost'),
        btn('Delete', async () => {
          if (!confirm('Delete connection? Revoke it at provider too.')) return;
          try { await api('/connections/' + c.id, 'DELETE'); Life.render(); }
          catch (e) { Life.error(e.message); }
        }, 'danger'))));
  if (c.last_error) cardEl.append(h('p', {className: 'formError'}, c.last_error));
  if (c.enabled) {
    if (c.provider === 'ZERODHA') {
      const linkBox = h('div');
      const loginBtn = btn('Get login link', async () => {
        try { const data = await api('/connections/' + c.id + '/login-url'); linkBox.replaceChildren(h('a', {href: data.url, target: '_blank', rel: 'noopener noreferrer'}, 'Open Zerodha login')); }
        catch (e) { Life.error(e.message); }
      });
      const authBox = h('div');
      const authBtn = btn('Authorize request token', () => {
        const form = h('form', {onsubmit: async e => {
          e.preventDefault();
          try { await api('/connections/' + c.id + '/authorize', 'POST', formValues(e.target)); Life.render(); }
          catch (err) { Life.error(err.message); }
        }},
        labelled('Request token from your registered redirect', h('input', {name: 'requestToken', type: 'password', required: true}), true),
        h('div', {className: 'form'}, h('button', {className: 'primary'}, 'Authorize')));
        authBox.replaceChildren(form);
      });
      cardEl.append(h('div', {className: 'form'}, loginBtn, authBtn), linkBox, authBox);
    }
    if (c.provider === 'COINGECKO') {
      const priceOut = h('div');
      const priceForm = h('form', {onsubmit: async e => {
        e.preventDefault();
        try {
          const data = await api('/connections/' + c.id + '/price', 'POST', formValues(e.target));
          priceOut.replaceChildren(h('p', {className: 'detailsLine'}, currencyFormat(data.price, data.currency) + ' · provider timestamp ' + (data.providerUpdatedAt ? new Date(data.providerUpdatedAt * 1000).toISOString() : 'unknown')));
        } catch (err) { Life.error(err.message); }
      }},
      labelled('CoinGecko coin ID (e.g. bitcoin)', h('input', {name: 'instrument', required: true})),
      labelled('Fiat currency', h('input', {name: 'currency', required: true, value: profile.currency || 'INR'})),
      h('div', {className: 'form'}, h('button', {className: 'primary'}, 'Fetch price')));
      cardEl.append(priceForm, priceOut);
    }
    const snap = h('div');
    cardEl.append(btn('Test / fetch snapshot', async () => {
      try {
        const data = await api('/connections/' + c.id + '/sync', 'POST');
        snap.replaceChildren(h('p', {className: 'muted'}, data.notice));
        const specs = await modules();
        for (const row of data.rows || []) {
          const spec = specs.find(m => m.key === row.module);
          snap.append(h('article', {className: 'card financeCard'},
            h('strong', {}, row.label + ' · ' + row.provider),
            h('p', {className: 'muted'}, JSON.stringify(row.data)),
            btn('Review and add', () => editFinance(spec, {...row, id: null, currency: profile.currency}), 'ghost')));
        }
      } catch (err) { Life.error(err.message); }
    }), snap);
  }
  return cardEl;
}

async function editConnection(c = null) {
  const provider = h('select', {name: 'provider', required: true, disabled: !!c}, ['ZERODHA', 'BINANCE', 'COINGECKO'].map(p => h('option', {value: p}, p)));
  provider.value = c?.provider || 'ZERODHA';
  const labelInput = h('input', {name: 'label', required: true, value: c?.label || ''});
  const apiKey = h('input', {name: 'apiKey', type: 'password', required: !c, autocomplete: 'off'});
  const apiSecret = h('input', {name: 'apiSecret', type: 'password', autocomplete: 'off'});
  const enabled = h('input', {name: 'enabled', type: 'checkbox', checked: c?.enabled ?? true});
  const error = h('p', {className: 'formError', role: 'alert'});
  const form = h('form', {onsubmit: async e => {
    e.preventDefault();
    error.textContent = '';
    const data = formValues(form);
    data.provider = provider.value;
    if (!data.label) { error.textContent = 'Connection name required'; return; }
    if (!c && !data.apiKey) { error.textContent = 'API key required'; return; }
    try {
      await api('/connections' + (c ? '/' + c.id : ''), c ? 'PUT' : 'POST', data);
      closeDialog();
      Life.render();
    } catch (err) { error.textContent = err.message; }
  }},
  dialogHead(c ? 'Edit connection' : 'Add connection'),
  labelled('Provider', provider, true),
  labelled('Connection name', labelInput, true),
  labelled(c ? 'New API key (blank keeps existing)' : 'API key', apiKey, !c),
  labelled('API secret (not needed for CoinGecko)', apiSecret),
  h('label', {className: 'check'}, enabled, h('span', {}, 'Enabled')),
  error,
  h('div', {className: 'form'}, btn('Cancel', closeDialog), h('button', {className: 'primary'}, 'Save connection')));
  showDialog(form);
}

V.connections = async () => {
  const [list, profile] = await Promise.all([api('/connections'), api('/profile')]);
  Life.profile = profile;
  const out = [h('div', {className: 'head'},
    h('div', {}, h('h1', {}, 'API connections'), muted('Free/read-only provider operations. Keep trading and withdrawal permissions off; live availability depends on provider.')),
    btn('Add connection', () => editConnection(), 'primary'))];
  if (!list.length) out.push(card(muted('No API connections yet.')));
  else out.push(h('div', {className: 'cols1'}, list.map(c => connectionCard(c, profile))));
  return out;
};
})();
