import 'dart:math' as math;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/widgets.dart';

import '../utils/responsive.dart';

/// Web (Telegram Mini App) build only: keeps the phone design's proportions in
/// a window that is shorter than a phone screen.
///
/// The screens are drawn for a phone (393x852, about 760 of it usable). A Mini
/// App gets the same width but less height, because Telegram's own header and
/// bars take part of the screen. Text and controls have fixed sizes, so in the
/// shorter window they crowd out everything flexible (pictures, hero cards).
///
/// This lays the app out on a virtual screen that is tall enough and scales
/// the result down to the real window: text, spacing and pictures shrink
/// together, exactly as the same screen looks on a phone. It adds and changes
/// no widget. On a phone build, and in a window that is tall enough, it does
/// nothing.
class MiniAppViewport extends StatelessWidget {
  const MiniAppViewport({super.key, required this.child});

  final Widget child;

  /// Usable height of the phone design (852 minus status bar and home bar).
  static const double _designContentHeight = 760;

  /// Never scale below this: smaller text stops being readable.
  static const double _minScale = 0.72;

  /// How much the app is scaled down for a window of [screen] size (1 = none).
  static double scaleFor(Size screen) {
    if (!kIsWeb) return 1;
    if (screen.width <= 0 || screen.height <= 0) return 1;
    // Wide windows (tablet, desktop full screen) use the app's own tablet
    // layout, which already handles a short height.
    if (screen.width >= Responsive.tabletBreakpoint) return 1;
    if (screen.height >= _designContentHeight) return 1;
    return math.max(screen.height / _designContentHeight, _minScale);
  }

  /// ScreenUtil `designSize` for a window of [screen] size, so that `.w`, `.h`
  /// and `.sp` give the values they would give on the virtual screen.
  static Size designSizeFor(Size screen) {
    final k = scaleFor(screen);
    if (k == 1) return Responsive.designSizeFor(screen);
    final virtual = screen / k;
    final base = Responsive.designSizeFor(virtual);
    final widthFactor = virtual.width / base.width;
    // ScreenUtil (split-screen mode) never counts a height below 700.
    final heightFactor = math.max(virtual.height, 700) / base.height;
    return Size(
      screen.width / widthFactor,
      math.max(screen.height, 700) / heightFactor,
    );
  }

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final k = scaleFor(mq.size);
    if (k == 1) return child;
    final virtual = mq.size / k;
    return FittedBox(
      fit: BoxFit.fill,
      alignment: Alignment.topLeft,
      child: SizedBox(
        width: virtual.width,
        height: virtual.height,
        child: MediaQuery(
          data: mq.copyWith(
            size: virtual,
            devicePixelRatio: mq.devicePixelRatio * k,
            padding: mq.padding / k,
            viewPadding: mq.viewPadding / k,
            viewInsets: mq.viewInsets / k,
            systemGestureInsets: mq.systemGestureInsets / k,
          ),
          child: child,
        ),
      ),
    );
  }
}
