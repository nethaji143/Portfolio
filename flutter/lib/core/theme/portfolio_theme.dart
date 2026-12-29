import 'package:material_ui/material_ui.dart';

/// Shared Portfolio design tokens.
///
/// Mirrors the web CSS variables in
/// `backend/src/main/resources/static/life.css` and `docs/UI-Design.md`.
/// Display type is Newsreader with a Georgia/platform-serif fallback;
/// UI type is Inter with platform fallbacks. Bundle the font files under
/// `flutter/assets/fonts` to make rendering identical on every platform.
abstract final class PortfolioTokens {
  // Light theme
  static const bg = Color(0xFFFDFBF7);
  static const card = Color(0xFFFFFFFF);
  static const ink = Color(0xFF2A2623);
  static const muted = Color(0xFF6E645C);
  static const line = Color(0xFFEEE6DC);
  static const soft = Color(0xFFF6F1EA);
  static const accent = Color(0xFFD98E4A);
  static const good = Color(0xFF6F8A66);
  static const bad = Color(0xFFB44A3A);
  static const water = Color(0xFF8FB8CC);

  // Dark theme
  static const darkBg = Color(0xFF1C1A18);
  static const darkCard = Color(0xFF262320);
  static const darkInk = Color(0xFFF3EEE7);
  static const darkMuted = Color(0xFFB3A89D);
  static const darkLine = Color(0xFF3A3530);
  static const darkSoft = Color(0xFF312D29);
  static const darkAccent = Color(0xFFE2A05E);
  static const darkGood = Color(0xFFA8BFA0);
  static const darkBad = Color(0xFFD98A7A);

  static const displayFont = 'Newsreader';
  static const displayFallback = ['Georgia', 'Noto Serif Tamil', 'serif'];
  static const uiFont = 'Inter';
  static const uiFallback = ['Noto Sans Tamil', 'sans-serif'];

  static const cardRadius = 24.0;
  static const controlRadius = 14.0;
  static const pagePadding = 16.0;
  static const minTouchTarget = 44.0;
}

ThemeData portfolioTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final scheme = ColorScheme(
    brightness: brightness,
    primary: dark ? PortfolioTokens.darkInk : PortfolioTokens.ink,
    onPrimary: dark ? PortfolioTokens.darkBg : PortfolioTokens.bg,
    secondary: dark ? PortfolioTokens.darkAccent : PortfolioTokens.accent,
    onSecondary: Colors.white,
    error: dark ? PortfolioTokens.darkBad : PortfolioTokens.bad,
    onError: Colors.white,
    surface: dark ? PortfolioTokens.darkCard : PortfolioTokens.card,
    onSurface: dark ? PortfolioTokens.darkInk : PortfolioTokens.ink,
    surfaceContainerHighest:
        dark ? PortfolioTokens.darkSoft : PortfolioTokens.soft,
    onSurfaceVariant: dark ? PortfolioTokens.darkMuted : PortfolioTokens.muted,
    outline: dark ? PortfolioTokens.darkLine : PortfolioTokens.line,
  );
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor:
        dark ? PortfolioTokens.darkBg : PortfolioTokens.bg,
    fontFamily: PortfolioTokens.uiFont,
    fontFamilyFallback: PortfolioTokens.uiFallback,
  );
  TextStyle display(double size) => TextStyle(
        fontFamily: PortfolioTokens.displayFont,
        fontFamilyFallback: PortfolioTokens.displayFallback,
        fontSize: size,
        fontWeight: FontWeight.w600,
        height: 1.15,
        color: scheme.onSurface,
      );
  return base.copyWith(
    textTheme: base.textTheme.copyWith(
      displaySmall: display(36),
      headlineMedium: display(28),
      titleLarge: display(21),
      titleMedium: display(16),
      bodyLarge: TextStyle(fontSize: 15, height: 1.5, color: scheme.onSurface),
      bodyMedium: TextStyle(fontSize: 14, height: 1.45, color: scheme.onSurface),
      bodySmall: TextStyle(
        fontSize: 13,
        height: 1.4,
        color: scheme.onSurfaceVariant,
      ),
    ),
    cardTheme: CardThemeData(
      color: scheme.surface,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(PortfolioTokens.cardRadius),
        side: BorderSide(color: scheme.outline),
      ),
      margin: EdgeInsets.zero,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(0, 52),
        shape: RoundedRectangleBorder(
          borderRadius:
              BorderRadius.circular(PortfolioTokens.controlRadius),
        ),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, PortfolioTokens.minTouchTarget),
        side: BorderSide(color: scheme.outline),
        shape: RoundedRectangleBorder(
          borderRadius:
              BorderRadius.circular(PortfolioTokens.controlRadius),
        ),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surface,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(PortfolioTokens.controlRadius),
        borderSide: BorderSide(color: scheme.outline),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(PortfolioTokens.controlRadius),
        borderSide: BorderSide(color: scheme.outline),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(PortfolioTokens.controlRadius),
        borderSide: BorderSide(color: scheme.secondary, width: 2),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: scheme.surface,
      indicatorColor: scheme.surfaceContainerHighest,
      labelTextStyle: WidgetStatePropertyAll(
        TextStyle(fontSize: 12, color: scheme.onSurface),
      ),
    ),
    navigationRailTheme: NavigationRailThemeData(
      backgroundColor: scheme.surface,
      indicatorColor: scheme.surfaceContainerHighest,
      labelType: NavigationRailLabelType.all,
    ),
    dividerTheme: DividerThemeData(color: scheme.outline, thickness: 1),
  );
}
