import 'package:google_sign_in/google_sign_in.dart';
import 'access_screen.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/api_client.dart';
import '../../core/widgets/app_shell.dart';
import '../../core/widgets/form_fields.dart';
import '../auth/login_screen.dart';
import '../finance/finance_workspace_screen.dart';
import '../planner/planner_screen.dart';
import '../notes/notes_screen.dart';

const categories = {
  'INVESTMENT': 'Investments',
  'RECEIVABLE': 'Money to receive',
  'PAYABLE': 'Money to repay',
  'ASSET': 'Other assets'
};

class Home extends StatefulWidget {
  const Home({super.key});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> {
  final api = Api();
  final user = TextEditingController();
  final pass = TextEditingController();
  late final server = TextEditingController(text: api.base);
  Map<String, dynamic>? me;
  List<dynamic> records = [];
  bool busy = false;
  String? error;
  @override
  void dispose() {
    user.dispose();
    pass.dispose();
    server.dispose();
    super.dispose();
  }

  void report(Object e) {
    if (mounted) setState(() => error = e.toString());
  }

  Future<void> refresh() async {
    try {
      final data = await api.call('/entries?scope=mine');
      if (mounted) setState(() => records = data as List<dynamic>);
    } catch (e) {
      report(e);
      if (api.token == null && mounted) setState(() => me = null);
    }
  }

  Future<void> login() async {
    if (!server.text.trim().startsWith('https://')) {
      setState(() => error = 'Use the HTTPS URL of your private server.');
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      api.base = server.text.trim();
      final data = await api.call('/login',
          method: 'POST', body: {'username': user.text, 'password': pass.text});
      api.token = data['token'];
      pass.clear();
      if (mounted)
        setState(() => me = Map<String, dynamic>.from(data['member']));
      if (me?['admin'] != true) await refresh();
    } catch (e) {
      report(e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  double sum(String type) => records
      .where((e) => e['kind'] == type && (e['currency'] ?? 'INR') == 'INR')
      .fold(0.0, (v, e) => v + double.parse(e['amount'].toString()));
  String money(double v) => 'INR ${v.toStringAsFixed(2)}';
  Future<void> edit([Map? item]) async {
    final title = TextEditingController(text: item?['title'] ?? ''),
        platform = TextEditingController(text: item?['platform'] ?? ''),
        amount = TextEditingController(text: item?['amount']?.toString() ?? ''),
        invested =
            TextEditingController(text: item?['invested']?.toString() ?? ''),
        date = TextEditingController(text: item?['due_date'] ?? ''),
        notes = TextEditingController(text: item?['notes'] ?? '');
    String type = item?['kind'] ?? 'INVESTMENT';
    bool shared = item?['shared'] ?? false;
    String? err;
    bool saving = false;
    await showDialog(
        context: context,
        builder: (ctx) => StatefulBuilder(
            builder: (ctx, update) => AlertDialog(
                    title: Text(item == null ? 'Add record' : 'Edit record'),
                    content: SizedBox(
                        width: 420,
                        child: SingleChildScrollView(
                            child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                              DropdownButtonFormField<String>(
                                  initialValue: type,
                                  items: categories.entries
                                      .map((e) => DropdownMenuItem(
                                          value: e.key, child: Text(e.value)))
                                      .toList(),
                                  onChanged: (v) => update(() => type = v!)),
                              formField(title, 'Name', requiredField: true),
                              formField(platform, 'Platform / person'),
                              formField(amount, 'Current / outstanding value',
                                  numeric: true, requiredField: true),
                              formField(
                                  invested, 'Original investment (optional)',
                                  numeric: true),
                              formField(
                                  date, 'Due date (YYYY-MM-DD, optional)'),
                              formField(notes, 'Notes'),
                              CheckboxListTile(
                                  value: shared,
                                  onChanged: (v) =>
                                      update(() => shared = v ?? false),
                                  title: const Text('Legacy sharing marker')),
                              if (err != null)
                                Text(err!,
                                    style: const TextStyle(color: Colors.red))
                            ]))),
                    actions: [
                      TextButton(
                          onPressed: saving ? null : () => Navigator.pop(ctx),
                          child: const Text('Cancel')),
                      if (item != null)
                        TextButton(
                            onPressed: saving
                                ? null
                                : () async {
                                    final yes = await showDialog<bool>(
                                        context: ctx,
                                        builder: (c) => AlertDialog(
                                                title: const Text(
                                                    'Delete this record?'),
                                                actions: [
                                                  TextButton(
                                                      onPressed: () =>
                                                          Navigator.pop(
                                                              c, false),
                                                      child:
                                                          const Text('Cancel')),
                                                  TextButton(
                                                      onPressed: () =>
                                                          Navigator.pop(
                                                              c, true),
                                                      child:
                                                          const Text('Delete'))
                                                ]));
                                    if (!ctx.mounted || yes != true) return;
                                    update(() => saving = true);
                                    try {
                                      await api.call('/entries/${item['id']}',
                                          method: 'DELETE');
                                      if (ctx.mounted) Navigator.pop(ctx);
                                    } catch (e) {
                                      if (ctx.mounted)
                                        update(() {
                                          err = e.toString();
                                          saving = false;
                                        });
                                    }
                                  },
                            child: const Text('Delete')),
                      FilledButton(
                          onPressed: saving
                              ? null
                              : () async {
                                  update(() => saving = true);
                                  try {
                                    await api.call(
                                        item == null
                                            ? '/entries'
                                            : '/entries/${item['id']}',
                                        method: item == null ? 'POST' : 'PUT',
                                        body: {
                                          'kind': type,
                                          'title': title.text,
                                          'platform': platform.text,
                                          'amount': amount.text,
                                          'invested': invested.text.isEmpty
                                              ? null
                                              : invested.text,
                                          'dueDate': date.text.isEmpty
                                              ? null
                                              : date.text,
                                          'notes': notes.text,
                                          'shared': shared
                                        });
                                    if (ctx.mounted) Navigator.pop(ctx);
                                  } catch (e) {
                                    if (ctx.mounted)
                                      update(() {
                                        err = e.toString();
                                        saving = false;
                                      });
                                  }
                                },
                          child: const Text('Save'))
                    ])));
    for (final c in [title, platform, amount, invested, date, notes]) {
      c.dispose();
    }
    await refresh();
  }

  static Future<void>? googleInit;
  Future<void> authenticate(bool useGoogle) async {
    if (!server.text.trim().startsWith('https://')) {
      setState(() => error = 'Use HTTPS.');
      return;
    }
    api.base = server.text.trim();
    setState(() {
      busy = true;
      error = null;
    });
    try {
      dynamic result;
      if (useGoogle) {
        const client = String.fromEnvironment('GOOGLE_CLIENT_ID');
        if (client.isEmpty)
          throw Exception('Google is not configured for this build.');
        final google = GoogleSignIn.instance;
        await (googleInit ??= google.initialize(serverClientId: client));
        final account = await google.authenticate();
        final token = account.authentication.idToken;
        if (token == null) throw Exception('Google sign-in failed.');
        result = await api
            .call('/signup/native', method: 'POST', body: {'idToken': token});
      } else {
        final options = await api.call('/signup');
        if (options['email'] != true)
          throw Exception('Email registration is unavailable.');
        if (!mounted) return;
        final fields = {
          for (final key in ['name', 'username', 'email', 'code', 'password'])
            key: TextEditingController()
        };
        String feedback = '';
        bool sending = false;
        result = await showDialog<dynamic>(
            context: context,
            builder: (ctx) => StatefulBuilder(builder: (ctx, update) {
                  Future<void> submit(bool verify) async {
                    update(() => sending = true);
                    try {
                      final value = await api.call(
                          verify ? '/signup/verify' : '/signup/send',
                          method: 'POST',
                          body: verify
                              ? fields.map((k, c) => MapEntry(k, c.text))
                              : {'email': fields['email']!.text});
                      if (!ctx.mounted) return;
                      if (verify) {
                        Navigator.pop(ctx, value);
                        return;
                      }
                      feedback = 'Check your inbox for the code.';
                    } catch (e) {
                      feedback = e.toString();
                    }
                    if (ctx.mounted) update(() => sending = false);
                  }

                  return AlertDialog(
                      title: const Text('Create account'),
                      content: SingleChildScrollView(
                          child:
                              Column(mainAxisSize: MainAxisSize.min, children: [
                        for (final key in fields.keys) ...[
                          formField(
                              fields[key]!,
                              key == 'password'
                                  ? 'Password (12–128 characters)'
                                  : key,
                              secret: key == 'password',
                              requiredField: true),
                          if (key == 'email')
                            TextButton(
                                onPressed: sending ? null : () => submit(false),
                                child: const Text('Send verification code'))
                        ],
                        Text(feedback)
                      ])),
                      actions: [
                        TextButton(
                            onPressed: () => Navigator.pop(ctx),
                            child: const Text('Cancel')),
                        FilledButton(
                            onPressed: sending ? null : () => submit(true),
                            child: const Text('Verify and sign in'))
                      ]);
                }));
      }
      if (!mounted || result == null) return;
      api.token = result['token'];
      pass.clear();
      setState(() => me = Map<String, dynamic>.from(result['member']));
      await refresh();
    } catch (e) {
      report(e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> members() async {
    await Navigator.push<void>(
        context,
        MaterialPageRoute(
            builder: (_) => AccessScreen(api: api, username: me!['username'])));
    if (mounted && api.token == null)
      setState(() {
        me = null;
        records = [];
      });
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

  Widget metric(String label, double value, {bool primary = false}) => Expanded(
      child: Card(
          color: primary ? const Color(0xff173a30) : null,
          child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label,
                        style:
                            TextStyle(color: primary ? Colors.white70 : null)),
                    const SizedBox(height: 10),
                    Text(money(value),
                        style: TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.bold,
                            color: primary ? Colors.white : null))
                  ]))));
  @override
  Widget build(BuildContext context) {
    if (me == null)
      return LoginScreen(
          server: server,
          user: user,
          password: pass,
          busy: busy,
          error: error,
          onLogin: login,
          register: () => authenticate(false),
          google: const String.fromEnvironment('GOOGLE_CLIENT_ID').isEmpty
              ? null
              : () => authenticate(true));
    if (me!['admin'] == true)
      return AccessScreen(
          api: api,
          username: me!['username'],
          logout: () async {
            try {
              await api.call('/logout', method: 'POST');
            } catch (_) {}
            api.token = null;
            if (mounted)
              setState(() {
                me = null;
                records = [];
              });
          });
    return PortfolioShell(
        selectedIndex: 0,
        onDestinationSelected: (i) async {
          if (i == 1) {
            await Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => PlannerPage(api: api)));
          } else if (i == 2) {
            await Navigator.of(context).push(MaterialPageRoute(
                builder: (_) => FinanceWorkspace(api: api, owner: me!['id'])));
            if (mounted) await refresh();
          } else if (i == 3) {
            await openNotes();
          } else if (i == 4) {
            await showModalBottomSheet<void>(
                context: context,
                builder: (ctx) => SafeArea(
                        child:
                            Column(mainAxisSize: MainAxisSize.min, children: [
                      ListTile(
                          leading: const Icon(Icons.group_outlined),
                          title: const Text('Family sharing'),
                          onTap: () {
                            Navigator.pop(ctx);
                            members();
                          }),
                      ListTile(
                          leading: const Icon(Icons.logout),
                          title: const Text('Sign out'),
                          onTap: () async {
                            Navigator.pop(ctx);
                            try {
                              await api.call('/logout', method: 'POST');
                            } catch (_) {}
                            api.token = null;
                            if (mounted)
                              setState(() {
                                me = null;
                                records = [];
                                error = null;
                              });
                          }),
                    ])));
          }
        },
        appBar: AppBar(title: const Text('Portfolio')),
        floatingActionButton: FloatingActionButton.extended(
            onPressed: () => showModalBottomSheet<void>(
                context: context,
                showDragHandle: true,
                builder: (ctx) => SafeArea(
                        child:
                            Column(mainAxisSize: MainAxisSize.min, children: [
                      const ListTile(
                          title: Text('Quick add',
                              style: TextStyle(fontWeight: FontWeight.w600))),
                      ListTile(
                          leading: const Icon(Icons.check_circle_outline),
                          title: const Text('Task'),
                          onTap: () {
                            Navigator.pop(ctx);
                            Navigator.of(context).push(MaterialPageRoute(
                                builder: (_) => PlannerPage(api: api)));
                          }),
                      ListTile(
                          leading:
                              const Icon(Icons.account_balance_wallet_outlined),
                          title: const Text('Money record'),
                          onTap: () {
                            Navigator.pop(ctx);
                            edit();
                          }),
                      ListTile(
                          leading: const Icon(Icons.sticky_note_2_outlined),
                          title: const Text('Note'),
                          onTap: () {
                            Navigator.pop(ctx);
                            openNotes();
                          }),
                      ListTile(
                          leading: const Icon(Icons.schedule_outlined),
                          title: const Text('Bill reminder'),
                          onTap: () {
                            Navigator.pop(ctx);
                            edit();
                          }),
                    ]))),
            icon: const Icon(Icons.add),
            label: const Text('Quick add')),
        body: RefreshIndicator(
            onRefresh: refresh,
            child: ListView(padding: const EdgeInsets.all(16), children: [
              Text('Good evening, ${me!['name']}',
                  style: Theme.of(context).textTheme.headlineMedium),
              Text(
                  records.isEmpty
                      ? 'Add your first record to see your overview.'
                      : '${records.length} records · tap Money for charts and modules',
                  style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: 12),
              Card(
                  color: const Color(0xFF2A2623),
                  child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('NET WORTH · RECORDED',
                                style: TextStyle(
                                    color: Color(0xFFD8CFC2),
                                    fontSize: 11,
                                    letterSpacing: 1.4)),
                            const SizedBox(height: 6),
                            Text(
                                money(sum('INVESTMENT') +
                                    sum('ASSET') +
                                    sum('RECEIVABLE') -
                                    sum('PAYABLE')),
                                style: const TextStyle(
                                    color: Color(0xFFFDFBF7),
                                    fontSize: 36,
                                    fontWeight: FontWeight.w600,
                                    fontFamily: 'Newsreader',
                                    fontFamilyFallback: ['Georgia', 'serif'])),
                            const SizedBox(height: 6),
                            Text(
                                'Investments ${money(sum('INVESTMENT'))} · Assets ${money(sum('ASSET'))}',
                                style: const TextStyle(
                                    color: Color(0xFFCFE3C6), fontSize: 13)),
                          ]))),
              const SizedBox(height: 12),
              Wrap(spacing: 10, runSpacing: 10, children: [
                for (final m in [
                  ('Bank', Icons.account_balance_outlined),
                  ('Stocks', Icons.show_chart),
                  ('Crypto', Icons.currency_bitcoin),
                  ('Notes', Icons.sticky_note_2_outlined)
                ])
                  SizedBox(
                      width: 76,
                      child: Card(
                          child: InkWell(
                              borderRadius: BorderRadius.circular(24),
                              onTap: () async {
                                if (m.$1 == 'Notes') {
                                  await openNotes();
                                } else {
                                  await Navigator.of(context).push(
                                      MaterialPageRoute(
                                          builder: (_) => FinanceWorkspace(
                                              api: api, owner: me!['id'])));
                                  if (mounted) await refresh();
                                }
                              },
                              child: Padding(
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 14),
                                  child: Column(children: [
                                    Icon(m.$2),
                                    const SizedBox(height: 6),
                                    Text(m.$1,
                                        style: const TextStyle(fontSize: 12))
                                  ]))))),
              ]),
              const SizedBox(height: 12),
              Row(children: [
                metric(
                    'Legacy INR subtotal',
                    sum('INVESTMENT') +
                        sum('ASSET') +
                        sum('RECEIVABLE') -
                        sum('PAYABLE'),
                    primary: true)
              ]),
              Row(children: [
                metric('Investments', sum('INVESTMENT')),
                metric('To receive', sum('RECEIVABLE'))
              ]),
              Row(children: [
                metric('To repay', sum('PAYABLE')),
                metric('Other assets', sum('ASSET'))
              ]),
              const SizedBox(height: 20),
              Text('Records', style: Theme.of(context).textTheme.titleLarge),
              if (records.isEmpty)
                PortfolioEmptyState(
                    message: 'No records yet. Add one to get started.',
                    actionLabel: 'Add record',
                    onAction: () => edit()),
              if (error != null)
                PortfolioErrorBanner(message: error!, onRetry: refresh),
              for (final item in records)
                Card(
                    child: ListTile(
                        title: Text(item['title']),
                        subtitle: Text(
                            '${categories[item['kind']]} · ${item['owner_name']} · ${item['platform']}'),
                        trailing: Text(
                            '${item['currency'] ?? 'INR'} ${double.parse(item['amount'].toString()).toStringAsFixed(2)}'),
                        onTap: item['owner_id'] == me!['id']
                            ? () => edit(item)
                            : null)),
              const SizedBox(height: 80)
            ])));
  }
}
