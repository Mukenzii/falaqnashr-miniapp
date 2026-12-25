import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';

/// Yong'oq — oltin yaltiroq yong'oq (`premium_acorn.svg`), hamma joyda bir xil.
///
/// [size] — kvadrat joy. Kichik o'lchamda (< [sparkleMinSize]) faqat
/// yong'oqning o'zi chiziladi: atrofdagi yulduzchalar 16–24 px da chang
/// bo'lib ko'rinadi. Kattada — to'liq rasm yulduzchalari bilan.
class AcornIcon extends StatelessWidget {
  const AcornIcon({super.key, this.size = 20, this.sparkles});

  final double size;

  /// Yulduzchalarni majburlash; `null` — o'lchamga qarab.
  final bool? sparkles;

  static const String asset = 'assets/images/v2/premium_acorn.svg';
  static const double sparkleMinSize = 40;

  // SVG o'lchami (viewBox 1196x1024) va undagi yong'oq tanasi chegarasi.
  static const double _w = 1196, _h = 1024;
  static const double _bodyL = 281, _bodyT = 17, _bodyW = 642, _bodyH = 994;

  @override
  Widget build(BuildContext context) {
    if (sparkles ?? size >= sparkleMinSize) {
      return SvgPicture.asset(
        asset,
        width: size,
        height: size,
        fit: BoxFit.contain,
      );
    }
    // Faqat tana: tanani balandlik bo'yicha joyga sig'dirib, qolganini kesamiz.
    final k = size / _bodyH;
    return SizedBox.square(
      dimension: size,
      child: Center(
        child: ClipRect(
          child: SizedBox(
            width: _bodyW * k,
            height: size,
            child: Stack(
              clipBehavior: Clip.hardEdge,
              children: [
                Positioned(
                  left: -_bodyL * k,
                  top: -_bodyT * k,
                  width: _w * k,
                  height: _h * k,
                  child: SvgPicture.asset(asset, fit: BoxFit.fill),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Gamification "atom" pill (Components: 36h, accentSoft, 15/700).
class _GamPill extends StatelessWidget {
  const _GamPill({
    required this.leading,
    required this.label,
    this.bg,
    this.fg,
  });

  final Widget? leading;
  final String label;
  final Color? bg;
  final Color? fg;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      constraints: const BoxConstraints(minHeight: 36),
      padding: EdgeInsets.fromLTRB(leading == null ? 12 : 8, 6, 12, 6),
      decoration: BoxDecoration(
        color: bg ?? c.accentSoft,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (leading != null) ...[leading!, const SizedBox(width: 6)],
          Text(
            label,
            style: TextStyle(
              fontSize: 15,
              height: 20 / 15,
              fontWeight: FontWeight.w700,
              color: fg ?? c.ink,
            ),
          ),
        ],
      ),
    );
  }
}

/// "🌰 1 240".
class AcornPill extends StatelessWidget {
  const AcornPill({super.key, required this.acorns});

  final int acorns;

  @override
  Widget build(BuildContext context) =>
      _GamPill(leading: const AcornIcon(), label: formatThousands(acorns));
}

/// "🔥 7 kun".
class StreakPill extends StatelessWidget {
  const StreakPill({super.key, required this.days, this.suffix = 'kun'});

  final int days;
  final String suffix;

  @override
  Widget build(BuildContext context) => _GamPill(
    leading: AppIcon(AppIcons.flame, size: 20, color: context.c.accent),
    label: '$days $suffix',
  );
}

/// "2-daraja · Kitobxon" (primarySoft).
class LevelPill extends StatelessWidget {
  const LevelPill({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) => _GamPill(
    leading: null,
    label: label,
    bg: context.c.primarySoft,
    fg: context.c.primary,
  );
}

/// 1240 → "1 240" (dizayndagi bo'shliqli format).
String formatThousands(int v) {
  final s = v.abs().toString();
  final b = StringBuffer(v < 0 ? '-' : '');
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) b.write(' ');
    b.write(s[i]);
  }
  return b.toString();
}
