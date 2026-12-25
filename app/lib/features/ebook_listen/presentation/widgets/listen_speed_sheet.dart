import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/services/audio_player_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import 'listen_format.dart';
import 'listen_sheet.dart';

/// "Tinglash tezligi" sheet'i (V2Speed). Tezlik darhol qo'llanadi
/// ([AudioPlayerService.setSpeed]); "Tayyor" faqat yopadi.
Future<void> showListenSpeedSheet(BuildContext context) {
  return showListenSheet<void>(
    context,
    builder: (_) => const ListenSpeedSheet(),
  );
}

class ListenSpeedSheet extends StatelessWidget {
  const ListenSpeedSheet({super.key});

  static const double min = 0.5;
  static const double max = 2.0;

  /// −/+ tugmalari qadami (1.1 → 1.2).
  static const double step = 0.1;

  /// Slayder 0.05 ga yaxlitlanadi.
  static const double snap = 0.05;

  static const List<double> presets = [0.75, 1.0, 1.25, 1.5, 1.75, 2.0];

  static double _clamp(double v) =>
      ((v.clamp(min, max)) * 100).roundToDouble() / 100;

  void _set(double v) => AudioPlayerService.instance.setSpeed(_clamp(v));

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final audio = AudioPlayerService.instance;
    return ValueListenableBuilder<double>(
      valueListenable: audio.speedNotifier,
      builder: (context, speed, _) {
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ListenSheetHeader(
              title: LocaleKeys.v2player_speed_title.tr(),
              closeLabel: LocaleKeys.v2player_close.tr(),
            ),
            const SizedBox(height: 16),
            _FitRow(
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  _StepButton(
                    glyph: '−',
                    tooltip: LocaleKeys.v2player_slower.tr(),
                    onTap: speed > min + 0.001
                        ? () => _set(speed - step)
                        : null,
                  ),
                  const SizedBox(width: 18),
                  ConstrainedBox(
                    constraints: const BoxConstraints(minWidth: 130),
                    child: Text(
                      '${ListenFormat.speed(speed)}×',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 44,
                        height: 52 / 44,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                  ),
                  const SizedBox(width: 18),
                  _StepButton(
                    glyph: '+',
                    tooltip: LocaleKeys.v2player_faster.tr(),
                    onTap: speed < max - 0.001
                        ? () => _set(speed + step)
                        : null,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            _SpeedSlider(
              value: speed,
              onChanged: (v) {
                final snapped = (v / snap).round() * snap;
                if ((snapped - speed).abs() > 0.001) _set(snapped);
              },
            ),
            const SizedBox(height: 16),
            _PresetRow(current: speed, onSelect: _set),
            const SizedBox(height: 16),
            _ChapterEndsCaption(speed: speed),
            AppButton(
              label: LocaleKeys.v2player_done.tr(),
              onPressed: () => Navigator.of(context).maybePop(),
            ),
          ],
        );
      },
    );
  }
}

/// 52x52 dumaloq "−" / "+" (iconBtn, surfaceSunken, 24/700).
class _StepButton extends StatelessWidget {
  const _StepButton({
    required this.glyph,
    required this.tooltip,
    required this.onTap,
  });

  final String glyph;
  final String tooltip;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Tooltip(
      message: tooltip,
      child: Material(
        color: c.surfaceSunken,
        shape: const CircleBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: SizedBox(
            width: 52,
            height: 52,
            child: Center(
              child: Text(
                glyph,
                style: TextStyle(
                  fontSize: 24,
                  height: 1.2,
                  fontWeight: FontWeight.w700,
                  color: onTap == null ? c.inkMuted : c.ink,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// 28px balandlik, yon 6px: track (4px) + to'lgan qism + 24px tutqich
/// (surface, 2px primary halqa, shadowCard).
class _SpeedSlider extends StatelessWidget {
  const _SpeedSlider({required this.value, required this.onChanged});

  final double value;
  final ValueChanged<double> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    const min = ListenSpeedSheet.min;
    const max = ListenSpeedSheet.max;
    final pct = ((value - min) / (max - min)).clamp(0.0, 1.0);

    return Semantics(
      slider: true,
      value: '${ListenFormat.speed(value)}×',
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final w = constraints.maxWidth;
            void update(Offset local) =>
                onChanged(min + (local.dx / w).clamp(0.0, 1.0) * (max - min));
            return GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTapDown: (d) => update(d.localPosition),
              onHorizontalDragStart: (d) => update(d.localPosition),
              onHorizontalDragUpdate: (d) => update(d.localPosition),
              child: SizedBox(
                height: 28,
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Positioned(
                      left: 0,
                      right: 0,
                      top: 12,
                      height: 4,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: c.track,
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                        ),
                      ),
                    ),
                    Positioned(
                      left: 0,
                      width: w * pct,
                      top: 12,
                      height: 4,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: c.primary,
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                        ),
                      ),
                    ),
                    Positioned(
                      left: w * pct - 12,
                      top: 2,
                      width: 24,
                      height: 24,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: c.surface,
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(color: c.primary, spreadRadius: 2),
                            ...AppShadows.card(c.isDark),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

/// 0.75× … 2× (chip / chipOn: 40px, min 48px, 14/600).
class _PresetRow extends StatelessWidget {
  const _PresetRow({required this.current, required this.onSelect});

  final double current;
  final ValueChanged<double> onSelect;

  @override
  Widget build(BuildContext context) {
    const presets = ListenSpeedSheet.presets;
    final row = Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        for (var i = 0; i < presets.length; i++) ...[
          if (i > 0) const SizedBox(width: 8),
          _SpeedChip(
            label: '${ListenFormat.speedShort(presets[i])}×',
            selected: (current - presets[i]).abs() < 0.01,
            onTap: () => onSelect(presets[i]),
          ),
        ],
      ],
    );
    // Chiplar sig'sa — `space-between` (dizayndagidek); sig'masa (tor ekran,
    // katta shrift) qator butunligicha kichrayadi.
    return _FitRow(child: row);
  }
}

/// Bolasini kamida mavjud kenglikda (o'z tabiiy kengligida) quradi va
/// sig'masa proporsional kichraytiradi — qator hech qachon toshmaydi.
class _FitRow extends StatelessWidget {
  const _FitRow({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) => Center(
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: ConstrainedBox(
            constraints: BoxConstraints(minWidth: constraints.maxWidth),
            child: IntrinsicWidth(child: child),
          ),
        ),
      ),
    );
  }
}

class _SpeedChip extends StatelessWidget {
  const _SpeedChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = selected ? c.onPrimary : c.ink;
    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected ? c.primaryStrong : c.surfaceSunken,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Container(
            constraints: const BoxConstraints(minWidth: 48, minHeight: 40),
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                label,
                maxLines: 1,
                style: TextStyle(
                  fontSize: 14,
                  height: 20 / 14,
                  fontWeight: FontWeight.w600,
                  color: fg,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// "Bob 13 daqiqa da tugaydi" — joriy bob qolgan qismi tanlangan tezlikda.
/// Davomiylik noma'lum bo'lsa ko'rsatilmaydi.
class _ChapterEndsCaption extends StatelessWidget {
  const _ChapterEndsCaption({required this.speed});

  final double speed;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final audio = AudioPlayerService.instance;
    return ListenableBuilder(
      listenable: Listenable.merge([
        audio.positionNotifier,
        audio.durationNotifier,
      ]),
      builder: (context, _) {
        final dur = audio.durationNotifier.value;
        if (dur <= Duration.zero || speed <= 0) return const SizedBox.shrink();
        final left = dur - audio.positionNotifier.value;
        final real = Duration(
          milliseconds: (left.inMilliseconds.clamp(0, 1 << 31) / speed).round(),
        );
        // Bob tugagan (qolgan < 1 s) — "Bob 0 son da tugaydi" demaymiz;
        // joy saqlanadi (varaq balandligi sakramasin).
        return Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: Opacity(
            opacity: real.inSeconds < 1 ? 0 : 1,
            child: Text(
              LocaleKeys.v2player_chapter_ends_in.tr(
                args: [ListenFormat.exact(real.inSeconds)],
              ),
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, height: 18 / 13, color: c.inkSoft),
            ),
          ),
        );
      },
    );
  }
}
