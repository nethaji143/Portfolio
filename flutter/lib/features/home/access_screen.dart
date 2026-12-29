import 'package:material_ui/material_ui.dart';
import '../../core/api_client.dart';

class AccessScreen extends StatefulWidget {
  const AccessScreen(
      {super.key, required this.api, required this.username, this.logout});
  final Api api;
  final String username;
  final VoidCallback? logout;
  @override
  State<AccessScreen> createState() => _AccessState();
}

class _AccessState extends State<AccessScreen> {
  static const labels = {
    'TODAY': 'Today',
    'PLAN': 'Daily plan',
    'PORTFOLIO': 'Portfolio',
    'LOANS': 'Loans',
    'NOTES': 'Notes',
    'WELLBEING': 'Wellbeing'
  };
  final recipient = TextEditingController(), code = TextEditingController();
  final selected = <String>{};
  List grants = [];
  Map summary = {};
  String message = '';
  bool busy = false;
  bool get admin => widget.logout != null;
  @override
  void initState() {
    super.initState();
    run(load);
  }

  @override
  void dispose() {
    recipient.dispose();
    code.dispose();
    super.dispose();
  }

  Future<void> run(Future<void> Function() operation) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = '';
    });
    try {
      await operation();
    } catch (e) {
      message = e.toString();
    }
    if (mounted) setState(() => busy = false);
  }

  Future<void> load() async {
    if (admin) {
      summary = await widget.api.call('/admin/summary') as Map;
    } else {
      grants = await widget.api.call('/sharing') as List;
    }
  }

  Widget detail(dynamic value) {
    if (value is Map)
      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final entry in value.entries)
          ListTile(
              title: Text(entry.key.toString().replaceAll('_', ' ')),
              subtitle: detail(entry.value))
      ]);
    if (value is List)
      return Column(children: [for (final x in value) Card(child: detail(x))]);
    return SelectableText(value.toString());
  }

  Future<void> open(int id, String key) async {
    final result = await widget.api.call('/sharing/$id/$key');
    if (!mounted) return;
    await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
                title: Text('${labels[key]} · Read only'),
                content: SingleChildScrollView(child: detail(result)),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(ctx),
                      child: const Text('Close'))
                ]));
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(
          title: Text(admin ? 'System overview' : 'Family sharing'),
          actions: [
            IconButton(
                onPressed: () => run(load),
                icon: const Icon(Icons.refresh),
                tooltip: 'Refresh'),
            if (admin)
              IconButton(
                  onPressed: widget.logout,
                  icon: const Icon(Icons.logout),
                  tooltip: 'Sign out')
          ]),
      body: ListView(padding: const EdgeInsets.all(18), children: [
        if (busy) const LinearProgressIndicator(),
        if (message.isNotEmpty) SelectableText(message),
        if (admin)
          detail(summary)
        else ...[
          Text('My username · ${widget.username}'),
          const SizedBox(height: 16),
          const Text(
              'Share selected sections and future updates. A new code replaces existing access for this person.'),
          TextField(
              controller: recipient,
              decoration:
                  const InputDecoration(labelText: 'Recipient username')),
          Wrap(spacing: 8, children: [
            for (final key in labels.keys)
              FilterChip(
                  label: Text(labels[key]!),
                  selected: selected.contains(key),
                  onSelected: (on) => setState(() {
                        if (on) {
                          selected.add(key);
                        } else {
                          selected.remove(key);
                        }
                      }))
          ]),
          TextButton(
              onPressed: () => setState(() => selected.addAll(labels.keys)),
              child: const Text('Select all')),
          FilledButton(
              onPressed: selected.isEmpty
                  ? null
                  : () => run(() async {
                        final data = await widget.api.call('/sharing',
                            method: 'POST',
                            body: {
                              'username': recipient.text.trim(),
                              'sections': selected.toList()
                            });
                        message = 'Single use · 10 minutes · ${data["code"]}';
                        await load();
                      }),
              child: const Text('Generate code')),
          const Divider(),
          TextField(
              controller: code,
              keyboardType: TextInputType.number,
              maxLength: 8,
              decoration: const InputDecoration(labelText: 'Invitation code')),
          OutlinedButton(
              onPressed: () => run(() async {
                    await widget.api.call('/sharing/claim',
                        method: 'POST', body: {'code': code.text.trim()});
                    if (mounted) code.clear();
                    await load();
                  }),
              child: const Text('Accept invitation')),
          for (final g in grants)
            Card(
                child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(children: [
                      Text(
                          '${g["outgoing"] ? "To" : "From"} ${g["username"]} · ${g["expires_at"] == null ? "Read only" : "Pending"}'),
                      if (g['outgoing'] == true) ...[
                        Text(g['sections']),
                        TextButton(
                            onPressed: () => run(() async {
                                  await widget.api.call('/sharing/${g["id"]}',
                                      method: 'DELETE');
                                  await load();
                                }),
                            child: const Text('Cancel or revoke'))
                      ] else
                        Wrap(children: [
                          for (final key
                              in (g['sections'] as String).split(','))
                            TextButton(
                                onPressed: () => run(() => open(g['id'], key)),
                                child: Text(labels[key] ?? key))
                        ])
                    ])))
        ]
      ]));
}
