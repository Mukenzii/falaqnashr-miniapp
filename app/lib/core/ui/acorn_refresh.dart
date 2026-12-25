import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';

import '../../features/gamification/presentation/widgets/gamification_atoms.dart';
import '../localization/locale_keys.g.dart';
import '../theme/app_palette.dart';
import '../theme/app_tokens.dart';

/// V2Refresh: tortib yangilash indikatori — 44px doira (surface, outline,
/// shadowFloat), ichida yong'oq va aylanuvchi yoy + "Yangilanmoqda…".
/// [CupertinoSliverRefreshControl.builder] sifatida ham, [AcornRefresh]
/// ichida ham ishlatiladi.
class AcornRefreshIndicator extends StatelessWidget {
  const AcornRefreshIndicator({
    super.key,
    required this.mode,
    required this.pulledExtent,
    required this.triggerDistance,
    this.showLabel = true,
  });

  /// "Yangilanmoqda…" yozuvi. Ustki (overlay) rejimda yo'q — u kontent
  /// ustiga tushib o'qilmay qolardi, doiraning o'zi yetarli.
  final bool showLabel;

  /// Indikator bloki balandligi: doira 44 + 6 + matn 15.
  static const double _blockHeight = 65;

  /// Yangilanish paytida kontent shuncha pastda turadi.
  static const double extent = 76;
  static const double trigger = 100;

  static Widget builder(
    BuildContext context,
    RefreshIndicatorMode mode,
    double pulledExtent,
    double refreshTriggerPullDistance,
    double refreshIndicatorExtent,
  ) => AcornRefreshIndicator(
    mode: mode,
    pulledExtent: pulledExtent,
    triggerDistance: refreshTriggerPullDistance,
  );

  final RefreshIndicatorMode mode;
  final double pulledExtent;
  final double triggerDistance;

  @override
  Widget build(BuildContext context) {
    if (mode == RefreshIndicatorMode.inactive || pulledExtent <= 0) {
      return const SizedBox.shrink();
    }
    final c = context.c;
    final progress = (pulledExtent / triggerDistance).clamp(0.0, 1.0);
    final spinning =
        mode == RefreshIndicatorMode.refresh ||
        mode == RefreshIndicatorMode.armed;
    return ClipRect(
      child: Stack(
        clipBehavior: Clip.hardEdge,
        children: [
          Positioned(
            left: 0,
            right: 0,
            // Pastki chetga yopishadi (2px).
            bottom: 2,
            height: _blockHeight,
            child: Opacity(
              opacity: spinning ? 1 : progress,
              child: Column(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: c.surface,
                      shape: BoxShape.circle,
                      border: Border.all(color: c.outline),
                      boxShadow: AppShadows.float(c.isDark),
                    ),
                    child: Stack(
                      clipBehavior: Clip.none,
                      alignment: Alignment.center,
                      children: [
                        Positioned(
                          left: -1,
                          top: -1,
                          right: -1,
                          bottom: -1,
                          child: _Spinner(
                            spinning: spinning,
                            progress: progress,
                            color: c.primary,
                          ),
                        ),
                        const AcornIcon(size: 20),
                      ],
                    ),
                  ),
                  const SizedBox(height: 6),
                  if (spinning && showLabel)
                    Text(
                      LocaleKeys.v2home_refreshing.tr(),
                      maxLines: 1,
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 12,
                        height: 15 / 12,
                        fontWeight: FontWeight.w600,
                        color: c.inkSoft,
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// [RefreshIndicator] o'rnini bosadi: istalgan scroll ro'yxatini o'raydi va
/// tepadan tortilganda yong'oqli indikatorni ko'rsatadi.
///
/// Kontent joyidan SURILMAYDI (egasi qarori, 2026-10-31): yong'oqli doira
/// ekran ustida tushib keladi va yangilanish tugaguncha shu yerda turadi.
/// Android (clamping): tortish `OverscrollNotification` orqali keladi.
/// Ichki ro'yxat `AlwaysScrollableScrollPhysics` (yoki clamping) bo'lishi
/// kerak — qisqa ro'yxatda ham tortib bo'lsin.
class AcornRefresh extends StatefulWidget {
  const AcornRefresh({
    super.key,
    required this.onRefresh,
    required this.child,
    this.edgeOffset = 0,
  });

  final Future<void> Function() onRefresh;
  final Widget child;

  /// Indikator tepadan shuncha pastda boshlanadi (status bar / header).
  final double edgeOffset;

  @override
  State<AcornRefresh> createState() => _AcornRefreshState();
}

class _AcornRefreshState extends State<AcornRefresh>
    with SingleTickerProviderStateMixin {
  static const double _trigger = AcornRefreshIndicator.trigger;
  static const double _hold = AcornRefreshIndicator.extent;

  /// Biz surgan masofa (clamping rejimi va yangilanish paytida).
  double _extent = 0;

  /// Ro'yxatning o'zi egilgan masofa (bouncing rejimi).
  double _bounce = 0;
  bool _dragging = false;
  bool _refreshing = false;

  late final AnimationController _settle =
      AnimationController.unbounded(vsync: this)..addListener(() {
        setState(() => _extent = math.max(0, _settle.value));
      });

  @override
  void dispose() {
    _settle.dispose();
    super.dispose();
  }

  void _animateTo(double target) {
    _settle.value = _extent;
    _settle.animateTo(
      target,
      duration: AppMotion.base,
      curve: Curves.easeOutCubic,
    );
  }

  Future<void> _start() async {
    if (_refreshing) return;
    setState(() => _refreshing = true);
    _animateTo(_hold);
    try {
      await widget.onRefresh();
    } catch (e, st) {
      // `_start` kutilmasdan chaqiriladi — xato "unhandled" bo'lib qolmasin;
      // sahifa xatoni o'z holatida ko'rsatadi.
      debugPrint('[AcornRefresh] onRefresh xatosi: $e\n$st');
    } finally {
      if (mounted) {
        setState(() => _refreshing = false);
        _animateTo(0);
      }
    }
  }

  void _release() {
    if (_refreshing) return;
    if (math.max(_extent, _bounce) >= _trigger) {
      _start();
    } else if (_extent > 0) {
      _animateTo(0);
    }
  }

  bool _onScroll(ScrollNotification n) {
    if (n.depth != 0 || n.metrics.axis != Axis.vertical) return false;

    if (n is ScrollStartNotification) {
      _dragging = n.dragDetails != null;
    } else if (n is OverscrollNotification) {
      // Clamping: tepada pastga tortish.
      if (!_refreshing &&
          n.dragDetails != null &&
          n.overscroll < 0 &&
          n.metrics.pixels <= n.metrics.minScrollExtent) {
        _settle.stop();
        setState(() {
          _extent = math.min(_extent - n.overscroll * .5, _trigger * 1.6);
        });
      }
    } else if (n is ScrollUpdateNotification) {
      final dragging = n.dragDetails != null;
      final over = n.metrics.minScrollExtent - n.metrics.pixels;
      final bounce = over > 0 ? over : 0.0;
      if (bounce != _bounce) setState(() => _bounce = bounce);
      // Bouncing: barmoq qo'yib yuborildi.
      if (_dragging && !dragging && _bounce >= _trigger) _start();
      // Clamping: tortilgandan keyin yana yuqoriga surilsa — kamaytiramiz.
      final delta = n.scrollDelta ?? 0;
      if (!_refreshing && dragging && _extent > 0 && delta > 0) {
        setState(() => _extent = math.max(0, _extent - delta));
      }
      _dragging = dragging;
    } else if (n is ScrollEndNotification) {
      _dragging = false;
      _release();
    }
    return false;
  }

  RefreshIndicatorMode get _mode {
    if (_refreshing) return RefreshIndicatorMode.refresh;
    final pulled = math.max(_extent, _bounce);
    if (pulled <= 0) return RefreshIndicatorMode.inactive;
    return pulled >= _trigger
        ? RefreshIndicatorMode.armed
        : RefreshIndicatorMode.drag;
  }

  @override
  Widget build(BuildContext context) {
    final shown = math.max(_extent, _bounce);
    return Stack(
      children: [
        NotificationListener<ScrollNotification>(
          onNotification: _onScroll,
          child: widget.child,
        ),
        if (shown > 0)
          Positioned(
            top: widget.edgeOffset,
            left: 0,
            right: 0,
            height: shown,
            child: IgnorePointer(
              child: AcornRefreshIndicator(
                mode: _mode,
                pulledExtent: shown,
                triggerDistance: _trigger,
                showLabel: false,
              ),
            ),
          ),
      ],
    );
  }
}

class _Spinner extends StatefulWidget {
  const _Spinner({
    required this.spinning,
    required this.progress,
    required this.color,
  });

  final bool spinning;
  final double progress;
  final Color color;

  @override
  State<_Spinner> createState() => _SpinnerState();
}

class _SpinnerState extends State<_Spinner>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 1),
  );

  @override
  void initState() {
    super.initState();
    if (widget.spinning) _c.repeat();
  }

  @override
  void didUpdateWidget(covariant _Spinner old) {
    super.didUpdateWidget(old);
    if (widget.spinning && !_c.isAnimating) _c.repeat();
    if (!widget.spinning && _c.isAnimating) _c.stop();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // Aylanish faqat qayta chizadi (repaint: _c) — har kadrda vidjet
    // qayta qurilmaydi.
    return RepaintBoundary(
      child: CustomPaint(
        painter: _ArcPainter(
          color: widget.color,
          // Tortish paytida yoy uzunligi tortishga mos o'sadi.
          fraction: widget.spinning ? 1 : widget.progress,
          spin: widget.spinning ? _c : null,
          staticRotation: widget.progress * 1.5 * math.pi,
        ),
      ),
    );
  }
}

/// r=18, chiziq 3, `stroke-dasharray: 40 113` (≈127° yoy).
class _ArcPainter extends CustomPainter {
  _ArcPainter({
    required this.color,
    required this.fraction,
    required this.spin,
    required this.staticRotation,
  }) : super(repaint: spin);

  final Color color;
  final double fraction;

  /// Aylanayotganda — burchak shu animatsiyadan (0..1 → 0..2π).
  final Animation<double>? spin;

  /// Tortish paytidagi burchak.
  final double staticRotation;

  double get _rotation =>
      spin != null ? spin!.value * 2 * math.pi : staticRotation;

  @override
  void paint(Canvas canvas, Size size) {
    const r = 18.0;
    final sweep = (40 / (2 * math.pi * r)) * 2 * math.pi * fraction;
    if (sweep <= 0) return;
    canvas.drawArc(
      Rect.fromCircle(center: size.center(Offset.zero), radius: r),
      _rotation,
      sweep,
      false,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..strokeCap = StrokeCap.round,
    );
  }

  @override
  bool shouldRepaint(_ArcPainter old) =>
      old.fraction != fraction ||
      old.spin != spin ||
      old.staticRotation != staticRotation ||
      old.color != color;
}
