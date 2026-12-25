import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/bloc/theme/theme_bloc.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import 'v2_kit.dart';

/// Joriy rejim nomi (profil menyusidagi izoh uchun).
String themeModeLabel(ThemeMode mode) => switch (mode) {
  ThemeMode.system => LocaleKeys.v2profile_mode_system.tr(),
  ThemeMode.light => LocaleKeys.v2profile_mode_light.tr(),
  ThemeMode.dark => LocaleKeys.v2profile_mode_dark.tr(),
};

/// V2Mode — "Ko'rinish rejimi" sheet'i. Tanlov "Saqlash" bilan qo'llanadi.
Future<void> showModeSheet(BuildContext context) async {
  final themeBloc = context.read<ThemeBloc>();
  final picked = await showProfileSheet<ThemeMode>(
    context,
    builder: (_) => ModeOptionsBody(
      initial: themeBloc.state.themeMode,
      onSave: (mode, ctx) => Navigator.of(ctx).pop(mode),
      showTitle: true,
    ),
  );
  if (picked != null && picked != themeBloc.state.themeMode) {
    themeBloc.add(ThemeModeChanged(picked));
  }
}

/// Rejim tanlash tarkibi — sheet va [ModePage] uchun umumiy.
class ModeOptionsBody extends StatefulWidget {
  const ModeOptionsBody({
    super.key,
    required this.initial,
    required this.onSave,
    this.showTitle = false,
  });

  final ThemeMode initial;
  final void Function(ThemeMode mode, BuildContext context) onSave;
  final bool showTitle;

  @override
  State<ModeOptionsBody> createState() => _ModeOptionsBodyState();
}

class _ModeOptionsBodyState extends State<ModeOptionsBody> {
  late ThemeMode _mode = widget.initial;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (widget.showTitle) ...[
            ProfileSheetTitle(
              title: LocaleKeys.v2profile_mode_title.tr(),
              closeTooltip: LocaleKeys.v2profile_close.tr(),
            ),
            const SizedBox(height: 16),
          ],
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final m in const [
                ThemeMode.system,
                ThemeMode.light,
                ThemeMode.dark,
              ]) ...[
                if (m != ThemeMode.system) const SizedBox(width: 10),
                Expanded(
                  child: _ModeCard(
                    mode: m,
                    selected: _mode == m,
                    onTap: () => setState(() => _mode = m),
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 16),
          Text(
            LocaleKeys.v2profile_mode_hint.tr(),
            style: TextStyle(fontSize: 13, height: 18 / 13, color: c.inkSoft),
          ),
          const SizedBox(height: 16),
          AppButton(
            label: LocaleKeys.v2profile_save.tr(),
            onPressed: () => widget.onSave(_mode, context),
          ),
        ],
      ),
    );
  }
}

class _ModeCard extends StatelessWidget {
  const _ModeCard({
    required this.mode,
    required this.selected,
    required this.onTap,
  });

  final ThemeMode mode;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      button: true,
      inMutuallyExclusiveGroup: true,
      checked: selected,
      label: themeModeLabel(mode),
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: AnimatedContainer(
          // Tanlov darhol almashadi (eski element so'nib "yonmasin").
          duration: Duration.zero,
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: selected ? c.primarySoft : c.surfaceSunken,
            borderRadius: BorderRadius.circular(AppRadius.lg),
          ),
          foregroundDecoration: selected
              ? BoxDecoration(
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                  border: Border.all(color: c.primary, width: 2),
                )
              : null,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _Preview(mode: mode),
              const SizedBox(height: 8),
              Text(
                themeModeLabel(mode),
                textAlign: TextAlign.center,
                maxLines: 2,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
              const SizedBox(height: 8),
              ProfileRadioDot(selected: selected),
            ],
          ),
        ),
      ),
    );
  }
}

/// Rejim miniatyurasi: yorug' / qorong'i sahifa sxemasi (96px).
class _Preview extends StatelessWidget {
  const _Preview({required this.mode});

  final ThemeMode mode;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    const light = AppPalette.light;
    const dark = AppPalette.dark;
    return Container(
      height: 96,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: c.border),
      ),
      child: switch (mode) {
        ThemeMode.system => const Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(child: _Sketch(palette: light, lines: 3)),
            Expanded(child: _Sketch(palette: dark, lines: 3)),
          ],
        ),
        ThemeMode.light => const _Sketch(palette: light, lines: 4),
        ThemeMode.dark => const _Sketch(palette: dark, lines: 4),
      },
    );
  }
}

class _Sketch extends StatelessWidget {
  const _Sketch({required this.palette, required this.lines});

  final AppPalette palette;
  final int lines;

  @override
  Widget build(BuildContext context) {
    final line = palette.isDark ? palette.surfaceElevated : palette.border;
    Widget bar(double factor, double h) => FractionallySizedBox(
      alignment: Alignment.centerLeft,
      widthFactor: factor,
      child: Container(
        height: h,
        decoration: BoxDecoration(
          color: line,
          borderRadius: BorderRadius.circular(4),
        ),
      ),
    );
    return ColoredBox(
      color: palette.bg,
      child: Padding(
        padding: const EdgeInsets.all(8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            bar(.7, 8),
            const SizedBox(height: 5),
            Container(
              height: 22,
              decoration: BoxDecoration(
                color: palette.primarySoft,
                borderRadius: BorderRadius.circular(6),
              ),
            ),
            const SizedBox(height: 5),
            bar(.5, 6),
            if (lines > 3) ...[const SizedBox(height: 5), bar(.8, 6)],
          ],
        ),
      ),
    );
  }
}
