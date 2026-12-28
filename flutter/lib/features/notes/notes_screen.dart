import 'package:material_ui/material_ui.dart';
import '../../core/widgets/app_shell.dart';
import '../../core/api_client.dart';
import 'note_editor_screen.dart';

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
                  if (error != null) ...[
                    const SizedBox(height: 12),
                    PortfolioErrorBanner(message: error!, onRetry: loadNotes),
                  ],
                  if (visible.isEmpty && error == null)
                    PortfolioEmptyState(
                      message: query.isEmpty
                          ? 'No notes yet. Write your first note.'
                          : 'No matching notes.',
                      icon: Icons.sticky_note_2_outlined,
                      actionLabel: 'New note',
                      onAction: () => openEditor(),
                    ),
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
