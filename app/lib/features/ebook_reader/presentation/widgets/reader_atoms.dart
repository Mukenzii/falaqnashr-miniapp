import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/ui/app_icon.dart';

/// Dizayn kadri (390×844) → qurilma. Dizaynda status bar ~47px, pastki
/// "home indicator" ~34px; `top: 58px` kabi qiymatlar shu kadrga nisbatan.
class ReaderInsets {
  ReaderInsets._();

  static const double designStatusBar = 47;
  static const double designHomeIndicator = 34;

  /// Ekran tepasidan [y] (dizayn) → haqiqiy status bar balandligi bilan.
  static double top(BuildContext context, double y) =>
      math.max(0, MediaQuery.viewPaddingOf(context).top + y - designStatusBar);

  /// Ekran pastidan [y] (dizayn). Tizim paneli dizayndagidan baland bo'lsa
  /// (Android 3 tugmali navigatsiya) — yuqoriga suriladi, past bo'lsa —
  /// dizayndagi qiymat qoladi.
  static double bottom(BuildContext context, double y) => math.max(
    y,
    MediaQuery.viewPaddingOf(context).bottom + y - designHomeIndicator,
  );

  /// Gorizontal holatdagi kesik (notch) uchun yon bo'shliq.
  static double left(BuildContext context) =>
      MediaQuery.viewPaddingOf(context).left;
  static double right(BuildContext context) =>
      MediaQuery.viewPaddingOf(context).right;
}

/// 44x44 dumaloq ikonka tugmasi (dizayndagi `.iconBtn`) — rang aniq beriladi
/// (reader mavzusi), shuning uchun core `AppIconButton` emas.
class ReaderIconButton extends StatelessWidget {
  const ReaderIconButton({
    super.key,
    required this.icon,
    required this.color,
    required this.tooltip,
    required this.onTap,
    this.size = 44,
    this.iconSize = 24,
    this.strokeWidth = 1.8,
    this.background,
  });

  final AppIconData icon;
  final Color color;
  final String tooltip;
  final VoidCallback? onTap;
  final double size;
  final double iconSize;
  final double strokeWidth;
  final Color? background;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: tooltip,
      excludeSemantics: true,
      child: Tooltip(
        message: tooltip,
        excludeFromSemantics: true,
        child: Material(
          color: background ?? Colors.transparent,
          shape: const CircleBorder(),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: SizedBox(
              width: size,
              height: size,
              child: Center(
                child: AppIcon(
                  icon,
                  size: iconSize,
                  color: color,
                  strokeWidth: strokeWidth,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Bosiladigan yuza: [radius] bo'yicha to'lqin effekti, fon shaffof.
class ReaderTap extends StatelessWidget {
  const ReaderTap({
    super.key,
    required this.onTap,
    required this.child,
    this.radius = 14,
    this.color = Colors.transparent,
    this.onLongPress,
  });

  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final Widget child;
  final double radius;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(radius),
    );
    return Material(
      color: color,
      shape: shape,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        onLongPress: onLongPress,
        customBorder: shape,
        child: child,
      ),
    );
  }
}

/// Sheet tutqichi 40x5.
class ReaderGrab extends StatelessWidget {
  const ReaderGrab({super.key, required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) => Center(
    child: Container(
      width: 40,
      height: 5,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(999),
      ),
    ),
  );
}

/// Segmentli tanlov (ReaderSettings "Shrift/Qator oralig'i/Varaqlash",
/// ReaderSheets tablari): fon [background], 4px ichki bo'shliq, r14;
/// tanlangani [selectedBackground] r10 + yengil soya.
class ReaderSegmented<T> extends StatelessWidget {
  const ReaderSegmented({
    super.key,
    required this.values,
    required this.selected,
    required this.onChanged,
    required this.itemBuilder,
    required this.background,
    required this.selectedBackground,
    this.selectedShadow = const [],
    this.minHeight = 40,
    this.semanticLabelOf,
  });

  final List<T> values;
  final T selected;
  final ValueChanged<T> onChanged;

  /// (qiymat, tanlanganmi) → mazmun.
  final Widget Function(T value, bool selected) itemBuilder;
  final Color background;
  final Color selectedBackground;
  final List<BoxShadow> selectedShadow;
  final double minHeight;
  final String Function(T value)? semanticLabelOf;

  @override
  Widget build(BuildContext context) {
    final children = <Widget>[];
    for (var i = 0; i < values.length; i++) {
      final v = values[i];
      final sel = v == selected;
      if (i > 0) children.add(const SizedBox(width: 4));
      children.add(
        Expanded(
          child: Semantics(
            selected: sel,
            button: true,
            inMutuallyExclusiveGroup: true,
            label: semanticLabelOf?.call(v),
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => onChanged(v),
              child: AnimatedContainer(
                // Tanlov darhol almashadi (eski element so'nib "yonmasin").
                duration: Duration.zero,
                constraints: BoxConstraints(minHeight: minHeight),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: sel ? selectedBackground : Colors.transparent,
                  borderRadius: BorderRadius.circular(10),
                  boxShadow: sel ? selectedShadow : const [],
                ),
                child: itemBuilder(v, sel),
              ),
            ),
          ),
        ),
      );
    }
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(children: children),
    );
  }
}

/// "Bugun" / "Kecha" / "12-sentabr" (V2Quotes, Bookmarks).
String readerRelativeDate(BuildContext context, DateTime? date) {
  if (date == null) return '';
  final d = date.toLocal();
  final now = DateTime.now();
  final today = DateTime(now.year, now.month, now.day);
  final day = DateTime(d.year, d.month, d.day);
  final diff = today.difference(day).inDays;
  if (diff == 0) return LocaleKeys.v2reader_today.tr();
  if (diff == 1) return LocaleKeys.v2reader_yesterday.tr();
  try {
    return DateFormat(
      LocaleKeys.v2reader_date_pattern.tr(),
      context.locale.languageCode,
    ).format(d);
  } catch (_) {
    return DateFormat('dd.MM.yyyy').format(d);
  }
}
