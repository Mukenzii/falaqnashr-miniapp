import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../../core/localization/locale_keys.g.dart';
import '../../../../../core/theme/app_palette.dart';
import '../../../../../core/theme/app_tokens.dart';
import '../../../../../core/ui/app_button.dart';
import '../../../../../core/ui/app_icon.dart';
import '../../../../../core/widgets/book_cover.dart';
import '../../../../ebook_listen/presentation/widgets/listen_format.dart';
import '../../v2_icons.dart';

// "3 · Kitob va muallif" (V2Book*, V2Author, V2Reviews, V2ReviewWrite)
// ekranlari uchun umumiy bo'laklar. O'lchamlar dizayndagi CSS px'dan 1:1.

/// Sarlavha tepasidagi bo'shliq: dizayndagi 54px = status bar (47) + 7.
double v2HeaderTop(BuildContext context) =>
    MediaQuery.paddingOf(context).top + 7;

/// Sarlavha balandligi (padding 54/6 + 44 tugma).
double v2HeaderHeight(BuildContext context) => v2HeaderTop(context) + 44 + 6;

/// Ekran sarlavhasi: `padding:54px 8px 6px; gap:4px` — chapda tugma,
/// markazda nom (17/22·700) va ixtiyoriy izoh (12/18), o'ngda amallar.
class V2PageHeader extends StatelessWidget {
  const V2PageHeader({
    super.key,
    this.leadingIcon = V2Icons.back,
    this.leadingTooltip,
    this.onLeading,
    this.title,
    this.subtitle,
    this.actions = const [],
    this.titleOpacity = 1,
  });

  final AppIconData leadingIcon;
  final String? leadingTooltip;
  final VoidCallback? onLeading;
  final String? title;
  final String? subtitle;

  /// Har biri 44px. Bo'sh bo'lsa — o'ngda 44px joy (nom markazda tursin).
  final List<Widget> actions;
  final double titleOpacity;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: EdgeInsets.fromLTRB(8, v2HeaderTop(context), 8, 6),
      child: Row(
        children: [
          AppIconButton(
            icon: leadingIcon,
            tooltip: leadingTooltip ?? LocaleKeys.v2book_back.tr(),
            onPressed: onLeading ?? () => Navigator.of(context).maybePop(),
          ),
          const SizedBox(width: 4),
          Expanded(
            child: Opacity(
              opacity: titleOpacity,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (title != null && title!.isNotEmpty)
                    Text(
                      title!,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 17,
                        height: 22 / 17,
                        fontWeight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                  if (subtitle != null && subtitle!.isNotEmpty)
                    Text(
                      subtitle!,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                      style: v2Cap(c, size: 12),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(width: 4),
          if (actions.isEmpty)
            const SizedBox(width: 44, height: 44)
          else
            Row(mainAxisSize: MainAxisSize.min, children: actions),
        ],
      ),
    );
  }
}

/// `.cap` — 13/18 inkSoft (o'lcham berilsa, satr balandligi 18 qoladi).
TextStyle v2Cap(AppPalette c, {double size = 13}) => TextStyle(
  fontSize: size,
  height: 18 / size,
  fontWeight: FontWeight.w400,
  color: c.inkSoft,
);

/// `.over` — 11/14·700, +0.05em.
TextStyle v2Over(AppPalette c) => TextStyle(
  fontSize: 11,
  height: 14 / 11,
  fontWeight: FontWeight.w700,
  letterSpacing: 0.55,
  color: c.inkMuted,
);

/// Bo'lim sarlavhasi (`.h2` 18px, satr 26) + o'ngda ixtiyoriy havola.
class V2SectionTitle extends StatelessWidget {
  const V2SectionTitle({
    super.key,
    required this.title,
    this.action,
    this.onAction,
  });

  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 18,
              height: 26 / 18,
              fontWeight: FontWeight.w700,
              color: c.ink,
            ),
          ),
        ),
        if (action != null)
          V2Link(label: action!, onTap: onAction),
      ],
    );
  }
}

/// Matnli havola: 14/600 primary ("Barchasi").
class V2Link extends StatelessWidget {
  const V2Link({super.key, required this.label, this.onTap, this.size = 14});

  final String label;
  final VoidCallback? onTap;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Text(
            label,
            style: TextStyle(
              fontSize: size,
              fontWeight: FontWeight.w600,
              color: context.c.primary,
            ),
          ),
        ),
      ),
    );
  }
}

/// Yulduzlar qatori: [filled] tasi gold, qolgani track (V2Reviews).
class V2Stars extends StatelessWidget {
  const V2Stars({
    super.key,
    required this.filled,
    this.count = 5,
    this.size = 14,
    this.gap = 0,
  });

  final int filled;
  final int count;
  final double size;
  final double gap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 0; i < count; i++) ...[
          if (i > 0 && gap > 0) SizedBox(width: gap),
          AppIcon(
            V2Icons.star,
            size: size,
            color: i < filled ? c.gold : c.track,
          ),
        ],
      ],
    );
  }
}

/// Dumaloq avatar: rasm bo'lsa rasm, aks holda bosh harflar.
class V2Avatar extends StatelessWidget {
  const V2Avatar({
    super.key,
    required this.name,
    required this.size,
    this.photoUrl,
    this.background,
    this.foreground,
    this.fontSize,
    this.fontWeight = FontWeight.w800,
  });

  final String name;
  final double size;
  final String? photoUrl;
  final Color? background;
  final Color? foreground;
  final double? fontSize;
  final FontWeight fontWeight;

  static String initials(String name) {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return '';
    final first = parts.first.characters.first;
    if (parts.length == 1) return first.toUpperCase();
    return (first + parts[1].characters.first).toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final url = photoUrl;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: background ?? c.primarySoft,
        shape: BoxShape.circle,
      ),
      clipBehavior: Clip.antiAlias,
      alignment: Alignment.center,
      child: url != null && url.startsWith('http')
          ? BookCover(source: url, width: size, height: size, radius: 0)
          : Text(
              initials(name),
              maxLines: 1,
              style: TextStyle(
                fontSize: fontSize ?? 16,
                fontWeight: fontWeight,
                color: foreground ?? c.primary,
              ),
            ),
    );
  }
}

/// Muqova: yumaloq burchak + (light'da) soya. [BookCover] radiusni
/// ScreenUtil bilan masshtablagani uchun burchakni o'zimiz kesamiz.
class V2Cover extends StatelessWidget {
  const V2Cover({
    super.key,
    required this.url,
    required this.width,
    required this.height,
    required this.radius,
    this.shadow = const [],
  });

  final String? url;
  final double width;
  final double height;
  final double radius;
  final List<BoxShadow> shadow;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
        boxShadow: shadow,
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: BookCover(
          source: url ?? '',
          width: width,
          height: height,
          radius: 0,
        ),
      ),
    );
  }
}

/// Pill tugma — [AppButton] ifodalay olmaydigan variantlar uchun (ikki
/// qatorli CTA, "Gold'ga o'tish" accent, chegarali ghost, kvadrat ikonka).
class V2PillButton extends StatefulWidget {
  const V2PillButton({
    super.key,
    required this.onPressed,
    required this.background,
    required this.foreground,
    this.label,
    this.subtitle,
    this.icon,
    this.iconSize = 20,
    this.pressedBackground,
    this.border,
    this.minHeight = 52,
    this.width,
    this.padding = const EdgeInsets.symmetric(horizontal: 20),
    this.fontSize = 16,
    this.fontWeight = FontWeight.w700,
    this.loading = false,
    this.semanticLabel,
    this.child,
  });

  final VoidCallback? onPressed;
  final Color background;
  final Color foreground;
  final String? label;

  /// Ikkinchi qator (12/16·600, 80% shaffoflik) — "54-betdan".
  final String? subtitle;
  final AppIconData? icon;
  final double iconSize;
  final Color? pressedBackground;
  final BorderSide? border;
  final double minHeight;
  final double? width;
  final EdgeInsets padding;
  final double fontSize;
  final FontWeight fontWeight;
  final bool loading;
  final String? semanticLabel;

  /// Berilsa — label/ikonka o'rniga chiziladi.
  final Widget? child;

  @override
  State<V2PillButton> createState() => _V2PillButtonState();
}

class _V2PillButtonState extends State<V2PillButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final w = widget;
    final enabled = w.onPressed != null && !w.loading;
    final bg = _pressed && enabled
        ? (w.pressedBackground ??
              Color.alphaBlend(
                w.foreground.withValues(alpha: .08),
                w.background,
              ))
        : w.background;

    Widget content;
    if (w.loading) {
      content = SizedBox(
        width: 22,
        height: 22,
        child: CircularProgressIndicator(strokeWidth: 2.4, color: w.foreground),
      );
    } else if (w.child != null) {
      content = w.child!;
    } else {
      final titleRow = Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (w.icon != null)
            AppIcon(w.icon!, size: w.iconSize, color: w.foreground),
          if (w.icon != null && w.label != null) const SizedBox(width: 8),
          if (w.label != null)
            Flexible(
              child: Text(
                w.label!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: w.fontSize,
                  height: 20 / 16,
                  fontWeight: w.fontWeight,
                  color: w.foreground,
                ),
              ),
            ),
        ],
      );
      content = w.subtitle == null
          ? titleRow
          : Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                titleRow,
                Text(
                  w.subtitle!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12,
                    height: 16 / 12,
                    fontWeight: FontWeight.w600,
                    color: w.foreground.withValues(alpha: .8),
                  ),
                ),
              ],
            );
    }

    return Semantics(
      button: true,
      enabled: enabled,
      label: w.semanticLabel,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: enabled ? (_) => setState(() => _pressed = true) : null,
        onTapUp: enabled ? (_) => setState(() => _pressed = false) : null,
        onTapCancel: enabled ? () => setState(() => _pressed = false) : null,
        onTap: enabled ? w.onPressed : null,
        child: AnimatedContainer(
          duration: AppMotion.fast,
          width: w.width,
          constraints: BoxConstraints(minHeight: w.minHeight),
          padding: w.padding,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
            border: w.border == null ? null : Border.fromBorderSide(w.border!),
          ),
          child: content,
        ),
      ),
    );
  }
}

/// Pastki qotirilgan panel: `padding:14px 20px 30px; surface; outline
/// chegara; shadowUp`. Tizim paneli (home indicator) 30 dan katta bo'lsa
/// o'shancha joy qoldiriladi.
class V2BottomBar extends StatelessWidget {
  const V2BottomBar({super.key, required this.children, this.compact = false});

  final List<Widget> children;

  /// Klaviatura ochiq — pastki 30px o'rniga 14px.
  final bool compact;

  static double heightFor(BuildContext context, {double button = 52}) =>
      14 + button + bottomPad(context) + 1;

  static double bottomPad(BuildContext context) =>
      math.max(30, MediaQuery.viewPaddingOf(context).bottom);

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: EdgeInsets.fromLTRB(20, 14, 20, compact ? 14 : bottomPad(context)),
      decoration: BoxDecoration(
        color: c.surface,
        border: Border(top: BorderSide(color: c.outline)),
        boxShadow: AppShadows.up(c.isDark),
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 640),
          child: Row(
            children: [
              for (var i = 0; i < children.length; i++) ...[
                if (i > 0) const SizedBox(width: 10),
                children[i],
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// `**qalin**` va `##accent##` belgilarini TextSpan'larga ajratadi
/// (tarjimalarda so'z tartibi tilga qarab o'zgargani uchun).
List<InlineSpan> v2Markup(
  String text, {
  required TextStyle bold,
  required TextStyle accent,
}) {
  final spans = <InlineSpan>[];
  final re = RegExp(r'\*\*(.+?)\*\*|##(.+?)##');
  var last = 0;
  for (final m in re.allMatches(text)) {
    if (m.start > last) spans.add(TextSpan(text: text.substring(last, m.start)));
    if (m.group(1) != null) {
      spans.add(TextSpan(text: m.group(1), style: bold));
    } else {
      spans.add(TextSpan(text: m.group(2), style: accent));
    }
    last = m.end;
  }
  if (last < text.length) spans.add(TextSpan(text: text.substring(last)));
  return spans;
}

// ── Formatlash ────────────────────────────────────────────────────────────

/// 4.76 → "4.76", 4.8 → "4.8", 5 → "5.0".
String v2Rating(double v) {
  var s = v.toStringAsFixed(2);
  if (s.endsWith('0')) s = s.substring(0, s.length - 1);
  return s;
}

/// Stat va format tanlagich: aniq vaqt, pleyer bilan bir xil yozuvda —
/// 27600 s → "7 soat 40 daq", 24 s → "24 son" (ilgari "7 s 40 d" / "1 d").
String v2DurationShort(int seconds) => ListenFormat.exact(seconds);

/// 21480 s → "5 soat 58 daqiqa".
String v2DurationLong(int seconds) {
  final h = seconds ~/ 3600;
  final m = (seconds % 3600) ~/ 60;
  if (h > 0 && m > 0) {
    return LocaleKeys.v2book_dur_long_hm.tr(args: ['$h', '$m']);
  }
  if (h > 0) return LocaleKeys.v2book_dur_long_h.tr(args: ['$h']);
  // Bir daqiqadan qisqa — "1 daqiqa" emas, aniq soniya.
  if (m == 0) return ListenFormat.exact(seconds);
  return LocaleKeys.v2book_dur_long_m.tr(args: ['$m']);
}

/// Pozitsiya: 492 s → "08:12", 3725 s → "1:02:05".
String v2Clock(int seconds) {
  final s = math.max(0, seconds);
  final h = s ~/ 3600;
  final m = (s % 3600) ~/ 60;
  final sec = s % 60;
  String two(int v) => v.toString().padLeft(2, '0');
  return h > 0 ? '$h:${two(m)}:${two(sec)}' : '${two(m)}:${two(sec)}';
}

/// E-kitobni o'qish vaqti taxmini: backend `estimatedReadingMinutes`
/// bermaydi (BACKEND_API §3.17 — B), shuning uchun bosma bet sonidan
/// (~1.2 daqiqa/bet) hisoblanadi.
const double kMinutesPerPage = 1.2;

int? v2ReadingMinutes(int? pageCount) =>
    (pageCount == null || pageCount <= 0) ? null : (pageCount * kMinutesPerPage).round();

/// 374 daq → "6 soat", 40 → "40 daq".
String v2ReadingTime(int minutes) {
  if (minutes >= 60) {
    return LocaleKeys.v2book_hours_n.tr(args: ['${(minutes / 60).round()}']);
  }
  return LocaleKeys.v2book_minutes_n.tr(args: ['${math.max(1, minutes)}']);
}

/// "3 kun oldin" kabi nisbiy sana.
String v2RelativeTime(DateTime? date, {DateTime? now}) {
  if (date == null) return '';
  final diff = (now ?? DateTime.now()).difference(date.toLocal());
  if (diff.inMinutes < 1) return LocaleKeys.v2review_just_now.tr();
  if (diff.inMinutes < 60) {
    return LocaleKeys.v2review_min_ago.plural(diff.inMinutes);
  }
  if (diff.inHours < 24) return LocaleKeys.v2review_hour_ago.plural(diff.inHours);
  final days = diff.inDays;
  if (days < 7) return LocaleKeys.v2review_day_ago.plural(days);
  if (days < 30) return LocaleKeys.v2review_week_ago.plural(days ~/ 7);
  if (days < 365) return LocaleKeys.v2review_month_ago.plural(days ~/ 30);
  return LocaleKeys.v2review_year_ago.plural(days ~/ 365);
}
