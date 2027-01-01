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

const familyLink = () => btn(tr('Family sharing'), () => Life.go('family'));
const pretty = name => name.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
const currencyFormat = (value, currency) => value === null || value === undefined ? tr('Not recorded') : moneyC(value, currency);
const fieldText = (field, value, currency) => {
  if (field.type === 'money') return moneyC(value, currency);
  if (field.type === 'boolean') return value === true || value === 'true' ? tr('Yes') : tr('No');
  if (field.type === 'date') return fmtDay(value, {day: 'numeric', month: 'short', year: 'numeric'});
  return field.type === 'select' ? tr(String(value)) : String(value);
};
const updatedText = value => {
  const d = new Date(value || '');
  return isNaN(d) ? '' : msg('Updated %1',d.toLocaleDateString(locale(), {day: 'numeric', month: 'short', year: 'numeric'}));
};
const AMOUNT_KEYS = new Set(['currentValue', 'invested', 'profitLoss', 'estimatedMonthlyPayment', 'estimatedTotalInterest', 'estimatedTotalRepayment', 'projectedMaturityValue']);

function displayCalc(calc, currency) {
  const cards = [];
  for (const [key, value] of Object.entries(calc || {})) {
    if (value === null || value === undefined || typeof value === 'boolean') continue;
    const isAmount = AMOUNT_KEYS.has(key);
    const label = tr(pretty(key));
    const text = isAmount ? currencyFormat(value, currency) : String(value) + (key.endsWith('Percent') ? '%' : '');
    cards.push(h('div', {className: 'miniMetric'}, h('small', {}, label), h('strong', {}, text)));
  }
  return h('div', {className: 'calcGrid'}, cards);
}

function inputControl(field, value) {
  if (field.type === 'select') {
    const options = field.choices || [];
    const selectEl = h('select', {name: field.key, required: !!field.required},
      !field.required ? h('option', {value: ''}, tr('Select')) : null,
      options.map(c => h('option', {value: c}, tr(c))));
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
  form.append(dialogHead(item?.id ? tr('Edit') + ' · ' + tr(m.title) : tr('Add') + ' · ' + tr(m.title)),
    labelled(m.label, labelInput, true),
    labelled(m.provider, providerInput));
  for (const field of m.fields) {
    const control = inputControl(field, item?.data ? item.data[field.key] : '');
    if (field.type === 'boolean') form.append(h('label', {className: 'check'}, control, h('span', {}, tr(field.label))));
    else form.append(labelled(field.label, control, field.required));
  }
  const preview = h('div');
  const error = h('p', {className: 'formError', role: 'alert'});
  const payload = () => {
    const data = formValues(form), label = data.label || '', provider = data.provider || '';
    delete data.label; delete data.provider;
    return {module: m.key, label, provider, data};
  };
  const calcBtn = btn(tr('Calculate preview'), async () => {
    error.textContent = '';
    if (!form.reportValidity()) return;
    calcBtn.disabled = true;
    try {
      const calc = await api('/finance/calculate', 'POST', payload());
      preview.replaceChildren(displayCalc(calc, item?.currency || Life.profile?.currency || 'INR'));
    } catch (e) { error.textContent = tr(e.message); }
    finally { calcBtn.disabled = false; }
  });
  const footer = h('div', {className: 'form'});
  if (item?.id) footer.append(btn(tr('Delete'), async () => {
    if (!confirm(tr('Delete this financial record?'))) return;
    try { await api('/finance/items/' + item.id, 'DELETE'); closeDialog(); Life.render(); }
    catch (e) { error.textContent = tr(e.message); }
  }, 'danger'));
  footer.append(btn(tr('Cancel'), closeDialog), h('button', {className: 'primary'}, tr('Save')));
  form.append(h('div', {className: 'form'}, calcBtn), preview, error, footer);
  form.onsubmit = guardedSubmit(async e => {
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
      error.textContent = tr(err.message);
      if (saveBtn) saveBtn.disabled = false;
    }
  });
  showDialog(form);
}

function financeCard(m, item) {
  const owner = Number(item.owner_id) === Number(Life.profile?.id);
  const titleWrap = h('div', {},
    h('h3', {}, item.label),
    h('small', {className: 'muted'}, [item.provider, item.owner_name, item.currency, item.source === 'MANUAL' ? 'Manual' : item.source].filter(Boolean).join(' · ')));
  const top = h('div', {className: 'head'}, titleWrap, owner ? btn(tr('Edit'), () => editFinance(m, item), 'ghost') : null);
  const details = h('div', {className: 'detailsLine'});
  for (const field of m.fields) {
    if (item.data && item.data[field.key] !== undefined) details.append(h('span', {}, tr(field.label) + ': ' + fieldText(field, item.data[field.key], item.currency)));
  }
  return h('article', {className: 'card financeCard'}, top, details,
    displayCalc(item.calculated, item.currency),
    h('small', {className: 'muted'}, updatedText(item.updated_at)));
}

async function moduleView(key) {
  const specs = await modules();
  const m = specs.find(x => x.key === key);
  if (!m) return [card(muted(tr('This finance module is unavailable.')))];
  const rows = await api('/finance/items?scope=' + Life.scope + '&module=' + m.key);
  const out = [
    h('div', {className: 'head'},
      h('div', {}, h('h1', {}, tr(m.title)),
        muted(tr(m.key === 'LOAN' || m.key === 'STAKING'
          ? 'Due dates appear on each record. Estimates are separate from confirmed balances.'
          : Life.scope === 'mine' ? 'Your private records' : 'Family records visible under your permissions'))),
      btn(Life.data?.lang==='en' ? 'Add ' + m.title.toLowerCase().replace(/s$/, '') : tr('Add') + ' · ' + tr(m.title), () => editFinance(m), 'primary')),
    familyLink()
  ];
  if (!rows.length) out.push(card(muted(tr('No records yet.'))));
  else out.push(h('div', {className: 'cols1'}, rows.map(item => financeCard(m, item))));
  return out;
}

Object.entries(MODULE_ROUTES).forEach(([route, key]) => { V[route] = () => moduleView(key); });

/* ---------- Overview ---------- */
let overviewMonth = null, overviewCurrency = null, overviewGauge = 'overall', overviewGroup = null;
Life.resetOverview = () => {
  overviewMonth = overviewCurrency = overviewGroup = null;
  Life.taskFilter = 'All';
  overviewGauge = 'overall';
};

const ovGrow = (...kids) => h('span', {className: 'grow'}, ...kids);
const ovMeta = (...parts) => {
  const text = parts.filter(v => v !== undefined && v !== null && v !== '').join(' · ');
  return text ? h('small', {className: 'meta muted'}, text) : null;
};
const ovEmpty = text => muted(tr(text));
const ovDate = value => {
  const s = String(value || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? fmtDay(s, {month: 'short', day: 'numeric', year: 'numeric'}) : s;
};
const ovAmount = (value, currency) => Number.isFinite(Number(value)) ? moneyC(Number(value), currency) : '—';
const ovCategory = (d, id, stored = false) => {
  const found = (d.categories || []).find(c => c.id === id);
  return found ? (stored ? found.name : categoryLabel(found)) : (id || (stored ? 'General' : t('General')));
};
const ovClamp = value => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
const ovMonthKey = (month, delta) => {
  const base = parseDay(month + '-01');
  return iso(new Date(base.getFullYear(), base.getMonth() + delta, 1, 12)).slice(0,7);
};
const ovMonthName = month => parseDay(month + '-01').toLocaleDateString(locale(), {month: 'long', year: 'numeric'});
const ovSvgEl = (tag, attrs = {}) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    e.setAttribute(k, v);
  }
  return e;
};

const OV_BUDGET_COLORS = {
  Food: 'var(--chart-1)', Bills: 'var(--chart-2)', Transport: 'var(--chart-3)', Shopping: 'var(--chart-4)',
  Home: 'var(--chart-5)', Health: 'var(--chart-6)', Fun: 'var(--chart-7)', Other: 'var(--chart-8)'
};
const OV_MODULE_COLORS = {
  BANK: 'var(--chart-1)', STOCK: 'var(--chart-3)', CRYPTO: 'var(--chart-2)', STAKING: 'var(--chart-4)',
  FUND: 'var(--chart-5)', Legacy: 'var(--chart-6)', Other: 'var(--chart-8)'
};

const ovFoldSlices = (entries, max = 5) => {
  const sorted = entries.filter(([, value]) => Number(value) > 0).sort((a, b) => Number(b[1]) - Number(a[1]));
  if (sorted.length <= max) return sorted.map(([label, value]) => [label, Number(value)]);
  const top = sorted.slice(0, max - 1).map(([label, value]) => [label, Number(value)]);
  const rest = sorted.slice(max - 1).reduce((sum, [, value]) => sum + Number(value), 0);
  const other = top.find(([label]) => label === 'Other');
  if (other) other[1] += rest;
  else top.push(['Other', rest]);
  return top;
};

const ovDonut = (slices, opts) => {
  const total = slices.reduce((sum, slice) => sum + Number(slice.value || 0), 0);
  if (!total || !slices.length) return ovEmpty(opts.empty || 'No data to chart yet.');
  const radius = 42, circumference = 2 * Math.PI * radius;
  const svg = ovSvgEl('svg', {viewBox: '0 0 120 120', class: 'donutSvg', role: 'img',
    'aria-label': opts.ariaLabel || `${opts.centerLabel}: ${opts.centerValue}`});
  svg.append(ovSvgEl('circle', {cx: 60, cy: 60, r: radius, class: 'donutTrack'}));
  let offset = 0;
  const circles = [];
  const wrap = h('div', {className: 'donutWrap'});
  const centerText = value => h('strong', {className: String(value).length > 9 ? 'wideValue' : ''}, value);
  const center = h('div', {className: 'donutCenter', 'aria-live': 'polite'});
  const caption = h('div', {className: 'donutMobileCaption', 'aria-live': 'polite'});
  // The small-screen ring always contains a short code or percentage. Keep
  // exact amounts and the complete label outside the ring rather than clipping them.
  const updateCenter = (value, label, compact) => {
    center.replaceChildren(centerText(value), h('small', {}, label),
      h('span', {className: 'donutShort'}, compact));
    caption.replaceChildren(h('span', {}, label),
      ...(String(compact) !== String(value) ? [h('strong', {}, value)] : []));
  };
  const resetCenter = () => updateCenter(opts.centerValue, tr(opts.centerLabel), opts.centerCompact ?? opts.centerValue);
  resetCenter();
  const legendButtons = [];
  const focus = index => {
    const current = wrap.dataset.active === undefined || wrap.dataset.active === '' ? -1 : Number(wrap.dataset.active);
    const next = current === index ? -1 : index;
    wrap.dataset.active = next < 0 ? '' : String(next);
    wrap.classList.toggle('hasActive', next >= 0);
    circles.forEach((circle, i) => circle.classList.toggle('active', i === next));
    legendButtons.forEach((button, i) => button.setAttribute('aria-pressed', i === next ? 'true' : 'false'));
    const slice = next >= 0 ? slices[next] : null;
    if (slice) updateCenter(opts.format(slice.value), slice.label, Math.round(slice.value * 100 / total) + '%');
    else resetCenter();
  };
  slices.forEach((slice, i) => {
    const value = Math.max(0, Number(slice.value || 0));
    const length = circumference * value / total;
    const color = slice.color || `var(--chart-${(i % 8) + 1})`;
    const circle = ovSvgEl('circle', {cx: 60, cy: 60, r: radius, class: 'donutSegment',
      'stroke-dasharray': length + ' ' + Math.max(0, circumference - length),
      'stroke-dashoffset': (-offset).toFixed(3)});
    circle.style.setProperty('stroke', color);
    circle.style.cursor = 'pointer';
    circle.addEventListener('click', () => focus(i));
    const title = ovSvgEl('title');
    title.textContent = `${slice.label}: ${opts.format(value)} (${Math.round(value * 100 / total)}%)`;
    circle.append(title);
    circles.push(circle);
    svg.append(circle);
    offset += length;
  });
  wrap.append(svg, center);
  const legend = h('div', {className: 'chartLegend'}, slices.map((slice, i) => {
    const value = Number(slice.value || 0);
    const color = slice.color || `var(--chart-${(i % 8) + 1})`;
    const item = h('button', {type: 'button', className: 'legendItem', 'aria-pressed': 'false',
      'aria-label': `${slice.label}: ${opts.format(value)}, ${Math.round(value * 100 / total)}%`,
      onclick: () => focus(i)},
      h('span', {className: 'legendSwatch', style: {background: color}, 'aria-hidden': 'true'}),
      h('span', {className: 'legendLabel'}, slice.label),
      h('span', {className: 'legendFigures'}, h('strong', {}, opts.format(value)), h('small', {}, Math.round(value * 100 / total) + '%')));
    legendButtons.push(item);
    return item;
  }));
  return h('div', {className: 'donutLayout'}, wrap, legend, caption);
};

const ovGauge = (score, color, ariaLabel, label) => {
  const hasScore = score !== null && score !== undefined;
  const clamped = hasScore ? ovClamp(score) : 0;
  const cx = 120, cy = 118, r = 86;
  const startX = cx - r, startY = cy;
  const endX = cx + r, endY = cy;
  const angle = Math.PI * clamped / 100;
  const valueX = cx - r * Math.cos(angle), valueY = cy - r * Math.sin(angle);
  const svg = ovSvgEl('svg', {viewBox: '0 0 240 148', class: 'ovGaugeSvg', role: 'img', 'aria-label': ariaLabel});
  svg.append(ovSvgEl('path', {d: `M ${startX} ${startY} A ${r} ${r} 0 0 1 ${endX} ${endY}`, class: 'ovGaugeTrack'}));
  if (clamped > 0) {
    const valuePath = ovSvgEl('path', {d: `M ${startX} ${startY} A ${r} ${r} 0 0 1 ${valueX.toFixed(2)} ${valueY.toFixed(2)}`, class: 'ovGaugeValue'});
    valuePath.style.setProperty('stroke', color);
    svg.append(valuePath);
  }
  [0, 0.25, 0.5, 0.75, 1].forEach(t => {
    const a = Math.PI * t, r1 = r + 10, r2 = r + 15;
    svg.append(ovSvgEl('line', {
      x1: (cx - r1 * Math.cos(a)).toFixed(2), y1: (cy - r1 * Math.sin(a)).toFixed(2),
      x2: (cx - r2 * Math.cos(a)).toFixed(2), y2: (cy - r2 * Math.sin(a)).toFixed(2),
      class: 'ovGaugeTick'
    }));
  });
  const center = h('div', {className: 'ovGaugeCenter'},
    h('strong', {}, hasScore ? String(clamped) : '—', hasScore ? h('span', {}, '%') : null),
    h('small', {}, hasScore ? (label || 'today’s balance') : 'no check-in yet'));
  return h('div', {className: 'ovGaugeWrap'}, svg, center);
};

const ovFact = (label, value) => h('div', {className: 'ovFact'}, h('small', {}, label), h('strong', {}, value));

// The dashboard already includes confirmed loan outstanding in liabilities and net worth.
const confirmedLoan = (totals, currency) => totals.LOAN == null ? t('Not recorded') : currencyFormat(totals.LOAN, currency);
Life.recordedBalances = async () => {
  const title = head(tr('Recorded balances'), btn(t('Loans'), () => Life.go('loans'), 'ghost'));
  let data;
  try { data = await api('/finance/dashboard?scope=' + Life.scope); }
  catch (e) {
    if (e.status === 401) throw e;
    return h('section', {className:'card recordedBalances', id:'money-recorded'}, title, muted(t('Balances unavailable')), btn(t('Try again'), () => Life.render()));
  }
  const rows = Object.entries(data.currencies || {});
  return h('section', {className:'card recordedBalances', id:'money-recorded'},
    title, muted(t('Only confirmed balances are shown.') + ' ' + t('Loan balances are included in liabilities.')),
    rows.length ? rows.map(([currency, totals]) =>
      h('section', {className:'currencyBalance', 'data-currency':currency},
        h('h3', {}, currency),
        h('div', {className:'ovFacts'},
          ovFact(t('Assets'), currencyFormat(totals.assets, currency)),
          ovFact(t('Liabilities'), currencyFormat(totals.liabilities, currency)),
          ovFact(t('Confirmed loans'), confirmedLoan(totals, currency)),
          ovFact(t('Net worth'), currencyFormat(totals.netWorth, currency)))))
      : muted(t('No financial records yet.')),
    data.unvaluedItems > 0 && muted(data.unvaluedItems + ' ' + t('unvalued')),
    familyLink());
};

const ovWidget = (id, ...children) => h('section', {id, className: 'card ovWidget'}, ...children);
const ovOpen = (view, date) => {
  if (date) Life.date = date;
  if (view === 'today') Life.taskFilter = 'All';
  if (view.startsWith('legacy-')) Life.entryQuery = '';
  Life.go(view);
};

function ovSearch(d, items, legacy) {
  const results = h('div', {className: 'ovResults', hidden: true});
  const status = h('small', {role: 'status', className: 'muted'});
  const search = input('overview', 'Search records', {type: 'search', autocomplete: 'off',
    'aria-label': t('Search tasks, events, goals or money'), title: t('Search tasks, events, goals or money')});
  search.oninput = () => {
    const query = search.value.trim().toLocaleLowerCase();
    results.replaceChildren();
    status.textContent = '';
    results.hidden = !query;
    if (!query) return;
    let count = 0;
    const match = (title, kind, page, date, ...extra) => {
      if (!page || ![title, kind, date, ...extra].join(' ').toLocaleLowerCase().includes(query)) return;
      count++;
      results.append(btn(h('span', {}, h('strong', {}, title || kind), ovMeta(kind, date)),
        () => ovOpen(page, date), 'ovLink'));
    };
    d.tasks.forEach(k => match(k.title, t('Task'), 'today', k.date, ovCategory(d,k.cat), ovCategory(d,k.cat,true), k.priority));
    d.events.forEach(e => match(e.title, t('Calendar'), 'calendar', e.date, ovCategory(d,e.cat), ovCategory(d,e.cat,true)));
    d.goals.forEach(g => match(g.title, t('Goals'), 'goals', null, ...(g.milestones || []).map(m => m.title)));
    d.expenses.forEach(e => match(e.what, t('Expense'), 'money', e.date, e.cat, SPEND.includes(e.cat) ? t(e.cat) : e.cat, e.amount));
    d.bills.forEach(b => match(b.name, t('Bill'), 'money', today(), b.amount));
    Object.entries(d.income || {}).forEach(([month, amount]) => match(t('Income'), t('Money'), 'money', month + '-01', amount));
    items?.forEach(i => match(i.label, i.module, Object.keys(MODULE_ROUTES).find(k => MODULE_ROUTES[k] === i.module),
      null, i.currency, i.provider, i.owner_name));
    legacy?.forEach(e => match(e.title, KINDS[e.kind], Object.keys(LEGACY).find(k => LEGACY[k].kind === e.kind),
      null, e.platform, e.currency, e.amount));
    status.textContent = (count ? String(count) + ' ' + t('matches') : t('No matches')) +
      (!items || !legacy ? ' · ' + t('Some records unavailable') : '');
  };
  return h('div', {className: 'ovSearch'}, search, status, results);
}

function ovToday(d, date) {
  const day = readDay(date);
  const ordered = list => [...list].sort((a,b) => (a.time || '99').localeCompare(b.time || '99'));
  const groups = [
    ['Tasks', ordered(d.tasks.filter(k => k.date === date)), k => k.done, k => { k.done = !k.done; }],
    ['Schedule', ordered(day.blocks || []), b => b.done, b => {
      const entry = writeDay(date).blocks.find(x => x.id === b.id);
      if (entry) entry.done = !entry.done;
    }],
    ['Habits', d.habits, k => k.log?.[date], k => {
      k.log ||= {};
      if (k.log[date]) delete k.log[date]; else k.log[date] = true;
    }],
    ['Routines', [...d.routines.morning, ...d.routines.evening], k => day.routine?.[k.id], k => {
      const log = writeDay(date).routine;
      log[k.id] = !log[k.id];
    }]
  ];
  const selected = groups.find(g => g[0] === overviewGroup) ||
    groups.find(g => g[1].some(item => !g[2](item))) || groups[0];
  const [key, list, done, toggle] = selected;
  const controls = groups.map(([name, entries, complete]) => h('button', {type:'button',
    'aria-pressed': String(name === key), className: name === key ? 'on' : '',
    onclick: () => { overviewGroup = name; Life.render(); }},
    h('span', {}, t(name)), h('strong', {}, entries.filter(complete).length + '/' + entries.length)));
  const rows = [...list].sort((a,b) => Number(!!done(a)) - Number(!!done(b))).map(k => {
    const label = k.title || k.name;
    return h('label', {className: 'taskCheck' + (done(k) ? ' checked' : '')},
      check(done(k), () => { overviewGroup = key; toggle(k); Life.changed(); },
        msg(done(k) ? 'Mark not done: %1' : 'Mark done: %1',label)),
      h('span', {className: 'ovTaskText'}, ovGrow(label), ovMeta(fmtTime(k.time), k.cat && ovCategory(d,k.cat))));
  });
  return ovWidget('ov-today', head(tr('Today'), btn(t('Open plan'), () => ovOpen('today', date), 'ghost')),
    h('div', {className: 'ovGroups', role: 'group', 'aria-label': t('Today')}, controls),
    h('div', {className: 'ovList'}, rows.length ? rows : muted(t(key) + ' · ' + t('Nothing planned today'))));
}

function ovDue(d, dashboard, date) {
  const entries = [], end = addDays(date, 30);
  const add = (due, label, kind, route, extra) => {
    if (due && due <= end) entries.push({due, label, kind, route, extra});
  };
  for (const r of dashboard?.reminders || []) {
    const staking = r.kind === 'stakingMaturity';
    // FinanceService calculates days from the UTC calendar date. Reconstruct the actual due date
    // using that same basis, then compare to the user's local calendar below.
    if (!Number.isInteger(Number(r.days)) || r.days === null || r.days === undefined) continue;
    add(addDays(new Date().toISOString().slice(0,10), Number(r.days)), r.label, t(staking ? 'Staking maturity' :
      r.kind === 'daysToPayment' ? 'Loan payment' : 'Loan maturity'), staking ? 'staking' : 'loans', r.owner);
  }
  // Bills have no creation date. Do not invent missed payments in past months.
  const current = date.slice(0,7);
  const months = new Set([current, ovMonthKey(current, 1), end.slice(0,7)]);
  for (const bill of d.bills) {
    for (const month of months) {
      if (bill.paid?.[month]) continue;
      const last = addDays(ovMonthKey(month, 1) + '-01', -1);
      const due = month + '-' + String(Math.min(Number(last.slice(-2)), bill.day)).padStart(2, '0');
      add(due, bill.name, t('Bill'), 'money', moneyC(bill.amount, d.currency));
    }
  }
  d.events.filter(e => e.date >= date).forEach(e => add(e.date, e.title, t('Calendar'), 'calendar', fmtTime(e.time)));
  entries.sort((a,b) => a.due.localeCompare(b.due));
  // Compare date-only UTC midnights so daylight-saving changes cannot alter a day count.
  const daysTo = due => (Date.parse(due + 'T00:00:00Z') - Date.parse(date + 'T00:00:00Z')) / 864e5;
  const countdown = due => {
    const days = daysTo(due), n = Math.abs(days);
    if (days === 0) return t('Due today');
    const key = days < 0 ? (n === 1 ? '%d day overdue' : '%d days overdue') :
      (n === 1 ? '%d day remaining' : '%d days remaining');
    return t(key).replace('%d', n.toLocaleString(locale()));
  };
  return ovWidget('ov-due', head(tr('Due soon'), muted(t('Next 30 days'))),
    !dashboard && muted(t('Finance reminders unavailable')),
    entries.length ? h('div', {className:'ovList'}, entries.map(e =>
      btn([h('span', {}, h('strong', {}, e.label), ovMeta(e.kind, e.extra)),
        h('span', {className:'ovDueDate'},
          h('time', {dateTime:e.due}, fmtDay(e.due, {day:'numeric',month:'short',year:'numeric'})),
          h('small', {className:e.due < date ? 'ovLate' : 'muted'}, countdown(e.due)))],
        () => ovOpen(e.route, ['money','calendar'].includes(e.route) ? e.due : null), 'ovLink'))) : muted(t('Nothing due in the next 30 days.')));
}

function ovGoals(goals) {
  const active = goals.filter(g => Number(g.progress || 0) < 100)
    .sort((a,b) => (a.deadline || '9999').localeCompare(b.deadline || '9999')).slice(0,3);
  return ovWidget('ov-goals', head(tr('Goals'), btn(t('All goals'), () => Life.go('goals'), 'ghost')),
    active.length ? active.map(g => btn([h('span', {className:'ovSplit'}, h('strong', {}, g.title),
      h('span', {}, (g.progress || 0) + '%')), bar(g.progress), ovMeta(ovDate(g.deadline))],
      () => Life.go('goals'), 'ovGoal')) : muted(t('No active goals.')));
}

function ovNotes(notes) {
  const recent = [...(notes || [])].sort((a,b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  const pinned = recent.filter(n => n.pinned);
  const shown = [...new Set([...pinned.slice(0,1), ...recent.slice(0,2)])].slice(0, 2);
  return ovWidget('ov-notes', head(tr('Notes'), btn(t('Notebook'), () => Life.go('notebook'), 'ghost')),
    !notes ? muted(t('Notes unavailable')) : !notes.length ? muted(t('No notes yet.')) :
      [muted(pinned.length + ' ' + t('pinned') + ' · ' + t('Recent')),
        ...shown.map(n => btn((n.pinned ? '★ ' : '') + (n.title || t('Untitled note')), () => Life.openNote(n.id), 'ovLink'))]);
}

function ovLearning(topics, report) {
  const minutes = report?.learning?.minutes;
  return ovWidget('ov-learning', head(tr('Learning'), btn(t('Study & reports'), () => Life.go('study'), 'ghost')),
    h('div', {className:'ovFacts'}, ovFact(t('Topics'), topics?.length ?? '—'),
      ovFact(t('Last 30 days'), minutes == null ? '—' : minutes + ' ' + tr('min'))),
    (!topics || minutes == null) && muted(t('Some records unavailable')),
    topics?.length ? muted(topics.slice(0,2).map(topic => topic.name).join(' · ')) :
      topics && muted(t('No study topics yet.')));
}

V.overview = async () => {
  const d = Life.data, todayDate = today(), currentMonth = todayDate.slice(0,7);
  const month = overviewMonth || currentMonth;
  // Independent sources may fail separately. Never display a failed request as a zero balance.
  const read = async path => {
    try { return await api(path); }
    catch (e) { if (e.status === 401) throw e; return null; }
  };
  const [dashboard, items, legacy, topics, report, notes] = await Promise.all([
    read('/finance/dashboard?scope=' + Life.scope), read('/finance/items?scope=' + Life.scope),
    read('/entries?scope=' + Life.scope), read('/planner/topics'),
    read('/planner/reports/summary?days=30'), read('/notes')
  ]);
  if (Life.data !== d) return [];
  const data = dashboard || {};
  const todayDay = readDay(todayDate);
  const water = todayDay.water || 0, waterGoal = Number(d.waterGoal || 0);
  const routines = [...(d.routines?.morning || []), ...(d.routines?.evening || [])];
  const routinesDone = routines.filter(s => todayDay.routine?.[s.id]).length;
  const plannerCurrency = d.currency || Life.profile?.currency || 'INR';
  const budgetLimit = Number(d.budget || 0), income = Number(d.income?.[month] || 0);
  const expenses = d.expenses || [], bills = d.bills || [];
  const monthExpenses = expenses.filter(e => String(e.date || '').startsWith(month));
  const paidBills = bills.filter(b => b.paid?.[month]);
  const spent = monthExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0) + paidBills.reduce((sum, b) => sum + Number(b.amount || 0), 0);
  const monthName = ovMonthName(month);
  const currencyTotals = Object.entries(data.currencies || {});
  /* ----- Wellbeing gauge widget ----- */
  const scaleScore = value => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? ovClamp(n * 20) : null;
  };
  const moodScore = scaleScore(todayDay.mood);
  const energyScore = scaleScore(todayDay.energy);
  const waterScore = waterGoal > 0 ? ovClamp(water * 100 / waterGoal) : null;
  const routineScore = routines.length ? ovClamp(routinesDone * 100 / routines.length) : null;
  const gaugeMetrics = [
    {key: 'mood', label: 'Mood', score: moodScore, color: 'var(--chart-4)',
      detail: moodScore === null ? tr('Not checked in') : msg('Mood %1 of 5',todayDay.mood)},
    {key: 'energy', label: 'Energy', score: energyScore, color: 'var(--accent)',
      detail: energyScore === null ? tr('Not checked in') : msg('Energy %1 of 5',todayDay.energy)},
    {key: 'water', label: 'Water', score: waterScore, color: 'var(--water)',
      detail: waterGoal > 0 ? msg('%1 of %2 glasses',water,waterGoal) : tr('Daily goal not set')},
    {key: 'routines', label: 'Routines', score: routineScore, color: 'var(--good)',
      detail: routines.length ? msg('%1 of %2 done today',routinesDone,routines.length) : tr('None planned')}
  ];
  const validFocus = overviewGauge === 'overall' || gaugeMetrics.some(m => m.key === overviewGauge && m.score !== null)
    ? overviewGauge : 'overall';
  if (overviewGauge !== validFocus) overviewGauge = validFocus;
  const overallParts = gaugeMetrics.map(m => m.score).filter(v => v !== null);
  const overallScore = overallParts.length ? ovClamp(overallParts.reduce((a, b) => a + b, 0) / overallParts.length) : null;
  const focusedMetric = overviewGauge === 'overall'
    ? {key: 'overall', label: 'Overall', score: overallScore, color: 'var(--accent)'}
    : gaugeMetrics.find(m => m.key === overviewGauge);
  const metricButtons = gaugeMetrics.map(metric => {
    const active = overviewGauge === metric.key;
    const score = metric.score;
    const missing = score === null;
    return h('button', {type: 'button', className: 'ovMetric' + (active ? ' on' : '') + (missing ? ' off' : ''),
      'aria-pressed': active ? 'true' : 'false', disabled: missing, title: missing ? tr('Not logged today') : undefined,
      'aria-label': tr(metric.label) + ': ' + (missing ? tr('not logged') : score + '%'),
      onclick: missing ? null : () => { overviewGauge = active ? 'overall' : metric.key; Life.render(); }},
      h('span', {className: 'ovMetricTop'}, h('span', {}, tr(metric.label)), h('strong', {}, missing ? '—' : score + '%')),
      h('span', {className: 'ovMetricBar'}, h('i', {style: {width: (score || 0) + '%', background: metric.color}})),
      h('small', {}, metric.detail));
  });
  const gaugeWidget = h('section', {className: 'card ovWidget ovGaugeWidget', id: 'ov-wellbeing'},
    h('div', {className: 'head ovWidgetHead'},
      h('div', {}, h('h2', {}, t('Wellbeing gauge')), muted(tr('Today’s balance across mood, energy, water and routines'))),
      h('button', {type: 'button', className: overviewGauge === 'overall' ? 'on' : 'ghost', 'aria-pressed': overviewGauge === 'overall' ? 'true' : 'false',
        onclick: () => { overviewGauge = 'overall'; Life.render(); }}, tr('Overall'))),
    h('div', {className: 'ovGaugeBody'},
      ovGauge(focusedMetric.score, focusedMetric.color,
        focusedMetric.key === 'overall'
          ? (focusedMetric.score === null ? tr('No wellbeing check-ins logged today') : msg('Wellbeing overall balance: %1 percent',focusedMetric.score))
          : (focusedMetric.score === null ? msg('Wellbeing %1: not logged today',tr(focusedMetric.label)) : msg('Wellbeing %1: %2 percent',tr(focusedMetric.label),focusedMetric.score)),
        focusedMetric.key === 'overall' ? tr('today’s balance') : tr(focusedMetric.label)),
      h('div', {className: 'ovGaugeMetrics'}, metricButtons)),
    h('div', {className: 'ovWidgetFoot'},
      muted(!water && !routinesDone && !moodScore && !energyScore ? t('No check-ins today.') : t('Select a metric for details.')),
      btn(t('Self-care'), () => ovOpen('selfcare', todayDate), 'ghost')));

  /* ----- Assistant chat widget ----- */
  const assistant = Life.assistant;
  const chatMessages = assistant?.chat || [['bot', 'Hi! Tell me what to add, or ask me to plan your day.']];
  const chatSay = text => {
    const value = String(text || '').trim();
    if (!value || !assistant) return;
    assistant.chat.push(['me', value], ['bot', assistant.answer(value)]);
    Life.render().then(() => {
      const log = document.querySelector('.ovChatLog');
      if (log) log.scrollTop = log.scrollHeight;
    });
  };
  const chatWidget = h('section', {className: 'card ovWidget ovChatWidget', id: 'ov-assistant'},
    h('div', {className: 'head ovWidgetHead'},
      h('div', {}, h('h2', {}, t('Assistant')), muted(tr('On-device helper · no outside AI service')), muted(tr('Use the example buttons, or type commands in English. The assistant understands English commands only; its replies are translated.'))),
      h('div', {className: 'chips'},
        assistant && assistant.chat.length > 1 ? btn(tr('Clear'), () => {
          if (!confirm(t('Clear this conversation? Planner items will stay.'))) return;
          assistant.chat.splice(1);
          Life.render().then(() => {
            const log = document.querySelector('.ovChatLog');
            if (log) log.scrollTop = 0;
          });
        }, 'ghost') : null,
        btn(tr('Open Assistant'), () => Life.go('assistant'), 'ghost'))),
    h('div', {className: 'chat ovChatLog', 'aria-live': 'polite', 'aria-label': tr('Assistant conversation')},
      chatMessages.map(([who, text]) => h('div', {className: who}, who==='bot' ? (assistant?.text(text) || tr(text)) : text))),
    h('div', {className: 'ovChatSuggestions'}, ['Plan my day', 'What’s left today?', 'Add milk to groceries', 'Help'].map(s =>
      btn(tr(s), () => chatSay(s)))),
    assistant
      ? h('form', {className: 'form ovChatForm', onsubmit: e => {
          e.preventDefault();
          const field = e.target.elements.message;
          chatSay(field.value);
        }},
        input('message', tr('Type a message'), {type: 'text', autocomplete: 'off', 'aria-label': tr('Message the assistant')}),
        h('button', {className: 'primary'}, tr('Send')))
      : muted(tr('Assistant is unavailable.')),
    h('p', {className: 'muted ovChatNote'}, tr('Session chat · Tasks and groceries save to your planner.')));

  /* ----- Budget widget ----- */
  const budgetCats = {};
  monthExpenses.forEach(e => { const key = e.cat || 'Other'; budgetCats[key] = (budgetCats[key] || 0) + Number(e.amount || 0); });
  if (paidBills.length) budgetCats.Bills = (budgetCats.Bills || 0) + paidBills.reduce((sum, b) => sum + Number(b.amount || 0), 0);
  const budgetSlices = ovFoldSlices(Object.entries(budgetCats)).map(([label, value]) =>
    ({label: Object.hasOwn(OV_BUDGET_COLORS, label) ? tr(label) : label, value, color: OV_BUDGET_COLORS[label] || 'var(--chart-8)'}));
  const budgetUsed = budgetLimit > 0 ? ovClamp(spent * 100 / budgetLimit) : null;
  const budgetChart = ovDonut(budgetSlices, {
    format: value => ovAmount(value, plannerCurrency),
    centerValue: budgetUsed !== null ? budgetUsed + '%' : ovAmount(spent, plannerCurrency),
    centerCompact: budgetUsed !== null ? budgetUsed + '%' : '—',
    centerLabel: budgetUsed !== null ? tr('of budget used') : tr(spent ? 'spent' : 'no spending yet'),
    ariaLabel: msg('Budget spending by category for %1. Spent %2.',monthName,ovAmount(spent,plannerCurrency)),
    empty: 'Set a budget or add an expense to see the breakdown.'
  });
  const budgetWidget = h('section', {className: 'card ovWidget ovBudgetWidget', id:'ov-budget'},
    h('div', {className: 'head ovWidgetHead'},
      h('div', {}, h('h2', {}, t('Budget')), muted(tr('Private planner budget'))),
      h('div', {className: 'ovMonthNav'},
        btn('‹', () => { overviewMonth = ovMonthKey(month, -1); Life.render(); }, '', 'Previous month'),
        h('span', {className: 'ovMonthText', 'aria-live': 'polite'}, monthName),
        btn('›', () => { overviewMonth = ovMonthKey(month, 1); Life.render(); }, '', 'Next month'),
        month !== currentMonth ? btn(tr('This month'), () => { overviewMonth = currentMonth; Life.render(); }, 'ghost') : null)),
    budgetChart,
    h('div', {className: 'ovFacts'},
      ovFact(t('Budget left'), budgetLimit ? ovAmount(budgetLimit - spent, plannerCurrency) : '—'),
      ovFact(t('Income'), ovAmount(income, plannerCurrency)),
      ovFact(t('Monthly budget'), budgetLimit ? ovAmount(budgetLimit, plannerCurrency) : tr('Not set'))),
    h('div', {className: 'ovWidgetFoot'},
      muted(budgetLimit ? msg('%1% of budget used',pct(spent,budgetLimit)) : tr('No monthly budget set')),
      btn(t('Open budget'), () => ovOpen('money', month + '-01'), 'ghost')));

  /* ----- Recorded assets widget ----- */
  let selectedCurrency = overviewCurrency;
  if (!selectedCurrency || !data.currencies?.[selectedCurrency]) {
    selectedCurrency = data.currencies?.[d.currency] ? d.currency : (currencyTotals[0]?.[0] || '');
  }
  if (selectedCurrency && overviewCurrency !== selectedCurrency) overviewCurrency = selectedCurrency;
  const selectedTotals = selectedCurrency ? data.currencies?.[selectedCurrency] || {} : {};
  const assetSlices = [];
  if (selectedCurrency) {
    [['BANK', 'Bank accounts'], ['STOCK', 'Stocks'], ['CRYPTO', 'Crypto'], ['STAKING', 'Crypto staking'], ['FUND', 'Mutual funds']]
      .forEach(([key, label]) => {
        const value = Number(selectedTotals[key] || 0);
        if (value > 0) assetSlices.push({label: tr(label), value, color: OV_MODULE_COLORS[key]});
      });
    const assetsTotal = Number(selectedTotals.assets || 0);
    const moduleSum = assetSlices.reduce((sum, slice) => sum + slice.value, 0);
    if (assetsTotal > moduleSum + 0.01) assetSlices.push({label: tr('Legacy & other'), value: assetsTotal - moduleSum, color: OV_MODULE_COLORS.Other});
  }
  const assetsChart = selectedCurrency
    ? ovDonut(assetSlices, {
        format: value => ovAmount(value, selectedCurrency),
        centerValue: selectedCurrency,
        centerLabel: tr('recorded assets'),
        ariaLabel: msg('Recorded assets in %1 by account type. Total %2.',selectedCurrency,currencyFormat(selectedTotals.assets,selectedCurrency)),
        empty: 'No recorded assets in this currency yet.'
      })
    : ovEmpty('No financial records yet.');
  const currencyTabs = currencyTotals.length > 1
    ? h('div', {className: 'ovSegment', role: 'group', 'aria-label': tr('Currency')}, currencyTotals.map(([currency]) =>
        h('button', {type:'button', 'aria-label': tr('Show ') + currency, 'aria-pressed': String(currency === selectedCurrency),
          className: currency === selectedCurrency ? 'on' : '', onclick: () => { overviewCurrency = currency; Life.render(); }}, currency)))
    : null;
  const assetsWidget = h('section', {className: 'card ovWidget ovAssetsWidget', id:'ov-money'},
    h('div', {className: 'head ovWidgetHead'},
      h('div', {}, h('h2', {}, t('Money')), muted(tr(Life.scope === 'family' ? 'Family portfolio' : 'My portfolio') + ' · ' + (selectedCurrency || tr('No currency')))),
      currencyTabs),
    dashboard ? assetsChart : muted(t('Balances unavailable')),
    selectedCurrency ? h('div', {className: 'ovFacts'},
      ovFact(t('Assets'), currencyFormat(selectedTotals.assets, selectedCurrency)),
      ovFact(t('Liabilities'), currencyFormat(selectedTotals.liabilities, selectedCurrency)),
      ovFact(t('Loans in liabilities'), confirmedLoan(selectedTotals, selectedCurrency)),
      ovFact(t('Net worth'), currencyFormat(selectedTotals.netWorth, selectedCurrency))) : null,
    h('div', {className: 'ovWidgetFoot'},
      selectedCurrency && h('details', {className:'ovBreakdown'},
        h('summary', {}, t('Recorded assets') + ' · ' + selectedCurrency),
        !Object.values(MODULE_ROUTES).some(key => selectedTotals[key] !== undefined) && muted(tr('Only legacy records in this currency.')),
        Object.entries(MODULE_ROUTES).map(([route, module]) => selectedTotals[module] !== undefined &&
          btn(module + ' · ' + currencyFormat(selectedTotals[module], selectedCurrency), () => Life.go(route), 'ovLink'))),
      familyLink()),
    dashboard && muted((data.unvaluedItems || 0) + ' ' + t('unvalued') + ' · ' + tr(data.notice || '')));

  const jump = btn(t('Assistant') + ' ↓', () => {
    const el = $('ov-assistant');
    el.scrollIntoView({block: 'start'});
    el.querySelector('input')?.focus({preventScroll:true});
  }, 'ovJump');
  const title = h('div', {className: 'ovTitle'},
    h('div', {}, h('p', {className:'eyebrow'}, fmtDay(todayDate, {weekday:'long',month:'long',day:'numeric'})),
      h('h1', {}, t('Portfolio overview'))), jump);
  const quick = ovWidget('ov-quick', head(tr('Quick add')),
    h('div', {className:'ovActions'},
      btn('+ ' + t('Task'), () => Life.quickAdd('task')),
      btn('+ ' + t('Expense'), () => Life.quickAdd('expense')),
      btn('+ ' + t('Note'), () => Life.openNote())),
    ovSearch(d, items, legacy));
  const grid = h('div', {className: 'ovDashboard'},
    quick, ovToday(d, todayDate), ovDue(d, dashboard, todayDate), assetsWidget, budgetWidget,
    gaugeWidget, ovGoals(d.goals), h('div', {className:'ovPair'}, ovLearning(topics, report), ovNotes(notes)), chatWidget);
  setTimeout(() => {
    const log = chatWidget.querySelector('.ovChatLog');
    if (log) log.scrollTop = log.scrollHeight;
  }, 0);
  return [title, grid];
};

function entryDialog(definition, entry = null) {
  const kindSelect = h('select', {name: 'kind', required: true}, Object.entries(KINDS).map(([k, label]) => h('option', {value: k}, tr(label))));
  kindSelect.value = entry?.kind || definition.kind;
  const titleInput = h('input', {name: 'title', required: true, maxLength: 120, value: entry?.title || ''});
  const platformInput = h('input', {name: 'platform', maxLength: 100, placeholder: 'e.g. Zerodha', value: entry?.platform || ''});
  const amountInput = h('input', {name: 'amount', type: 'number', step: '.01', min: 0, required: true, value: entry?.amount ?? ''});
  const investedInput = h('input', {name: 'invested', type: 'number', step: '.01', min: 0, value: entry?.invested ?? ''});
  const dueInput = h('input', {name: 'dueDate', type: 'date', value: entry?.due_date || ''});
  const notesInput = h('textarea', {name: 'notes', maxLength: 2000, value: entry?.notes || ''});
  const error = h('p', {className: 'formError', role: 'alert'});
  const form = h('form', {onsubmit: async e => {
    e.preventDefault();
    error.textContent = '';
    const data = formValues(form);
    data.shared = false;
    data.invested = data.invested || null;
    data.dueDate = data.dueDate || null;
    try {
      await api('/entries' + (entry?.id ? '/' + entry.id : ''), entry?.id ? 'PUT' : 'POST', data);
      closeDialog();
      Life.render();
    } catch (err) { error.textContent = tr(err.message); }
  }},
  dialogHead(entry?.id ? 'Edit record' : 'Add record'),
  labelled(tr('Category'), kindSelect, true),
  labelled(tr('Name / description'), titleInput, true),
  labelled(tr('Platform / person'), platformInput),
  h('div', {className: 'cols2'},
    labelled(tr('Current / outstanding value'), amountInput, true),
    labelled(tr('Original investment'), investedInput)),
  labelled(tr('Due date (optional)'), dueInput),
  labelled(tr('Notes'), notesInput),
  error,
  h('div', {className: 'form'},
    entry?.id ? btn(tr('Delete'), async () => {
      if (!confirm(tr('Delete this record permanently?'))) return;
      try { await api('/entries/' + entry.id, 'DELETE'); closeDialog(); Life.render(); }
      catch (err) { error.textContent = tr(err.message); }
    }, 'danger') : null,
    btn(tr('Cancel'), closeDialog),
    h('button', {className: 'primary'}, tr('Save'))));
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
    const empty = () => muted(tr('No records here yet.'));
    const entryRow = e => {
      const owner = Number(e.owner_id) === Number(Life.profile?.id);
      const meta = [e.platform, e.owner_name, e.shared ? 'Legacy shared marker' : '', e.due_date ? 'Due ' + e.due_date : ''].filter(Boolean).join(' · ');
      return h('div', {className: 'row'},
        h('span', {className: 'tag'}, tr(KINDS[e.kind])),
        h('span', {className: 'grow'}, h('strong', {}, e.title), meta ? h('small', {className: 'meta muted'}, meta) : null,
          e.invested != null && h('small', {className: 'meta muted'}, msg('Invested %1',moneyC(e.invested,e.currency||'INR'))),
          e.notes && muted(e.notes)),
        h('strong', {}, moneyC(e.amount, e.currency || 'INR')),
        owner ? btn(tr('Edit'), () => entryDialog(definition, e), 'ghost') : null);
    };
    const draw = () => {
      const q = (Life.entryQuery || '').trim().toLowerCase();
      const filtered = list.filter(e => [e.title, e.platform, e.owner_name, e.notes].join(' ').toLowerCase().includes(q));
      count.textContent = msg(filtered.length===1?'%1 record':'%1 records',filtered.length)+' · '+tr(Life.scope==='mine'?'Your private workspace':'Visible under your family permissions');
      recordBox.replaceChildren(...(filtered.length ? filtered.map(entryRow) : [empty()]));
    };
    const search = h('input', {type: 'search', placeholder: tr('Search records'), 'aria-label': tr('Search records'), value: Life.entryQuery || '',
      oninput: e => { Life.entryQuery = e.target.value; draw(); }});
    draw();
    const out = [
      h('div', {className: 'head'},
        h('div', {}, h('h1', {}, tr(definition.title)), count),
        btn(tr('Add record'), () => entryDialog(definition), 'primary')),
      familyLink()
    ];
    if (Object.keys(totals).length) {
      out.push(card(h('h3', {}, tr('Total')), h('div', {className: 'calcGrid'}, Object.entries(totals).map(([currency, value]) =>
        h('div', {className: 'miniMetric'}, h('small', {}, currency), h('strong', {}, moneyC(value, currency)))))));
    }
    out.push(card(h('div', {className: 'head'}, h('h2', {}, tr('Records')), search), recordBox));
    return out;
  };
});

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
      status.textContent = tr('Profile saved.');
    } catch (x) { error.textContent = x.message; }
  }},
  labelled(tr('Name'), h('input', {name: 'name', required: true, value: profile.name || ''}), true),
  labelled(tr('Email'), h('input', {name: 'email', type: 'email', value: profile.email || ''})),
  labelled(tr('Phone'), h('input', {name: 'phone', value: profile.phone || ''})),
  labelled(tr('ISO country (IN, AE, US)'), h('input', {name: 'country', required: true, value: profile.country || ''}), true),
  labelled(tr('Currency (INR, AED, USD)'), h('input', {name: 'currency', required: true, value: profile.currency || ''}), true),
  muted(tr('New records inherit your currency. Existing records retain their original currency. No automatic FX conversion.')),
  error, status,
  h('div', {className: 'form'}, h('button', {className: 'primary'}, tr('Save'))));
  return [
    h('div', {className: 'head'}, h('div', {}, h('h1', {}, tr('Profile')), muted(tr('Your account, region and default currency.')))),
    card(form), Life.accountDeletionCard()
  ];
};

async function downloadWorkbook(params) {
  const r = await fetch('/api/workbooks/export?' + params.toString(), {headers: {Authorization: 'Bearer ' + token}, cache: 'no-store'});
  if (!r.ok) throw new Error(tr('Export failed'));
  const url = URL.createObjectURL(await r.blob());
  const a = h('a', {href: url, download: 'Portfolio-' + params.get('mode') + '.xlsx'});
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

V.workbooks = async () => {
  const specs = await modules();
  const exportError = h('p', {className: 'formError', role: 'alert'});
  const mode = h('select', {name: 'mode'}, h('option', {value: 'template'}, tr('Template (headers only)')), h('option', {value: 'data'}, tr('Data')));
  const fieldsInput = h('input', {name: 'fields', placeholder: tr('Optional comma-separated field keys (all if blank)')});
  const checks = specs.map(m => { const cb = h('input', {type: 'checkbox', checked: true}); return [m, cb]; });
  const exportForm = h('form', {onsubmit: async e => {
    e.preventDefault();
    exportError.textContent = '';
    const picked = checks.filter(([, cb]) => cb.checked);
    if (!picked.length) { exportError.textContent = tr('Select a module'); return; }
    const params = new URLSearchParams({mode: mode.value});
    for (const [m] of picked) params.append('modules', m.key);
    for (const key of fieldsInput.value.split(',').map(x => x.trim()).filter(Boolean)) params.append('fields', key);
    try { await downloadWorkbook(params); }
    catch (err) { exportError.textContent = tr(err.message); }
  }},
  h('h3', {}, tr('Export')),
  muted(tr('Choose modules and optional field names. Templates contain headers only. Data export includes only your own records.')),
  labelled(tr('Export type'), mode, true),
  h('div', {className: 'checks'}, checks.map(([m, cb]) => h('label', {className: 'check'}, cb, h('span', {}, tr(m.title))))),
  labelled(tr('Optional comma-separated field keys (all if blank)'), fieldsInput),
  exportError,
  h('div', {className: 'form'}, h('button', {className: 'primary'}, tr('Download XLSX'))));

  const fileInput = h('input', {type: 'file', accept: '.xlsx'});
  const preview = h('div');
  const importError = h('p', {className: 'formError', role: 'alert'});
  const previewBtn = btn(tr('Preview file'), async () => {
    importError.textContent = '';
    preview.replaceChildren();
    if (!fileInput.files[0]) { importError.textContent = tr('Select XLSX'); return; }
    const fd = new FormData();
    fd.append('file', fileInput.files[0]);
    const r = await fetch('/api/workbooks/preview', {method: 'POST', headers: {Authorization: 'Bearer ' + token}, body: fd});
    if (!r.ok) { importError.textContent = tr('Preview failed'); return; }
    const data = await r.json();
    preview.append(h('h3', {}, msg('%1 valid rows · %2',data.rows.length,data.currency)));
    for (const error of data.errors || []) preview.append(h('p', {className: 'formError'}, error));
    for (const row of data.rows) preview.append(h('p', {className: 'detailsLine'}, row.module + ' · ' + row.label + ' · ' + (row.provider || '') + ' · ' + JSON.stringify(row.data)));
    if (data.rows.length) preview.append(btn(tr('Confirm import valid rows'), async () => {
      if (!confirm(tr('Import these %d rows?').replace('%d', data.rows.length))) return;
      try {
        const result = await api('/workbooks/confirm', 'POST', {previewId: data.previewId});
        preview.replaceChildren(h('p', {}, msg('Imported %1 rows.',result.imported)));
      } catch (err) { importError.textContent = tr(err.message); }
    }, 'primary'));
  });
  const importCard = card(
    h('h3', {}, tr('Import')),
    muted(tr('Use an exported template; paste values, not formulas. Review valid rows and errors before saving.')),
    h('div', {className: 'form'}, fileInput, previewBtn), importError, preview);

  return [
    h('div', {className: 'head'}, h('div', {}, h('h1', {}, tr('Import / export')), muted(tr('Excel workbooks for finance modules.')))),
    card(exportForm), importCard
  ];
};

function connectionCard(c, profile) {
  const cardEl = h('article', {className: 'card financeCard'});
  cardEl.append(
    h('div', {className: 'head'},
      h('div', {}, h('h3', {}, c.label + ' · ' + c.provider),
        h('small', {className: 'muted'}, tr(c.enabled?'Enabled':'Disabled')+' · '+tr(c.status)+' · '+msg('Last sync %1',c.last_sync||tr('Never'))+' · '+msg('Expiry %1',c.expires_at||tr('Not reported')))),
      h('div', {className: 'chips'},
        btn(tr('Edit'), () => editConnection(c), 'ghost'),
        btn(tr('Delete'), async () => {
          if (!confirm(tr('Delete connection? Revoke it at provider too.'))) return;
          try { await api('/connections/' + c.id, 'DELETE'); Life.render(); }
          catch (e) { Life.error(e.message); }
        }, 'danger'))));
  if (c.last_error) cardEl.append(h('p', {className: 'formError'}, tr(c.last_error)));
  if (c.enabled) {
    if (c.provider === 'ZERODHA') {
      const linkBox = h('div');
      const loginBtn = btn(tr('Get login link'), async () => {
        try { const data = await api('/connections/' + c.id + '/login-url'); linkBox.replaceChildren(h('a', {href: data.url, target: '_blank', rel: 'noopener noreferrer'}, tr('Open Zerodha login'))); }
        catch (e) { Life.error(e.message); }
      });
      const authBox = h('div');
      const authBtn = btn(tr('Authorize request token'), () => {
        const form = h('form', {onsubmit: async e => {
          e.preventDefault();
          try { await api('/connections/' + c.id + '/authorize', 'POST', formValues(e.target)); Life.render(); }
          catch (err) { Life.error(err.message); }
        }},
        labelled(tr('Request token from your registered redirect'), h('input', {name: 'requestToken', type: 'password', required: true}), true),
        h('div', {className: 'form'}, h('button', {className: 'primary'}, tr('Authorize'))));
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
          priceOut.replaceChildren(h('p', {className: 'detailsLine'}, currencyFormat(data.price, data.currency) + ' · '+msg('provider timestamp %1',data.providerUpdatedAt?new Date(data.providerUpdatedAt*1000).toISOString():tr('unknown'))));
        } catch (err) { Life.error(err.message); }
      }},
      labelled(tr('CoinGecko coin ID (e.g. bitcoin)'), h('input', {name: 'instrument', required: true})),
      labelled(tr('Fiat currency'), h('input', {name: 'currency', required: true, value: profile.currency || 'INR'})),
      h('div', {className: 'form'}, h('button', {className: 'primary'}, tr('Fetch price'))));
      cardEl.append(priceForm, priceOut);
    }
    const snap = h('div');
    cardEl.append(btn(tr('Test / fetch snapshot'), async () => {
      try {
        const data = await api('/connections/' + c.id + '/sync', 'POST');
        snap.replaceChildren(h('p', {className: 'muted'}, data.notice));
        const specs = await modules();
        for (const row of data.rows || []) {
          const spec = specs.find(m => m.key === row.module);
          snap.append(h('article', {className: 'card financeCard'},
            h('strong', {}, row.label + ' · ' + row.provider),
            h('p', {className: 'muted'}, JSON.stringify(row.data)),
            btn(tr('Review and add'), () => editFinance(spec, {...row, id: null, currency: profile.currency}), 'ghost')));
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
    if (!data.label) { error.textContent = tr('Connection name required'); return; }
    if (!c && !data.apiKey) { error.textContent = tr('API key required'); return; }
    try {
      await api('/connections' + (c ? '/' + c.id : ''), c ? 'PUT' : 'POST', data);
      closeDialog();
      Life.render();
    } catch (err) { error.textContent = tr(err.message); }
  }},
  dialogHead(c ? 'Edit connection' : 'Add connection'),
  labelled(tr('Provider'), provider, true),
  labelled(tr('Connection name'), labelInput, true),
  labelled(c ? 'New API key (blank keeps existing)' : 'API key', apiKey, !c),
  labelled(tr('API secret (not needed for CoinGecko)'), apiSecret),
  h('label', {className: 'check'}, enabled, h('span', {}, tr('Enabled'))),
  error,
  h('div', {className: 'form'}, btn(tr('Cancel'), closeDialog), h('button', {className: 'primary'}, tr('Save'))));
  showDialog(form);
}

V.connections = async () => {
  const [list, profile] = await Promise.all([api('/connections'), api('/profile')]);
  Life.profile = profile;
  const out = [h('div', {className: 'head'},
    h('div', {}, h('h1', {}, tr('API connections')), muted(tr('Free/read-only provider operations. Keep trading and withdrawal permissions off; live availability depends on provider.'))),
    btn(tr('Add connection'), () => editConnection(), 'primary'))];
  if (!list.length) out.push(card(muted(tr('No API connections yet.'))));
  else out.push(h('div', {className: 'cols1'}, list.map(c => connectionCard(c, profile))));
  return out;
};
})();
