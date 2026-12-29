import 'package:flutter/foundation.dart'
    show kIsWeb, defaultTargetPlatform, TargetPlatform;
import 'package:material_ui/material_ui.dart';
import '../../core/widgets/app_shell.dart';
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
    this.register,
    this.google,
  });

  final TextEditingController server;
  final TextEditingController user;
  final TextEditingController password;
  final bool busy;
  final String? error;
  final VoidCallback onLogin;
  final VoidCallback? register, google;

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
                  Row(children: [
                    ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: Image.asset('assets/branding/portfolio-icon.png',
                            width: 38, height: 38)),
                    const SizedBox(width: 10),
                    Text('Portfolio',
                        style: Theme.of(context).textTheme.headlineMedium),
                  ]),
                  const SizedBox(height: 18),
                  Text('Your wealth,\nyour days.',
                      style: Theme.of(context).textTheme.displaySmall),
                  const SizedBox(height: 8),
                  Text('Plans, notes and family finance in one calm place.',
                      style: Theme.of(context).textTheme.bodySmall),
                  const SizedBox(height: 24),
                  formField(server, 'Private server URL', requiredField: true),
                  formField(user, 'Email or username', requiredField: true),
                  formField(password, 'Password',
                      secret: true, requiredField: true),
                  FilledButton(
                      onPressed: busy ? null : onLogin,
                      child: Text(busy ? 'Signing in…' : 'Sign in')),
                  if (register != null)
                    TextButton(
                        onPressed: busy ? null : register,
                        child: const Text('Create account')),
                  if (google != null &&
                      !kIsWeb &&
                      [TargetPlatform.iOS, TargetPlatform.android]
                          .contains(defaultTargetPlatform))
                    OutlinedButton(
                        onPressed: busy ? null : google,
                        child: const Text('Continue with Google')),
                  if (error != null) ...[
                    const SizedBox(height: 14),
                    PortfolioErrorBanner(message: error!)
                  ],
                ],
              ),
            ),
          ),
        ),
      );
}
