import 'package:material_ui/material_ui.dart';
import '../../core/api_client.dart';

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
