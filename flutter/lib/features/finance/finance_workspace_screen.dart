import 'package:material_ui/material_ui.dart';
import '../../core/theme/portfolio_theme.dart';
import '../../core/widgets/charts.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/api_client.dart';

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
     else if(f['type']=='select')DropdownButtonFormField<String>(initialValue:values[f['key']]?.toString(),decoration:InputDecoration(label:Text.rich(TextSpan(children:[TextSpan(text:f['label']),if(f['required']==true)const TextSpan(text:' *',style:TextStyle(color:PortfolioTokens.bad))]))),items:(f['choices'] as List).map((x)=>DropdownMenuItem<String>(value:x.toString(),child:Text(x.toString()))).toList(),onChanged:(v)=>set(()=>values[f['key']]=v))
     else Padding(padding:const EdgeInsets.symmetric(vertical:5),child:TextFormField(controller:controllers[f['key']],decoration:InputDecoration(label:Text.rich(TextSpan(children:[TextSpan(text:f['label']),if(f['required']==true)const TextSpan(text:' *',style:TextStyle(color:PortfolioTokens.bad))])),border:const OutlineInputBorder(),helperText:f['type']=='date'?'YYYY-MM-DD':null),keyboardType:['money','decimal','integer'].contains(f['type'])?const TextInputType.numberWithOptions(decimal:true):TextInputType.text,validator:(v)=>f['required']==true&&(v??'').trim().isEmpty?'Required':null)),
    if(failure!=null)Text(failure!,style:const TextStyle(color:PortfolioTokens.bad))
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
  appBar:AppBar(title:const Text('Money'),actions:[IconButton(tooltip:'Profile',onPressed:editProfile,icon:const Icon(Icons.person)),IconButton(tooltip:'Full web tools (API, Excel, vault, admin)',onPressed:web,icon:const Icon(Icons.open_in_browser))]),
  floatingActionButton:modules.isEmpty?null:FloatingActionButton.extended(onPressed:()=>edit(),icon:const Icon(Icons.add),label:const Text('Add record')),
  body:busy?const Center(child:CircularProgressIndicator()):RefreshIndicator(onRefresh:load,child:ListView(physics:const AlwaysScrollableScrollPhysics(),padding:const EdgeInsets.fromLTRB(16,16,16,100),children:[
   if(error!=null)Text(error!,style:const TextStyle(color:PortfolioTokens.bad)),
   SegmentedButton<String>(segments:const [ButtonSegment(value:'mine',label:Text('Mine')),ButtonSegment(value:'family',label:Text('Family'))],selected:{scope},onSelectionChanged:(s){scope=s.first;load();}),
   for(final e in (dashboard['currencies'] as Map? ?? {}).entries)Card(child:ListTile(title:Text('${e.key} net worth: ${e.value['netWorth']}'),subtitle:Text('Assets ${e.value['assets']} · Liabilities ${e.value['liabilities']}'))),
   Text('${dashboard['unvaluedItems']??0} items without confirmed value',style:Theme.of(context).textTheme.bodySmall),
   const SizedBox(height:12),
   PortfolioBarChart(title:'Assets vs liabilities',series:[
     for(final e in (dashboard['currencies'] as Map? ?? {}).entries) ...[
       ('${e.key} assets',double.tryParse('${e.value['assets']}')??0,PortfolioTokens.good),
       ('${e.key} liab.',double.tryParse('${e.value['liabilities']}')??0,PortfolioTokens.bad),
     ],
   ]),
   const SizedBox(height:12),
   PortfolioDonutChart(title:'Records by module',slices:[
     for(var i=0;i<modules.length;i++)
       ('${modules[i]['title']}',items.where((r)=>r['module_key']==modules[i]['key']||r['module']==modules[i]['key']).length.toDouble(),portfolioChartColours[i%portfolioChartColours.length]),
   ]),
   if(modules.isNotEmpty)DropdownButtonFormField<String>(initialValue:module,items:modules.map((m)=>DropdownMenuItem<String>(value:m['key'],child:Text(m['title']))).toList(),onChanged:(v){if(v!=null){module=v;load();}}),
   if(items.isEmpty)const Padding(padding:EdgeInsets.all(20),child:Text('No records')),
   for(final r in items)Card(child:ListTile(title:Text(r['label']),subtitle:Text('${r['provider']} · ${r['owner_name']}\nCurrent: ${r['currency']} ${r['calculated']['currentValue']??'Not recorded'}\n${(r['calculated'] as Map).entries.where((e)=>e.key!='currentValue'&&e.value!=null).map((e)=>'${e.key}: ${e.value}').join(' · ')}'),onTap:r['owner_id']==widget.owner?()=>edit(r):null)),
   const Text('Excel, external connections and secure vault are available in the web app.'),
   OutlinedButton(onPressed:web,child:const Text('Open full web workspace'))
  ]))
 );
}
