import 'package:family_portfolio/app/app.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  const serverUrl = String.fromEnvironment('TEST_SERVER_URL');
  const username = String.fromEnvironment('TEST_USER');
  const password = String.fromEnvironment('TEST_PASSWORD');

  testWidgets('signs in on device and loads portfolio home', (tester) async {
    expect(serverUrl, isNotEmpty, reason: 'Pass TEST_SERVER_URL with --dart-define');
    expect(username, isNotEmpty, reason: 'Pass TEST_USER with --dart-define');
    expect(password, isNotEmpty, reason: 'Pass TEST_PASSWORD with --dart-define');

    await tester.pumpWidget(const PortfolioApp());
    await tester.pumpAndSettle();

    expect(find.text('Portfolio'), findsOneWidget);
    expect(find.text('Sign in'), findsOneWidget);

    final fields = find.byType(TextField);
    expect(fields, findsNWidgets(3));
    await tester.enterText(fields.at(0), serverUrl);
    await tester.enterText(fields.at(1), username);
    await tester.enterText(fields.at(2), password);
    await tester.tap(find.text('Sign in'));

    final loaded = await _waitFor(tester, find.text('Quick add'), const Duration(seconds: 30));
    expect(loaded, isTrue, reason: 'Home screen did not load after sign in');
    expect(find.textContaining('NET WORTH'), findsOneWidget);

    await _openAndReturn(tester, 'Plan', 'Today');
    await _openAndReturn(tester, 'Money', 'Add record');
    await _openAndReturn(tester, 'Notes', 'New note');

    await tester.tap(find.text('More'));
    await tester.pumpAndSettle();
    expect(find.text('Family & members'), findsOneWidget);
    expect(find.text('Sign out'), findsOneWidget);
    await tester.tap(find.text('Sign out'));
    final signedOut = await _waitFor(tester, find.text('Sign in'), const Duration(seconds: 15));
    expect(signedOut, isTrue, reason: 'Sign out did not return to the login screen');
    expect(find.text('Quick add'), findsNothing);
  });
}

Future<void> _openAndReturn(WidgetTester tester, String destination, String marker) async {
  final navigation = find.byType(NavigationBar);
  expect(navigation, findsOneWidget);
  await tester.tap(find.descendant(of: navigation, matching: find.text(destination)));
  final opened = await _waitFor(tester, find.text(marker), const Duration(seconds: 20));
  expect(opened, isTrue, reason: '$destination screen did not load');
  await tester.tap(find.byTooltip('Back'));
  final returned = await _waitFor(tester, find.text('Quick add'), const Duration(seconds: 10));
  expect(returned, isTrue, reason: 'Did not return home from $destination');
}

Future<bool> _waitFor(WidgetTester tester, Finder finder, Duration timeout) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 500));
    if (finder.evaluate().isNotEmpty) return true;
  }
  await tester.pump();
  return finder.evaluate().isNotEmpty;
}
