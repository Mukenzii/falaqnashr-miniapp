import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/widgets/mouse_tap_detector.dart';
import '../../domain/highlight_category.dart';
import '../v2_icons.dart';
import 'reader_theme.dart';

/// V2ReaderSelect — matn tanlanganda chiqadigan panel: 5 turkum
/// (Muhim · G'oya · Savol · Sevimli · Yodlash) | Nusxa · Ulashish.
///
/// Ekran chetlaridan 14px, tanlov ustida (sig'masa — ostida) va unga
/// qaragan uchburchak bilan. [anchors] — SelectableRegion bergan global
/// nuqtalar (overlay koordinatasi).
class ReaderSelectionToolbar extends StatelessWidget {
  const ReaderSelectionToolbar({
    super.key,
    required this.anchors,
    required this.palette,
    required this.onCategory,
    required this.onCopy,
    required this.onShare,
    this.copyAllowed = true,
  });

  final TextSelectionToolbarAnchors anchors;
  final ReaderPalette palette;
  final void Function(int categoryIndex) onCategory;
  final VoidCallback onCopy;
  final VoidCallback onShare;

  /// Tanlov nusxalash chegarasidan oshsa false — Nusxa/Ulashish xira.
  final bool copyAllowed;

  static const double _side = 14;
  static const double _maxWidth = 400;

  /// Uchburchak uchi panel chetidan qancha chiqadi (14px kvadrat 45°).
  static const double _arrow = 11;
  static const double _gap = 10;

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final pad = MediaQuery.paddingOf(context);
    final scale = MediaQuery.textScalerOf(context).scale(13) / 13;
    // padding 10 + doira 38 + 4 + yozuv 13 + padding 8 + chegara 2.
    final height = 10 + 38 + 4 + 13 * scale + 8 + 2;
    final width = math.min(
      size.width - _side * 2 - pad.left - pad.right,
      _maxWidth,
    );

    final primary = anchors.primaryAnchor;
    final secondary = anchors.secondaryAnchor ?? primary;
    final aboveTop = primary.dy - _gap - _arrow - height;
    final fitsAbove = aboveTop >= pad.top + 8;
    final top = fitsAbove ? aboveTop : secondary.dy + _gap + 12 + _arrow;
    final anchorX = fitsAbove ? primary.dx : secondary.dx;
    final minLeft = _side + pad.left;
    final maxLeft = math.max(minLeft, size.width - _side - pad.right - width);
    final left = (anchorX - width / 2).clamp(minLeft, maxLeft);
    final arrowX = (anchorX - left).clamp(22.0, width - 22.0);

    return Stack(
      children: [
        Positioned(
          left: left,
          top: top,
          width: width,
          child: MouseTapDetector.exclude(
            child: _Toolbar(
              palette: palette,
              arrowX: arrowX,
              arrowDown: fitsAbove,
              copyAllowed: copyAllowed,
              onCategory: onCategory,
              onCopy: onCopy,
              onShare: onShare,
            ),
          ),
        ),
      ],
    );
  }
}

class _Toolbar extends StatelessWidget {
  const _Toolbar({
    required this.palette,
    required this.arrowX,
    required this.arrowDown,
    required this.copyAllowed,
    required this.onCategory,
    required this.onCopy,
    required this.onShare,
  });

  final ReaderPalette palette;
  final double arrowX;
  final bool arrowDown;
  final bool copyAllowed;
  final void Function(int) onCategory;
  final VoidCallback onCopy;
  final VoidCallback onShare;

  @override
  Widget build(BuildContext context) {
    final p = palette;
    final side = BorderSide(color: p.toolLine);
    final arrow = Transform.rotate(
      angle: math.pi / 4,
      child: Container(
        width: 14,
        height: 14,
        decoration: BoxDecoration(
          color: p.tool,
          border: arrowDown
              ? Border(right: side, bottom: side)
              : Border(left: side, top: side),
        ),
      ),
    );
    final labelStyle = TextStyle(
      fontFamily: 'Inter',
      fontSize: 10.5,
      height: 13 / 10.5,
      fontWeight: FontWeight.w600,
      color: p.ink,
    );
    final copyOpacity = copyAllowed ? 1.0 : 0.4;

    return Semantics(
      container: true,
      label: LocaleKeys.v2reader_selection_toolbar.tr(),
      explicitChildNodes: true,
      child: Material(
        type: MaterialType.transparency,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Container(
              padding: const EdgeInsets.fromLTRB(8, 10, 8, 8),
              decoration: BoxDecoration(
                color: p.tool,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: p.toolLine),
                boxShadow: p.toolShadow,
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (var i = 0; i < HighlightCategory.all.length; i++)
                    _CategoryButton(
                      category: HighlightCategory.all[i],
                      labelStyle: labelStyle,
                      onTap: () => onCategory(i),
                    ),
                  Container(
                    width: 1,
                    height: 38 + 4 + 13 - 22,
                    margin: const EdgeInsets.only(top: 4, bottom: 18),
                    color: p.toolLine,
                  ),
                  Opacity(
                    opacity: copyOpacity,
                    child: _PlainButton(
                      icon: ReaderIcons.copy,
                      label: LocaleKeys.v2reader_copy.tr(),
                      semantic: LocaleKeys.v2reader_copy_action.tr(),
                      color: p.ink,
                      labelStyle: labelStyle,
                      onTap: onCopy,
                    ),
                  ),
                  Opacity(
                    opacity: copyOpacity,
                    child: _PlainButton(
                      icon: AppIcons.share,
                      label: LocaleKeys.v2reader_share.tr(),
                      semantic: LocaleKeys.v2reader_share.tr(),
                      color: p.ink,
                      labelStyle: labelStyle,
                      onTap: onShare,
                    ),
                  ),
                ],
              ),
            ),
            Positioned(
              left: arrowX - 7,
              bottom: arrowDown ? -8 : null,
              top: arrowDown ? null : -8,
              child: IgnorePointer(child: arrow),
            ),
          ],
        ),
      ),
    );
  }
}

class _CategoryButton extends StatelessWidget {
  const _CategoryButton({
    required this.category,
    required this.labelStyle,
    required this.onTap,
  });

  final HighlightCategory category;
  final TextStyle labelStyle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final name = category.labelKey.tr();
    return Semantics(
      button: true,
      label: LocaleKeys.v2reader_mark_as.tr(namedArgs: {'name': name}),
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: SizedBox(
          width: 46,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 38,
                height: 38,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: category.color,
                  shape: BoxShape.circle,
                ),
                child: AppIcon(
                  category.icon,
                  size: 20,
                  strokeWidth: 2,
                  color: category.fg,
                ),
              ),
              const SizedBox(height: 4),
              // uz yozuvlar sig'adi; ru/en uzunroq — kichrayadi.
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(name, maxLines: 1, style: labelStyle),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PlainButton extends StatelessWidget {
  const _PlainButton({
    required this.icon,
    required this.label,
    required this.semantic,
    required this.color,
    required this.labelStyle,
    required this.onTap,
  });

  final AppIconData icon;
  final String label;
  final String semantic;
  final Color color;
  final TextStyle labelStyle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: semantic,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: SizedBox(
          width: 44,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                width: 38,
                height: 38,
                child: Center(child: AppIcon(icon, size: 20, color: color)),
              ),
              const SizedBox(height: 4),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(label, maxLines: 1, style: labelStyle),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
