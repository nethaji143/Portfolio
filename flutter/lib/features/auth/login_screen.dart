import 'package:material_ui/material_ui.dart';
import '../../core/widgets/form_fields.dart';

class LoginScreen extends StatelessWidget {
  const LoginScreen({
    super.key,
    required this.server,
    required this.user,
    required this.password,
    required this.busy,
    required this.error,
    required this.onLogin,
  });

  final TextEditingController server;
  final TextEditingController user;
  final TextEditingController password;
  final bool busy;
  final String? error;
  final VoidCallback onLogin;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: SingleChildScrollView(
        child: Container(
          constraints: const BoxConstraints(maxWidth: 420),
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('◈ Portfolio', style: Theme.of(context).textTheme.headlineMedium),
              const Text('Private family finance'),
              const SizedBox(height: 24),
              formField(server, 'Private server URL', requiredField: true),
              formField(user, 'Username', requiredField: true),
              formField(password, 'Password', secret: true, requiredField: true),
              FilledButton(onPressed: busy ? null : onLogin, child: Text(busy ? 'Signing in…' : 'Sign in')),
              if (error != null) Text(error!),
            ],
          ),
        ),
      ),
    ),
  );
}
