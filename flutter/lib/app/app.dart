import 'package:material_ui/material_ui.dart';
import '../core/theme/portfolio_theme.dart';
import '../features/home/home_screen.dart';

class PortfolioApp extends StatelessWidget {
  const PortfolioApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Portfolio',
        debugShowCheckedModeBanner: false,
        theme: portfolioTheme(Brightness.light),
        darkTheme: portfolioTheme(Brightness.dark),
        themeMode: ThemeMode.system,
        home: const Home(),
      );
}
