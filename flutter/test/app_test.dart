import 'package:family_portfolio/app/app.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('shows sign in screen', (tester) async {
    await tester.pumpWidget(const PortfolioApp());
    expect(find.text('Portfolio'), findsOneWidget);
    expect(find.text('Your wealth,\nyour days.'), findsOneWidget);
    expect(find.text('Sign in'), findsOneWidget);
    expect(find.text('Create account'), findsOneWidget);
  });
}
