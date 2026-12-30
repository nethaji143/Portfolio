'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '../backend/src/main/resources/static');
class Element {
  constructor() {
    this.children = [];
    this.style = {setProperty(k,v) { this[k] = v; }};
    this.classList = {add: name => { this.className += ' ' + name; }};
  }
  setAttribute(k, v) { this[k] = v; }
  append(...kids) { this.children.push(...kids); }
  appendChild(child) { this.append(child); return child; }
  replaceChildren(...kids) { this.children = kids; }
  addEventListener() {}
  querySelectorAll() { return []; }
  querySelector() { return null; }
}
let target;
const ctx = vm.createContext({
  setInterval() {}, setTimeout() {},
  sessionStorage: {getItem: () => null},
  document: {
    createElement: () => new Element(), createElementNS: () => new Element(),
    getElementById: id => ({scrollIntoView: () => { target = id; }})
  }
});
for (const file of ['life-core.js', 'life-views.js', 'portfolio-views.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, {filename:file});
}
const {Life, blank, sample, today} = vm.runInContext(`
  api = async url => url.includes('dashboard') ? {currencies:{},notice:'',unvaluedItems:0} : [];
  ({Life, blank, sample, today})`, ctx);
const all = node => node instanceof Element ? [node, ...node.children.flatMap(all)] : [];
const byId = (root, id) => all(root).find(el => el.id === id);
const cls = (root, name) => all(root).filter(el => el.className?.split(' ').includes(name));
const text = node => node instanceof Element ? node.children.map(text).join(' ') : String(node);
Life.go = page => { target = page; };
Life.changed = Life.render = () => {};
(async () => {
  Life.scope = 'mine';
  Life.data = blank();
  Life.date = today();
  // The six detailed finance hash routes must all register and invoke their own module.
  const routeModules = {
    bank: 'BANK', stocks: 'STOCK', crypto: 'CRYPTO',
    staking: 'STAKING', fund: 'FUND', loans: 'LOAN'
  };
  const specs = Object.values(routeModules).map(key => ({key, title: key, fields: []}));
  const requested = [];
  ctx.api = async url => {
    if (url === '/finance/modules') return specs;
    if (url.startsWith('/finance/items?')) { requested.push(url); return []; }
    return [];
  };
  for (const [route, key] of Object.entries(routeModules)) {
    assert.equal(typeof Life.views[route], 'function', '#' + route + ' is not registered');
    const view = await Life.views[route]();
    assert.match(view.map(text).join(' '), new RegExp(key));
    assert.match(view.map(text).join(' '), /No records yet/);
    assert.equal(requested.at(-1), '/finance/items?scope=mine&module=' + key);
  }
  Life.resetFinance();
  ctx.api = async url => url.includes('dashboard') ? {currencies:{},notice:'',unvaluedItems:0} : [];
  const [, empty] = await Life.views.overview();
  assert.match(text(empty), /No active goals/);
  assert.match(text(empty), /No notes yet/);
  assert.match(text(empty), /Nothing due/);
  assert.equal(byId(empty, 'ovDetails'), undefined);
  const d = Life.data = sample('Sam', 'INR');
  d.tasks.push({title:'Past personal', date:'2024-01-01', cat:'personal',done:false});
  d.goals.push({title:'Finished',progress:100},{title:'Urgent',deadline:'2025-01-01'}, {title:'Later'});
  const original = JSON.stringify(d);
  ctx.api = async path => {
    if (path.startsWith('/finance/dashboard')) return {currencies:{
      INR:{assets:800,liabilities:500,netWorth:300,BANK:800},
      USD:{assets:42,liabilities:2,netWorth:40,BANK:42}
    },reminders:[]};
    if (path === '/notes') return [{id:1,title:'Pinned',pinned:true},{id:2,title:'New',updated_at:'2026-01-01'}];
    if (path.startsWith('/planner/reports')) return {learning:{minutes:83}};
    if (path.startsWith('/finance/items')) return [{module:'LOAN',label:'Car loan'}];
    return [];
  };
  const [, grid] = await Life.views.overview();
  assert.equal(JSON.stringify(d), original);
  assert.equal(cls(grid,'ovGoal').length,3);
  assert.doesNotMatch(text(byId(grid,'ov-goals')),/Finished|Later/);
  assert.match(text(byId(grid,'ov-learning')),/83 min/);
  assert.match(text(byId(grid,'ov-notes')),/Pinned.*New/);
  assert.match(text(byId(grid,'ov-budget')),/33,461/);
  assert.match(text(byId(grid,'ov-money')),/800/);
  all(grid).find(el=>el['aria-label']==='Show USD').onclick();
  const [, other] = await Life.views.overview();
  assert.match(text(byId(other,'ov-money')), /42/);
  assert.doesNotMatch(text(byId(other,'ov-money')), /800/);
  const search = all(grid).find(el=>el.type==='search');
  for(const [query,page] of [['Past personal','today'],['Coffee','calendar'],['Urgent','goals'],['Car loan','loans'],['Cab to client','money']]) {
    search.value=query;
    search.oninput();
    cls(byId(grid,'ov-quick'),'ovLink')[0].onclick();
    assert.equal(target,page);
  }
  for (const [key,count] of [['All',4],['Open',3],['Done',1]]) {
    Life.taskFilter=key;
    const panel=Life.views.today().find(el=>el.className.includes('planTasks'));
    assert.equal(cls(panel,'taskCheck').length,count);
    assert.equal(text(panel).includes('Past personal'),key!=='Done');
  }
  const realDate=vm.runInContext('Date',ctx);
  ctx.Date=class extends Date { constructor(...args) { super(...(args.length ? args : ['2028-02-28T12:00:00'])); } };
  d.bills=[{name:'Month end',day:31,amount:1},{name:'Paid',day:27,paid:{'2028-02':true,'2028-03':true}}];
  d.events=[{date:'2028-02-28',title:'Today event'},{date:'2028-02-20',title:'Past event'}];
  ctx.api=async path=>path.startsWith('/finance/dashboard') ?
    {reminders:[{days:5,kind:'stakingMaturity',label:'Maturity'},{days:-2,kind:'daysToPayment',label:'Late loan'}]} : [];
  const entries=byId((await Life.views.overview())[1],'ov-due');
  ctx.Date=realDate;
  assert.match(text(entries),/Late loan.*Today event.*Month end.*Maturity/);
  assert.doesNotMatch(text(entries),/Paid|Past event|Invalid Date/);
  assert.ok(all(entries).some(el=>el.dateTime==='2028-02-29'));
  ctx.api = async ()=>{throw Error('offline');};
  const [, limited] = await Life.views.overview();
  assert.match(text(limited),/Balances unavailable/);
  assert.ok(byId(limited,'ov-today'));
  Life.resetOverview();
  assert.equal(Life.taskFilter,'All');
  console.log('Overview unit checks passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
