import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import 'listen_format.dart';

/// [ListenProgressBar]ni to'g'ridan-to'g'ri player notifier'lariga ulaydi:
/// pozitsiya har ~200ms yangilanadi, qayta chiziladigan faqat shu chiziq —
/// butun ekran emas.
class LiveListenProgressBar extends StatelessWidget {
  const LiveListenProgressBar({
    super.key,
    required this.listenable,
    required this.position,
    required this.duration,
    required this.buffered,
    required this.onSeek,
  });

  final Listenable listenable;
  final Duration Function() position;
  final Duration Function() duration;
  final Duration Function() buffered;
  final ValueChanged<Duration> onSeek;

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: ListenableBuilder(
        listenable: listenable,
        builder: (context, _) => ListenProgressBar(
          currentPosition: position(),
          totalDuration: duration(),
          bufferedPosition: buffered(),
          onSeek: onSeek,
        ),
      ),
    );
  }
}

/// Ijro chizig'i (Player.dc.html): 6px track, buferlangan qism
/// (primaryMuted), o'ynalgan qism (primary), 20px tutqich (primaryStrong +
/// 5px primarySoft halqa); ostida "0:16" va "−0:59" (13/18 · 600).
/// Gorizontal padding 24. Butun blok (48px) sudrash/bosish maydoni.
class ListenProgressBar extends StatefulWidget {
  const ListenProgressBar({
    super.key,
    required this.currentPosition,
    required this.totalDuration,
    this.bufferedPosition = Duration.zero,
    required this.onSeek,
  });

  final Duration currentPosition;
  final Duration totalDuration;

  /// Qayergacha yuklab (buferlab) bo'lingan.
  final Duration bufferedPosition;
  final ValueChanged<Duration> onSeek;

  @override
  State<ListenProgressBar> createState() => _ListenProgressBarState();
}

class _ListenProgressBarState extends State<ListenProgressBar> {
  /// Sudrab turganda chiziq shu ulushni ko'rsatadi; seek esa faqat qo'yib
  /// yuborilganda BIR marta chaqiriladi (aks holda sekundiga ~60 ta seek —
  /// online'da har biri yangi HTTP Range so'rovi).
  double? _drag;

  double get _totalMs => widget.totalDuration.inMilliseconds.toDouble();

  double _fraction(Offset local, double width) =>
      width <= 0 ? 0 : (local.dx / width).clamp(0.0, 1.0);

  void _seekTo(double fraction) {
    if (_totalMs <= 0) return;
    widget.onSeek(Duration(milliseconds: (fraction * _totalMs).round()));
  }

  void _nudge(Duration delta) {
    if (_totalMs <= 0) return;
    final target = widget.currentPosition + delta;
    final clamped = target < Duration.zero
        ? Duration.zero
        : (target > widget.totalDuration ? widget.totalDuration : target);
    widget.onSeek(clamped);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final total = _totalMs;
    final played = total > 0
        ? (widget.currentPosition.inMilliseconds / total).clamp(0.0, 1.0)
        : 0.0;
    final fraction = _drag ?? played;
    // Bufer hech qachon joriy pozitsiyadan orqada ko'rinmasin.
    final buffered = total > 0
        ? (widget.bufferedPosition.inMilliseconds / total).clamp(fraction, 1.0)
        : 0.0;
    final shown = Duration(milliseconds: (fraction * total).round());
    final left = widget.totalDuration - shown;

    final labelStyle = TextStyle(
      fontSize: 13,
      height: 18 / 13,
      fontWeight: FontWeight.w600,
      color: c.inkSoft,
      fontFeatures: const [FontFeature.tabularFigures()],
    );

    final totalLabel = ListenFormat.clock(widget.totalDuration);
    Duration around(Duration d) {
      final t = shown + d;
      if (t < Duration.zero) return Duration.zero;
      return t > widget.totalDuration ? widget.totalDuration : t;
    }

    return Semantics(
      slider: true,
      label: LocaleKeys.v2player_seek.tr(),
      value: '${ListenFormat.clock(shown)} / $totalLabel',
      increasedValue:
          '${ListenFormat.clock(around(const Duration(seconds: 30)))} / $totalLabel',
      decreasedValue:
          '${ListenFormat.clock(around(const Duration(seconds: -15)))} / $totalLabel',
      onIncrease: () => _nudge(const Duration(seconds: 30)),
      onDecrease: () => _nudge(const Duration(seconds: -15)),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final w = constraints.maxWidth;
            return GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTapUp: (d) => _seekTo(_fraction(d.localPosition, w)),
              onHorizontalDragStart: (d) =>
                  setState(() => _drag = _fraction(d.localPosition, w)),
              onHorizontalDragUpdate: (d) =>
                  setState(() => _drag = _fraction(d.localPosition, w)),
              onHorizontalDragEnd: (_) {
                final f = _drag;
                setState(() => _drag = null);
                if (f != null) _seekTo(f);
              },
              onHorizontalDragCancel: () => setState(() => _drag = null),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // margin 8 0 + 6px track.
                  SizedBox(
                    height: 22,
                    child: Stack(
                      clipBehavior: Clip.none,
                      children: [
                        _bar(0, 1, c.track),
                        _bar(0, buffered, c.primaryMuted),
                        _bar(0, fraction, c.primary),
                        Positioned(
                          left: w * fraction - 10,
                          top: 1,
                          width: 20,
                          height: 20,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              color: c.primaryStrong,
                              shape: BoxShape.circle,
                              boxShadow: [
                                BoxShadow(
                                  color: c.primarySoft,
                                  spreadRadius: 5,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(ListenFormat.clock(shown), style: labelStyle),
                      Text('−${ListenFormat.clock(left)}', style: labelStyle),
                    ],
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _bar(double from, double to, Color color) {
    return Positioned.fill(
      top: 8,
      bottom: 8,
      child: FractionallySizedBox(
        alignment: Alignment.centerLeft,
        widthFactor: (to - from).clamp(0.0, 1.0),
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(AppRadius.pill),
          ),
        ),
      ),
    );
  }
}
