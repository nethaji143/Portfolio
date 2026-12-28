import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import '../theme/portfolio_theme.dart';

/// Lightweight charts drawn with CustomPaint — no chart dependency.
/// Values come from existing finance APIs; nothing is invented here.

class PortfolioBarChart extends StatelessWidget {
  const PortfolioBarChart({
    super.key,
    required this.title,
    required this.series,
    this.height = 140,
  });

  final String title;

  /// (label, value, colour) triples.
  final List<(String, double, Color)> series;
  final double height;

  @override
  Widget build(BuildContext context) {
    final maxValue = series.fold<double>(
      0,
      (m, s) => math.max(m, s.$2.abs()),
    );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title.toUpperCase(),
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    letterSpacing: 1.4,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
            ),
            const SizedBox(height: 14),
            SizedBox(
              height: height,
              child: series.isEmpty || maxValue == 0
                  ? const Center(child: Text('No chart data yet'))
                  : Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        for (final s in series)
                          Expanded(
                            child: Padding(
                              padding:
                                  const EdgeInsets.symmetric(horizontal: 5),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.end,
                                children: [
                                  Container(
                                    height: math.max(
                                      6,
                                      height * 0.72 * s.$2.abs() / maxValue,
                                    ),
                                    decoration: BoxDecoration(
                                      color: s.$3,
                                      borderRadius: BorderRadius.circular(7),
                                    ),
                                  ),
                                  const SizedBox(height: 7),
                                  Text(
                                    s.$1,
                                    style: const TextStyle(fontSize: 11),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class PortfolioDonutChart extends StatelessWidget {
  const PortfolioDonutChart({
    super.key,
    required this.title,
    required this.slices,
    this.size = 132,
  });

  final String title;

  /// (label, value, colour) triples.
  final List<(String, double, Color)> slices;
  final double size;

  @override
  Widget build(BuildContext context) {
    final total = slices.fold<double>(0, (sum, s) => sum + s.$2.abs());
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title.toUpperCase(),
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    letterSpacing: 1.4,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
            ),
            const SizedBox(height: 14),
            if (total == 0)
              const Text('No chart data yet')
            else
              Row(
                children: [
                  SizedBox(
                    width: size,
                    height: size,
                    child: CustomPaint(
                      painter: _DonutPainter(slices, total),
                    ),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (final s in slices)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 3),
                            child: Row(
                              children: [
                                Container(
                                  width: 10,
                                  height: 10,
                                  decoration: BoxDecoration(
                                    color: s.$3,
                                    borderRadius: BorderRadius.circular(3),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(child: Text(s.$1)),
                                Text(
                                  '${(s.$2.abs() / total * 100).round()}%',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _DonutPainter extends CustomPainter {
  _DonutPainter(this.slices, this.total);
  final List<(String, double, Color)> slices;
  final double total;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    var start = -math.pi / 2;
    for (final s in slices) {
      final sweep = s.$2.abs() / total * math.pi * 2;
      canvas.drawArc(
        rect.deflate(9),
        start,
        sweep,
        false,
        Paint()
          ..color = s.$3
          ..style = PaintingStyle.stroke
          ..strokeWidth = 18,
      );
      start += sweep;
    }
  }

  @override
  bool shouldRepaint(_DonutPainter old) =>
      old.slices != slices || old.total != total;
}

/// Palette for chart series, from the shared tokens.
const portfolioChartColours = [
  PortfolioTokens.accent,
  Color(0xFF8DB6C8),
  PortfolioTokens.good,
  Color(0xFFD9A0A6),
  Color(0xFFC58B69),
  Color(0xFFB6A58F),
];
