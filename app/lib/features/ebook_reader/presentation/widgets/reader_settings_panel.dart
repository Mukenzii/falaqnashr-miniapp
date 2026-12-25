import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/ui/app_icon.dart';
import '../v2_icons.dart';
import 'reader_atoms.dart';
import 'reader_theme.dart';

/// V2ReaderSettings — "Ko'rinish" paneli (scrim'siz: sahifa orqada jonli
/// o'zgaradi). Mavzu · Shrift · Shrift o'lchami · Qator oralig'i · Varaqlash.
class ReaderSettingsPanel extends StatelessWidget {
  const ReaderSettingsPanel({
    super.key,
    required this.settings,
    required this.onChanged,
  });

  final ReaderSettings settings;
  final ValueChanged<ReaderSettings> onChanged;

  static const _themes = [
    (ReaderTheme.white, Color(0xFFFFFFFF), Color(0xFF1C1F26)),
    (ReaderTheme.sepia, Color(0xFFFAF6E8), Color(0xFF4A3C31)),
    (ReaderTheme.grey, Color(0xFF38404E), Color(0xFFE4E7EC)),
    (ReaderTheme.black, Color(0xFF0F1115), Color(0xFFC9CED8)),
  ];

  String _themeName(ReaderTheme t) => switch (t) {
    ReaderTheme.white => LocaleKeys.v2reader_theme_white.tr(),
    ReaderTheme.sepia => LocaleKeys.v2reader_theme_sepia.tr(),
    ReaderTheme.grey => LocaleKeys.v2reader_theme_grey.tr(),
    ReaderTheme.black => LocaleKeys.v2reader_theme_night.tr(),
  };

  @override
  Widget build(BuildContext context) {
    final p = ReaderPalette.of(settings.theme);
    final labelStyle = TextStyle(
      fontFamily: 'Inter',
      fontSize: 13,
      height: 16 / 13,
      fontWeight: FontWeight.w600,
      color: p.soft,
    );

    return Semantics(
      container: true,
      explicitChildNodes: true,
      label: LocaleKeys.v2reader_appearance.tr(),
      child: Container(
        padding: EdgeInsets.fromLTRB(
          20 + ReaderInsets.left(context),
          10,
          20 + ReaderInsets.right(context),
          ReaderInsets.bottom(context, 28),
        ),
        decoration: BoxDecoration(
          color: p.bar,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
          border: Border(top: BorderSide(color: p.line)),
          boxShadow: p.barShadow,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ReaderGrab(color: p.line),
            const SizedBox(height: 18),
            Text(
              LocaleKeys.v2reader_appearance.tr(),
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 18,
                height: 24 / 18,
                fontWeight: FontWeight.w700,
                color: p.ink,
              ),
            ),
            const SizedBox(height: 18),
            // ── Mavzu ────────────────────────────────────────────────────
            Row(
              children: [
                for (var i = 0; i < _themes.length; i++) ...[
                  if (i > 0) const SizedBox(width: 8),
                  Expanded(
                    child: _ThemeSwatch(
                      palette: p,
                      label: _themeName(_themes[i].$1),
                      bg: _themes[i].$2,
                      fg: _themes[i].$3,
                      selected: settings.theme == _themes[i].$1,
                      onTap: () =>
                          onChanged(settings.copyWith(theme: _themes[i].$1)),
                    ),
                  ),
                ],
              ],
            ),
            const SizedBox(height: 18),
            // ── Shrift ───────────────────────────────────────────────────
            Text(LocaleKeys.v2reader_font.tr(), style: labelStyle),
            const SizedBox(height: 8),
            ReaderSegmented<ReaderFontFamily>(
              values: ReaderFontFamily.values,
              selected: settings.family,
              minHeight: 44,
              background: p.chip,
              selectedBackground: p.sel,
              selectedShadow: p.selShadow,
              semanticLabelOf: (f) => f.family,
              onChanged: (f) => onChanged(settings.copyWith(family: f)),
              itemBuilder: (f, sel) => Text(
                f.family,
                style: TextStyle(
                  fontFamily: f.family,
                  fontSize: f == ReaderFontFamily.tinos ? 18 : 17,
                  height: 22 / 18,
                  fontWeight: f == ReaderFontFamily.tinos
                      ? FontWeight.w700
                      : FontWeight.w600,
                  color: sel ? p.ink : p.soft,
                ),
              ),
            ),
            const SizedBox(height: 18),
            // ── Shrift o'lchami ──────────────────────────────────────────
            Row(
              children: [
                Expanded(
                  child: Text(
                    LocaleKeys.v2reader_font_size.tr(),
                    style: labelStyle,
                  ),
                ),
                Text(
                  '${settings.fontSize}',
                  style: labelStyle.copyWith(color: p.ink),
                ),
              ],
            ),
            const SizedBox(height: 8),
            _FontSizeRow(
              palette: p,
              settings: settings,
              onChanged: (size) => onChanged(settings.copyWith(fontSize: size)),
            ),
            const SizedBox(height: 18),
            // ── Qator oralig'i · Varaqlash ───────────────────────────────
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        LocaleKeys.v2reader_line_spacing.tr(),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: labelStyle,
                      ),
                      const SizedBox(height: 8),
                      ReaderSegmented<ReaderLineSpacing>(
                        values: ReaderLineSpacing.values,
                        selected: settings.spacing,
                        background: p.chip,
                        selectedBackground: p.sel,
                        selectedShadow: p.selShadow,
                        semanticLabelOf: (s) => switch (s) {
                          ReaderLineSpacing.dense =>
                            LocaleKeys.v2reader_spacing_dense.tr(),
                          ReaderLineSpacing.normal =>
                            LocaleKeys.v2reader_spacing_normal.tr(),
                          ReaderLineSpacing.wide =>
                            LocaleKeys.v2reader_spacing_wide.tr(),
                        },
                        onChanged: (s) =>
                            onChanged(settings.copyWith(spacing: s)),
                        itemBuilder: (s, sel) => AppIcon(
                          switch (s) {
                            ReaderLineSpacing.dense => ReaderIcons.lineDense,
                            ReaderLineSpacing.normal => ReaderIcons.lineNormal,
                            ReaderLineSpacing.wide => ReaderIcons.lineWide,
                          },
                          size: 20,
                          color: sel ? p.ink : p.soft,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        LocaleKeys.v2reader_flow.tr(),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: labelStyle,
                      ),
                      const SizedBox(height: 8),
                      ReaderSegmented<ReaderFlow>(
                        values: ReaderFlow.values,
                        selected: settings.flow,
                        background: p.chip,
                        selectedBackground: p.sel,
                        selectedShadow: p.selShadow,
                        onChanged: (f) => onChanged(settings.copyWith(flow: f)),
                        itemBuilder: (f, sel) => Text(
                          f == ReaderFlow.paged
                              ? LocaleKeys.v2reader_flow_paged.tr()
                              : LocaleKeys.v2reader_flow_scroll.tr(),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: 'Inter',
                            fontSize: 13,
                            height: 16 / 13,
                            fontWeight: FontWeight.w600,
                            color: sel ? p.ink : p.soft,
                          ),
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

class _ThemeSwatch extends StatelessWidget {
  const _ThemeSwatch({
    required this.palette,
    required this.label,
    required this.bg,
    required this.fg,
    required this.selected,
    required this.onTap,
  });

  final ReaderPalette palette;
  final String label;
  final Color bg;
  final Color fg;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final p = palette;
    return Semantics(
      button: true,
      selected: selected,
      inMutuallyExclusiveGroup: true,
      label: label,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AnimatedContainer(
              // Tanlov darhol almashadi (eski element so'nib "yonmasin").
              duration: Duration.zero,
              width: 60,
              height: 60,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: bg,
                borderRadius: BorderRadius.circular(18),
                // Tanlangan: 0 0 0 2px rBar, 0 0 0 4.5px rPrimary.
                // Aks holda: inset 0 0 0 1px rgba(127,127,127,.35).
                border: selected
                    ? null
                    : Border.all(color: const Color(0x597F7F7F)),
                boxShadow: selected
                    ? [
                        BoxShadow(color: p.primary, spreadRadius: 4.5),
                        BoxShadow(color: p.bar, spreadRadius: 2),
                      ]
                    : const [],
              ),
              child: Text(
                'Aa',
                style: TextStyle(
                  fontFamily: 'Tinos',
                  fontSize: 22,
                  height: 1,
                  fontWeight: FontWeight.w700,
                  color: fg,
                ),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 12,
                height: 16 / 12,
                fontWeight: FontWeight.w600,
                color: p.ink,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// "A —●— A": kichraytirish/kattalashtirish tugmalari va slayder (14–25).
/// Slayder sudralganda raqam jonli o'zgaradi, matn esa qo'yib yuborilganda
/// (qayta sahifalash og'ir).
class _FontSizeRow extends StatefulWidget {
  const _FontSizeRow({
    required this.palette,
    required this.settings,
    required this.onChanged,
  });

  final ReaderPalette palette;
  final ReaderSettings settings;
  final ValueChanged<int> onChanged;

  @override
  State<_FontSizeRow> createState() => _FontSizeRowState();
}

class _FontSizeRowState extends State<_FontSizeRow> {
  double? _drag; // 0..1

  int get _size => widget.settings.fontSize;

  int _sizeAt(double f) =>
      (ReaderSettings.minFontSize +
              f * (ReaderSettings.maxFontSize - ReaderSettings.minFontSize))
          .round();

  void _update(double dx, double width) {
    if (width <= 0) return;
    setState(() => _drag = (dx / width).clamp(0.0, 1.0));
  }

  void _commit() {
    final f = _drag;
    setState(() => _drag = null);
    if (f == null) return;
    final size = _sizeAt(f);
    if (size != _size) widget.onChanged(size);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.palette;
    final fraction = _drag ?? widget.settings.fontSizeFraction;
    Widget stepButton(String tooltip, double fontSize, int delta) {
      final next = _size + delta;
      final enabled =
          next >= ReaderSettings.minFontSize &&
          next <= ReaderSettings.maxFontSize;
      return Semantics(
        button: true,
        enabled: enabled,
        label: tooltip,
        excludeSemantics: true,
        child: Material(
          color: p.chip,
          shape: const CircleBorder(),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: enabled ? () => widget.onChanged(next) : null,
            child: SizedBox(
              width: 44,
              height: 44,
              child: Center(
                child: Text(
                  'A',
                  style: TextStyle(
                    fontFamily: 'Tinos',
                    fontSize: fontSize,
                    height: 1,
                    fontWeight: FontWeight.w700,
                    color: enabled ? p.ink : p.soft,
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }

    return Row(
      children: [
        stepButton(LocaleKeys.v2reader_font_smaller.tr(), 15, -1),
        const SizedBox(width: 12),
        Expanded(
          child: LayoutBuilder(
            builder: (context, c) {
              final w = c.maxWidth;
              return Semantics(
                slider: true,
                label: LocaleKeys.v2reader_font_size.tr(),
                value: '${_drag == null ? _size : _sizeAt(fraction)}',
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onHorizontalDragStart: (d) => _update(d.localPosition.dx, w),
                  onHorizontalDragUpdate: (d) => _update(d.localPosition.dx, w),
                  onHorizontalDragEnd: (_) => _commit(),
                  onHorizontalDragCancel: () => setState(() => _drag = null),
                  onTapUp: (d) {
                    _update(d.localPosition.dx, w);
                    _commit();
                  },
                  child: SizedBox(
                    height: 44,
                    child: Stack(
                      clipBehavior: Clip.none,
                      children: [
                        Positioned(
                          left: 0,
                          right: 0,
                          top: 20,
                          height: 4,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              color: p.track,
                              borderRadius: BorderRadius.circular(999),
                            ),
                          ),
                        ),
                        Positioned(
                          left: 0,
                          top: 20,
                          height: 4,
                          width: w * fraction,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              color: p.primary,
                              borderRadius: BorderRadius.circular(999),
                            ),
                          ),
                        ),
                        Positioned(
                          left: w * fraction - 11,
                          top: 11,
                          width: 22,
                          height: 22,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              color: p.primary,
                              shape: BoxShape.circle,
                              boxShadow: [
                                BoxShadow(color: p.bar, spreadRadius: 4),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(width: 12),
        stepButton(LocaleKeys.v2reader_font_larger.tr(), 23, 1),
      ],
    );
  }
}
