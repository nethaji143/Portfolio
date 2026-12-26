import 'dart:convert';
import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';

void main() => runApp(const PortfolioApp());
const categories = {'INVESTMENT':'Investments','RECEIVABLE':'Money to receive','PAYABLE':'Money to repay','ASSET':'Other assets'};
class Api {
 String base = const String.fromEnvironment('PORTFOLIO_URL', defaultValue: 'https://portfolio.home.arpa');
 String? token;
 Future<dynamic> call(String path, {String method='GET', Map<String,dynamic>? body}) async {
  final request=http.Request(method,Uri.parse('${base.replaceFirst(RegExp(r"/+$"),"")}/api$path'));
  if(token!=null) request.headers['Authorization']='Bearer $token';
  if(body!=null){request.headers['Content-Type']='application/json';request.body=jsonEncode(body);}
  final res=await http.Response.fromStream(await request.send().timeout(const Duration(seconds:15)));
  if(res.statusCode<200||res.statusCode>=300) {if(res.statusCode==401)token=null;throw Exception('Request failed (${res.statusCode}).');}
  return jsonDecode(res.body);
 }
}
class PortfolioApp extends StatelessWidget {
 const PortfolioApp({super.key});
 @override Widget build(BuildContext context)=>MaterialApp(title:'Portfolio',debugShowCheckedModeBanner:false,theme:ThemeData(useMaterial3:true,colorScheme:ColorScheme.fromSeed(seedColor:const Color(0xff315949)),scaffoldBackgroundColor:const Color(0xfff3f5f2)),home:const Home());
}
class Home extends StatefulWidget {const Home({super.key});@override State<Home> createState()=>_HomeState();}
class _HomeState extends State<Home> {
 final api=Api();final user=TextEditingController();final pass=TextEditingController();late final server=TextEditingController(text:api.base);
 Map<String,dynamic>? me;List<dynamic> records=[];bool family=false,busy=false;String? error;
 @override void dispose(){user.dispose();pass.dispose();server.dispose();super.dispose();}
 void report(Object e){if(mounted)setState(()=>error=e.toString());}
 Future<void> refresh() async {try{final data=await api.call('/entries?scope=${family?'family':'mine'}');if(mounted)setState(()=>records=data as List<dynamic>);}catch(e){report(e);if(api.token==null&&mounted)setState(()=>me=null);}}
 Future<void> login() async {
  if(!server.text.trim().startsWith('https://')){setState(()=>error='Use the HTTPS URL of your private server.');return;}
  setState(() {busy=true; error=null;});try{api.base=server.text.trim();final data=await api.call('/login',method:'POST',body:{'username':user.text,'password':pass.text});api.token=data['token'];pass.clear();if(mounted)setState(()=>me=Map<String,dynamic>.from(data['member']));await refresh();}catch(e){report(e);}finally{if(mounted)setState(()=>busy=false);}
 }
 double sum(String type)=>records.where((e)=>e['kind']==type&&(e['currency']??'INR')=='INR').fold(0.0,(v,e)=>v+double.parse(e['amount'].toString()));
 String money(double v)=>'INR ${v.toStringAsFixed(2)}';
 Future<void> edit([Map? item]) async {
  final title=TextEditingController(text:item?['title']??''),platform=TextEditingController(text:item?['platform']??''),amount=TextEditingController(text:item?['amount']?.toString()??''),invested=TextEditingController(text:item?['invested']?.toString()??''),date=TextEditingController(text:item?['due_date']??''),notes=TextEditingController(text:item?['notes']??'');
  String type=item?['kind']??'INVESTMENT';bool shared=item?['shared']??false;String? err;bool saving=false;
  await showDialog(context:context,builder:(ctx)=>StatefulBuilder(builder:(ctx,update)=>AlertDialog(title:Text(item==null?'Add record':'Edit record'),content:SizedBox(width:420,child:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
   DropdownButtonFormField<String>(initialValue:type,items:categories.entries.map((e)=>DropdownMenuItem(value:e.key,child:Text(e.value))).toList(),onChanged:(v)=>update(()=>type=v!)),
   field(title,'Name',requiredField:true),field(platform,'Platform / person'),field(amount,'Current / outstanding value',numeric:true,requiredField:true),field(invested,'Original investment (optional)',numeric:true),field(date,'Due date (YYYY-MM-DD, optional)'),field(notes,'Notes'),
   CheckboxListTile(value:shared,onChanged:(v)=>update(()=>shared=v??false),title:const Text('Legacy sharing marker')),if(err!=null)Text(err!,style:const TextStyle(color:Colors.red))
  ]))),actions:[
   TextButton(onPressed:saving?null:()=>Navigator.pop(ctx),child:const Text('Cancel')),
   if(item!=null)TextButton(onPressed:saving?null:()async{final yes=await showDialog<bool>(context:ctx,builder:(c)=>AlertDialog(title:const Text('Delete this record?'),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),TextButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Delete'))]));if(!ctx.mounted||yes!=true)return;update(()=>saving=true);try{await api.call('/entries/${item['id']}',method:'DELETE');if(ctx.mounted)Navigator.pop(ctx);}catch(e){if(ctx.mounted)update(() {err=e.toString(); saving=false;});}},child:const Text('Delete')),
   FilledButton(onPressed:saving?null:()async{update(()=>saving=true);try{await api.call(item==null?'/entries':'/entries/${item['id']}',method:item==null?'POST':'PUT',body:{'kind':type,'title':title.text,'platform':platform.text,'amount':amount.text,'invested':invested.text.isEmpty?null:invested.text,'dueDate':date.text.isEmpty?null:date.text,'notes':notes.text,'shared':shared});if(ctx.mounted)Navigator.pop(ctx);}catch(e){if(ctx.mounted)update(() {err=e.toString(); saving=false;});}},child:const Text('Save'))
  ])));
  for(final c in [title,platform,amount,invested,date,notes]){c.dispose();}await refresh();
 }
 Future<void> members() async {
  try{final data=await api.call('/members');if(!mounted)return;final name=TextEditingController(),username=TextEditingController(),password=TextEditingController();String? err;
  await showDialog(context:context,builder:(ctx)=>StatefulBuilder(builder:(ctx,set)=>AlertDialog(title:const Text('Family members'),content:SizedBox(width:400,child:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[for(final m in data)ListTile(title:Text(m['display_name']),subtitle:Text(m['username'])),if(me?['admin']==true)...[const Divider(),field(name,'Display name',requiredField:true),field(username,'Username',requiredField:true),field(password,'Password (12+ characters)',secret:true,requiredField:true)],if(err!=null)Text(err!)]))),actions:[TextButton(onPressed:()=>Navigator.pop(ctx),child:const Text('Close')),if(me?['admin']==true)FilledButton(onPressed:()async{try{await api.call('/members',method:'POST',body:{'name':name.text,'username':username.text,'password':password.text});if(ctx.mounted)Navigator.pop(ctx);}catch(e){if(ctx.mounted)set(()=>err=e.toString());}},child:const Text('Create member'))])));
  name.dispose();username.dispose();password.dispose();
  }catch(e){report(e);}
 }
 Future<void> openNotes() async {
  await Navigator.of(context).push<void>(
   MaterialPageRoute(builder: (_) => NotesPage(api: api)),
  );
  if (mounted && api.token == null) {
   setState(() {
    me = null;
    records = [];
    error = 'Session expired. Sign in again.';
   });
  }
 }
 Widget field(TextEditingController c,String label,{bool numeric=false,bool secret=false,bool requiredField=false})=>Padding(padding:const EdgeInsets.symmetric(vertical:6),child:TextField(controller:c,obscureText:secret,keyboardType:numeric?const TextInputType.numberWithOptions(decimal:true):null,decoration:InputDecoration(label:Text.rich(TextSpan(children:[TextSpan(text:label),if(requiredField)const TextSpan(text:' *',style:TextStyle(color:Colors.red))])),border:const OutlineInputBorder())));
 Widget metric(String label,double value,{bool primary=false})=>Expanded(child:Card(color:primary?const Color(0xff173a30):null,child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(label,style:TextStyle(color:primary?Colors.white70:null)),const SizedBox(height:10),Text(money(value),style:TextStyle(fontSize:20,fontWeight:FontWeight.bold,color:primary?Colors.white:null))]))));
 @override Widget build(BuildContext context){
  if(me==null)return Scaffold(body:Center(child:SingleChildScrollView(child:Container(constraints:const BoxConstraints(maxWidth:420),padding:const EdgeInsets.all(24),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[Text('◈ Portfolio',style:Theme.of(context).textTheme.headlineMedium),const Text('Private family finance'),const SizedBox(height:24),field(server,'Private server URL',requiredField:true),field(user,'Username',requiredField:true),field(pass,'Password',secret:true,requiredField:true),FilledButton(onPressed:busy?null:login,child:Text(busy?'Signing in…':'Sign in')),if(error!=null)Text(error!)])))));
  return Scaffold(appBar:AppBar(title:const Text('Portfolio 0.5.0'),actions:[IconButton(tooltip:'Financial modules',onPressed:()async{await Navigator.of(context).push(MaterialPageRoute(builder:(_)=>FinanceWorkspace(api:api,owner:me!['id'])));if(mounted)await refresh();},icon:const Icon(Icons.account_balance_wallet_outlined)),IconButton(tooltip:'Life Planner',onPressed:()=>Navigator.of(context).push(MaterialPageRoute(builder:(_)=>PlannerPage(api:api))),icon:const Icon(Icons.calendar_month_outlined)),IconButton(tooltip:'Notes',onPressed:openNotes,icon:const Icon(Icons.notes)),IconButton(tooltip:'Members',onPressed:members,icon:const Icon(Icons.group_outlined)),IconButton(tooltip:'Sign out',onPressed:()async{try{await api.call('/logout',method:'POST');}catch(_){}api.token=null;if(mounted)setState(() {me=null; records=[]; error=null;});},icon:const Icon(Icons.logout))]),floatingActionButton:FloatingActionButton.extended(onPressed:()=>edit(),icon:const Icon(Icons.add),label:const Text('Add record')),body:RefreshIndicator(onRefresh:refresh,child:ListView(padding:const EdgeInsets.all(16),children:[
   Text('Welcome, ${me!['name']}',style:Theme.of(context).textTheme.headlineMedium),
   const SizedBox(height:12),SegmentedButton<bool>(segments:const [ButtonSegment(value:false,label:Text('My portfolio')),ButtonSegment(value:true,label:Text('Family portfolio'))],selected:{family},onSelectionChanged:(v){setState(()=>family=v.first);refresh();}),
   const SizedBox(height:12),Row(children:[metric('Legacy INR subtotal',sum('INVESTMENT')+sum('ASSET')+sum('RECEIVABLE')-sum('PAYABLE'),primary:true)]),
   Row(children:[metric('Investments',sum('INVESTMENT')),metric('To receive',sum('RECEIVABLE'))]),Row(children:[metric('To repay',sum('PAYABLE')),metric('Other assets',sum('ASSET'))]),
   const SizedBox(height:20),Text('Records',style:Theme.of(context).textTheme.titleLarge),
   if(records.isEmpty)const Padding(padding:EdgeInsets.all(24),child:Text('No records yet. Add one to get started.')),
   if(error!=null)Text(error!,style:const TextStyle(color:Colors.red)),
   for(final item in records)Card(child:ListTile(title:Text(item['title']),subtitle:Text('${categories[item['kind']]} · ${item['owner_name']} · ${item['platform']}'),trailing:Text('${item['currency']??'INR'} ${double.parse(item['amount'].toString()).toStringAsFixed(2)}'),onTap:item['owner_id']==me!['id']?()=>edit(item):null)),
   const SizedBox(height:80)
  ])));
 }
}


class PlannerPage extends StatefulWidget {
 const PlannerPage({super.key,required this.api}); final Api api;
 @override State<PlannerPage> createState()=>_PlannerPageState();
}
class _PlannerPageState extends State<PlannerPage> with SingleTickerProviderStateMixin {
 late final TabController tabs=TabController(length:4,vsync:this);
 List<Map<String,dynamic>> tasks=[],topics=[],goals=[],habits=[]; Map<String,dynamic>? today; String? error; bool loading=true;
 @override void initState(){super.initState();load();}
 @override void dispose(){tabs.dispose();super.dispose();}
 Future<void> load() async {try{final values=await Future.wait([widget.api.call('/planner/today'),widget.api.call('/planner/topics'),widget.api.call('/planner/goals'),widget.api.call('/planner/habits')]);if(!mounted)return;setState(() { today=Map<String,dynamic>.from(values[0]); tasks=(values[0]['tasks'] as List).cast<Map<String,dynamic>>(); topics=(values[1] as List).cast<Map<String,dynamic>>(); goals=(values[2] as List).cast<Map<String,dynamic>>(); habits=(values[3] as List).cast<Map<String,dynamic>>(); error=null; loading=false; });}catch(e){if(mounted)setState(() { error=e.toString(); loading=false; });}}
 Future<void> addItem(String kind) async {final title=TextEditingController(),desc=TextEditingController();String category=kind=='task'?'PERSONAL':'LEARNING';String priority='NORMAL';await showDialog(context:context,builder:(ctx)=>AlertDialog(title:Text('Add ${kind[0].toUpperCase()}${kind.substring(1)}'),content:SizedBox(width:420,child:Column(mainAxisSize:MainAxisSize.min,children:[TextField(controller:title,decoration:const InputDecoration(labelText:'Name / title')),TextField(controller:desc,decoration:const InputDecoration(labelText:'Description (optional)')),if(kind=='task')DropdownButtonFormField<String>(value:priority,decoration:const InputDecoration(labelText:'Priority'),items:['LOW','NORMAL','HIGH','URGENT'].map((v)=>DropdownMenuItem(value:v,child:Text(v))).toList(),onChanged:(v)=>priority=v??'NORMAL')])),actions:[TextButton(onPressed:()=>Navigator.pop(ctx),child:const Text('Cancel')),FilledButton(onPressed:()async{try{if(title.text.trim().isEmpty)return;final body={'title':title.text.trim(),'name':title.text.trim(),'description':desc.text,'category':category,'priority':priority,'status':'OPEN','dueDate':kind=='task'?DateTime.now().toIso8601String().substring(0,10):null};await widget.api.call('/planner/${kind=='task'?'tasks':kind=='topic'?'topics':kind=='goal'?'goals':'habits'}',method:'POST',body:body);if(ctx.mounted)Navigator.pop(ctx);}catch(e){if(mounted)setState(()=>error=e.toString());}},child:const Text('Save'))]));title.dispose();desc.dispose();await load();}
 Future<void> toggleTask(Map<String,dynamic> t) async {try{await widget.api.call('/planner/tasks/${t['id']}',method:'PUT',body:{'title':t['title'],'description':t['description']??'','category':t['category']??'','priority':t['priority']??'NORMAL','status':t['status']=='DONE'?'OPEN':'DONE','dueDate':t['due_date']?.toString().substring(0,10),'recurrence':t['recurrence']??''});await load();}catch(e){if(mounted)setState(()=>error=e.toString());}}
 Future<void> checkHabit(Map<String,dynamic> h) async {try{await widget.api.call('/planner/habits/${h['id']}/check-ins?completed=${h['done_today']!=true}',method:'POST');await load();}catch(e){if(mounted)setState(()=>error=e.toString());}}
 Widget taskList()=>ListView(children:[Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text('Today · ${today?['date']??''}',style:Theme.of(context).textTheme.titleLarge),const SizedBox(height:8),Text('${today?['completed']??0} of ${today?['total']??0} tasks completed'),LinearProgressIndicator(value:((today?['progress']??0) as num)/100),const SizedBox(height:8),Text('${today?['progress']??0}% complete')])),if(tasks.isEmpty)const Padding(padding:EdgeInsets.all(20),child:Text('No tasks planned for today. Add your first task.')),for(final t in tasks)Card(child:CheckboxListTile(value:t['status']=='DONE',onChanged:(_)=>toggleTask(t),title:Text(t['title']??''),subtitle:Text('${t['priority']??'NORMAL'} · ${t['category']??'General'}'),controlAffinity:ListTileControlAffinity.leading))]);
 Widget simpleList(List<Map<String,dynamic>> values,String empty,Widget Function(Map<String,dynamic>) tile)=>ListView(children:values.isEmpty?[Padding(padding:const EdgeInsets.all(24),child:Text(empty))]:values.map(tile).toList());
 @override Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('Life Planner'),bottom:TabBar(controller:tabs,isScrollable:true,tabs:const [Tab(text:'Today'),Tab(text:'Topics'),Tab(text:'Goals'),Tab(text:'Habits')])),floatingActionButton:FloatingActionButton.extended(onPressed:()=>addItem(['task','topic','goal','habit'][tabs.index]),icon:const Icon(Icons.add),label:const Text('Add')),body:loading?const Center(child:CircularProgressIndicator()):Column(children:[if(error!=null)MaterialBanner(content:Text(error!),actions:[TextButton(onPressed:load,child:const Text('Retry'))]),Expanded(child:TabBarView(controller:tabs,children:[RefreshIndicator(onRefresh:load,child:taskList()),RefreshIndicator(onRefresh:load,child:simpleList(topics,'No topics yet. Add a learning topic.',(x)=>Card(child:ListTile(leading:const Icon(Icons.menu_book),title:Text(x['name']??''),subtitle:Text('${x['category']??''} · ${x['status']??''}'))))),RefreshIndicator(onRefresh:load,child:simpleList(goals,'No goals yet. Add a goal.',(x)=>Card(child:ListTile(leading:const Icon(Icons.flag_outlined),title:Text(x['title']??''),subtitle:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text('${x['category']??''} · ${x['status']??''}'),LinearProgressIndicator(value:((x['progress']??0) as num)/100)]))))),RefreshIndicator(onRefresh:load,child:simpleList(habits,'No habits yet. Add a habit.',(x)=>Card(child:CheckboxListTile(value:x['done_today']==true,onChanged:(_)=>checkHabit(x),title:Text(x['name']??''),subtitle:Text('${x['frequency']??'DAILY'} · ${x['completions']??0} completions'))))) ]))]));
}

class NotesPage extends StatefulWidget {
  const NotesPage({super.key, required this.api});

  final Api api;

  @override
  State<NotesPage> createState() => _NotesPageState();
}

class _NotesPageState extends State<NotesPage> {
  List<Map<String, dynamic>> notes = [];
  String query = '';
  String? error;
  bool loading = true;

  @override
  void initState() {
    super.initState();
    loadNotes();
  }

  Future<void> loadNotes() async {
    try {
      final result = await widget.api.call('/notes') as List<dynamic>;
      if (!mounted) return;
      setState(() {
        notes = result.cast<Map<String, dynamic>>();
        error = null;
        loading = false;
      });
    } catch (failure) {
      if (!mounted) return;
      if (widget.api.token == null) {
        Navigator.pop(context);
        return;
      }
      setState(() {
        error = failure.toString();
        loading = false;
      });
    }
  }

  Future<void> openEditor([Map<String, dynamic>? note]) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => NoteEditor(api: widget.api, note: note)),
    );
    if (!mounted) return;
    if (widget.api.token == null) {
      Navigator.pop(context);
      return;
    }
    if (changed == true) await loadNotes();
  }

  @override
  Widget build(BuildContext context) {
    final visible = notes.where((note) =>
        (note['title'] as String).toLowerCase().contains(query) ||
        (note['body'] as String).toLowerCase().contains(query));
    return Scaffold(
      appBar: AppBar(title: const Text('Notes')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => openEditor(),
        icon: const Icon(Icons.add),
        label: const Text('New note'),
      ),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: loadNotes,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 88),
                children: [
                  TextField(
                    decoration: const InputDecoration(
                      labelText: 'Search notes',
                      prefixIcon: Icon(Icons.search),
                    ),
                    onChanged: (value) =>
                        setState(() => query = value.trim().toLowerCase()),
                  ),
                  if (error != null)
                    ListTile(
                      title: Text(error!),
                      trailing: TextButton(onPressed: loadNotes, child: const Text('Retry')),
                    ),
                  if (visible.isEmpty && error == null)
                    const ListTile(title: Text('No matching notes.')),
                  for (final note in visible)
                    Card(
                      child: ListTile(
                        leading: note['pinned'] == true
                            ? const Icon(Icons.push_pin_outlined, semanticLabel: 'Pinned')
                            : null,
                        title: Text(
                          note['title'] == '' ? 'Untitled' : note['title'] as String,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        subtitle: Text(
                          note['body'] as String,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                        onTap: () => openEditor(note),
                      ),
                    ),
                ],
              ),
            ),
    );
  }
}

class NoteEditor extends StatefulWidget {
  const NoteEditor({super.key, required this.api, this.note});

  final Api api;
  final Map<String, dynamic>? note;

  @override
  State<NoteEditor> createState() => _NoteEditorState();
}

class _NoteEditorState extends State<NoteEditor> {
  late final title = TextEditingController(text: widget.note?['title'] as String?);
  late final body = TextEditingController(text: widget.note?['body'] as String?);
  late bool pinned = widget.note?['pinned'] == true;
  bool saving = false;
  String? error;

  @override
  void dispose() {
    title.dispose();
    body.dispose();
    super.dispose();
  }

  Future<void> save({bool delete = false}) async {
    if (saving) return;
    if (delete) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: const Text('Delete this note?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(dialog, false), child: const Text('Cancel')),
            TextButton(onPressed: () => Navigator.pop(dialog, true), child: const Text('Delete')),
          ],
        ),
      );
      if (!mounted || confirmed != true || saving) return;
    } else if (title.text.trim().isEmpty && body.text.trim().isEmpty) {
      setState(() => error = 'Enter a title or note.');
      return;
    }

    setState(() {
      saving = true;
      error = null;
    });
    try {
      final id = widget.note?['id'];
      await widget.api.call(
        id == null ? '/notes' : '/notes/$id',
        method: delete ? 'DELETE' : (id == null ? 'POST' : 'PUT'),
        body: delete ? null : {'title': title.text, 'body': body.text, 'pinned': pinned},
      );
      if (mounted) Navigator.pop(context, true);
    } catch (failure) {
      if (!mounted) return;
      if (widget.api.token == null) {
        Navigator.pop(context);
        return;
      }
      setState(() {
        error = failure.toString();
        saving = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !saving,
    child: Scaffold(
      appBar: AppBar(
        title: Text(widget.note == null ? 'New note' : 'Edit note'),
        actions: [
          if (widget.note != null)
            IconButton(
              tooltip: 'Delete note',
              onPressed: saving ? null : () => save(delete: true),
              icon: const Icon(Icons.delete_outline),
            ),
          TextButton(onPressed: saving ? null : () => save(), child: const Text('Save')),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(
            controller: title,
            enabled: !saving,
            maxLength: 120,
            decoration: const InputDecoration(labelText: 'Title'),
          ),
          TextField(
            controller: body,
            enabled: !saving,
            minLines: 8,
            maxLines: null,
            maxLength: 20000,
            decoration: const InputDecoration(labelText: 'Note'),
          ),
          SwitchListTile(
            title: const Text('Pin note'),
            value: pinned,
            onChanged: saving ? null : (value) => setState(() => pinned = value),
          ),
          if (error != null) Text(error!),
        ],
      ),
    ),
  );
}

/// Uses the same server-defined field metadata and calculations as the web UI.
class FinanceWorkspace extends StatefulWidget {
 const FinanceWorkspace({super.key,required this.api,required this.owner});
 final Api api;
 final dynamic owner;
 @override State<FinanceWorkspace> createState()=>_FinanceWorkspaceState();
}
class _FinanceWorkspaceState extends State<FinanceWorkspace>{
 List<dynamic> modules=[],items=[];
 Map<String,dynamic> profile={},dashboard={};
 String module='BANK',scope='mine';
 String? error;
 bool busy=true;
 @override void initState(){super.initState();load();}
 Future<void> load() async{
  if(mounted)setState(()=>busy=true);
  try{
   final p=await widget.api.call('/profile'),m=await widget.api.call('/finance/modules'),r=await widget.api.call('/finance/items?scope=$scope&module=$module'),d=await widget.api.call('/finance/dashboard?scope=$scope');
   if(mounted)setState((){profile=Map<String,dynamic>.from(p);modules=m;items=r;dashboard=Map<String,dynamic>.from(d);error=null;});
  }catch(e){if(mounted)setState(()=>error=e.toString());}finally{if(mounted)setState(()=>busy=false);}
 }
 Future<void> web() async{
  final uri=Uri.tryParse(widget.api.base);
  if(uri==null||uri.scheme!='https')return;
  try{if(!await launchUrl(uri,mode:LaunchMode.externalApplication))throw Exception('Open the server URL in your browser');}catch(e){if(mounted)setState(()=>error=e.toString());}
 }
 Future<void> edit([Map? row]) async{
  final spec=modules.firstWhere((m)=>m['key']==module);
  final fields=<Map<String,dynamic>>[
   {'key':'label','label':spec['label'],'type':'text','required':true},
   {'key':'provider','label':spec['provider'],'type':'text','required':false},
   ...List<Map<String,dynamic>>.from(spec['fields'].map((x)=>Map<String,dynamic>.from(x)))
  ];
  final values=<String,dynamic>{'label':row?['label']??'','provider':row?['provider']??'',...Map<String,dynamic>.from(row?['data']??{})};
  final controllers=<String,TextEditingController>{};
  for(final f in fields){final k=f['key'] as String;if(f['type']=='select'&&values[k]==null)values[k]=(f['choices'] as List).first;else if(f['type']!='boolean'&&f['type']!='select')controllers[k]=TextEditingController(text:values[k]?.toString()??'');}
  String? failure;bool saving=false;
  final formKey=GlobalKey<FormState>();
  await showDialog<void>(context:context,builder:(ctx)=>StatefulBuilder(builder:(ctx,set)=>AlertDialog(
   title:Text(row==null?'Add ${spec['title']}':'Edit ${spec['title']}'),
   content:SizedBox(width:500,child:Form(key:formKey,child:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
    for(final f in fields)
     if(f['type']=='boolean')SwitchListTile(title:Text(f['label']),value:values[f['key']]==true,onChanged:(v)=>set(()=>values[f['key']]=v))
     else if(f['type']=='select')DropdownButtonFormField<String>(initialValue:values[f['key']]?.toString(),decoration:InputDecoration(label:Text.rich(TextSpan(children:[TextSpan(text:f['label']),if(f['required']==true)const TextSpan(text:' *',style:TextStyle(color:Colors.red))]))),items:(f['choices'] as List).map((x)=>DropdownMenuItem<String>(value:x.toString(),child:Text(x.toString()))).toList(),onChanged:(v)=>set(()=>values[f['key']]=v))
     else Padding(padding:const EdgeInsets.symmetric(vertical:5),child:TextFormField(controller:controllers[f['key']],decoration:InputDecoration(label:Text.rich(TextSpan(children:[TextSpan(text:f['label']),if(f['required']==true)const TextSpan(text:' *',style:TextStyle(color:Colors.red))])),border:const OutlineInputBorder(),helperText:f['type']=='date'?'YYYY-MM-DD':null),keyboardType:['money','decimal','integer'].contains(f['type'])?const TextInputType.numberWithOptions(decimal:true):TextInputType.text,validator:(v)=>f['required']==true&&(v??'').trim().isEmpty?'Required':null)),
    if(failure!=null)Text(failure!,style:const TextStyle(color:Colors.red))
   ])))),
   actions:[
    TextButton(onPressed:saving?null:()=>Navigator.pop(ctx),child:const Text('Cancel')),
    if(row!=null)TextButton(onPressed:saving?null:()async{final yes=await showDialog<bool>(context:ctx,builder:(c)=>AlertDialog(title:const Text('Delete record?'),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),TextButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Delete'))]));if(!ctx.mounted||yes!=true)return;set(()=>saving=true);try{await widget.api.call('/finance/items/${row['id']}',method:'DELETE');if(ctx.mounted)Navigator.pop(ctx);}catch(e){if(ctx.mounted)set(() {failure=e.toString(); saving=false;});}},child:const Text('Delete')),
    FilledButton(onPressed:saving?null:()async{if(formKey.currentState?.validate()!=true)return;set(()=>saving=true);try{for(final entry in controllers.entries)values[entry.key]=entry.value.text.trim();final data=Map<String,dynamic>.from(values)..remove('label')..remove('provider');data.removeWhere((k,v)=>v==null||v=='');await widget.api.call(row==null?'/finance/items':'/finance/items/${row['id']}',method:row==null?'POST':'PUT',body:{'module':module,'label':values['label'],'provider':values['provider'],'data':data});if(ctx.mounted)Navigator.pop(ctx);}catch(e){if(ctx.mounted)set(() {failure=e.toString(); saving=false;});}},child:const Text('Save'))
   ]
  )));
  for(final c in controllers.values)c.dispose();await load();
 }
 Future<void> editProfile()async{
  final fields={'name':'Name','email':'Email','phone':'Phone','country':'ISO country (IN, AE)','currency':'Currency (INR, AED)'};
  final ctrl={for(final k in fields.keys)k:TextEditingController(text:profile[k]?.toString()??'')};
  String? problem;
  await showDialog<void>(context:context,builder:(ctx)=>StatefulBuilder(builder:(ctx,set)=>AlertDialog(title:const Text('Profile'),content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[for(final k in fields.keys)TextField(controller:ctrl[k],decoration:InputDecoration(labelText:fields[k])),const Text('New records inherit this currency. Existing records do not change.'),if(problem!=null)Text(problem!)])),actions:[TextButton(onPressed:()=>Navigator.pop(ctx),child:const Text('Cancel')),FilledButton(onPressed:()async{try{await widget.api.call('/profile',method:'PUT',body:{for(final k in fields.keys)k:ctrl[k]!.text});if(ctx.mounted)Navigator.pop(ctx);}catch(e){if(ctx.mounted)set(()=>problem=e.toString());}},child:const Text('Save'))])));
  for(final c in ctrl.values)c.dispose();await load();
 }
 @override Widget build(BuildContext context)=>Scaffold(
  appBar:AppBar(title:const Text('Financial workspace'),actions:[IconButton(tooltip:'Profile',onPressed:editProfile,icon:const Icon(Icons.person)),IconButton(tooltip:'Full web tools (API, Excel, vault, admin)',onPressed:web,icon:const Icon(Icons.open_in_browser))]),
  floatingActionButton:modules.isEmpty?null:FloatingActionButton.extended(onPressed:()=>edit(),icon:const Icon(Icons.add),label:const Text('Add record')),
  body:busy?const Center(child:CircularProgressIndicator()):RefreshIndicator(onRefresh:load,child:ListView(physics:const AlwaysScrollableScrollPhysics(),padding:const EdgeInsets.fromLTRB(16,16,16,100),children:[
   if(error!=null)Text(error!,style:const TextStyle(color:Colors.red)),
   SegmentedButton<String>(segments:const [ButtonSegment(value:'mine',label:Text('Mine')),ButtonSegment(value:'family',label:Text('Family'))],selected:{scope},onSelectionChanged:(s){scope=s.first;load();}),
   for(final e in (dashboard['currencies'] as Map? ?? {}).entries)Card(child:ListTile(title:Text('${e.key} net worth: ${e.value['netWorth']}'),subtitle:Text('Assets ${e.value['assets']} · Liabilities ${e.value['liabilities']}'))),
   Text('${dashboard['unvaluedItems']??0} items without confirmed value',style:Theme.of(context).textTheme.bodySmall),
   if(modules.isNotEmpty)DropdownButtonFormField<String>(initialValue:module,items:modules.map((m)=>DropdownMenuItem<String>(value:m['key'],child:Text(m['title']))).toList(),onChanged:(v){if(v!=null){module=v;load();}}),
   if(items.isEmpty)const Padding(padding:EdgeInsets.all(20),child:Text('No records')),
   for(final r in items)Card(child:ListTile(title:Text(r['label']),subtitle:Text('${r['provider']} · ${r['owner_name']}\nCurrent: ${r['currency']} ${r['calculated']['currentValue']??'Not recorded'}\n${(r['calculated'] as Map).entries.where((e)=>e.key!='currentValue'&&e.value!=null).map((e)=>'${e.key}: ${e.value}').join(' · ')}'),onTap:r['owner_id']==widget.owner?()=>edit(r):null)),
   const Text('Excel, external connections and secure vault are available in the web app.'),
   OutlinedButton(onPressed:web,child:const Text('Open full web workspace'))
  ]))
 );
}
