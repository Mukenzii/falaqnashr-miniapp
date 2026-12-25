import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import '../../../../core/theme/app_palette.dart';

/// Dizayndagi `.sk` animatsiyasi: har bir blok o'z foni bo'ylab 400px kenglikdagi
/// `surfaceSunken → skHi → surfaceSunken` gradientini 1.4s da (linear, cheksiz)
/// −200px → 200px ga suradi. Bitta [V2Shimmer] ichidagi barcha [SkBox]lar
/// bitta kontrollerdan foydalanadi (har kadrda faqat bo'yash, rebuild yo'q).
class V2Shimmer extends StatefulWidget {
  const V2Shimmer({super.key, required this.child});

  final Widget child;

  @override
  State<V2Shimmer> createState() => _V2ShimmerState();
}

class _V2ShimmerState extends State<V2Shimmer>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1400),
  )..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      _ShimmerScope(animation: _c, child: widget.child);
}

class _ShimmerScope extends InheritedWidget {
  const _ShimmerScope({required this.animation, required super.child});

  final Animation<double> animation;

  static Animation<double>? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<_ShimmerScope>()?.animation;

  @override
  bool updateShouldNotify(_ShimmerScope old) => old.animation != animation;
}

/// Skeleton bloki. [width] berilmasa — mavjud kenglikni egallaydi.
class SkBox extends StatelessWidget {
  const SkBox({super.key, this.width, required this.height, this.radius = 6});

  /// Doira (avatar) uchun.
  const SkBox.circle({super.key, required double size})
    : width = size,
      height = size,
      radius = 999;

  final double? width;
  final double height;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final anim =
        _ShimmerScope.maybeOf(context) ?? const AlwaysStoppedAnimation(0.0);
    return CustomPaint(
      painter: _SkPainter(
        animation: anim,
        base: c.surfaceSunken,
        highlight: c.skeletonHi,
        radius: radius,
      ),
      child: SizedBox(width: width ?? double.infinity, height: height),
    );
  }
}

class _SkPainter extends CustomPainter {
  _SkPainter({
    required this.animation,
    required this.base,
    required this.highlight,
    required this.radius,
  }) : super(repaint: animation);

  final Animation<double> animation;
  final Color base;
  final Color highlight;
  final double radius;

  static const double _band = 400;

  @override
  void paint(Canvas canvas, Size size) {
    final x0 = -_band / 2 + _band * animation.value;
    final shader = ui.Gradient.linear(
      Offset(x0, 0),
      Offset(x0 + _band, 0),
      [base, highlight, base],
      const [0, .5, 1],
      TileMode.repeated,
    );
    final r = radius.clamp(0, size.shortestSide / 2).toDouble();
    canvas.drawRRect(
      RRect.fromRectAndRadius(Offset.zero & size, Radius.circular(r)),
      Paint()..shader = shader,
    );
  }

  @override
  bool shouldRepaint(_SkPainter old) =>
      old.base != base || old.highlight != highlight || old.radius != radius;
}
