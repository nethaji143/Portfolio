'use strict';
/* One function per module. Each returns the elements for the page. */
(() => {
const V = Life.views;
const D = () => Life.data;
const changed = () => Life.changed();
const drop = (list, item, after = () => {}) => {
  const index = list.indexOf(item);
  if (index < 0) return;
  list.splice(index, 1); after(); changed();
};
const cat = id => D().categories.find(c => c.id === id) || D().categories[0];
const catTag = id => h('span', {className: 'tag', style: {borderLeftColor: cat(id).color}}, t(cat(id).name));
const catSelect = () => select('cat', D().categories.map(c => [c.id, t(c.name)]));
const byTime = (a, b) => (a.time || '99').localeCompare(b.time || '99');
const x = (fn, label, message = 'Delete this item?') => btn('×', () => {
  if (confirm(t(message))) fn();
}, 'ghost', label || t('Delete'));
const row = (done, ...kids) => h('div', {className: 'row' + (done ? ' done' : '')}, ...kids);
const grow = (...kids) => h('span', {className: 'grow'}, ...kids);
const time = v => h('small', {className: 'muted'}, fmtTime(v));
const weekNav = () => [btn('‹', () => { Life.date = addDays(Life.date, -7); Life.render(); }, '', 'Previous week'),
  btn(t('Today'), () => { Life.date = today(); Life.render(); }),
  btn('›', () => { Life.date = addDays(Life.date, 7); Life.render(); }, '', 'Next week')];
const strip = () => h('div', {className: 'strip'}, weekOf(Life.date).map(s => h('button', {type: 'button', className: s === Life.date ? 'on' : '',
  onclick: () => { Life.date = s; Life.render(); }, 'aria-label': msg('%1, %2% complete',fmtDay(s),dayScore(s))},
  h('small', {}, fmtDay(s, {weekday: 'short'})), h('strong', {}, String(parseDay(s).getDate())), h('small', {className: 'muted'}, dayScore(s) + '%'))));

function taskRow(task, ...extra) {
  return row(task.done, check(task.done, () => { task.done = !task.done; changed(); }, task.title), grow(task.title),
    ...extra, time(task.time), catTag(task.cat), x(() => drop(D().tasks, task), 'Delete task'));
}
function scale(label, key) {
  return h('div', {}, h('p', {}, t(label)), h('div', {className: 'scale'}, [1, 2, 3, 4, 5].map(n =>
    btn(String(n), () => { writeDay(Life.date)[key] = n; changed(); }, readDay(Life.date)[key] === n ? 'on' : '', label + ' ' + n))));
}
function supplementRows(removable) {
  const day = readDay(Life.date);
  return D().supplements.map(s => row(day.supp?.[s.id], check(day.supp?.[s.id], () => { const d = writeDay(Life.date); d.supp[s.id] = !d.supp[s.id]; changed(); }, s.name),
    grow(s.name, ' ', h('small', {className: 'muted'}, s.dose || '')), time(s.time), removable && x(() => drop(D().supplements, s), 'Delete supplement')));
}
const addSupplement = () => editor('Add supplement', [['name', 'Name'], ['dose', 'Dose'], ['time', 'Time', 'time']], f => { D().supplements.push({id: uid(), ...f}); });
const upcoming = () => D().events.filter(e => e.date >= Life.date).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

// This list deliberately ignores the selected day and the Work category.
function allTasks() {
  const tasks = [...D().tasks].sort((a,b) => (a.date || '').localeCompare(b.date || '') || byTime(a,b));
  const filter = Life.taskFilter || 'All';
  const visible = tasks.filter(task => filter === 'All' || !!task.done === (filter === 'Done'));
  return h('section', {className: 'card planTasks'},
    head(tr('All tasks'), ['All', 'Open', 'Done'].map(key => h('button', {type: 'button',
      className: key === filter ? 'on' : '', 'aria-pressed': String(key === filter),
      onclick: () => { Life.taskFilter = key; Life.render(); }}, t(key)))),
    muted(t('All dates and categories') + ' · ' + visible.length + ' / ' + tasks.length),
    visible.length ? h('div', {className: 'taskList'}, visible.map(task => {
      const project = D().projects.find(p => p.id === task.projectId);
      return row(task.done, h('label', {className: 'taskCheck'},
        check(task.done, () => { task.done = !task.done; changed(); }, task.title), grow(task.title)),
        h('small', {className: 'muted'}, [task.date, fmtTime(task.time), tr(task.priority), project?.name].filter(Boolean).join(' · ')),
        catTag(task.cat));
    })) : muted(t('No matching tasks.')));
}

V.today = () => {
  const date = Life.date, day = readDay(date), blocks = [...(day.blocks || [])].sort(byTime);
  const water = day.water || 0, goal = D().waterGoal;
  const tasks = D().tasks.filter(k => k.date === date).sort(byTime);
  const summary = (title, view, items) => card(head(title, btn(tr('Open →'), () => Life.go(view), 'ghost')),
    items.length ? items.map(([label, done]) => row(done, grow((done ? '✓ ' : '○ ') + label))) : muted(tr('Nothing planned.')));
  const week = weekOf(date);
  return [
    card(h('div', {className: 'hero'}, h('div', {},
        h('input', {className: 'dayLabel', value: day.label || '', placeholder: msg('%1 plan',fmtDay(date, {weekday: 'long'})), 'aria-label': tr('Day label'), maxLength: 60,
          onchange: e => { writeDay(date).label = e.target.value; store.queue(); }}),
        h('h1', {}, fmtDay(date, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'}))),
      h('div', {className: 'score'}, h('div', {className: 'big'}, dayScore(date) + '%'), muted(tr('done')))),
      strip(), h('div', {className: 'weekNav'}, weekNav())),
    h('div', {className: 'cols2'}, card(head(msg('%1 schedule',fmtDay(date, {weekday: 'long'})), btn(tr('Add block'), () => editor('Add block', [['title', 'What'], ['time', 'Time', 'time']],
          f => { writeDay(date).blocks.push({id: uid(), ...f, done: false}); })),
        btn(tr('Use for new days'), () => { D().template = blocks.map(b => ({id: uid(), title: b.title, time: b.time})); changed(); Life.error(tr('New days will start with this schedule.')); })),
      muted(blocks.filter(b => b.done).length + '/' + blocks.length + ' ' + tr('blocks done')),
      blocks.map(b => row(b.done, check(b.done, () => { const item = writeDay(date).blocks.find(i => i.id === b.id); item.done = !item.done; changed(); }, b.title),
        grow(b.title), time(b.time), x(() => { const d = writeDay(date); d.blocks = d.blocks.filter(i => i.id !== b.id); changed(); }, tr('Remove block'))))),
    card(head(tr('Trackers')), h('p', {}, t('Water') + ' ' + water + '/' + goal),
      h('div', {className: 'chips'}, btn('−', () => { writeDay(date).water = Math.max(0, water - 1); changed(); }, '', 'Less water'),
        Array.from({length: goal}, (_, i) => btn('', () => { writeDay(date).water = i + 1; changed(); }, 'drop' + (i < water ? ' on' : ''), msg('Glass %1',i+1))),
        btn('+', () => { writeDay(date).water = water + 1; changed(); }, '', 'More water')),
      h('p', {}, t('Supplements')), supplementRows(false), h('div', {className: 'scales'}, scale('Mood', 'mood'), scale('Energy', 'energy')))),
    h('div', {className: 'cols3'},
      summary('Work', 'work', tasks.filter(k => k.cat === 'work').map(k => [k.title, k.done])),
      summary('Fitness', 'fitness', D().workouts.filter(w => w.date === date).map(w => [w.type + ' · ' + w.min + ' ' + tr('min'), w.done])),
      summary('Self-care', 'selfcare', [...D().routines.morning, ...D().routines.evening].filter(s => !day.routine?.[s.id]).slice(0, 3).map(s => [s.title, false]))),
    card(head(tr('Coming up'), btn(t('Calendar') + ' →', () => Life.go('calendar'), 'ghost')),
      upcoming().length ? upcoming().slice(0, 7).map(e => row(false, grow(e.title), h('small', {className: 'muted'}, fmtDay(e.date) + (e.time ? ' · ' + fmtTime(e.time) : '')))) : muted(tr('No upcoming events.'))),
    card(head(tr('Tasks & reminders'), btn(tr('Enable reminders'), () => Life.reminders(), 'ghost')),
      adder([input('title', tr('Add a task…'), {required: true}), catSelect(), input('time', tr('Time'), {type: 'time'})],
        f => addTask(f, date)),
      tasks.map(k => taskRow(k))),
    allTasks(),
    card(head(tr('Habits'), btn(tr('Add habit'), () => editor('Add habit', [['name', 'Habit']], f => { D().habits.push({id: uid(), name: f.name, log: {}}); }))),
      D().habits.length ? h('div', {className: 'scroll'}, h('table', {},
        h('tr', {}, h('th', {}, ''), week.map(s => h('th', {}, fmtDay(s, {weekday: 'narrow'}))), h('th', {}, ''), h('th', {}, '')),
        D().habits.map(hb => h('tr', {}, h('td', {}, hb.name),
          week.map(s => h('td', {}, btn(hb.log[s] ? '✓' : '', () => { if (hb.log[s]) delete hb.log[s]; else hb.log[s] = true; changed(); }, 'habit' + (hb.log[s] ? ' on' : ''), hb.name + ' ' + fmtDay(s)))),
          h('td', {}, week.filter(s => hb.log[s]).length + '/7'),
          h('td', {}, btn('✎', () => editor('Edit habit', [['name', 'Habit', 'text', hb.name]], f => { hb.name = f.name; }, () => drop(D().habits, hb)), 'ghost', 'Edit habit'))))))
        : muted(tr('Add a habit you want to repeat.')))
  ];
};

/* Pomodoro keeps running while you move between modules. */
const clock = {minutes: 25, left: 1500, end: 0};
const clockText = () => String(Math.floor(clock.left / 60)).padStart(2, '0') + ':' + String(clock.left % 60).padStart(2, '0');
setInterval(() => {
  if (!clock.end) return;
  clock.left = Math.max(0, Math.round((clock.end - Date.now()) / 1000));
  const face = document.getElementById('timer');
  if (face) face.textContent = clockText();
  if (!clock.left) { clock.end = 0; Life.error(tr('Focus session finished. Take a short break.')); Life.render(); }
}, 500);

V.work = () => {
  const date = Life.date, work = D().tasks.filter(k => k.cat === 'work'), todays = work.filter(k => k.date === date);
  const top = (readDay(date).top3 || []).map(id => D().tasks.find(k => k.id === id)).filter(Boolean);
  const priority = k => select('priority', [['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low']], k.priority || 'Medium', {onchange: e => { k.priority = e.target.value; changed(); }});
  const star = k => { const on = top.includes(k); return btn(on ? '★' : '☆', () => {
    const d = writeDay(date);
    d.top3 = top.map(i => i.id);
    if (on) d.top3 = d.top3.filter(id => id !== k.id);
    else if (d.top3.length < 3) d.top3.push(k.id);
    else return Life.error(tr('Your top 3 is full. Remove one first.'));
    changed();
  }, 'ghost', on ? 'Remove from top 3' : 'Add to top 3'); };
  const task = k => row(k.done, check(k.done, () => { k.done = !k.done; changed(); }, k.title), grow(k.title), priority(k), star(k), x(() => drop(D().tasks, k), 'Delete task'));
  const project = (p, list) => card(head(p.name, p.id && x(() => { D().tasks.forEach(k => { if (k.projectId === p.id) k.projectId = ''; }); drop(D().projects, p); }, tr('Delete project'), 'Delete this project? Its tasks stay in your planner, without a project.')),
    muted(list.filter(k => k.done).length + '/' + list.length + ' ' + tr('tasks done')), bar(pct(list.filter(k => k.done).length, list.length)), list.map(task),
    adder([input('title', msg('Add a task to %1',p.name), {required: true})], f => { D().tasks.push({id: uid(), title: f.title, cat: 'work', date, time: '', done: false, priority: 'Medium', projectId: p.id}); changed(); }));
  const loose = work.filter(k => !D().projects.some(p => p.id === k.projectId));
  return [
    h('div', {}, h('h1', {}, t('Work')), muted(msg('%1 of %2 work tasks done on %3',todays.filter(k => k.done).length,todays.length,fmtDay(date)))),
    h('div', {className: 'cols2'},
      card(head(tr('Plan for the day')), muted(tr('Your top 3. Star a task to add it.')), top.length ? top.map(task) : muted(tr('Nothing starred yet.')), bar(pct(top.filter(k => k.done).length, top.length))),
      card(head(tr('Focus timer')), h('div', {className: 'timer', id: 'timer'}, clockText()),
        h('div', {className: 'chips'}, [15, 25, 45, 60].map(m => btn(m + ' ' + tr('min'), () => { Object.assign(clock, {minutes: m, left: m * 60, end: 0}); Life.render(); }, clock.minutes === m ? 'on' : ''))),
        h('div', {className: 'form'}, btn(tr(clock.end ? 'Pause' : 'Start'), () => { if (clock.end) clock.end = 0; else { if (!clock.left) clock.left = clock.minutes * 60; clock.end = Date.now() + clock.left * 1000; } Life.render(); }, 'primary'),
          btn(tr('Reset'), () => { clock.end = 0; clock.left = clock.minutes * 60; Life.render(); })))),
    head(tr('Projects')), !D().projects.length ? muted(tr('No projects yet. Add a project.')) : null, adder([input('name', tr('New project name'), {required: true})], f => { D().projects.push({id: uid(), name: f.name}); changed(); }, tr('Add project')),
    h('div', {className: 'cols3'}, D().projects.map(p => project(p, D().tasks.filter(k => k.projectId === p.id))), project({id: '', name: 'Other work'}, loose))
  ];
};

V.calendar = () => {
  const base = parseDay(Life.date), weekly = Life.calView === 'week';
  const move = n => { if (weekly) Life.date = addDays(Life.date, 7 * n); else Life.date = iso(new Date(base.getFullYear(), base.getMonth() + n, 1, 12)); Life.render(); };
  const items = s => [...D().events.filter(e => e.date === s), ...D().tasks.filter(k => k.date === s)].sort(byTime);
  const open = s => { Life.date = s; Life.go('today'); };
  const first = iso(new Date(base.getFullYear(), base.getMonth(), 1, 12)), start = monday(first);
  const cells = Math.ceil(((parseDay(first).getDay() + 6) % 7 + new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()) / 7) * 7;
  const grid = weekly
    ? h('div', {className: 'week'}, weekOf(Life.date).map(s => h('button', {type: 'button', onclick: () => open(s)}, h('strong', {}, fmtDay(s)),
        items(s).map(i => h('span', {}, (i.time ? fmtTime(i.time) + ' ' : '') + i.title)))))
    : h('div', {className: 'month'}, weekOf(today()).map(s => h('small', {className: 'muted'}, fmtDay(s, {weekday: 'short'}))),
        Array.from({length: cells}, (_, n) => { const s = addDays(start, n), list = items(s);
          return h('button', {type: 'button', className: (s.slice(0, 7) !== first.slice(0, 7) ? 'other ' : '') + (s === today() ? 'now' : ''), onclick: () => open(s), 'aria-label': msg('%1, %2 items',fmtDay(s),list.length)},
            h('strong', {}, String(parseDay(s).getDate())), list.slice(0, 3).map(i => h('span', {style: {borderLeftColor: cat(i.cat).color}}, i.title)), list.length > 3 && h('small', {}, '+' + (list.length - 3))); }));
  const month = D().events.filter(e => e.date.startsWith(Life.date.slice(0, 7))).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return [
    card(head(tr('Calendar'), btn(t('Month'), () => { Life.calView = 'month'; Life.render(); }, weekly ? '' : 'on'), btn(t('Week'), () => { Life.calView = 'week'; Life.render(); }, weekly ? 'on' : '')),
      h('div', {className: 'calNav'}, btn('‹', () => move(-1), '', t('Previous')), h('h3', {}, weekly ? fmtDay(monday(Life.date)) + ' – ' + fmtDay(addDays(monday(Life.date), 6)) : base.toLocaleDateString(locale(), {month: 'long', year: 'numeric'})),
        btn('›', () => move(1), '', t('Next')), btn(t('Today'), () => { Life.date = today(); Life.render(); })), grid),
    card(head(tr('Add event')), adder([input('title', tr('Title'), {required: true}), input('date', tr('Date'), {type: 'date', value: Life.date, required: true}), input('time', tr('Time'), {type: 'time'}), catSelect()],
      f => { D().events.push({id: uid(), ...f}); Life.date = f.date; changed(); }, tr('Add'))),
    card(head(tr('Events this month')), month.length ? month.map(e => row(false, grow(e.title), h('small', {className: 'muted'}, fmtDay(e.date) + (e.time ? ' · ' + fmtTime(e.time) : '')), catTag(e.cat), x(() => drop(D().events, e), 'Delete event'))) : muted(tr('No events yet.')))
  ];
};

V.groceries = () => {
  const list = D().groceries, done = list.filter(i => i.done).length;
  const kinds = ['Produce', 'Dairy', 'Pantry', 'Other'];
  return [h('h1', {}, t('Groceries')), h('div', {className: 'cols2'},
    card(head(tr('Grocery list'), h('button', {type:'button', disabled:!done, onclick: () => {
      if (!confirm(t('Delete checked groceries? Unchecked items will stay.'))) return;
      D().groceries = list.filter(i => !i.done); changed();
    }}, t('Clear checked'))), muted(msg('%1 of %2 picked up',done,list.length)), bar(pct(done, list.length)), !list.length ? muted(tr('No groceries yet. Add an item.')) : null,
      kinds.map(k => { const items = list.filter(i => i.cat === k); return items.length ? h('div', {}, h('h3', {}, tr(k)), items.map(i => row(i.done,
        check(i.done, () => { i.done = !i.done; changed(); }, i.name), grow(i.name), h('small', {className: 'muted'}, i.qty), x(() => drop(list, i), 'Delete grocery item')))) : null; }),
      adder([input('name', tr('Item'), {required: true}), input('qty', tr('Quantity')), select('cat', kinds.map(k => [k, k]))], f => { list.push({id: uid(), ...f, done: false}); changed(); })),
    card(head(tr('Meal plan'), weekNav()), muted(fmtDay(monday(Life.date)) + ' – ' + fmtDay(addDays(monday(Life.date), 6))),
      h('div', {className: 'scroll'}, h('table', {className: 'meals'}, h('tr', {}, ['', 'Breakfast', 'Lunch', 'Dinner'].map(c => h('th', {}, tr(c)))),
        weekOf(Life.date).map(s => h('tr', {}, h('td', {}, fmtDay(s, {weekday: 'short'})), ['breakfast', 'lunch', 'dinner'].map(m => h('td', {},
          h('input', {value: D().meals[s]?.[m] || '', maxLength: 120, 'aria-label': fmtDay(s) + ' ' + tr(m), onchange: e => { (D().meals[s] ||= {})[m] = e.target.value; store.queue(); }}))))))))
  )];
};

V.selfcare = () => {
  const day = readDay(Life.date), all = [...D().routines.morning, ...D().routines.evening];
  const count = list => list.filter(s => day.routine?.[s.id]).length;
  const routine = (title, key) => { const list = D().routines[key]; return card(head(title), muted(msg('%1 of %2 steps complete',count(list),list.length)), bar(pct(count(list), list.length)),
    [...list].sort(byTime).map(s => row(day.routine?.[s.id], check(day.routine?.[s.id], () => { const d = writeDay(Life.date); d.routine[s.id] = !d.routine[s.id]; changed(); }, s.title), grow(s.title), time(s.time),
      btn('✎', () => editor('Edit step', [['title', 'Step', 'text', s.title], ['time', 'Time', 'time', s.time]], f => { Object.assign(s, f); }), 'ghost', 'Edit step'), x(() => drop(list, s), 'Delete routine step'))),
    adder([input('title', tr('Add a step…'), {required: true}), input('time', tr('Time'), {type: 'time'})], f => { list.push({id: uid(), ...f}); changed(); })); };
  return [h('div', {}, h('h1', {}, t('Self-care')), muted(msg('%1% complete · %2 of %3 steps on %4',pct(count(all),all.length),count(all),all.length,fmtDay(Life.date)))),
    card(strip()), h('div', {className: 'cols2'}, routine('Morning routine', 'morning'), routine('Evening routine', 'evening'),
      card(head(tr('Supplements'), btn(t('Add'), addSupplement)), supplementRows(true)),
      card(head(tr('Mood & energy')), scale('Mood', 'mood'), scale('Energy', 'energy'), h('table', {}, h('tr', {}, ['Day', 'Mood', 'Energy', 'Water'].map(c => h('th', {}, t(c)))),
        weekOf(Life.date).map(s => h('tr', {}, h('td', {}, fmtDay(s, {weekday: 'short'})), h('td', {}, String(readDay(s).mood || '–')), h('td', {}, String(readDay(s).energy || '–')), h('td', {}, (readDay(s).water || 0) + '/' + D().waterGoal))))))];
};

V.fitness = () => {
  const week = weekOf(Life.date), list = D().workouts.filter(w => week.includes(w.date));
  const done = list.filter(w => w.done), minutes = l => l.reduce((n, w) => n + Number(w.min || 0), 0);
  const onDay = list.filter(w => w.date === Life.date);
  const weeks = [7, 6, 5, 4, 3, 2, 1, 0].map(n => { const s = addDays(week[0], -7 * n), days = weekOf(s); return [s, D().workouts.filter(w => w.done && days.includes(w.date)).length]; });
  const max = Math.max(1, ...weeks.map(w => w[1]));
  const stat = (label, value, note) => card(h('div', {className: 'stat'}, muted(tr(label)), h('strong', {}, value), muted(tr(note))));
  return [h('div', {}, h('h1', {}, t('Fitness')), muted(msg('%1 of %2 workouts completed for the week of %3 – %4',done.length,list.length,fmtDay(week[0]),fmtDay(week[6])))),
    h('div', {className: 'cols3'}, stat('Minutes this week', String(minutes(done)), msg('of %1 planned',minutes(list))), stat('Completed', pct(done.length, list.length) + '%', 'this week'),
      stat(fmtDay(Life.date, {weekday: 'long'}), pct(onDay.filter(w => w.done).length, onDay.length) + '%', 'selected day')),
    card(head(tr('Workout log'), weekNav()), week.flatMap(s => list.filter(w => w.date === s).map(w => row(w.done, check(w.done, () => { w.done = !w.done; changed(); }, w.type),
        grow(fmtDay(s, {weekday: 'short'}) + ' · ' + w.type), h('small', {className: 'muted'}, w.min + ' ' + tr('min')), x(() => drop(D().workouts, w), 'Delete workout')))), !list.length && muted(tr('No workouts planned this week.')),
      adder([select('date', week.map(s => [s, fmtDay(s)]), Life.date), input('type', tr('Workout type'), {required: true}), input('min', tr('Minutes'), {type: 'number', min: 1, max: 1440, required: true})],
        f => { D().workouts.push({id: uid(), date: f.date, type: f.type, min: Number(f.min), done: false}); changed(); }, tr('Add'))),
    card(head(tr('Workouts per week')), h('div', {className: 'chart'}, weeks.map(([s, n]) => h('div', {}, h('span', {}, String(n)), h('i', {style: {height: (n * 75 / max) + '%'}}), h('span', {}, fmtDay(s, {month: 'short', day: 'numeric'}))))))];
};

/* Notebook merges Portfolio Notes and the Life Planner Notebook: both use the same private notes API/table. */
const book = {notes: null, links: null, id: null, selectedId: null, query: '', timer: null, pending: null, saving: Promise.resolve(), statusText: '', writes: 0, gen: 0};
Life.book = book;
book.setStatus = text => { book.statusText = text; const el = $('noteState'); if (el) el.textContent = t(text); };
book.load = async () => {
  const [notes, tasks, topics, goals] = await Promise.all([api('/notes'), api('/planner/tasks'), api('/planner/topics'), api('/planner/goals')]);
  book.notes = notes;
  book.links = {tasks, topics, goals};
  if ((!book.id || !notes.includes(book.id)) && book.selectedId !== null) book.id = notes.find(n => n.id === book.selectedId) || null;
};
book.reset = () => {
  book.newRequested = false;
  book.gen++;
  clearTimeout(book.timer); book.timer = null;
  book.notes = null; book.links = null; book.id = null; book.selectedId = null;
  book.query = ''; book.pending = null; book.saving = Promise.resolve(); book.statusText = ''; book.writes = 0;
};
book.isBlank = n => !String(n.title || '').trim() && !String(n.body || '').trim();
book.dropBlank = () => {
  const note = book.pending;
  if (!note || note.id || !book.isBlank(note)) return;
  book.pending = null;
  if (book.notes) book.notes = book.notes.filter(n => n !== note);
  if (book.id === note) { book.id = null; book.selectedId = null; }
};
book.sorted = () => [...book.notes].sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
book.flush = () => {
  clearTimeout(book.timer);
  book.timer = null;
  const note = book.pending;
  book.pending = null;
  if (!note) return book.saving;
  if (book.isBlank(note) || note.creationUncertain) return book.saving;
  const gen = book.gen;
  book.setStatus('Saving…');
  book.writes++;
  book.saving = book.saving.then(async () => {
    if (gen !== book.gen || !book.notes || !book.notes.includes(note) || note.creationUncertain) return;
    const body = {title: note.title || '', body: note.body || '', pinned: !!note.pinned};
    if (note.id) await api('/notes/' + note.id, 'PUT', body);
    else {
      try { note.id = (await api('/notes', 'POST', body)).id; }
      catch (e) { if (e.uncertain) note.creationUncertain = true; throw e; }
    }
    if (gen !== book.gen) return;
    note.updated_at = new Date().toISOString();
    book.setStatus(book.pending || book.writes > 1 ? 'Saving…' : 'Saved ✓');
  }).catch(e => {
    if (gen !== book.gen) return;
    if (!note.creationUncertain && book.notes && book.notes.includes(note)) book.pending ||= note;
    book.setStatus('Not saved');
    Life.error(e.message);
  }).finally(() => { if (gen === book.gen) book.writes--; });
  return book.saving;
};
book.saveLinks = async note => {
  clearTimeout(book.timer);
  book.timer = null;
  const gen = book.gen;
  if (book.pending === note) await book.flush();
  else await book.saving;
  if (gen !== book.gen || !note.id || !book.notes || !book.notes.includes(note)) return;
  const link = value => value === null || value === undefined || value === '' ? null : Number(value);
  try {
    book.setStatus('Saving…');
    await api('/notes/' + note.id + '/links', 'PUT', {taskId: link(note.task_id), topicId: link(note.topic_id), goalId: link(note.goal_id)});
    if (gen !== book.gen) return;
    note.updated_at = new Date().toISOString();
    book.setStatus(book.pending ? 'Saving…' : 'Saved ✓');
  } catch (e) {
    if (gen !== book.gen) return;
    book.setStatus('Not saved');
    Life.error(e.message);
  }
};
function newNote() {
  book.dropBlank();
  book.flush();
  const n = {id: null, title: '', body: '', pinned: false, task_id: null, topic_id: null, goal_id: null, updated_at: null};
  book.notes.unshift(n);
  book.id = n;
  book.selectedId = null;
  book.query = '';
  book.setStatus('');
  setTimeout(() => document.querySelector('.notes .title')?.focus(), 0);
}
Life.openNote = id => {
  book.newRequested = id === undefined;
  book.selectedId = id ?? null;
  book.id = null;
  book.query = '';
  Life.go('notebook');
};
V.notebook = async () => {
  if (!book.notes) {
    try { await book.load(); }
    catch (e) {
      return [card(h('h2', {}, t('Notebook')), muted(e.message), btn(tr('Try again'), () => { book.notes = null; Life.render(); }))];
    }
  }
  if (book.newRequested) { book.newRequested = false; newNote(); }
  const note = (book.id && book.notes.includes(book.id)) ? book.id : (book.notes.find(n => n.id === book.selectedId) || book.notes[0] || null);
  book.id = note;
  if (!note) book.selectedId = null;
  const labelFor = n => (String(n.title || '').trim() || String(n.body || '').trim().split(/\r?\n/)[0].slice(0, 60) || tr('Untitled'));
  const list = h('div', {className: 'noteList'});
  function fillList() {
    const q = book.query.trim().toLowerCase();
    const matches = book.sorted().filter(n => ((n.title || '') + ' ' + (n.body || '')).toLowerCase().includes(q));
    if (!matches.length) { list.replaceChildren(muted(tr(book.notes.length ? 'No matching notes.' : 'No notes yet.'))); return; }
    list.replaceChildren(...matches.map(n => btn(h('span', {}, n.pinned ? '📌 ' : '', labelFor(n)), () => {
      book.dropBlank(); book.flush(); book.id = n; book.selectedId = n.id ?? null; Life.render();
    }, n === note ? 'on' : '')));
  }
  fillList();
  const edit = (key, value) => {
    note[key] = value; if (note.creationUncertain) { book.setStatus('Not saved'); return; } book.pending = note; book.setStatus('Saving…');
    if (key === 'title' || key === 'body') fillList();
    clearTimeout(book.timer); book.timer = setTimeout(book.flush, 700);
  };
  const linkSelect = (label, key, items, itemLabel) => {
    const s = h('select', {'aria-label': tr(label), name: key,
      onchange: e => { note[key] = e.target.value ? Number(e.target.value) : null; book.saveLinks(note); }},
      h('option', {value: ''}, tr(label)), ...(items || []).map(item => h('option', {value: String(item.id)}, item[itemLabel] || String(item.id))));
    s.value = note[key] === null || note[key] === undefined ? '' : String(note[key]);
    return s;
  };
  const toolbar = note ? h('div', {className: 'toolbar'},
    btn(tr(note.pinned ? '📌 Pinned' : 'Pin'), () => { note.pinned = !note.pinned; book.pending = note; Life.render(); book.flush(); }, note.pinned ? 'on' : '', note.pinned ? 'Unpin note' : 'Pin note'),
    linkSelect('Link task', 'task_id', book.links?.tasks, 'title'),
    linkSelect('Link topic', 'topic_id', book.links?.topics, 'name'),
    linkSelect('Link goal', 'goal_id', book.links?.goals, 'title'),
    btn(t('Delete'), async () => {
      if (!confirm(tr('Delete this note?'))) return;
      clearTimeout(book.timer); book.timer = null; book.pending = null;
      await book.saving.catch(() => {});
      try {
        if (note.id) await api('/notes/' + note.id, 'DELETE');
        if (book.notes) book.notes = book.notes.filter(n => n !== note);
        book.id = null; book.selectedId = null;
        Life.render();
      } catch (e) { Life.error(e.message); }
    }, 'danger')) : null;
  return [
    h('div', {className: 'head'},
      h('div', {}, h('h1', {}, t('Notebook')), muted(tr('Notes save as you type. Pin a note or link it to an old planner task, topic or goal.'))),
      btn(tr('Password vault'), () => window.openVault ? window.openVault() : Life.error(tr('Vault is unavailable.')), 'ghost')),
    h('div', {className: 'notes'},
      card(h('div', {className: 'list'},
        btn(tr('New note'), () => { newNote(); Life.render(); }, 'primary'),
        h('input', {type: 'search', placeholder: tr('Search notes'), 'aria-label': tr('Search notes'), value: book.query,
          oninput: e => { book.query = e.target.value; fillList(); }}),
        list)),
      card(note ? [
        h('input', {className: 'title', value: note.title || '', placeholder: tr('Title'), 'aria-label': tr('Note title'), maxLength: 120, oninput: e => edit('title', e.target.value)}),
        h('textarea', {value: note.body || '', placeholder: tr('Write here…'), 'aria-label': tr('Note text'), maxLength: 20000, oninput: e => edit('body', e.target.value)}),
        toolbar,
        h('div', {className: 'head'},
          muted(note.updated_at ? msg('Last edited %1',new Date(note.updated_at).toLocaleString(locale())) : tr('Not saved yet')),
          h('span', {className: 'muted', id: 'noteState', role: 'status'}, t(book.statusText || '')))
      ] : muted(tr('Create your first note.')))
    )
  ];
};

const SPEND = ['Food', 'Transport', 'Shopping', 'Home', 'Health', 'Fun', 'Other'];
// Reuse the same record shapes and save queue for inline and quick entry.
function addTask(fields, date) {
  D().tasks.push({id: uid(), ...fields, date, done: false, priority: 'Medium', projectId: ''});
  changed();
}
function addExpense(fields) {
  D().expenses.push({id: uid(), ...fields, amount: Number(fields.amount)});
  changed();
}
Life.quickAdd = kind => {
  const task = kind === 'task';
  const name = input(task ? 'title' : 'what', '', {required: true, pattern: '.*\\S.*'});
  const date = input('date', '', {type: 'date', required: true, value: today()});
  const title = task ? t('Add task') : t('Add expense');
  const form = h('form', {className: 'quickForm', onsubmit: e => {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    closeDialog();
    if (task) addTask(fields, fields.date);
    else addExpense(fields);
  }}, dialogHead(title), labelled(task ? t('Task') : t('Expense'), name, true),
    task ? labelled(t('Time'), input('time', '', {type: 'time'}))
      : labelled(t('Amount') + ' (' + D().currency + ')', input('amount', '', {type: 'number', required: true, step: 'any', min: 0.01}), true),
    labelled(t('Category'), task ? catSelect() : select('cat', SPEND.map(c => [c,c]))),
    labelled(t('Date'), date, true), h('button', {className: 'primary', type: 'submit'}, title));
  showDialog(form);
  name.focus();
};
V.money = async () => {
  const d = D(), balances = await Life.recordedBalances();
  if (D() !== d) return [];
  const month = Life.date.slice(0, 7), base = parseDay(month + '-01');
  const shift = n => { Life.date = iso(new Date(base.getFullYear(), base.getMonth() + n, 1, 12)); Life.render(); };
  const expenses = D().expenses.filter(e => e.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
  const paid = D().bills.filter(b => b.paid?.[month]);
  const totals = {};
  expenses.forEach(e => totals[e.cat] = (totals[e.cat] || 0) + Number(e.amount));
  paid.forEach(b => totals.Bills = (totals.Bills || 0) + Number(b.amount));
  const spent = Object.values(totals).reduce((a, b) => a + b, 0), income = Number(D().income[month] || 0), budget = Number(D().budget);
  const stat = (label, value) => card(h('div', {className: 'stat'}, muted(tr(label)), h('strong', {}, money(value))));
  const currencies = [...new Set([D().currency, 'INR', 'USD', 'EUR'])];
  const bill = b => editor(b ? 'Edit bill' : 'Add bill', [['name', 'Name', 'text', b?.name], ['amount', 'Amount', 'number', b?.amount], ['day', 'Due day of month (1–31)', 'number', b?.day]],
    f => { const v = {name: f.name, amount: Number(f.amount), day: Math.min(31, Math.max(1, Math.round(Number(f.day) || 1)))}; if (b) Object.assign(b, v); else D().bills.push({id: uid(), ...v, paid: {}}); }, b && (() => drop(D().bills, b)));
  return [h('div', {className: 'head'}, h('div', {}, h('h1', {}, t('Money')), muted(tr('Spent counts your expenses plus any bill you mark as paid.'))),
      select('currency', currencies.map(c => [c, c]), D().currency, {onchange: e => { D().currency = e.target.value; changed(); }})),
    balances,
    h('div', {className: 'head'}, btn('‹', () => shift(-1), '', 'Previous month'), h('h2', {}, base.toLocaleDateString(locale(), {month: 'long', year: 'numeric'})), btn('›', () => shift(1), '', 'Next month')),
    h('div', {className: 'cols3 stats'}, stat('Left this month', income - spent), stat('Income', income), stat('Spent', spent)),
    card(h('div', {className: 'head'}, muted(budget ? msg('%1% of your %2 budget used',pct(spent,budget),money(budget)) : tr('No budget set.')),
      btn(tr('Edit income & budget'), () => editor('Income & budget', [['income', 'Income for this month', 'number', income], ['budget', 'Monthly budget', 'number', budget]],
        f => { D().income[month] = Number(f.income); D().budget = Number(f.budget); }))), bar(pct(spent, budget))),
    h('div', {className: 'cols2'},
      card(head(tr('Expenses')), adder([input('what', tr('What was it?'), {required: true}), input('amount', tr('Amount'), {type: 'number', min: 0.01, step: 'any', required: true}), select('cat', SPEND.map(c => [c, c])), input('date', tr('Date'), {type: 'date', value: Life.date, required: true})],
          addExpense, 'Add expense'),
        expenses.map(e => row(false, h('small', {className: 'muted'}, fmtDay(e.date, {month: 'short', day: 'numeric'})), grow(e.what), h('span', {className: 'tag'}, tr(e.cat)), h('strong', {}, money(e.amount)), x(() => drop(D().expenses, e), 'Delete expense')))),
      h('div', {className: 'cols1'},
        card(head(tr('Where it went')), spent ? Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([k, v]) => h('div', {}, muted(tr(k) + ' — ' + money(v) + ' · ' + pct(v, spent) + '%'), bar(pct(v, spent)))) : muted(tr('Nothing spent yet.'))),
        card(head(tr('Bills & subscriptions'), btn(tr('Add bill'), () => bill())), [...D().bills].sort((a, b) => a.day - b.day).map(b => row(false,
          check(b.paid?.[month], () => { b.paid ||= {}; b.paid[month] = !b.paid[month]; changed(); }, b.name + ' paid'), grow(b.name, ' ', h('small', {className: 'muted'}, msg('due day %1 · Paid months: %2',b.day,Object.keys(b.paid || {}).filter(m => b.paid[m]).sort().join(', ') || tr('none')))), h('strong', {}, money(b.amount)), btn('✎', () => bill(b), 'ghost', 'Edit bill'))))))];
};

V.goals = () => {
  const days = s => Math.round((parseDay(s) - parseDay(today())) / 864e5);
  const due = g => !g.deadline ? tr('No deadline') : fmtDay(g.deadline, {year: 'numeric', month: 'short', day: 'numeric'}) + ' · ' + (days(g.deadline) >= 0 ? msg('%1 days to go',days(g.deadline)) : msg('%1 days late',-days(g.deadline)));
  const edit = g => editor(g ? 'Edit goal' : 'New goal', [['title', 'Goal', 'text', g?.title], ['deadline', 'Deadline', 'date', g?.deadline]],
    f => { if (g) Object.assign(g, f); else D().goals.push({id: uid(), ...f, progress: 0, milestones: []}); }, g && (() => drop(D().goals, g)));
  const follow = g => { if (g.milestones.length) g.progress = pct(g.milestones.filter(m => m.done).length, g.milestones.length); };
  return [h('div', {className: 'head'}, h('div', {}, h('h1', {}, t('Goals')), muted(tr('Drag a slider, or tick a milestone and the percentage follows.'))), btn(tr('New goal'), () => edit(), 'primary')),
    h('div', {className: 'cols2'}, D().goals.map(g => card(head(g.title, btn(tr('Edit goal'), () => edit(g), 'ghost')), muted(due(g)),
      h('div', {className: 'big'}, (g.progress || 0) + '%'),
      h('input', {type: 'range', min: 0, max: 100, value: g.progress || 0, 'aria-label': msg('%1 progress',g.title), onchange: e => { g.progress = Number(e.target.value); changed(); }}),
      (g.milestones ||= []).map(m => row(m.done, check(m.done, () => { m.done = !m.done; follow(g); changed(); }, m.title), grow(m.title), x(() => drop(g.milestones, m, () => follow(g)), msg('Delete %1',m.title)))),
      adder([input('title', tr('Add a milestone'), {required: true})], f => { g.milestones.push({id: uid(), title: f.title, done: false}); follow(g); changed(); })))),
    !D().goals.length && card(muted(tr('No goals yet. Start with one.')))];
};

/* Shrink pictures so the planner stays small enough to save. */
function shrink(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => { const img = new Image(); img.onerror = () => reject(new Error(tr('That file is not a picture.')));
      img.onload = () => { const s = Math.min(1, 640 / Math.max(img.width, img.height)), c = h('canvas', {width: Math.round(img.width * s), height: Math.round(img.height * s)});
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); resolve(c.toDataURL('image/jpeg', 0.78)); };
      img.src = reader.result; };
    reader.readAsDataURL(file);
  });
}
V.vision = () => {
  const edit = (v, withPicture) => {
    let picture = v && v.image;
    editor(v ? 'Edit card' : withPicture ? 'Add image' : 'Add affirmation', [['title', 'Words', 'text', v?.text], ['emoji', 'Emoji', 'text', v?.emoji],
      ['size', 'Size', 'select', v?.size || 'normal', [['normal', 'Standard'], ['tall', 'Tall'], ['wide', 'Wide']]], ['file', 'Picture', 'file']], async f => {
        let image = picture || '';
        try { if (f.file?.size) image = await shrink(f.file); } catch (e) { Life.error(e.message); return false; }
        const val = {text: f.title, emoji: f.emoji.slice(0, 8), size: f.size, image};
        if (v) Object.assign(v, val); else D().vision.push({id: uid(), ...val});
      }, v && (() => drop(D().vision, v)), picture ? [btn(t('Remove picture'), e => {
        if (!confirm(t('Remove this picture?'))) return;
        picture = v.image = ''; e.target.remove(); changed();
      })] : []);
  };
  return [h('div', {className: 'head'}, h('div', {}, h('h1', {}, t('Vision Board')), muted(tr('Tap any card to change its words, picture or size.'))),
      h('div', {className: 'chips'}, btn(tr('Add affirmation'), () => edit(null, false)), btn(tr('Add image'), () => edit(null, true)))),
    D().vision.length ? h('div', {className: 'board'}, D().vision.map(v => h('button', {type: 'button', className: v.size, onclick: () => edit(v),
      style: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v.image) ? {backgroundImage: 'url("' + v.image + '")'} : {}},
      v.emoji && h('span', {className: 'emoji'}, v.emoji), h('span', {className: v.image ? 'caption' : ''}, v.text)))) : card(muted(tr('Add words or pictures that keep you going.')))];
};

/* A small on-device helper that understands a few commands. Nothing is sent to an AI service. */
const chat = [['bot', 'Hi! Tell me what to add, or ask me to plan your day.']];
function answer(text) {
  const q = text.trim(), now = today();
  const open = () => D().tasks.filter(k => k.date === now && !k.done).sort(byTime);
  const line = k => '• ' + (k.time ? fmtTime(k.time) + ' ' : '') + k.title;
  let m;
  if ((m = q.match(/^remind me to (.+?)(?:\s+at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?$/i))) {
    let time = '';
    if (m[2]) { let hr = Number(m[2]); if (m[4]) hr = hr % 12 + (m[4].toLowerCase() === 'pm' ? 12 : 0); if (hr > 23 || Number(m[3] || 0) > 59) return 'I could not read that time.'; time = String(hr).padStart(2, '0') + ':' + (m[3] || '00'); }
    D().tasks.push({id: uid(), title: m[1], cat: 'personal', date: now, time, done: false, priority: 'Medium', projectId: ''}); store.queue();
    return 'Added “' + m[1] + '” for today' + (time ? ' at ' + fmtTime(time) : '') + '.';
  }
  if ((m = q.match(/^add (.+?) to (?:my )?(?:groceries|grocery list|shopping list)$/i))) { D().groceries.push({id: uid(), name: m[1], qty: '', cat: 'Other', done: false}); store.queue(); return 'Added '+m[1]+' to groceries.'; }
  if ((m = q.match(/^add (?:a )?task:? (.+)$/i))) { D().tasks.push({id: uid(), title: m[1], cat: 'personal', date: now, time: '', done: false, priority: 'Medium', projectId: ''}); store.queue(); return 'Added a task: '+m[1]; }
  if (/left|remaining|pending/i.test(q)) return open().length ? 'Still open today:\n' + open().map(line).join('\n') : 'All of today’s tasks are done.';
  if (/plan/i.test(q)) { const items = [...open(), ...D().events.filter(e => e.date === now), ...(readDay(now).blocks || []).filter(b => !b.done)].sort(byTime); return items.length ? 'Here is your day:\n' + items.map(line).join('\n') : 'Your day is open. Add a task or a schedule block.'; }
  return 'I can do these:\n• Plan my day\n• What’s left today?\n• Remind me to drink water at 4pm\n• Add milk to groceries\n• Add task call the bank';
}
// Keep the shared chat's original command and reply text, localize display only.
function assistantText(text) {
  if (language() === 'en') return text;
  const added = text.match(/^Added “(.*)” for today(?: at (.*))?\.$/);
  if (added) return added[2] ? msg('Added “%1” for today at %2.',added[1],added[2]) : msg('Added “%1” for today.',added[1]);
  for (const key of ['Still open today:', 'Here is your day:', 'I can do these:']) {
    if (text.startsWith(key+'\n')) return tr(key)+text.slice(key.length);
  }
  const grocery = text.match(/^Added (.*) to groceries\.$/);
  if (grocery) return tr('Added %s to groceries.').replace('%s',grocery[1]);
  const task = text.match(/^Added a task: (.*)$/);
  if (task) return tr('Added a task: %s').replace('%s',task[1]);
  return tr(text);
}
Life.assistant = {chat, answer, text: assistantText, reset: () => { chat.splice(1); }};
V.assistant = () => {
  const say = text => { if (!text.trim()) return; chat.push(['me', text], ['bot', answer(text)]); Life.render(); };
  const log = h('div', {className: 'chat', 'aria-live': 'polite'}, chat.map(([who, text]) => h('div', {className: who}, who==='bot' ? assistantText(text) : text)));
  setTimeout(() => { log.scrollTop = log.scrollHeight; document.querySelector('[name=message]')?.focus(); });
  return [h('div', {}, h('h1', {}, t('Assistant')), muted(tr('Everything stays in your Portfolio server. No outside AI service is used.')), muted(tr('Use the example buttons, or type commands in English. The assistant understands English commands only; its replies are translated.'))),
    card(log, h('div', {className: 'form'}, ['Plan my day', 'What’s left today?', 'Remind me to drink water at 4pm', 'Help'].map(c => btn(tr(c), () => say(c)))),
      adder([input('message', tr('Type a message'), {type: 'text', autocomplete: 'off'})], f => say(f.message), 'Send'))];
};
})();
