'use strict';
/* Legacy Study & reports planner screens, restyled into the unified Life UI. */
(() => {
const V = Life.views;
let tab = 'today', range = 'week';
let cache = {tasks: [], topics: [], goals: [], habits: []};
const TABS = [['today', 'Today'], ['calendar', 'Calendar'], ['tasks', 'Tasks'], ['topics', 'Topics'], ['goals', 'Goals'], ['habits', 'Habits'], ['sessions', 'Learning'], ['reports', 'Reports']];

const dateISO = d => { const x = new Date(d); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const localDateTime = value => value ? String(value).replace(' ', 'T').slice(0, 16) : '';
const section = (title, subtitle) => h('div', {className: 'head'},
  h('div', {}, h('h2', {}, tr(title)), subtitle ? muted(tr(subtitle)) : null));

async function load() {
  const [today, tasks, topics, goals, habits] = await Promise.all([
    api('/planner/today'), api('/planner/tasks'), api('/planner/topics'), api('/planner/goals'), api('/planner/habits')
  ]);
  cache = {today, tasks, topics, goals, habits};
}

function makeControl(name, type = 'text', required = false, value = '', choices = []) {
  if (type === 'select') {
    const list = choices.slice();
    const opts = (!required && !list.includes('')) ? h('option', {value: ''}, tr('Select')) : null;
    const s = h('select', {name, required: !!required},
      opts,
      list.map(c => h('option', {value: c}, c === '' ? tr('None') : tr(c))));
    s.value = String(value || list[0] || '');
    return s;
  }
  const props = {name, type: type === 'integer' ? 'number' : type, required: !!required, value: value === undefined || value === null ? '' : String(value)};
  if (type === 'integer') { props.min = 0; props.step = 1; }
  if (type === 'number') { props.min = 0; props.step = 'any'; }
  return h('input', props);
}

function editor(title, values, fields, save, remove) {
  const form = h('form');
  const error = h('p', {className: 'formError', role: 'alert'});
  form.append(dialogHead(title));
  for (const [name, label, type = 'text', required = false, preset = '', choices = []] of fields) {
    const value = values?.[name] ?? preset ?? '';
    form.append(labelled(label, makeControl(name, type, required, value, choices), required));
  }
  form.append(error);
  const footer = h('div', {className: 'form'});
  if (remove) footer.append(btn(tr('Delete'), async () => {
    if (!confirm(tr('Delete this item?'))) return;
    try { await remove(); closeDialog(); await Life.render(); }
    catch (e) { error.textContent = tr(e.message); }
  }, 'danger'));
  footer.append(btn(tr('Cancel'), closeDialog), h('button', {className: 'primary'}, tr('Save')));
  form.append(footer);
  form.onsubmit = guardedSubmit(async e => {
    e.preventDefault();
    error.textContent = '';
    const submit = form.querySelector('button.primary');
    if (submit) submit.disabled = true;
    try {
      await save(formValues(form));
      closeDialog();
      await Life.render();
    } catch (err) {
      error.textContent = tr(err.message);
      if (submit) submit.disabled = false;
    }
  });
  showDialog(form);
}

function editTask(t) {
  editor(t ? 'Edit task' : 'New task',
    t ? {title: t.title, description: t.description, category: t.category, priority: t.priority, status: t.status,
      dueDate: t.due_date?.toString().slice(0, 10), recurrence: t.recurrence, reminderAt: localDateTime(t.reminder_at),
      startAt: localDateTime(t.start_at), endAt: localDateTime(t.end_at)} : {},
    [['title', 'Task title', 'text', true], ['description', 'Description', 'text'],
      ['category', 'Category', 'select', false, 'PERSONAL', ['WORK', 'PERSONAL', 'FINANCE', 'HEALTH', 'FAMILY', 'LEARNING']],
      ['priority', 'Priority', 'select', true, 'NORMAL', ['LOW', 'NORMAL', 'HIGH', 'URGENT']],
      ['status', 'Status', 'select', true, 'OPEN', ['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED']],
      ['dueDate', 'Due date', 'date'], ['startAt', 'Schedule start', 'datetime-local'], ['endAt', 'Schedule end', 'datetime-local'],
      ['recurrence', 'Repeat', 'select', false, '', ['', 'DAILY', 'WEEKDAYS', 'WEEKLY', 'MONTHLY']],
      ['reminderAt', 'Reminder time', 'datetime-local'],
      ['topicId', 'Linked topic ID', 'integer', false, t?.topic_id], ['goalId', 'Linked goal ID', 'integer', false, t?.goal_id]],
    async d => {
      d.topicId = d.topicId ? Number(d.topicId) : null;
      d.goalId = d.goalId ? Number(d.goalId) : null;
      for (const k of ['startAt', 'endAt', 'reminderAt']) d[k] = d[k] ? new Date(d[k]).toISOString() : null;
      await api('/planner/tasks' + (t ? '/' + t.id : ''), t ? 'PUT' : 'POST', d);
    },
    t ? () => api('/planner/tasks/' + t.id, 'DELETE') : null);
}

function editTopic(x) {
  editor(x ? 'Edit topic' : 'New topic',
    x ? {name: x.name, description: x.description, category: x.category, status: x.status, targetDate: x.target_date?.toString().slice(0, 10)} : {},
    [['name', 'Topic name', 'text', true], ['description', 'Description'], ['category', 'Category'],
      ['status', 'Status', 'select', true, 'NOT_STARTED', ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD']],
      ['targetDate', 'Target date', 'date'], ['parentId', 'Parent topic ID (optional)', 'integer', false, x?.parent_id]],
    async d => { d.parentId = d.parentId ? Number(d.parentId) : null; await api('/planner/topics' + (x ? '/' + x.id : ''), x ? 'PUT' : 'POST', d); },
    x ? () => api('/planner/topics/' + x.id, 'DELETE') : null);
}

function editGoal(x) {
  editor(x ? 'Edit goal' : 'New goal',
    x ? {title: x.title, description: x.description, category: x.category, status: x.status, targetDate: x.target_date?.toString().slice(0, 10), progress: x.progress} : {},
    [['title', 'Goal title', 'text', true], ['description', 'Description'], ['category', 'Category'],
      ['status', 'Status', 'select', true, 'ACTIVE', ['ACTIVE', 'COMPLETED', 'PAUSED', 'CANCELLED']],
      ['targetDate', 'Target date', 'date'], ['progress', 'Progress %', 'number', false, 0]],
    async d => api('/planner/goals' + (x ? '/' + x.id : ''), x ? 'PUT' : 'POST', d),
    x ? () => api('/planner/goals/' + x.id, 'DELETE') : null);
}

function editHabit(x) {
  editor(x ? 'Edit habit' : 'New habit',
    x ? {name: x.name, description: x.description, frequency: x.frequency, category: x.category} : {},
    [['name', 'Habit name', 'text', true], ['description', 'Description'],
      ['frequency', 'Frequency', 'select', true, 'DAILY', ['DAILY', 'WEEKDAYS', 'WEEKLY', 'CUSTOM']], ['category', 'Category']],
    async d => api('/planner/habits' + (x ? '/' + x.id : ''), x ? 'PUT' : 'POST', d),
    x ? () => api('/planner/habits/' + x.id, 'DELETE') : null);
}

async function showMilestones(g) {
  const items = await api('/planner/goals/' + g.id + '/milestones');
  const refresh = async () => { await Life.render(); await showMilestones(g); };
  const box = h('div', {},
    dialogHead(g.title+' · '+tr('Milestones')),
    h('div', {className: 'form'}, btn(tr('+ Add milestone'), () => editor('New milestone', {},
      [['title', 'Milestone', 'text', true], ['dueDate', 'Due date', 'date']],
      async d => api('/planner/goals/' + g.id + '/milestones', 'POST', d)))),
    ...items.map(m => h('div', {className: 'row'},
      h('span', {className: 'grow'}, (m.completed ? '✓ ' : '○ ') + m.title + ' · ' + (m.due_date || tr('No date'))),
      btn(tr(m.completed ? 'Reopen' : 'Complete'), async () => {
        try {
          await api('/planner/goals/' + g.id + '/milestones/' + m.id, 'PUT', {title: m.title, dueDate: m.due_date?.toString().slice(0, 10), completed: !m.completed});
          await refresh();
        } catch (e) { Life.error(e.message); }
      }),
      btn(tr('Delete'), async () => {
        if (!confirm(tr('Delete milestone?'))) return;
        try { await api('/planner/goals/' + g.id + '/milestones/' + m.id, 'DELETE'); await refresh(); }
        catch (e) { Life.error(e.message); }
      }, 'danger'))));
  showDialog(box);
}

function act(label, fn, cls = '') {
  return btn(tr(label), async () => {
    try { await fn(); await Life.render(); }
    catch (e) { Life.error(e.message); }
  }, cls);
}

function taskCard(t) {
  const c = h('article', {className: 'card financeCard'});
  const meta = `${tr(t.priority)} · ${tr(t.category || 'General')} · ${t.due_date || tr('No due date')}${t.start_at ? ' · ' + new Date(t.start_at).toLocaleTimeString(locale(), {hour: '2-digit', minute: '2-digit'}) : ''}`;
  c.append(h('div', {className: 'head'}, h('h3', {}, t.title), muted(meta)));
  const controls = h('div', {className: 'form'},
    act(t.status === 'DONE' ? 'Completed' : 'Complete', async () => {
      if (t.status === 'DONE') {
        await api('/planner/tasks/' + t.id, 'PUT', {title: t.title, description: t.description || '', category: t.category || '', priority: t.priority || 'NORMAL', status: 'OPEN', dueDate: t.due_date?.toString().slice(0, 10) || null, recurrence: t.recurrence || '', topicId: t.topic_id || null, goalId: t.goal_id || null});
      } else {
        await api('/planner/tasks/' + t.id + '/complete', 'POST', {});
      }
    }),
    btn(tr('Edit'), () => editTask(t)),
    act(tr('Delete'), async () => { if (confirm(tr('Delete this task?'))) await api('/planner/tasks/' + t.id, 'DELETE'); }, 'danger'));
  c.append(controls);
  return c;
}

async function renderToday() {
  const root = h('div', {className: 'plannerContent'});
  root.append(section(tr('Today'), cache.today.date+' · '+msg('%1 of %2 tasks completed',cache.today.completed,cache.today.total)),
    btn(tr('Enable browser reminders'), async () => {
      if (!('Notification' in window)) return Life.error(tr('Browser notifications are not supported.'));
      const p = await Notification.requestPermission();
      if (p !== 'granted') return Life.error(tr('Notification permission was not granted.'));
      alert(tr('Browser reminders enabled while Portfolio is open.'));
    }),
    bar(cache.today.progress || 0), muted(msg('%1% complete',cache.today.progress||0)));
  root.append(btn(tr('+ Add task'), () => editTask(), 'primary'));
  const tasks = cache.tasks.filter(t => t.due_date?.toString().slice(0, 10) === cache.today.date || t.start_at?.toString().slice(0, 10) === cache.today.date);
  if (tasks.length) root.append(...tasks.map(taskCard));
  else root.append(card(muted(tr('Nothing planned yet. Add your first task.'))));
  const habits = h('section', {className: 'card plannerPanel'}, h('h3', {}, tr('Daily habits')));
  if (!cache.habits.length) habits.append(muted(tr('No habits yet.')));
  for (const hb of cache.habits) {
    habits.append(h('div', {className: 'plannerLine'},
      h('span', {}, hb.name + ' · ' + (hb.streak || 0) + ' ' + tr('day streak')),
      act(hb.done_today ? 'Done ✓' : 'Check in', async () => {
        await api('/planner/habits/' + hb.id + '/check-ins?completed=' + (!hb.done_today), 'POST');
      })));
  }
  root.append(habits);
  return root;
}

async function renderCalendar() {
  const now = new Date(), start = new Date(now);
  if (range === 'week') start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  else start.setDate(1);
  const end = new Date(start);
  if (range === 'week') end.setDate(start.getDate() + 6);
  else end.setMonth(start.getMonth() + 1, 0);
  const data = await api('/planner/calendar?from=' + dateISO(start) + '&to=' + dateISO(end));
  const root = h('div', {className: 'plannerContent'},
    section(tr('Calendar'), msg('%1 to %2',dateISO(start),dateISO(end))),
    h('div', {className: 'form'},
      btn(tr('Week'), () => { range = 'week'; Life.render(); }, range === 'week' ? 'on' : ''),
      btn(tr('Month'), () => { range = 'month'; Life.render(); }, range === 'month' ? 'on' : ''),
      btn(tr('+ Add task'), () => editTask(), 'primary')));
  const days = {};
  for (const t of data.tasks || []) {
    const day = (t.due_date || t.start_at || '').toString().slice(0, 10);
    (days[day] ??= []).push(t);
  }
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const key = dateISO(d), box = h('section', {className: 'card plannerDay'},
      h('h3', {}, d.toLocaleDateString(locale(), {weekday: 'short', month: 'short', day: 'numeric'})));
    for (const t of days[key] || []) box.append(h('p', {className: 'row'}, (t.status === 'DONE' ? '✓ ' : '') + t.title+' · '+tr(t.priority)));
    root.append(box);
  }
  return root;
}

function renderTasks() {
  const root = h('div', {className: 'plannerContent'});
  root.append(section(tr('Tasks'), 'Manage priorities, deadlines and recurring work'));
  const controls = h('div', {className: 'form'}, btn(tr('+ New task'), () => editTask(), 'primary'));
  const search = h('input', {type: 'search', placeholder: tr('Search tasks'), 'aria-label': tr('Search tasks')});
  search.oninput = () => { for (const c of root.querySelectorAll('.financeCard')) c.hidden = !c.textContent.toLowerCase().includes(search.value.toLowerCase()); };
  controls.append(search);
  root.append(controls, ...cache.tasks.map(taskCard));
  return root;
}

function renderTopics() {
  const root = h('div', {className: 'plannerContent'});
  root.append(section(tr('Topics & learning'), 'Organise subjects and track learning progress'),
    h('div', {className: 'form'}, btn(tr('+ New topic'), () => editTopic(), 'primary'),
      btn(tr('Record learning session'), () => editor('Learning session', {},
        [['topicId', 'Topic ID (optional)', 'integer'], ['title', 'Session title', 'text', true],
          ['startedAt', 'Started at (ISO timestamp)', 'text', true], ['endedAt', 'Ended at (ISO timestamp)', 'text', true], ['notes', 'Notes']],
        async d => api('/planner/sessions', 'POST', d)))));
  if (!cache.topics.length) root.append(card(muted(tr('No topics yet.'))));
  for (const x of cache.topics) {
    root.append(h('article', {className: 'card financeCard'},
      h('div', {className: 'head'}, h('h3', {}, x.name), btn(tr('Edit'), () => editTopic(x), 'ghost')),
      muted(tr(x.category||'General')+' · '+tr(x.status)+' · '+msg('%1 subtopics',x.child_count||0))));
  }
  return root;
}

function renderGoals() {
  const root = h('div', {className: 'plannerContent'});
  root.append(section(tr('Goals'), 'Milestones and progress'),
    h('div', {className: 'form'}, btn(tr('+ New goal'), () => editGoal(), 'primary')));
  if (!cache.goals.length) root.append(card(muted(tr('No goals yet.'))));
  for (const g of cache.goals) {
    const c = h('article', {className: 'card financeCard'});
    c.append(h('div', {className: 'head'}, h('h3', {}, g.title),
      h('div', {className: 'chips'}, btn(tr('Edit'), () => editGoal(g), 'ghost'),
        btn(tr('Milestones'), () => showMilestones(g).catch(e => Life.error(e.message)), 'ghost'))),
      muted(tr(g.category||'Personal')+' · '+tr(g.status)+' · '+msg('Target %1',g.target_date||tr('not set'))),
      bar(g.progress || 0), muted(msg('%1% complete',g.progress||0)));
    root.append(c);
  }
  return root;
}

function renderHabits() {
  const root = h('div', {className: 'plannerContent'});
  root.append(section(tr('Habits'), 'Build routines and track consistency'),
    h('div', {className: 'form'}, btn(tr('+ New habit'), () => editHabit(), 'primary')));
  if (!cache.habits.length) root.append(card(muted(tr('No habits yet.'))));
  for (const hb of cache.habits) {
    root.append(h('article', {className: 'card financeCard'},
      h('div', {className: 'head'}, h('h3', {}, hb.name), btn(tr('Edit'), () => editHabit(hb), 'ghost')),
      muted(tr(hb.frequency)+' · '+msg('%1 completions',hb.completions||0)+' · '+msg('%1 day streak',hb.streak||0)),
      h('div', {className: 'form'},
        act(hb.done_today ? 'Completed today' : 'Check in', async () => {
          await api('/planner/habits/' + hb.id + '/check-ins?completed=' + (!hb.done_today), 'POST');
        }),
        act(tr('Archive'), async () => { if (confirm(tr('Archive this habit?'))) await api('/planner/habits/' + hb.id, 'DELETE'); }, 'danger'))));
  }
  return root;
}

async function renderSessions() {
  const items = await api('/planner/sessions');
  const root = h('div', {className: 'plannerContent'});
  root.append(section(tr('Learning sessions'), 'Record focused study time'),
    h('div', {className: 'form'}, btn(tr('+ Record session'), () => editor('Learning session', {},
      [['topicId', 'Topic ID (optional)', 'integer'], ['title', 'Session title', 'text', true],
        ['startedAt', 'Started at (ISO timestamp)', 'text', true], ['endedAt', 'Ended at (ISO timestamp)', 'text', true], ['notes', 'Notes']],
      async d => api('/planner/sessions', 'POST', d)), 'primary')));
  if (!items.length) root.append(card(muted(tr('No learning sessions yet.'))));
  for (const s of items) {
    root.append(h('article', {className: 'card financeCard'},
      h('h3', {}, s.title),
      muted(`${s.started_at} – ${s.ended_at} · ${s.notes || ''}`)));
  }
  return root;
}

async function renderReports() {
  const r = await api('/planner/reports/summary?days=30');
  const grid = h('div', {className: 'calcGrid'},
    [['Tasks created', r.tasks.created], ['Tasks completed', r.tasks.completed], ['Learning sessions', r.learning.sessions], ['Learning minutes', r.learning.minutes]]
      .map(([title, value]) => h('div', {className: 'miniMetric'}, h('small', {}, tr(title)), h('strong', {}, String(value)))));
  return h('div', {className: 'plannerContent'}, section(tr('Productivity reports'), 'Last 30 days'), card(grid));
}

V.study = async () => {
  await load();
  const renderers = {today: renderToday, calendar: renderCalendar, tasks: renderTasks, topics: renderTopics,
    goals: renderGoals, habits: renderHabits, sessions: renderSessions, reports: renderReports};
  const content = await renderers[tab]();
  const tabs = h('div', {className: 'plannerTabs', role: 'group', 'aria-label':tr('Study & reports')}, TABS.map(([key, label]) =>
    h('button',{type:'button',className:tab===key?'selected on':'','aria-pressed':String(tab===key),onclick:()=>{tab=key;Life.render();}},tr(label))));
  return [
    h('div', {className: 'head'},
      h('div', {}, h('h1', {}, tr('Study & reports')), muted(tr('Legacy planner records and productivity reports.'))),
      btn(tr('Open Notebook'), () => Life.go('notebook'), 'ghost')),
    tabs,
    content
  ];
};

async function checkReminders() {
  if (!token || !('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const rows = await api('/planner/reminders?days=1');
    for (const r of rows) {
      const due = new Date(r.reminder_at).getTime();
      if (due > Date.now() + 60000 || due < Date.now() - 60000) continue;
      const key = 'portfolio-reminder-' + r.id + '-' + r.reminder_at;
      if (!sessionStorage.getItem(key)) {
        new Notification(tr('Portfolio reminder'), {body: r.title});
        sessionStorage.setItem(key, '1');
      }
    }
  } catch (_) { /* reminders are best-effort */ }
}
setInterval(checkReminders, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkReminders(); });
})();
