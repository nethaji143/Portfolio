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
const fieldText = (field, value, currency) => {
  if (field.type === 'money') return moneyC(value, currency);
  if (field.type === 'boolean') return value === true || value === 'true' ? 'Yes' : 'No';
  if (field.type === 'date') return fmtDay(value, {day: 'numeric', month: 'short', year: 'numeric'});
  return String(value);
};
const updatedText = value => {
  const d = new Date(value || '');
  return isNaN(d) ? '' : 'Updated ' + d.toLocaleDateString(locale(), {day: 'numeric', month: 'short', year: 'numeric'});
};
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
    h('small', {className: 'muted'}, [item.provider, item.owner_name, item.currency, item.source === 'MANUAL' ? 'Manual' : item.source].filter(Boolean).join(' · ')));
  const top = h('div', {className: 'head'}, titleWrap, owner ? btn('Edit', () => editFinance(m, item), 'ghost') : null);
  const details = h('div', {className: 'detailsLine'});
  for (const field of m.fields) {
    if (item.data && item.data[field.key] !== undefined) details.append(h('span', {}, field.label + ': ' + fieldText(field, item.data[field.key], item.currency)));
  }
  return h('article', {className: 'card financeCard'}, top, details,
    displayCalc(item.calculated, item.currency),
    h('small', {className: 'muted'}, updatedText(item.updated_at)));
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

/* ---------- Overview: all Plan, Wellbeing and Money details ---------- */
let overviewMonth = null, overviewCurrency = null, overviewTaskFilter = 'all', overviewSearch = '', overviewGauge = 'overall';
Life.resetOverview = () => {
  overviewMonth = null;
  overviewCurrency = null;
  overviewTaskFilter = 'all';
  overviewSearch = '';
  overviewGauge = 'overall';
};

const ovRow = (done, ...kids) => h('div', {className: 'row' + (done ? ' done' : '')}, ...kids);
const ovGrow = (...kids) => h('span', {className: 'grow'}, ...kids);
const ovMeta = (...parts) => {
  const text = parts.filter(v => v !== undefined && v !== null && v !== '').join(' · ');
  return text ? h('small', {className: 'meta muted'}, text) : null;
};
const ovCard = (id, ...kids) => {
  const el = card(...kids);
  el.id = id;
  el.classList.add('ovDetailCard');
  return el;
};
const ovFold = (title, count, ...kids) => h('details', {className: 'overviewFold', open: true},
  h('summary', {}, h('strong', {}, title), count !== undefined && count !== null ? h('span', {className: 'muted'}, ' · ' + count) : null),
  h('div', {className: 'overviewFoldBody'}, ...kids));
const ovEmpty = text => muted(text);
const ovDate = value => {
  const s = String(value || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? fmtDay(s, {month: 'short', day: 'numeric', year: 'numeric'}) : s;
};
const ovAmount = (value, currency) => Number.isFinite(Number(value)) ? moneyC(Number(value), currency) : '—';
const ovCategory = (d, id) => {
  const found = (d.categories || []).find(c => c.id === id);
  return found ? found.name : (id || 'General');
};
const ovClamp = value => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
const ovMonthKey = (month, delta) => {
  const base = parseDay(month + '-01');
  return iso(new Date(base.getFullYear(), base.getMonth() + delta, 1, 12));
};
const ovMonthName = month => parseDay(month + '-01').toLocaleDateString(locale(), {month: 'long', year: 'numeric'});
const ovJump = id => {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'});
};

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
  const center = h('div', {className: 'donutCenter', 'aria-live': 'polite'},
    h('strong', {}, opts.centerValue), h('small', {}, opts.centerLabel));
  const legendButtons = [];
  const focus = index => {
    const current = wrap.dataset.active === undefined || wrap.dataset.active === '' ? -1 : Number(wrap.dataset.active);
    const next = current === index ? -1 : index;
    wrap.dataset.active = next < 0 ? '' : String(next);
    wrap.classList.toggle('hasActive', next >= 0);
    circles.forEach((circle, i) => circle.classList.toggle('active', i === next));
    legendButtons.forEach((button, i) => button.setAttribute('aria-pressed', i === next ? 'true' : 'false'));
    const slice = next >= 0 ? slices[next] : null;
    center.replaceChildren(h('strong', {}, slice ? opts.format(slice.value) : opts.centerValue),
      h('small', {}, slice ? slice.label : opts.centerLabel));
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
  return h('div', {className: 'donutLayout'}, wrap, legend);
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
const ovMeter = (label, value, total, text) => h('div', {className: 'ovMeter'},
  h('div', {className: 'ovMeterTop'}, h('span', {}, label), h('strong', {}, text || (value + '/' + total))),
  bar(pct(value, total)));

const ovApplySearch = (root, query) => {
  const q = String(query || '').trim().toLowerCase();
  let visibleCards = 0, visibleSections = 0;
  root.querySelectorAll('.ovDetailCard').forEach(cardEl => {
    const folds = [...cardEl.querySelectorAll('.overviewFold')];
    if (!q) {
      cardEl.hidden = false;
      folds.forEach(fold => { fold.hidden = false; });
      return;
    }
    const title = (cardEl.querySelector('.head h2')?.textContent || '').toLowerCase();
    const titleMatches = title.includes(q);
    const cardMatches = titleMatches || cardEl.textContent.toLowerCase().includes(q);
    cardEl.hidden = !cardMatches;
    if (!cardMatches) return;
    visibleCards++;
    if (!folds.length) { visibleSections++; return; }
    let matchedFold = false;
    folds.forEach(fold => {
      const foldMatches = titleMatches || fold.textContent.toLowerCase().includes(q);
      fold.hidden = !foldMatches;
      if (foldMatches) { fold.open = true; visibleSections++; matchedFold = true; }
    });
    if (!matchedFold) visibleSections++;
  });
  const status = root.querySelector('[data-ov-search-status]');
  if (status) status.textContent = !q ? '' : visibleSections ? `${visibleSections} matching section${visibleSections === 1 ? '' : 's'}` : 'No matching details.';
  const empty = root.querySelector('.ovSearchEmpty');
  if (empty) empty.hidden = !q || visibleCards > 0;
};

V.overview = async () => {
  const d = Life.data, todayDate = today(), week = weekOf(todayDate), currentMonth = todayDate.slice(0, 7);
  const month = overviewMonth || currentMonth;
  const [data, specs, items, legacy] = await Promise.all([
    api('/finance/dashboard?scope=' + Life.scope),
    modules(),
    api('/finance/items?scope=' + Life.scope),
    api('/entries?scope=' + Life.scope)
  ]);
  const out = [h('div', {className: 'head ovHero'},
    h('div', {}, h('p', {className: 'eyebrow'}, 'Overview'), h('h1', {}, 'Portfolio overview'),
      muted('Plan, wellbeing and money in one calm place')),
    h('div', {className: 'chips ovQuickNav', role: 'group', 'aria-label': 'Jump to overview section'},
      btn('Plan', () => ovJump('ov-plan'), 'ghost'),
      btn('Wellbeing', () => ovJump('ov-wellbeing'), 'ghost'),
      btn('Money', () => ovJump('ov-money'), 'ghost'),
      btn('Budget', () => ovJump('ov-budget'), 'ghost'),
      btn('Assistant', () => ovJump('ov-assistant'), 'ghost')))];

  /* ----- Shared overview data ----- */
  const todayDay = readDay(todayDate);
  const projects = d.projects || [], tasks = d.tasks || [], events = d.events || [], goals = d.goals || [], vision = d.vision || [];
  const byTime = (a, b) => (a.time || '99').localeCompare(b.time || '99');
  const projectName = id => (projects.find(p => p.id === id) || {}).name || '';
  const todayBlocks = [...(todayDay.blocks || [])].sort(byTime);
  const todayTasks = tasks.filter(t => t.date === todayDate).sort(byTime);
  const sortedTasks = [...tasks].sort((a, b) => ((a.date || '') + (a.time || '99')).localeCompare((b.date || '') + (b.time || '99')));
  const sortedEvents = [...events].sort((a, b) => ((a.date || '') + (a.time || '99')).localeCompare((b.date || '') + (b.time || '99')));
  const water = todayDay.water || 0, waterGoal = Number(d.waterGoal || 0);
  const routines = [...(d.routines?.morning || []), ...(d.routines?.evening || [])];
  const routinesDone = routines.filter(s => todayDay.routine?.[s.id]).length;
  const supplements = d.supplements || [];
  const workouts = d.workouts || [], weekWorkouts = workouts.filter(w => week.includes(w.date));
  const workoutsDone = weekWorkouts.filter(w => w.done).length;
  const groceries = d.groceries || [], groceriesDone = groceries.filter(i => i.done).length;
  const habits = d.habits || [];
  const habitsToday = habits.filter(hb => hb.log?.[todayDate]).length;
  const plannerCurrency = d.currency || Life.profile?.currency || 'INR';
  const budgetLimit = Number(d.budget || 0), income = Number(d.income?.[month] || 0);
  const expenses = d.expenses || [], bills = d.bills || [];
  const monthExpenses = expenses.filter(e => String(e.date || '').startsWith(month));
  const paidBills = bills.filter(b => b.paid?.[month]);
  const spent = monthExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0) + paidBills.reduce((sum, b) => sum + Number(b.amount || 0), 0);
  const monthName = ovMonthName(month);
  const currencyTotals = Object.entries(data.currencies || {});
  const stat = (label, value) => h('div', {className: 'miniMetric'}, h('small', {}, label), h('strong', {}, value));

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
      detail: moodScore === null ? 'Not checked in' : 'Mood ' + todayDay.mood + ' of 5'},
    {key: 'energy', label: 'Energy', score: energyScore, color: 'var(--accent)',
      detail: energyScore === null ? 'Not checked in' : 'Energy ' + todayDay.energy + ' of 5'},
    {key: 'water', label: 'Water', score: waterScore, color: 'var(--water)',
      detail: waterGoal > 0 ? water + ' of ' + waterGoal + ' glasses' : 'Daily goal not set'},
    {key: 'routines', label: 'Routines', score: routineScore, color: 'var(--good)',
      detail: routines.length ? routinesDone + ' of ' + routines.length + ' done today' : 'None planned'}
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
      'aria-pressed': active ? 'true' : 'false', disabled: missing, title: missing ? 'Not logged today' : undefined,
      'aria-label': metric.label + ': ' + (missing ? 'not logged' : score + '%'),
      onclick: missing ? null : () => { overviewGauge = active ? 'overall' : metric.key; Life.render(); }},
      h('span', {className: 'ovMetricTop'}, h('span', {}, metric.label), h('strong', {}, missing ? '—' : score + '%')),
      h('span', {className: 'ovMetricBar'}, h('i', {style: {width: (score || 0) + '%', background: metric.color}})),
      h('small', {}, metric.detail));
  });
  const gaugeWidget = h('section', {className: 'card ovWidget ovGaugeWidget', id: 'ov-wellbeing'},
    h('div', {className: 'head ovWidgetHead'},
      h('div', {}, h('h2', {}, 'Wellbeing gauge'), muted('Today’s balance across mood, energy, water and routines')),
      h('button', {type: 'button', className: overviewGauge === 'overall' ? 'on' : 'ghost', 'aria-pressed': overviewGauge === 'overall' ? 'true' : 'false',
        onclick: () => { overviewGauge = 'overall'; Life.render(); }}, 'Overall')),
    h('div', {className: 'ovGaugeBody'},
      ovGauge(focusedMetric.score, focusedMetric.color,
        focusedMetric.key === 'overall'
          ? (focusedMetric.score === null ? 'No wellbeing check-ins logged today' : `Wellbeing overall balance: ${focusedMetric.score} percent`)
          : (focusedMetric.score === null ? `Wellbeing ${focusedMetric.label}: not logged today` : `Wellbeing ${focusedMetric.label}: ${focusedMetric.score} percent`),
        focusedMetric.key === 'overall' ? 'today’s balance' : focusedMetric.label),
      h('div', {className: 'ovGaugeMetrics'}, metricButtons)),
    h('div', {className: 'ovWidgetFoot'},
      muted('Select a metric to focus the wedge; select it again for overall balance.'),
      btn('Open Wellbeing', () => Life.go('fitness'), 'ghost')));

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
      h('div', {}, h('h2', {}, 'Assistant'), muted('On-device helper · no outside AI service')),
      h('div', {className: 'chips'},
        assistant && assistant.chat.length > 1 ? btn('Clear', () => {
          assistant.chat.splice(1);
          Life.render().then(() => {
            const log = document.querySelector('.ovChatLog');
            if (log) log.scrollTop = 0;
          });
        }, 'ghost') : null,
        btn('Open Assistant', () => Life.go('assistant'), 'ghost'))),
    h('div', {className: 'chat ovChatLog', 'aria-live': 'polite', 'aria-label': 'Assistant conversation'},
      chatMessages.map(([who, text]) => h('div', {className: who}, text))),
    h('div', {className: 'ovChatSuggestions'}, ['Plan my day', 'What’s left today?', 'Add milk to groceries', 'Help'].map(s =>
      btn(s, () => chatSay(s)))),
    assistant
      ? h('form', {className: 'form ovChatForm', onsubmit: e => {
          e.preventDefault();
          const field = e.target.elements.message;
          chatSay(field.value);
        }},
        input('message', 'Type a message', {type: 'text', autocomplete: 'off', 'aria-label': 'Message the assistant'}),
        h('button', {className: 'primary'}, 'Send'))
      : muted('Assistant is unavailable.'),
    h('p', {className: 'muted ovChatNote'}, 'Chat lives only in this browser session; created tasks and groceries still save to your planner.'));

  /* ----- Today pulse widget ----- */
  const planTotal = todayBlocks.length + todayTasks.length;
  const planDone = todayBlocks.filter(b => b.done).length + todayTasks.filter(t => t.done).length;
  const upcomingItems = [
    ...sortedEvents.filter(e => (e.date || '') >= todayDate).map(e => ({date: e.date, time: e.time, label: e.title || 'Event'})),
    ...sortedTasks.filter(t => !t.done && (t.date || '') >= todayDate).map(t => ({date: t.date, time: t.time, label: t.title || 'Task'}))
  ].sort((a, b) => ((a.date || '') + (a.time || '99')).localeCompare((b.date || '') + (b.time || '99'))).slice(0, 3);
  const pulseWidget = h('section', {className: 'card ovWidget ovPulseWidget', id: 'ov-today'},
    h('div', {className: 'head ovWidgetHead'},
      h('div', {}, h('h2', {}, 'Today'), muted(fmtDay(todayDate, {weekday: 'long', month: 'long', day: 'numeric'}))),
      h('div', {className: 'chips'}, btn('Open Plan', () => Life.go('today'), 'ghost'), btn('Open Wellbeing', () => Life.go('fitness'), 'ghost'))),
    h('div', {className: 'ovPulseGrid'},
      h('div', {className: 'ovPulseBlock'},
        h('div', {className: 'ovPulseHead'}, h('h3', {}, 'Plan'), h('strong', {}, planTotal ? pct(planDone, planTotal) + '%' : '—')),
        muted(planTotal ? planDone + ' of ' + planTotal + ' blocks and tasks done' : 'Nothing scheduled for today'),
        bar(pct(planDone, planTotal))),
      h('div', {className: 'ovPulseBlock'},
        h('div', {className: 'ovPulseHead'}, h('h3', {}, 'Wellbeing'), h('strong', {}, waterGoal ? water + '/' + waterGoal : String(water))),
        ovMeter('Water', water, waterGoal, water + '/' + waterGoal + ' glasses'),
        ovMeter('Routines', routinesDone, routines.length, routinesDone + '/' + routines.length),
        ovMeter('Habits', habitsToday, habits.length, habitsToday + '/' + habits.length)),
      h('div', {className: 'ovPulseBlock'},
        h('div', {className: 'ovPulseHead'}, h('h3', {}, 'Coming up'), h('strong', {}, String(upcomingItems.length))),
        upcomingItems.length ? h('ul', {className: 'ovNextList'}, upcomingItems.map(item => h('li', {},
          h('time', {}, [item.date ? fmtDay(item.date, {month: 'short', day: 'numeric'}) : '', item.time ? fmtTime(item.time) : ''].filter(Boolean).join(' ')),
          h('span', {}, h('strong', {}, item.label))))) : muted('No upcoming events or open tasks.'))));

  /* ----- Budget widget ----- */
  const budgetCats = {};
  monthExpenses.forEach(e => { const key = e.cat || 'Other'; budgetCats[key] = (budgetCats[key] || 0) + Number(e.amount || 0); });
  if (paidBills.length) budgetCats.Bills = (budgetCats.Bills || 0) + paidBills.reduce((sum, b) => sum + Number(b.amount || 0), 0);
  const budgetSlices = ovFoldSlices(Object.entries(budgetCats)).map(([label, value]) =>
    ({label, value, color: OV_BUDGET_COLORS[label] || 'var(--chart-8)'}));
  const budgetUsed = budgetLimit > 0 ? ovClamp(spent * 100 / budgetLimit) : null;
  const budgetChart = ovDonut(budgetSlices, {
    format: value => ovAmount(value, plannerCurrency),
    centerValue: budgetUsed !== null ? budgetUsed + '%' : ovAmount(spent, plannerCurrency),
    centerLabel: budgetUsed !== null ? 'of budget used' : (spent ? 'spent' : 'no spending yet'),
    ariaLabel: `Budget spending by category for ${monthName}. Spent ${ovAmount(spent, plannerCurrency)}.`,
    empty: 'Set a budget or add an expense to see the breakdown.'
  });
  const budgetWidget = h('section', {className: 'card ovWidget ovBudgetWidget'},
    h('div', {className: 'head ovWidgetHead'},
      h('div', {}, h('h2', {}, 'Budget'), muted('Private planner budget')),
      h('div', {className: 'ovMonthNav'},
        btn('‹', () => { overviewMonth = ovMonthKey(month, -1); Life.render(); }, '', 'Previous month'),
        h('span', {className: 'ovMonthText', 'aria-live': 'polite'}, monthName),
        btn('›', () => { overviewMonth = ovMonthKey(month, 1); Life.render(); }, '', 'Next month'),
        month !== currentMonth ? btn('This month', () => { overviewMonth = currentMonth; Life.render(); }, 'ghost') : null)),
    budgetChart,
    h('div', {className: 'ovFacts'},
      ovFact('Left this month', ovAmount(income - spent, plannerCurrency)),
      ovFact('Income', ovAmount(income, plannerCurrency)),
      ovFact('Monthly budget', budgetLimit ? ovAmount(budgetLimit, plannerCurrency) : 'Not set')),
    h('div', {className: 'ovWidgetFoot'},
      muted(budgetLimit ? pct(spent, budgetLimit) + '% of budget used' : 'No monthly budget set'),
      btn('Open Budget', () => Life.go('money'), 'ghost')));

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
        if (value > 0) assetSlices.push({label, value, color: OV_MODULE_COLORS[key]});
      });
    const assetsTotal = Number(selectedTotals.assets || 0);
    const moduleSum = assetSlices.reduce((sum, slice) => sum + slice.value, 0);
    if (assetsTotal > moduleSum + 0.01) assetSlices.push({label: 'Legacy & other', value: assetsTotal - moduleSum, color: OV_MODULE_COLORS.Other});
  }
  const assetsChart = selectedCurrency
    ? ovDonut(assetSlices, {
        format: value => ovAmount(value, selectedCurrency),
        centerValue: currencyFormat(selectedTotals.assets, selectedCurrency),
        centerLabel: 'recorded assets',
        ariaLabel: `Recorded assets in ${selectedCurrency} by account type. Total ${currencyFormat(selectedTotals.assets, selectedCurrency)}.`,
        empty: 'No recorded assets in this currency yet.'
      })
    : ovEmpty('No financial records yet.');
  const currencyTabs = currencyTotals.length > 1
    ? h('div', {className: 'ovSegment', role: 'group', 'aria-label': 'Currency'}, currencyTotals.map(([currency]) =>
        btn(currency, () => { overviewCurrency = currency; Life.render(); }, currency === selectedCurrency ? 'on' : '', 'Show ' + currency)))
    : null;
  const assetsWidget = h('section', {className: 'card ovWidget ovAssetsWidget'},
    h('div', {className: 'head ovWidgetHead'},
      h('div', {}, h('h2', {}, 'Recorded assets'), muted((Life.scope === 'family' ? 'Family portfolio' : 'My portfolio') + ' · ' + (selectedCurrency || 'No currency'))),
      currencyTabs),
    assetsChart,
    selectedCurrency ? h('div', {className: 'ovFacts'},
      ovFact('Assets', currencyFormat(selectedTotals.assets, selectedCurrency)),
      ovFact('Liabilities', currencyFormat(selectedTotals.liabilities, selectedCurrency)),
      ovFact('Net worth', currencyFormat(selectedTotals.netWorth, selectedCurrency))) : null,
    h('div', {className: 'ovWidgetFoot'},
      muted('Recorded values only; legacy entries are included and may overlap with accounts.'),
      btn('Open Accounts', () => Life.go('bank'), 'ghost')));

  out.push(h('div', {className: 'ovDashboard'}, gaugeWidget, chatWidget, pulseWidget, budgetWidget, assetsWidget));

  /* ----- Detail interactions ----- */
  const setFolds = open => { detailsRoot.querySelectorAll('.overviewFold').forEach(el => { if (!el.hidden) el.open = open; }); };
  const searchInput = h('input', {type: 'search', placeholder: 'Search all details', 'aria-label': 'Search all details', value: overviewSearch,
    oninput: e => { overviewSearch = e.target.value; ovApplySearch(detailsRoot, overviewSearch); }});

  /* ----- Plan ----- */
  const toggleTask = task => { task.done = !task.done; Life.changed(); };
  const toggleTodayBlock = id => {
    const day = writeDay(todayDate), block = (day.blocks || []).find(b => b.id === id);
    if (block) { block.done = !block.done; Life.changed(); }
  };
  const planTaskRow = task => ovRow(task.done,
    check(!!task.done, () => toggleTask(task), (task.done ? 'Mark open: ' : 'Mark done: ') + (task.title || 'task')),
    h('span', {className: 'tag'}, task.done ? 'Done' : 'Open'), ovGrow(task.title || 'Untitled task'),
    ovMeta(ovDate(task.date), task.time, ovCategory(d, task.cat), task.priority, projectName(task.projectId)));
  const planEvent = event => ovRow(false,
    ovGrow(event.title || 'Untitled event'),
    ovMeta(ovDate(event.date), event.time, ovCategory(d, event.cat)));
  const filterTasks = [['all', 'All'], ['open', 'Open'], ['done', 'Done']];
  const visibleTasks = sortedTasks.filter(t => overviewTaskFilter === 'open' ? !t.done : overviewTaskFilter === 'done' ? t.done : true);
  const planCard = ovCard('ov-plan',
    h('div', {className: 'head'}, h('div', {}, h('h2', {}, 'Plan'), muted('Private planner: today, schedule, tasks, projects, events, goals and vision board')),
      btn('Open Plan', () => Life.go('today'), 'ghost')),
    ovFold('Today — ' + ovDate(todayDate), todayBlocks.length + todayTasks.length + ' items',
      todayBlocks.length || todayTasks.length ? h('div', {},
        todayBlocks.map(b => ovRow(b.done,
          check(!!b.done, () => toggleTodayBlock(b.id), (b.done ? 'Mark open: ' : 'Mark done: ') + (b.title || 'schedule block')),
          h('span', {className: 'tag'}, b.done ? 'Done' : 'Planned'), ovGrow(b.title || 'Schedule block'), ovMeta(b.time))),
        todayTasks.map(planTaskRow)
      ) : ovEmpty('Nothing scheduled for today.')),
    ovFold('All tasks', tasks.length,
      h('div', {className: 'ovFilterBar', role: 'group', 'aria-label': 'Filter tasks'},
        filterTasks.map(([key, label]) => btn(label, () => { overviewTaskFilter = key; Life.render(); }, overviewTaskFilter === key ? 'on' : ''))),
      visibleTasks.length ? visibleTasks.map(planTaskRow) : ovEmpty(overviewTaskFilter === 'open' ? 'No open tasks.' : overviewTaskFilter === 'done' ? 'No completed tasks yet.' : 'No tasks yet.')),
    ovFold('Projects', projects.length, projects.length ? projects.map(p => {
      const list = tasks.filter(t => t.projectId === p.id);
      return ovRow(false, ovGrow(p.name || 'Untitled project'), h('small', {className: 'muted'}, list.filter(t => t.done).length + '/' + list.length + ' tasks done'));
    }) : ovEmpty('No projects yet.')),
    ovFold('Calendar events', events.length, sortedEvents.length ? sortedEvents.map(planEvent) : ovEmpty('No events yet.')),
    ovFold('Goals', goals.length, goals.length ? goals.map(g => h('div', {className: 'overviewItem'},
      h('div', {className: 'row'}, ovGrow(g.title || 'Untitled goal'), h('span', {className: 'tag'}, (g.progress || 0) + '%')),
      muted(g.deadline ? 'Deadline ' + ovDate(g.deadline) : 'No deadline'), bar(g.progress || 0),
      h('input', {className: 'goalRange', type: 'range', min: 0, max: 100, value: g.progress || 0,
        'aria-label': (g.title || 'Goal') + ' progress',
        onchange: e => { g.progress = Math.max(0, Math.min(100, Number(e.target.value) || 0)); Life.changed(); }}),
      (g.milestones || []).map(m => ovRow(m.done,
        check(!!m.done, () => {
          m.done = !m.done;
          if ((g.milestones || []).length) g.progress = pct(g.milestones.filter(x => x.done).length, g.milestones.length);
          Life.changed();
        }, (m.done ? 'Mark open: ' : 'Mark done: ') + (m.title || 'milestone')),
        ovGrow(m.title || 'Milestone')))
    )) : ovEmpty('No goals yet.')),
    ovFold('Vision board', vision.length, vision.length ? vision.map(v => h('div', {className: 'row'},
      v.emoji ? h('span', {}, v.emoji) : null, ovGrow(v.text || 'Untitled card'), ovMeta(v.size || 'normal', v.image ? 'Image attached' : 'Text only')
    )) : ovEmpty('No vision cards yet.')),
    muted('Assistant chat lives only in this browser session; created tasks and groceries still save to your planner.')
  );

  /* ----- Wellbeing ----- */
  const toggleRoutine = id => { const day = writeDay(todayDate); day.routine ||= {}; day.routine[id] = !day.routine[id]; Life.changed(); };
  const toggleSupp = id => { const day = writeDay(todayDate); day.supp ||= {}; day.supp[id] = !day.supp[id]; Life.changed(); };
  const toggleHabit = hb => { hb.log ||= {}; hb.log[todayDate] = !hb.log[todayDate]; Life.changed(); };
  const wellbeingCard = ovCard('ov-wellbeing-details',
    h('div', {className: 'head'}, h('div', {}, h('h2', {}, 'Wellbeing'), muted('Fitness, self-care, routines, habits, groceries and meals')),
      btn('Open Wellbeing', () => Life.go('fitness'), 'ghost')),
    h('div', {className: 'calcGrid'},
      stat('Water today', water + '/' + waterGoal),
      stat('Mood / energy', (todayDay.mood || '–') + ' / ' + (todayDay.energy || '–')),
      stat('Routines today', routinesDone + '/' + routines.length),
      stat('Habits today', habitsToday + '/' + habits.length),
      stat('Workouts this week', workoutsDone + '/' + weekWorkouts.length),
      stat('Groceries checked', groceriesDone + '/' + groceries.length)),
    ovFold('Today routines', routines.length, routines.length ? routines.map(s => ovRow(todayDay.routine?.[s.id],
      check(!!todayDay.routine?.[s.id], () => toggleRoutine(s.id), (todayDay.routine?.[s.id] ? 'Mark not done: ' : 'Mark done: ') + (s.title || 'routine step')),
      ovGrow(s.title || 'Step'), ovMeta(s.time))) : ovEmpty('No routine steps yet.')),
    ovFold('Supplements', supplements.length, supplements.length ? supplements.map(s => ovRow(todayDay.supp?.[s.id],
      check(!!todayDay.supp?.[s.id], () => toggleSupp(s.id), (todayDay.supp?.[s.id] ? 'Mark not taken: ' : 'Mark taken: ') + (s.name || 'supplement')),
      ovGrow(s.name || 'Supplement'), ovMeta(s.dose, s.time))) : ovEmpty('No supplements yet.')),
    ovFold('Habits', habits.length, habits.length ? habits.map(hb => ovRow(false,
      check(!!hb.log?.[todayDate], () => toggleHabit(hb), (hb.log?.[todayDate] ? 'Unlog habit: ' : 'Log habit: ') + (hb.name || 'habit') + ' today'),
      ovGrow(hb.name || 'Habit'), ovMeta(week.map(s => hb.log?.[s] ? '✓' : '·').join(' '), week.filter(s => hb.log?.[s]).length + '/7 this week'))) : ovEmpty('No habits yet.')),
    ovFold('Workouts', workouts.length, workouts.length ? [...workouts].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map(w => ovRow(w.done,
      check(!!w.done, () => { w.done = !w.done; Life.changed(); }, (w.done ? 'Mark planned: ' : 'Mark done: ') + (w.type || 'workout')),
      h('span', {className: 'tag'}, w.done ? 'Done' : 'Planned'), ovGrow(w.type || 'Workout'), ovMeta(ovDate(w.date), w.min + ' min'))) : ovEmpty('No workouts yet.')),
    ovFold('Grocery list', groceries.length, groceries.length ? groceries.map(i => ovRow(i.done,
      check(!!i.done, () => { i.done = !i.done; Life.changed(); }, (i.done ? 'Mark unpicked: ' : 'Mark picked up: ') + (i.name || 'grocery item')),
      ovGrow(i.name || 'Item'), ovMeta(i.qty, i.cat))) : ovEmpty('No groceries yet.')),
    ovFold('Meal plan', Object.keys(d.meals || {}).length, Object.keys(d.meals || {}).length ? Object.entries(d.meals || {}).sort(([a], [b]) => a.localeCompare(b)).map(([date, m]) => ovRow(false,
      h('span', {className: 'tag'}, ovDate(date)), ovGrow('Breakfast: ' + (m?.breakfast || '—')), ovMeta('Lunch: ' + (m?.lunch || '—'), 'Dinner: ' + (m?.dinner || '—'))
    )) : ovEmpty('No meal plan entries yet.')),
    ovFold('Mood, energy and water this week', week.length, week.map(s => {
      const day = readDay(s);
      return ovRow(false, ovGrow(fmtDay(s, {weekday: 'short', month: 'short', day: 'numeric'})),
        ovMeta('Water ' + (day.water || 0) + '/' + waterGoal, 'Mood ' + (day.mood || '–'), 'Energy ' + (day.energy || '–')));
    }))
  );

  /* ----- Money ----- */
  const metricKeys = [['netWorth', 'Recorded net worth'], ['assets', 'Assets'], ['liabilities', 'Liabilities'], ['BANK', 'Banks'], ['STOCK', 'Stocks'], ['CRYPTO', 'Crypto'], ['STAKING', 'Staking'], ['FUND', 'Mutual funds'], ['LOAN', 'Loans']];
  const moneyCards = [ovCard('ov-money',
    h('div', {className: 'head'},
      h('div', {}, h('h2', {}, 'Money'), muted('Accounts, budget, legacy records and recorded values by currency')),
      h('div', {className: 'chips'}, btn('Open Accounts', () => Life.go('bank'), 'ghost'), scopeToggle())),
    currencyTotals.length ? currencyTotals.map(([currency, totals]) => h('div', {className: 'overviewItem'},
      h('h3', {}, currency),
      h('div', {className: 'calcGrid'}, metricKeys.filter(([k]) => totals[k] !== undefined).map(([k, label]) =>
        h('div', {className: 'miniMetric' + (k === 'netWorth' ? ' heroMetric' : '')}, h('small', {}, label), h('strong', {}, currencyFormat(totals[k], currency))))))
    ) : ovEmpty('No financial records yet. Bank accounts and holdings appear in their own sections.'),
    muted(data.unvaluedItems + ' item(s) lack a current value. ' + data.notice))];
  if (data.reminders?.length) {
    moneyCards.push(ovCard('ov-reminders', h('div', {className: 'head'}, h('h2', {}, 'Upcoming and overdue')),
      data.reminders.map(r => h('p', {className: 'detailsLine'}, r.label + ' · ' + r.owner + ' · ' + r.kind.replace(/([A-Z])/g, ' $1') + ' · ' + (r.days < 0 ? Math.abs(r.days) + ' days overdue' : r.days + ' days remaining')))));
  }

  /* ----- Budget details ----- */
  const budgetCard = ovCard('ov-budget',
    h('div', {className: 'head'}, h('div', {}, h('h2', {}, 'Budget'), muted('Private planner budget · ' + monthName + ' · separate from Money scope')),
      btn('Open Budget', () => Life.go('money'), 'ghost')),
    h('div', {className: 'calcGrid'},
      stat('Left this month', ovAmount(income - spent, plannerCurrency)),
      stat('Monthly income', ovAmount(income, plannerCurrency)),
      stat('Spent', ovAmount(spent, plannerCurrency)),
      stat('Monthly budget', ovAmount(budgetLimit, plannerCurrency))),
    budgetLimit ? h('div', {}, muted(pct(spent, budgetLimit) + '% of budget used'), bar(pct(spent, budgetLimit))) : muted('No monthly budget set.'),
    ovFold('Expenses', expenses.length, expenses.length ? [...expenses].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map(e => ovRow(false,
      ovGrow(e.what || 'Expense'), h('span', {className: 'tag'}, e.cat || 'Other'), h('strong', {}, ovAmount(e.amount, plannerCurrency)), ovMeta(ovDate(e.date))
    )) : ovEmpty('No expenses recorded.')),
    ovFold('Bills & subscriptions', bills.length, bills.length ? [...bills].sort((a, b) => Number(a.day || 0) - Number(b.day || 0)).map(b => {
      const paidMonths = Object.keys(b.paid || {}).filter(k => b.paid[k]).sort();
      return ovRow(false, ovGrow(b.name || 'Bill'), h('strong', {}, ovAmount(b.amount, plannerCurrency)),
        ovMeta('Due day ' + (b.day || '—'), paidMonths.length ? 'Paid: ' + paidMonths.join(', ') : 'Not marked paid'));
    }) : ovEmpty('No bills recorded.')),
    ovFold('Monthly income & budget', Object.keys(d.income || {}).length + 1, [
      h('div', {className: 'row'}, ovGrow('Monthly budget'), h('strong', {}, ovAmount(budgetLimit, plannerCurrency))),
      ...Object.entries(d.income || {}).sort(([a], [b]) => a.localeCompare(b)).map(([m, value]) => ovRow(false, ovGrow(m), h('strong', {}, ovAmount(value, plannerCurrency))))
    ])
  );

  /* ----- Accounts: all financial_items ----- */
  const byModule = {};
  items.forEach(item => { (byModule[item.module] ||= []).push(item); });
  const accountsCard = ovCard('ov-accounts',
    h('div', {className: 'head'}, h('div', {}, h('h2', {}, 'Accounts'), muted(items.length + ' record(s) · Bank accounts, stocks, crypto, staking, mutual funds and loans')),
      btn('Open Accounts', () => Life.go('bank'), 'ghost')),
    specs.map(m => ovFold(m.title, (byModule[m.key] || []).length,
      (byModule[m.key] || []).length ? h('div', {className: 'cols1'}, byModule[m.key].map(item => financeCard(m, item))) : ovEmpty('No records yet.')))
  );

  /* ----- Legacy records ----- */
  const legacyCard = ovCard('ov-legacy',
    h('div', {className: 'head'}, h('div', {}, h('h2', {}, 'Legacy records'), muted(legacy.length + ' record(s) · investments, receivable, payable and other assets')),
      btn('Open Legacy records', () => Life.go('legacy-investments'), 'ghost')),
    muted(data.notice),
    ovFold('All legacy records', legacy.length, legacy.length ? legacy.map(e => h('div', {className: 'overviewItem'},
      h('div', {className: 'head'}, h('strong', {}, e.title || 'Untitled record'), h('span', {className: 'tag'}, KINDS[e.kind] || e.kind)),
      h('div', {className: 'detailsLine'}, [
        e.platform, e.owner_name, e.currency,
        e.due_date ? 'Due ' + ovDate(e.due_date) : '',
        e.shared ? 'Legacy shared marker' : '',
        'Amount ' + ovAmount(e.amount, e.currency || 'INR'),
        e.invested !== null && e.invested !== undefined ? 'Invested ' + ovAmount(e.invested, e.currency || 'INR') : ''
      ].filter(Boolean).map(part => h('span', {}, part))),
      e.notes ? muted(e.notes) : null
    )) : ovEmpty('No legacy records yet.'))
  );

  const detailsRoot = h('div', {className: 'ovDetails', id: 'ovDetails'},
    h('div', {className: 'card ovControls'},
      h('div', {className: 'head'},
        h('div', {}, h('h2', {}, 'All details'), muted('Plan, wellbeing, budget, accounts and legacy records')),
        h('div', {className: 'chips'}, btn('Expand all', () => setFolds(true), 'ghost'), btn('Collapse all', () => setFolds(false), 'ghost'))),
      h('div', {className: 'ovSearchBar'},
        searchInput,
        h('span', {className: 'muted ovSearchStatus', role: 'status', 'aria-live': 'polite', 'data-ov-search-status': ''}, ''))),
    planCard, wellbeingCard, ...moneyCards, budgetCard, accountsCard, legacyCard,
    h('p', {className: 'muted ovSearchEmpty', hidden: true}, 'No matching details.')
  );
  ovApplySearch(detailsRoot, overviewSearch);
  out.push(detailsRoot);
  setTimeout(() => {
    const log = document.querySelector('.ovChatLog');
    if (log) log.scrollTop = log.scrollHeight;
  }, 250);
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
