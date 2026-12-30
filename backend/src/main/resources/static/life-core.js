'use strict';
/* Shared helpers, translations, data model and server storage. */
const Life = {views: {}};
let token = sessionStorage.getItem('portfolio_token');
const $ = id => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseDay = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return iso(d); };
const monday = s => addDays(s, -((parseDay(s).getDay() + 6) % 7));
const weekOf = s => [0, 1, 2, 3, 4, 5, 6].map(i => addDays(monday(s), i));
const today = () => iso(new Date());

const WORDS = {
  hi: {'Today':'आज','Work':'काम','Calendar':'कैलेंडर','Groceries':'किराना','Self-care':'स्व-देखभाल','Fitness':'फिटनेस','Notebook':'नोटबुक','Money':'पैसा','Goals':'लक्ष्य','Vision Board':'विज़न बोर्ड','Assistant':'सहायक','Home':'घर','Personal':'निजी','Add':'जोड़ें','Save':'सहेजें','Cancel':'रद्द करें','Delete':'हटाएँ','Settings':'सेटिंग्स','Habits':'आदतें','Trackers':'ट्रैकर','Water':'पानी','Mood':'मूड','Energy':'ऊर्जा','Supplements':'सप्लीमेंट','Coming up':'आने वाले','Tasks & reminders':'काम और रिमाइंडर','Previous':'पिछला','Next':'अगला','Month':'महीना','Week':'सप्ताह'},
  es: {'Today':'Hoy','Work':'Trabajo','Calendar':'Calendario','Groceries':'Compras','Self-care':'Autocuidado','Fitness':'Ejercicio','Notebook':'Cuaderno','Money':'Dinero','Goals':'Metas','Vision Board':'Tablero de visión','Assistant':'Asistente','Home':'Hogar','Personal':'Personal','Add':'Añadir','Save':'Guardar','Cancel':'Cancelar','Delete':'Eliminar','Settings':'Ajustes','Habits':'Hábitos','Trackers':'Registro','Water':'Agua','Mood':'Ánimo','Energy':'Energía','Supplements':'Suplementos','Coming up':'Próximamente','Tasks & reminders':'Tareas y recordatorios','Previous':'Anterior','Next':'Siguiente','Month':'Mes','Week':'Semana'}
};
// Overview and planner actions use the same locale fallback as the other views.
Object.assign(WORDS.hi, {
  "Portfolio overview": "पोर्टफोलियो सारांश",
  "Quick add": "जल्दी जोड़ें",
  "Task": "कार्य",
  "Expense": "खर्च",
  "Note": "नोट",
  "Add task": "कार्य जोड़ें",
  "Add expense": "खर्च जोड़ें",
  "Amount": "राशि",
  "Date": "तारीख",
  "Time": "समय",
  "Category": "श्रेणी",
  "All tasks": "सभी कार्य",
  "All": "सभी",
  "Open": "बाकी",
  "Done": "पूर्ण",
  "No matching tasks.": "कोई कार्य नहीं मिला।",
  "All dates and categories": "सभी तारीखें और श्रेणियाँ",
  "Search tasks, events, goals or money": "कार्य, इवेंट, लक्ष्य या वित्त खोजें",
  "matches": "परिणाम",
  "No matches": "कुछ नहीं मिला",
  "Some records unavailable": "कुछ रिकॉर्ड उपलब्ध नहीं हैं",
  "Tasks": "कार्य",
  "Schedule": "समय सारणी",
  "Habits": "आदतें",
  "Routines": "दिनचर्या",
  "Open plan": "योजना खोलें",
  "Nothing planned today": "आज कोई योजना नहीं है",
  "Due soon": "आगामी",
  "Overdue": "अतिदेय",
  "Next 30 days": "अगले 30 दिन",
  "Nothing due in the next 30 days.": "अगले 30 दिनों में कुछ भी देय नहीं है।",
  "Bill": "बिल",
  "Staking maturity": "स्टेकिंग परिपक्वता",
  "Loan payment": "ऋण भुगतान",
  "Loan maturity": "ऋण परिपक्वता",
  "Finance reminders unavailable": "वित्तीय अनुस्मारक उपलब्ध नहीं हैं",
  "Balances unavailable": "शेष राशि उपलब्ध नहीं है",
  "Budget": "बजट",
  "Income": "आय",
  "Monthly budget": "मासिक बजट",
  "Budget left": "शेष बजट",
  "Open budget": "बजट खोलें",
  "Recorded assets": "दर्ज संपत्ति",
  "Assets": "संपत्ति",
  "Liabilities": "देनदारियाँ",
  "Net worth": "शुद्ध संपत्ति",
  "unvalued": "बिना मूल्यांकन",
  "Wellbeing gauge": "स्वास्थ्य मापक",
  "No check-ins today.": "आज कोई रिकॉर्ड नहीं है।",
  "Select a metric for details.": "विवरण के लिए माप चुनें।",
  "All goals": "सभी लक्ष्य",
  "No active goals.": "कोई सक्रिय लक्ष्य नहीं है।",
  "Learning": "अध्ययन",
  "Topics": "विषय",
  "Study & reports": "अध्ययन और रिपोर्ट",
  "Last 30 days": "पिछले 30 दिन",
  "No study topics yet.": "अभी कोई विषय नहीं है।",
  "Notes": "नोट्स",
  "pinned": "पिन किए गए",
  "Recent": "हाल के",
  "Untitled note": "बिना शीर्षक",
  "No notes yet.": "अभी कोई नोट नहीं है।",
  "Notes unavailable": "नोट उपलब्ध नहीं हैं"
});
Object.assign(WORDS.es, {
  "Portfolio overview": "Resumen de cartera",
  "Quick add": "Añadir",
  "Task": "Tarea",
  "Expense": "Gasto",
  "Note": "Nota",
  "Add task": "Añadir tarea",
  "Add expense": "Añadir gasto",
  "Amount": "Importe",
  "Date": "Fecha",
  "Time": "Hora",
  "Category": "Categoría",
  "All tasks": "Todas las tareas",
  "All": "Todas",
  "Open": "Pendientes",
  "Done": "Hechas",
  "No matching tasks.": "No hay tareas coincidentes.",
  "All dates and categories": "Todas las fechas y categorías",
  "Search tasks, events, goals or money": "Buscar tareas, eventos, metas o finanzas",
  "matches": "resultados",
  "No matches": "Sin resultados",
  "Some records unavailable": "Algunos datos no están disponibles",
  "Tasks": "Tareas",
  "Schedule": "Horario",
  "Habits": "Hábitos",
  "Routines": "Rutinas",
  "Open plan": "Ver plan",
  "Nothing planned today": "Nada previsto para hoy",
  "Due soon": "Próximos",
  "Overdue": "Vencido",
  "Next 30 days": "Próximos 30 días",
  "Nothing due in the next 30 days.": "Sin vencimientos en los próximos 30 días.",
  "Bill": "Factura",
  "Staking maturity": "Fin de staking",
  "Loan payment": "Pago de préstamo",
  "Loan maturity": "Vencimiento de préstamo",
  "Finance reminders unavailable": "Avisos financieros no disponibles",
  "Balances unavailable": "Saldos no disponibles",
  "Budget": "Presupuesto",
  "Income": "Ingresos",
  "Monthly budget": "Presupuesto mensual",
  "Budget left": "Disponible",
  "Open budget": "Ver presupuesto",
  "Recorded assets": "Activos registrados",
  "Assets": "Activos",
  "Liabilities": "Pasivos",
  "Net worth": "Patrimonio neto",
  "unvalued": "sin valorar",
  "Wellbeing gauge": "Indicador de bienestar",
  "No check-ins today.": "Sin registros de hoy.",
  "Select a metric for details.": "Selecciona una métrica.",
  "All goals": "Todas las metas",
  "No active goals.": "No hay metas activas.",
  "Learning": "Aprendizaje",
  "Topics": "Temas",
  "Study & reports": "Estudio e informes",
  "Last 30 days": "Últimos 30 días",
  "No study topics yet.": "Sin temas de estudio.",
  "Notes": "Notas",
  "pinned": "fijadas",
  "Recent": "Recientes",
  "Untitled note": "Sin título",
  "No notes yet.": "Aún no hay notas.",
  "Notes unavailable": "Notas no disponibles"
});
// Phase 1: localized navigation, confirmed balances, countdowns and destructive actions.
Object.assign(WORDS.hi, {
  'Overview':'सारांश','Plan':'योजना','Wellbeing':'स्वास्थ्य','Workspace':'कार्यक्षेत्र',
  'Recorded balances':'दर्ज शेष राशि','Confirmed loans':'पुष्ट ऋण','Loans in liabilities':'देनदारियों में ऋण',
  'Loans':'ऋण','Not recorded':'दर्ज नहीं','No financial records yet.':'अभी कोई वित्तीय रिकॉर्ड नहीं है।',
  'Loan balances are included in liabilities.':'ऋण शेष देनदारियों में शामिल हैं।',
  'Only confirmed balances are shown.':'केवल पुष्ट शेष राशि दिखाई गई है।',
  'Try again':'फिर कोशिश करें','Due today':'आज देय',
  '%d day overdue':'%d दिन अतिदेय','%d days overdue':'%d दिन अतिदेय',
  '%d day remaining':'%d दिन बाकी','%d days remaining':'%d दिन बाकी',
  'Delete this item?':'यह रिकॉर्ड हटाएँ?',
  'Delete this project? Its tasks stay in your planner, without a project.':'यह प्रोजेक्ट हटाएँ? इसके कार्य बिना प्रोजेक्ट के योजना में रहेंगे।',
  'Clear checked':'चुने हुए हटाएँ','Delete checked groceries? Unchecked items will stay.':'चुने हुए किराने के सामान हटाएँ? बाकी सामान रहेगा।',
  'Remove picture':'चित्र हटाएँ','Remove this picture?':'यह चित्र हटाएँ?',
  'Clear this conversation? Planner items will stay.':'यह बातचीत हटाएँ? योजना के रिकॉर्ड बने रहेंगे।',
  'Cancel this invitation?':'यह निमंत्रण रद्द करें?','Revoke this access?':'यह पहुँच रद्द करें?'
});
Object.assign(WORDS.es, {
  'Overview':'Resumen','Plan':'Plan','Wellbeing':'Bienestar','Workspace':'Espacio',
  'Recorded balances':'Saldos registrados','Confirmed loans':'Préstamos confirmados','Loans in liabilities':'Préstamos en pasivos',
  'Loans':'Préstamos','Not recorded':'Sin registrar','No financial records yet.':'Aún no hay registros financieros.',
  'Loan balances are included in liabilities.':'Los préstamos están incluidos en los pasivos.',
  'Only confirmed balances are shown.':'Solo se muestran saldos confirmados.',
  'Try again':'Reintentar','Due today':'Vence hoy',
  '%d day overdue':'%d día de atraso','%d days overdue':'%d días de atraso',
  '%d day remaining':'Queda %d día','%d days remaining':'Quedan %d días',
  'Delete this item?':'¿Eliminar este registro?',
  'Delete this project? Its tasks stay in your planner, without a project.':'¿Eliminar este proyecto? Sus tareas seguirán en el planificador sin proyecto.',
  'Clear checked':'Eliminar marcados','Delete checked groceries? Unchecked items will stay.':'¿Eliminar las compras marcadas? Las demás se conservarán.',
  'Remove picture':'Eliminar imagen','Remove this picture?':'¿Eliminar esta imagen?',
  'Clear this conversation? Planner items will stay.':'¿Borrar esta conversación? Los registros del planificador se conservarán.',
  'Cancel this invitation?':'¿Cancelar esta invitación?','Revoke this access?':'¿Revocar este acceso?'
});
const t = word => (WORDS[Life.data?.lang] || {})[word] || word;
const locale = () => ({hi: 'hi-IN', es: 'es-ES'})[Life.data?.lang] || 'en-IN';
const fmtDay = (s, o = {weekday: 'short', month: 'short', day: 'numeric'}) => parseDay(s).toLocaleDateString(locale(), o);
const fmtTime = v => v ? new Date('2000-01-01T' + v).toLocaleTimeString(locale(), {hour: 'numeric', minute: '2-digit'}) : '';
const money = n => new Intl.NumberFormat(locale(), {style: 'currency', currency: Life.data.currency, minimumFractionDigits: 0, maximumFractionDigits: 0}).format(n);
const moneyC = (n, currency = Life.data?.currency || 'INR') => {
  if (n === null || n === undefined || n === '') return '—';
  try {
    return new Intl.NumberFormat(locale(), {style: 'currency', currency: currency || 'INR', maximumFractionDigits: 2}).format(Number(n));
  } catch (e) {
    return String(n) + ' ' + (currency || '');
  }
};

/* DOM builder. Text is always set as text, never as HTML. */
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'onsubmit' && tag === 'form') e.onsubmit = guardedSubmit(v);
    else if (k === 'style') Object.assign(e.style, v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  if (tag === 'button') {
    const label = kids.flat().find(x => typeof x === 'string') || '';
    const intent = ['Add', 'Save', 'Cancel', 'Edit', 'Delete'].find(word =>
      label === word || label === t(word) || (['✎','×'].includes(label) && String(props['aria-label'] || '').startsWith(word + ' ')));
    if (intent) e.classList.add('action-' + intent.toLowerCase());
  }
  return e;
}
function guardedSubmit(fn) {
  let running = false;
  return async function(event) {
    event.preventDefault();
    if (running) return;
    running = true;
    try { await fn.call(this, event); } finally { running = false; }
  };
}
const btn = (label, onclick, cls, aria) => {
  let running = false;
  return h('button', {type: 'button', className: cls, onclick: function(event) {
    if (running) return;
    running = true;
    let result;
    try { result = onclick.call(this, event); } catch (e) { running = false; throw e; }
    if (result && typeof result.then === 'function') {
      const control = event?.currentTarget;
      if (control) control.disabled = true;
      return result.finally(() => { running = false; if (control) control.disabled = false; });
    }
    running = false; return result;
  }, 'aria-label': aria}, label);
};
const card = (...kids) => h('section', {className: 'card'}, ...kids);
const head = (title, ...right) => h('div', {className: 'head'}, h('h2', {}, t(title)), h('div', {className: 'chips'}, ...right));
const muted = text => h('p', {className: 'muted'}, text);
const bar = pct => h('div', {className: 'bar'}, h('i', {style: {width: Math.min(100, pct || 0) + '%'}}));
const pct = (done, total) => total ? Math.round(done * 100 / total) : 0;
const check = (checked, onchange, label) => h('input', {type: 'checkbox', checked: !!checked, onchange, 'aria-label': label});
const select = (name, options, value, props = {}) => {
  const s = h('select', {name, 'aria-label': name, ...props}, options.map(o => h('option', {value: o[0]}, o[1])));
  if (value !== undefined) s.value = value;
  return s;
};
const input = (name, placeholder, props = {}) => h('input', {name, placeholder, 'aria-label': placeholder || name, maxLength: 200, ...props});

/* Modal helpers used by the unified finance and workspace views. */
const closeDialog = () => { const d = $('dialog'); if (d.open) d.close(); };
function prepareDialog(d) {
  const heading = d.querySelector('h2, h1');
  if (heading) { heading.id ||= d.id + '-heading'; d.setAttribute('aria-labelledby', heading.id); }
  else d.setAttribute('aria-label', t('Dialog'));
  if (!d.open) d.showModal();
}
function showDialog(...kids) {
  const d = $('dialog');
  d.oncancel = null;
  d.replaceChildren(...kids.flat().filter(Boolean));
  prepareDialog(d);
  return d;
}
function dialogHead(title) {
  return h('div', {className: 'head'}, h('h2', {}, title), btn('✕', closeDialog, 'ghost', 'Close'));
}
function labelled(label, control, required = false, cls = '') {
  return h('label', {className: cls}, h('span', {}, label, required ? h('span', {className: 'requiredStar'}, ' *') : null), control);
}
function formValues(form) {
  const data = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') data[el.name] = el.checked;
    else if (el.value.trim() !== '') data[el.name] = el.value.trim();
  }
  return data;
}

/* Inline add form. */
function adder(fields, submit, label = 'Add') {
  return h('form', {className: 'form', onsubmit: e => {
    e.preventDefault();
    submit(Object.fromEntries(new FormData(e.target)));
  }}, ...fields, h('button', {className: 'primary'}, t(label)));
}
/* Modal editor. fields: [name, label, type, value, options]; a returned false keeps it open. */
function editor(title, fields, save, remove, extra = []) {
  const d = $('dialog');
  const controls = fields.map(([name, label, type = 'text', value = '', options]) => h('label', {}, label,
    type === 'select' ? select(name, options, value)
      : h('input', {name, type, value: type === 'file' ? undefined : value, accept: type === 'file' ? 'image/*' : undefined,
          required: name === 'title' || name === 'name', maxLength: 200, step: type === 'number' ? 'any' : undefined, min: type === 'number' ? 0 : undefined})));
  d.replaceChildren(h('form', {onsubmit: async e => {
    e.preventDefault();
    if (await save(Object.fromEntries(new FormData(e.target))) === false) return;
    d.close(); Life.changed();
  }}, dialogHead(title), ...controls, ...extra, h('div', {className: 'head'},
    remove ? btn(t('Delete'), () => { if (confirm(t('Delete this item?'))) { remove(); d.close(); Life.changed(); } }, 'danger') : h('span'),
    h('div', {className: 'chips'}, btn(t('Cancel'), () => d.close()), h('button', {className: 'primary'}, t('Save'))))));
  prepareDialog(d);
}

/* ---------- data ---------- */
const CATEGORIES = [['work', 'Work', '#D98E4A'], ['fitness', 'Fitness', '#8DA585'], ['selfcare', 'Self-care', '#D9A0A6'], ['home', 'Home', '#E58872'], ['personal', 'Personal', '#F0B893']];
const step = (time, title) => ({id: uid(), time, title});
function blank(name = '', currency = 'INR') {
  return {schema: 1, onboarded: false, sample: false, name, currency, lang: 'en', dark: false, waterGoal: 6, budget: 0,
    categories: CATEGORIES.map(([id, label, color]) => ({id, name: label, color})),
    days: {}, template: [], tasks: [], projects: [], habits: [], events: [], groceries: [], meals: {},
    routines: {morning: [], evening: []}, supplements: [], workouts: [], income: {}, expenses: [], bills: [], goals: [], vision: []};
}
/* Fill anything missing and reject shapes that would break the screens. */
function normalise(raw) {
  const base = blank(), d = {...base, ...raw};
  for (const k of Object.keys(base)) {
    const want = base[k], got = d[k];
    if (Array.isArray(want)) d[k] = Array.isArray(got) ? got.filter(x => x && typeof x === 'object') : want;
    else if (typeof got !== typeof want || got === null) d[k] = want;
  }
  d.routines = {morning: d.routines.morning || [], evening: d.routines.evening || []};
  if (!d.categories.length) d.categories = base.categories;
  return d;
}
function sample(name, currency) {
  const d = blank(name, currency), now = today(), week = weekOf(now), month = now.slice(0, 7);
  d.sample = d.onboarded = true;
  d.template = [['08:00', 'Wake up & stretch'], ['09:00', 'Breakfast'], ['10:00', 'Deep work'], ['13:00', 'Lunch'], ['15:00', 'Focus block'], ['18:00', 'Workout'], ['20:00', 'Dinner'], ['22:00', 'Sleep']].map(([a, b]) => step(a, b));
  d.days[now] = {blocks: d.template.map((b, i) => ({...b, id: uid(), done: i < 5})), water: 4, mood: 4, energy: 3};
  const project = {id: uid(), name: 'Client work'};
  d.projects.push(project);
  d.tasks = [['Reply to client feedback', 'work', '10:00', 'High'], ['Outline content plan', 'work', '11:00', 'Medium'], ['Pay electricity bill', 'home', '18:00', 'Low']]
    .map(([title, cat, time, priority], i) => ({id: uid(), title, cat, time, priority, date: now, done: i === 0, projectId: cat === 'work' ? project.id : ''}));
  d.habits = ['Read 10 pages', 'Walk 8,000 steps', 'No phone in bed', 'Journal'].map((n, i) => ({id: uid(), name: n, log: Object.fromEntries(week.slice(0, 5 - i).map(x => [x, true]))}));
  d.events = [['Farmers’ market', 0, '14:00', 'home'], ['Coffee with Riya', 1, '17:30', 'personal'], ['Dentist appointment', 3, '10:00', 'selfcare']].map(([title, n, time, cat]) => ({id: uid(), title, date: addDays(now, n), time, cat}));
  d.groceries = [['Bananas', '6', 'Produce'], ['Paneer', '200 g', 'Dairy'], ['Rolled oats', '1 kg', 'Pantry'], ['Dish soap', '1', 'Other']].map(([n, qty, cat]) => ({id: uid(), name: n, qty, cat, done: false}));
  d.meals[now] = {breakfast: 'Oats & fruit', lunch: 'Dal and rice', dinner: 'Paneer wrap'};
  d.routines = {morning: [step('08:00', 'Drink a glass of water'), step('08:05', 'Make the bed'), step('08:20', 'Sunscreen')], evening: [step('21:00', 'Cleanse'), step('21:35', 'Read ten pages'), step('21:50', 'Lights low')]};
  d.supplements = [{id: uid(), name: 'Vitamin D3', dose: '1 tablet', time: '09:00'}, {id: uid(), name: 'Omega-3', dose: '1 capsule', time: '13:00'}];
  d.workouts = [['Strength training', 45, -2, true], ['Easy run', 30, -1, true], ['Yoga flow', 30, 0, false]].map(([type, min, n, done]) => ({id: uid(), type, min, date: addDays(now, n), done}));
  d.budget = 60000; d.income[month] = 85000;
  d.expenses = [['Weekly groceries', 2450, 'Food'], ['Cab to client', 410, 'Transport'], ['Pharmacy', 680, 'Health']].map(([what, amount, cat]) => ({id: uid(), what, amount, cat, date: now}));
  d.bills = [['Rent', 3, 22000, true], ['Internet', 12, 999, true], ['Phone plan', 28, 599, false]].map(([n, day, amount, paid]) => ({id: uid(), name: n, day, amount, paid: paid ? {[month]: true} : {}}));
  d.goals = [['Run a 10K', 100, ['Run 3 km', 'Run 5 km', 'Run 7 km', 'Finish a 10K race'], 3], ['Build a safety fund', 220, ['Open a savings account', 'One month saved', 'Three months saved'], 2]]
    .map(([title, n, list, done]) => ({id: uid(), title, deadline: addDays(now, n), progress: pct(done, list.length), milestones: list.map((m, i) => ({id: uid(), title: m, done: i < done}))}));
  d.vision = [['A slow week by the sea', '🌊', 'tall'], ['Focus. Discipline. Consistency.', '', 'normal'], ['A home full of plants', '🌿', 'normal'], ['Unhurried mornings', '☕', 'wide'], ['Strong and rested', '🏃', 'normal'], ['Work I am proud of', '✨', 'wide']].map(([text, emoji, size]) => ({id: uid(), text, emoji, size, image: ''}));
  return d;
}
/* A day record is stored only once something on it changes. */
const readDay = date => Life.data.days[date] || {blocks: Life.data.template.map(b => ({...b, done: false}))};
function writeDay(date) {
  if (!Life.data.days[date]) Life.data.days[date] = readDay(date);
  const d = Life.data.days[date];
  d.blocks ||= []; d.supp ||= {}; d.routine ||= {}; d.top3 ||= [];
  return d;
}
function dayScore(date) {
  const day = readDay(date), steps = [...Life.data.routines.morning, ...Life.data.routines.evening];
  const flags = [...(day.blocks || []).map(b => b.done), ...Life.data.tasks.filter(x => x.date === date).map(x => x.done),
    ...Life.data.workouts.filter(x => x.date === date).map(x => x.done), ...steps.map(s => day.routine?.[s.id])];
  return pct(flags.filter(Boolean).length, flags.length);
}

/* ---------- server ---------- */
// Never replay a POST whose outcome is unknown. No server idempotency contract exists.
const pendingPosts = new Set(), uncertainPosts = new Set();
const uncertainMessage = 'The server may have saved this. Check your records before trying again. Reload to continue.';
Life.resetRequests = () => { pendingPosts.clear(); uncertainPosts.clear(); };
async function api(path, method = 'GET', body) {
  const create = method === 'POST' && !path.endsWith('/calculate') && !path.endsWith('/price');
  if (create && uncertainPosts.has(path)) { const e = new Error(uncertainMessage); e.uncertain = true; throw e; }
  if (create && pendingPosts.has(path)) throw new Error('A request is already in progress. Please wait.');
  if (create) pendingPosts.add(path);
  const session = token;
  const unknown = () => {
    const e = new Error(uncertainMessage); e.uncertain = true;
    if (session === token) uncertainPosts.add(path);
    return e;
  };
  try {
  let r;
  try {
    r = await fetch('/api' + path, {method, cache: 'no-store', headers: {Authorization: 'Bearer ' + token, ...(body ? {'Content-Type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined});
  } catch (e) {
    throw create ? unknown() : new Error('Could not reach the server. Check your connection and try again.');
  }
  if (r.status === 401) {
    token = null;
    sessionStorage.removeItem('portfolio_token');
    if (typeof Life.onUnauthorized === 'function') Life.onUnauthorized();
    const e = new Error('Please sign in.'); e.status = 401; throw e;
  }
  if (!r.ok) {
    if (create && r.status >= 500) throw unknown();
    let detail = '';
    try { const data = await r.json(); detail = data?.detail || data?.message || data?.error || ''; } catch (e) { /* non-JSON error */ }
    const fallback = ({400: 'Check the information entered.', 403: 'Permission denied.', 404: 'Record not found.',
      409: path === '/planner/state' ? 'This planner was changed on another device. Reload to continue.' : 'Conflicting changes. Refresh and retry.',
      413: 'Planner is too large to save. Remove some pictures.', 429: 'Too many attempts. Try again later.'})[r.status] || 'Request failed (' + r.status + ').';
    const e = new Error(detail || fallback);
    e.status = r.status; throw e;
  }
  try { return r.status === 204 ? null : await r.json(); }
  catch (e) { if (create) throw unknown(); throw e; }
  } finally { if (create && session === token) pendingPosts.delete(path); }
}
const store = {version: 0, gen: 0, timer: null, dirty: false, busy: false, blocked: false,
  status(text) { this.statusText = text; const el = $('saveState'); if (el) el.textContent = t(text); },
  reset() { this.gen++; clearTimeout(this.timer); this.timer = null; this.version = 0; this.dirty = false; this.busy = false; this.blocked = false; this.status(''); },
  queue() { this.dirty = true; if (this.blocked) return; this.status('Saving…'); clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 500); },
  async flush() {
    if (this.busy || !this.dirty || this.blocked) return;
    const gen = this.gen, data = Life.data, version = this.version;
    this.busy = true; this.dirty = false;
    let failed = false;
    try {
      const saved = await api('/planner/state', 'PUT', {data, version});
      if (gen !== this.gen) return;
      this.version = saved.version;
      this.status(this.dirty ? 'Saving…' : 'Saved ✓');
      if (Life.noticeRetry) { Life.noticeRetry = null; Life.notice = ''; }
    } catch (e) {
      if (gen !== this.gen) return;
      failed = true; this.dirty = true; this.status('Not saved');
      if (e.status === 409) this.blocked = true;
      Life.error(e.message, {retry: !this.blocked ? () => this.flush() : null});
    } finally {
      if (gen === this.gen) {
        this.busy = false;
        if (!failed && this.dirty) this.queue();
      }
    }
  }
};
