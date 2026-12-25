import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';

// Obuna / to'lov / xaridlar ekranlari uchun umumiy bloklar. O'lchamlar
// dizayn CSS'idan 1:1 (px = dp).

/// Dizayn telefon ramkasidagi status bar balandligi (390x844 iPhone).
/// Dizayndagi `padding-top: 54px` = status bar + 7.
const double _designStatusBar = 47;

/// Dizayndagi yuqori padding (status bar bilan) → haqiqiy qurilma.
double subTopPadding(BuildContext context, double designTop) =>
    MediaQuery.paddingOf(context).top +
    math.max(0, designTop - _designStatusBar);

/// Pastga yopishgan blok paddingi: dizayn qiymati, lekin tizim paneli
/// (yoki suzuvchi navigatsiya) ostida qolmasin.
double subBottomPadding(BuildContext context, double designBottom) =>
    math.max(designBottom, MediaQuery.paddingOf(context).bottom + 8);

/// CSS'dagi kabi matn: `line-height` px'da, yarim interlinyaj tepa/pastga
/// teng taqsimlanadi.
TextStyle subText(
  double size, {
  double? height,
  FontWeight weight = FontWeight.w400,
  Color? color,
  double? letterSpacing,
  TextDecoration? decoration,
  Color? decorationColor,
}) {
  return TextStyle(
    fontFamily: 'Inter',
    fontSize: size,
    height: height == null ? null : height / size,
    leadingDistribution: TextLeadingDistribution.even,
    fontWeight: weight,
    color: color,
    letterSpacing: letterSpacing,
    decoration: decoration,
    decorationColor: decorationColor,
  );
}

/// Sahifa ildizi: fon + status bar ikonkalari rejimga mos.
class SubScaffold extends StatelessWidget {
  const SubScaffold({super.key, required this.body, this.background});

  final Widget body;
  final Color? background;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: c.isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: background ?? c.bg,
        resizeToAvoidBottomInset: false,
        body: body,
      ),
    );
  }
}

/// V2 sarlavha: 44px "Orqaga" + markazda sarlavha (17/22 · 700) + 44px joy.
/// `designTop` — dizayndagi yuqori padding (status bar bilan).
class SubHeader extends StatelessWidget {
  const SubHeader({
    super.key,
    required this.title,
    required this.backIcon,
    required this.backTooltip,
    this.onBack,
    this.designTop = 54,
    this.bottom = 6,
    this.gap = 4,
  });

  final String title;
  final AppIconData backIcon;
  final String backTooltip;
  final VoidCallback? onBack;
  final double designTop;
  final double bottom;
  final double gap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: EdgeInsets.fromLTRB(
        8,
        subTopPadding(context, designTop),
        8,
        bottom,
      ),
      child: Row(
        children: [
          AppIconButton(
            icon: backIcon,
            tooltip: backTooltip,
            onPressed: onBack ?? () => Navigator.of(context).maybePop(),
          ),
          SizedBox(width: gap),
          Expanded(
            child: Text(
              title,
              textAlign: TextAlign.center,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: subText(
                17,
                height: 22,
                weight: FontWeight.w700,
                color: c.ink,
              ),
            ),
          ),
          SizedBox(width: gap),
          const SizedBox(width: 44),
        ],
      ),
    );
  }
}

/// Pill tugma — AppButton'ning o'lchami boshqacha variantlari uchun
/// (obuna CTA 56/17, ikonkasi 18 bo'lgan btnP, kengligi kontentga teng btnP).
class SubPillButton extends StatefulWidget {
  const SubPillButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.iconSize = 18,
    this.minHeight = 52,
    this.fontSize = 16,
    this.horizontalPadding = 20,
    this.verticalPadding = 0,
    this.expand = true,
    this.loading = false,
    this.maxLines = 1,
  });

  final String label;
  final VoidCallback? onPressed;
  final AppIconData? icon;
  final double iconSize;
  final double minHeight;
  final double fontSize;
  final double horizontalPadding;
  final double verticalPadding;
  final bool expand;
  final bool loading;
  final int maxLines;

  @override
  State<SubPillButton> createState() => _SubPillButtonState();
}

class _SubPillButtonState extends State<SubPillButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final enabled = widget.onPressed != null && !widget.loading;
    var bg = _pressed ? c.primaryPressed : c.primaryStrong;
    var fg = c.onPrimary;
    if (!enabled && !widget.loading) {
      bg = c.surfaceSunken;
      fg = c.inkMuted;
    }
    final child = widget.loading
        ? SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(strokeWidth: 2.4, color: fg),
          )
        : Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (widget.icon != null) ...[
                AppIcon(widget.icon!, size: widget.iconSize, color: fg),
                const SizedBox(width: 8),
              ],
              Flexible(
                child: Text(
                  widget.label,
                  textAlign: TextAlign.center,
                  maxLines: widget.maxLines,
                  overflow: TextOverflow.ellipsis,
                  style: subText(
                    widget.fontSize,
                    weight: FontWeight.w700,
                    color: fg,
                  ),
                ),
              ),
            ],
          );
    return Semantics(
      button: true,
      enabled: enabled,
      label: widget.label,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: enabled ? (_) => setState(() => _pressed = true) : null,
        onTapUp: enabled ? (_) => setState(() => _pressed = false) : null,
        onTapCancel: enabled ? () => setState(() => _pressed = false) : null,
        onTap: enabled ? widget.onPressed : null,
        child: AnimatedContainer(
          duration: AppMotion.fast,
          constraints: BoxConstraints(minHeight: widget.minHeight),
          width: widget.expand ? double.infinity : null,
          padding: EdgeInsets.symmetric(
            horizontal: widget.horizontalPadding,
            vertical: widget.verticalPadding,
          ),
          alignment: widget.expand ? Alignment.center : null,
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
          ),
          child: child,
        ),
      ),
    );
  }
}

/// Pastga yopishgan panel (CTA): surface, tepada outline chizig'i, shadowUp.
class SubBottomBar extends StatelessWidget {
  const SubBottomBar({
    super.key,
    required this.children,
    this.designBottom = 28,
  });

  final List<Widget> children;
  final double designBottom;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      decoration: BoxDecoration(
        color: c.surface,
        border: Border(top: BorderSide(color: c.outline)),
        boxShadow: AppShadows.up(c.isDark),
      ),
      padding: EdgeInsets.fromLTRB(
        20,
        14,
        20,
        subBottomPadding(context, designBottom),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    );
  }
}

/// Tarif ikonkasi (yong'oqli kvadrat). [ring] — tashqi 2px halqa
/// (`box-shadow: 0 0 0 2px`).
class PlanIcon extends StatelessWidget {
  const PlanIcon({
    super.key,
    required this.size,
    required this.radius,
    this.ring,
    this.gold = false,
  });

  static const String asset = 'assets/images/premium_sheet.png';

  final double size;
  final double radius;
  final Color? ring;

  /// Gold tarifi: o'sha ko'k fonda to'q sariq yong'oq (ilovadagi boshqa
  /// yong'oqlar bilan bir xil rang). Silver — avvalgi oq yong'oqli rasm.
  final bool gold;

  /// `premium_sheet.png` foni (rasmdan o'lchangan ranglar).
  static const List<Color> _goldBg = [
    Color(0xFF000003),
    Color(0xFF010117),
    Color(0xFF041359),
    Color(0xFF044C93),
    Color(0xFF027FB3),
    Color(0xFF029FC6),
  ];

  @override
  Widget build(BuildContext context) {
    final image = ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: gold
          ? Container(
              width: size,
              height: size,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: _goldBg,
                  stops: [0.03, 0.25, 0.5, 0.7, 0.85, 0.97],
                ),
              ),
              alignment: Alignment.center,
              child: SvgPicture.asset(
                'assets/icons/premium.svg',
                width: size * 0.8,
                height: size * 0.7,
                fit: BoxFit.contain,
              ),
            )
          : Image.asset(
              asset,
              width: size,
              height: size,
              fit: BoxFit.cover,
              filterQuality: FilterQuality.medium,
            ),
    );
    if (ring == null) return image;
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
        boxShadow: [BoxShadow(color: ring!, spreadRadius: 2)],
      ),
      child: image,
    );
  }
}

/// Holat yorlig'i ("To'langan" / "O'tmadi"): pill, 11/16 · 700.
class SubStatusPill extends StatelessWidget {
  const SubStatusPill({
    super.key,
    required this.label,
    required this.background,
    required this.foreground,
  });

  final String label;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 1),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: subText(
          11,
          height: 16,
          weight: FontWeight.w700,
          color: foreground,
        ),
      ),
    );
  }
}

/// 1px uzuq chiziq (`border-bottom: 1px dashed`).
class DashedDivider extends StatelessWidget {
  const DashedDivider({super.key, required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 1,
    width: double.infinity,
    child: CustomPaint(painter: _DashPainter(color)),
  );
}

class _DashPainter extends CustomPainter {
  _DashPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = color;
    const dash = 3.0;
    const gap = 3.0;
    var x = 0.0;
    while (x < size.width) {
      canvas.drawRect(
        Rect.fromLTWH(x, 0, math.min(dash, size.width - x), size.height),
        paint,
      );
      x += dash + gap;
    }
  }

  @override
  bool shouldRepaint(_DashPainter old) => old.color != color;
}

/// Planshetda kontent juda kengayib ketmasin.
class SubMaxWidth extends StatelessWidget {
  const SubMaxWidth({super.key, required this.child, this.maxWidth = 560});

  final Widget child;
  final double maxWidth;

  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.topCenter,
    child: ConstrainedBox(
      constraints: BoxConstraints(maxWidth: maxWidth),
      child: child,
    ),
  );
}
