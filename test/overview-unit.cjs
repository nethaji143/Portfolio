'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '../backend/src/main/resources/static');
class Element {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.style = {setProperty(k,v) { this[k] = v; }};
    this.classList = {add: name => { this.className += ' ' + name; }, toggle() {}};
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
  setInterval() {}, setTimeout() {}, clearTimeout() {},
  sessionStorage: {getItem: () => null},
  document: {
    createElement: () => new Element(), createElementNS: () => new Element(),
    getElementById: id => ({scrollIntoView: () => { target = id; }})
  }
});
for (const file of ['life-core.js', 'life-views.js', 'portfolio-views.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, {filename:file});
}
const originalApi=vm.runInContext('api',ctx);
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
  const recordedNotice='Recorded totals only; reconcile legacy entries and overlapping holdings before relying on net worth.';
  ctx.api = async path => {
    if (path.startsWith('/finance/dashboard')) return {currencies:{
      INR:{assets:800,liabilities:500,netWorth:300,BANK:800,LOAN:400},
      USD:{assets:42,liabilities:2,netWorth:40,BANK:42,LOAN:1}
    },reminders:[],notice:recordedNotice};
    if (path === '/planner/topics') return [{name:'Bills'}];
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
  const recorded = (await Life.views.money()).flatMap(all).find(el=>el.id==='money-recorded');
  for (const [currency,values] of [['INR',[800,500,400,300]],['USD',[42,2,1,40]]]) {
    const section=all(recorded).find(el=>el['data-currency']===currency);
    const facts=cls(section,'ovFact').map(text);
    for (const [i,label] of ['Assets','Liabilities','Confirmed loans','Net worth'].entries()) {
      assert.ok(facts[i].startsWith(label));
      assert.ok(facts[i].includes(vm.runInContext('moneyC('+values[i]+','+JSON.stringify(currency)+')',ctx)));
    }
  }
  let accepted=false, confirmations=0, changes=0;
  ctx.confirm=()=>{confirmations++;return accepted;};
  Life.changed=()=>{changes++;};
  const project=d.projects[0];
  d.tasks.push({id:'mixed-task',title:'Personal project task',cat:'personal',date:'2024-01-01',done:true,projectId:project.id});
  let nodes=Life.views.work().flatMap(all);
  assert.ok(nodes.some(el=>text(el)==='2/3 tasks done'));
  assert.ok(nodes.some(el=>text(el)==='Personal project task'));
  let deleteProject=nodes.find(el=>el['aria-label']==='Delete project');
  deleteProject.onclick();
  assert.equal(d.projects.length,1);
  assert.equal(d.tasks.find(k=>k.id==='mixed-task').projectId,project.id);
  assert.equal(changes,0);
  const grocery=d.groceries[0];
  grocery.done=true;
  const clear=Life.views.groceries().flatMap(all).find(el=>text(el)==='Clear checked'&&el.onclick);
  clear.onclick();
  assert.ok(d.groceries.includes(grocery));
  accepted=true;
  clear.onclick();
  assert.ok(!d.groceries.includes(grocery));
  assert.equal(d.groceries.length,3);
  deleteProject.onclick();
  assert.equal(d.projects.length,0);
  assert.ok(d.tasks.some(k=>k.id==='mixed-task'&&k.projectId===''));
  assert.equal(confirmations,4);
  assert.equal(changes,2);
  d.tasks=d.tasks.filter(k=>k.id!=='mixed-task');
  Life.changed=()=>{};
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
  // Built-in labels localize at the point of display, not in saved records.
  const previousData=Life.data;
  Life.data=sample('Sample','INR');
  const localized=Life.data;
  localized.categories.push({id:'custom',name:'Food',color:'#777777'});
  localized.tasks.push({id:'custom-task',title:'Bills',cat:'custom',date:today(),done:false});
  localized.expenses.push({what:'Custom expense',cat:'Work',amount:1000,date:today()});
  for(const [lang,labels,placeholder,bills,minutes] of [
    ['en',['Work','Fitness','Self-care','Home','Personal'],'Search records','Bills','min'],
    ['hi',['काम','फिटनेस','स्व-देखभाल','घर','निजी'],'रिकॉर्ड खोजें','बिल','मिनट'],
    ['es',['Trabajo','Ejercicio','Autocuidado','Hogar','Personal'],'Buscar registros','Facturas','minutos']
  ]) {
    localized.lang=lang;
    const before=JSON.stringify(localized);
    Life.resetOverview();
    const [, localizedGrid]=await Life.views.overview();
    const todayCard=byId(localizedGrid,'ov-today');
    assert.ok(text(todayCard).includes(labels[0]));
    assert.ok(text(todayCard).includes(labels[3]));
    assert.ok(text(todayCard).includes('Food'));
    assert.ok(cls(todayCard,'ovTaskText').some(el=>text(el).includes('Bills')&&text(el).includes('Food')));
    assert.ok(text(byId(localizedGrid,'ov-learning')).includes('83 '+minutes));
    assert.ok(text(byId(localizedGrid,'ov-learning')).includes('Bills')); // user-authored topic
    assert.ok(text(byId(localizedGrid,'ov-money')).includes(vm.runInContext('tr('+JSON.stringify(recordedNotice)+')',ctx)));
    if(lang!=='en') assert.ok(!text(byId(localizedGrid,'ov-money')).includes(recordedNotice));
    const budget=byId(localizedGrid,'ov-budget');
    const billLegend=cls(budget,'legendItem').find(el=>text(cls(el,'legendLabel')[0])===bills);
    assert.ok(billLegend,lang+' translated bills legend');
    assert.ok(cls(budget,'legendLabel').some(el=>text(el)==='Work')); // custom expense category
    billLegend.onclick();
    assert.match(text(cls(budget,'donutShort')[0]),/^\d+%$/);
    const caption=cls(budget,'donutMobileCaption')[0];
    assert.ok(text(caption).includes(bills));
    assert.equal(text(caption.children[1]),text(cls(billLegend,'legendFigures')[0].children[0]));
    billLegend.onclick();
    assert.equal(text(caption),vm.runInContext("tr('of budget used')",ctx));

    const plan=Life.views.today().flatMap(all);
    const categoryOptions=plan.find(el=>el.name==='cat').children;
    assert.deepEqual(Array.from(categoryOptions,el=>text(el)),[...labels,'Food']);
    assert.deepEqual(Array.from(categoryOptions,el=>el.value),['work','fitness','selfcare','home','personal','custom']);
    const field=all(localizedGrid).find(el=>el.type==='search');
    assert.equal(field.placeholder,placeholder);
    assert.equal(field['aria-label'],vm.runInContext("tr('Search tasks, events, goals or money')",ctx));
    for(const query of [labels[0],'Work',labels[3],'Home','Food']) {
      field.value=query;field.oninput();
      assert.ok(cls(byId(localizedGrid,'ov-quick'),'ovLink').length>0,lang+' '+query);
    }
    assert.equal(JSON.stringify(localized), before);
  }
  localized.budget=0;
  Life.resetOverview();
  const noBudget=byId((await Life.views.overview())[1],'ov-budget');
  assert.equal(text(cls(noBudget,'donutShort')[0]),'—');
  assert.ok(text(cls(noBudget,'donutMobileCaption')[0]).includes(vm.runInContext("moneyC(27539,'INR')",ctx)));
  Life.data=previousData;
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
  for (const [name,date,countdown] of [['Late loan','2028-02-26','2 days overdue'],['Today event','2028-02-28','Due today'],['Month end','2028-02-29','1 day remaining'],['Maturity','2028-03-04','5 days remaining']]) {
    const row=cls(entries,'ovLink').find(el=>text(el).includes(name));
    assert.ok(all(row).some(el=>el.dateTime===date),name+' date');
    assert.ok(text(row).includes(countdown),name+' countdown');
  }
  ctx.api = async ()=>{throw Error('offline');};
  const [, limited] = await Life.views.overview();
  assert.match(text(limited),/Balances unavailable/);
  assert.ok(byId(limited,'ov-today'));
  Life.resetOverview();
  assert.equal(Life.taskFilter,'All');
  // A response lost after a create must not lead to another POST.
  ctx.api=originalApi;
  let posts=0;
  ctx.fetch=async () => {posts++;throw Error('response lost');};
  await assert.rejects(ctx.api('/notes','POST',{title:'QA'}),e=>e.uncertain===true);
  await assert.rejects(ctx.api('/notes','POST',{title:'QA'}),e=>e.uncertain===true);
  assert.equal(posts,1);
  Life.resetRequests();
  ctx.fetch=async()=>{posts++;return {ok:true,status:200,json:async()=>({id:7})};};
  assert.equal((await ctx.api('/notes','POST',{title:'QA'})).id,7);
  assert.equal(posts,2);
  const plannerStore=vm.runInContext('store',ctx);
  plannerStore.reset();Life.data=blank();let confirmSave;
  ctx.api=()=>new Promise(resolve=>{confirmSave=resolve;});
  plannerStore.queue();
  const write=plannerStore.flush();
  assert.equal(plannerStore.statusText,'Saving…');
  plannerStore.queue();
  confirmSave({version:1});await write;
  assert.equal(plannerStore.statusText,'Saving…');
  const finalWrite=plannerStore.flush();confirmSave({version:2});await finalWrite;
  assert.equal(plannerStore.statusText,'Saved ✓');
  plannerStore.reset();
  // Dynamic UI messages localize templates while preserving user data and commands.
  for (const lang of ['hi','es']) {
    Life.data.lang=lang;
    const dynamic=vm.runInContext("msg('Mark done: %1','QA record')",ctx);
    assert.ok(dynamic.includes('QA record')&&!dynamic.includes('Mark done'));
    assert.ok(Life.assistant.text('Added QA milk to groceries.').includes('QA milk'));
    assert.notEqual(Life.assistant.text('Added QA milk to groceries.'),'Added QA milk to groceries.');
    const help=Life.assistant.text(Life.assistant.answer('Help'));
    assert.ok(help.includes('Plan my day')&&!help.startsWith('I can do these:'));
    const notice=vm.runInContext("tr('Use the example buttons, or type commands in English. The assistant understands English commands only; its replies are translated.')",ctx);
    assert.ok(notice.includes(lang==='hi'?'अंग्रेज़ी':'inglés'));
  }
  Life.data.lang='en';
  console.log('Overview unit checks passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
