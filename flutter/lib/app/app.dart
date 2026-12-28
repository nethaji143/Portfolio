import 'package:material_ui/material_ui.dart';
import '../features/home/home_screen.dart';

class PortfolioApp extends StatelessWidget {
  const PortfolioApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Portfolio',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff315949)),
      scaffoldBackgroundColor: const Color(0xfff3f5f2),
    ),
    home: const Home(),
  );
}
