import 'dart:convert';
import 'package:material_ui/material_ui.dart';
import '../../core/api_client.dart';

/// Preserve the complete planner document and use the same version check as web.
class SyncedDay extends StatefulWidget {
  const SyncedDay({super.key, required this.api});
  final Api api;
  @override
  State<SyncedDay> createState() => _SyncedDayState();
}

class _SyncedDayState extends State<SyncedDay> {
  final title = TextEditingController();
  bool busy = false;
  String? error;
  Map<String, dynamic> data = {};
  int version = 0;
  String get date => DateTime.now().toIso8601String().substring(0, 10);
  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    title.dispose();
    super.dispose();
  }

  Future<void> load() async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final row = await widget.api.call('/planner/state');
      version = row['version'] as int;
      data = jsonDecode(row['data'] ?? '{}') as Map<String, dynamic>;
    } catch (_) {
      error = 'Could not load your planner. Refresh to retry.';
    }
    if (mounted) setState(() => busy = false);
  }

  Future<void> save([Map? task]) async {
    if (busy || error != null) return;
    if (task == null && title.text.trim().isEmpty) return;
    final updated = List<dynamic>.from(data['tasks'] ?? []);
    if (task == null) {
      updated.add({
        'id': 'mobile-${DateTime.now().microsecondsSinceEpoch}',
        'date': date,
        'done': false,
        'title': title.text.trim(),
        'priority': 'Medium',
        'cat': 'personal',
        'time': '',
        'projectId': ''
      });
    } else {
      updated[updated.indexOf(task)] = {...task, 'done': task['done'] != true};
    }
    final next = {
      if (version == 0) 'onboarded': true,
      ...data,
      'tasks': updated
    };
    setState(() => busy = true);
    try {
      final row = await widget.api.call('/planner/state',
          method: 'PUT', body: {'version': version, 'data': next});
      version = row['version'] as int;
      data = next;
      if (task == null && mounted) title.clear();
    } catch (_) {
      error =
          'Could not save. Refresh before retrying to keep changes from other devices.';
    }
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Card(
      child: Padding(
          padding: const EdgeInsets.all(16),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text('Daily plan · $date')),
              IconButton(
                  onPressed: busy ? null : load,
                  tooltip: 'Refresh daily plan',
                  icon: const Icon(Icons.refresh))
            ]),
            if (busy) const LinearProgressIndicator(),
            if (error != null)
              Text(error!)
            else ...[
              for (final task in (data['tasks'] as List? ?? [])
                  .whereType<Map>()
                  .where((t) => t['date'] == date))
                CheckboxListTile(
                    title: Text(task['title'].toString()),
                    value: task['done'] == true,
                    onChanged: busy ? null : (_) => save(task)),
              TextField(
                  controller: title,
                  enabled: !busy,
                  maxLength: 160,
                  onSubmitted: (_) => save(),
                  decoration: InputDecoration(
                      labelText: 'Add a task for today',
                      suffixIcon: IconButton(
                          icon: const Icon(Icons.add),
                          onPressed: busy ? null : () => save()))),
            ]
          ])));
}
