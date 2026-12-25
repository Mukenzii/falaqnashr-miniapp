import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/services/audio_player_service.dart';
import '../../../../core/theme/app_palette.dart';
import 'listen_format.dart';
import 'listen_sheet.dart';

/// "Uyqu taymeri" sheet'i (V2Timer). Variant bosilishi bilan qo'llanadi va
/// sheet ochiq qoladi — tanlangan qatorda qolgan vaqt jonli ko'rinadi.
/// Taymerning o'zi [AudioPlayerService]da (sahifa yopilsa ham ishlaydi).
Future<void> showListenSleepTimerSheet(BuildContext context) {
  return showListenSheet<void>(
    context,
    gap: 4,
    builder: (_) => const ListenSleepTimerSheet(),
  );
}

class ListenSleepTimerSheet extends StatelessWidget {
  const ListenSleepTimerSheet({super.key});

  /// 0 — o'chiq; [AudioPlayerService.sleepChapterEnd] — bob oxirigacha.
  static const List<int> options = [
    0,
    5,
    15,
    30,
    45,
    60,
    AudioPlayerService.sleepChapterEnd,
  ];

  static String _label(int option) {
    if (option == 0) return LocaleKeys.v2player_timer_off.tr();
    if (option == AudioPlayerService.sleepChapterEnd) {
      return LocaleKeys.v2player_timer_chapter_end.tr();
    }
    if (option == 60) return LocaleKeys.v2player_timer_hour.tr();
    return LocaleKeys.v2player_minutes.tr(args: ['$option']);
  }

  void _select(int option) {
    final audio = AudioPlayerService.instance;
    if (option == 0) {
      audio.cancelSleepTimer();
    } else if (option == AudioPlayerService.sleepChapterEnd) {
      audio.setSleepTimerToChapterEnd();
    } else {
      audio.setSleepTimer(option);
    }
  }

  @override
  Widget build(BuildContext context) {
    final audio = AudioPlayerService.instance;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: ListenSheetHeader(
            title: LocaleKeys.v2player_sleep_timer.tr(),
            subtitle: LocaleKeys.v2player_timer_subtitle.tr(),
            closeLabel: LocaleKeys.v2player_close.tr(),
          ),
        ),
        const SizedBox(height: 4),
        Flexible(
          child: ListenableBuilder(
            listenable: Listenable.merge([
              audio.sleepRemainingNotifier,
              audio.sleepPresetNotifier,
              audio.durationNotifier,
            ]),
            builder: (context, _) {
              final selected = audio.sleepPreset ?? 0;
              final remaining = audio.sleepRemainingNotifier.value;
              final chapterKnown = audio.durationNotifier.value > Duration.zero;
              return Semantics(
                container: true,
                label: LocaleKeys.v2player_sleep_timer.tr(),
                child: SingleChildScrollView(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      for (final o in options)
                        _TimerOption(
                          label: _label(o),
                          selected: o == selected,
                          status: o == selected ? _status(o, remaining) : '',
                          enabled:
                              o != AudioPlayerService.sleepChapterEnd ||
                              chapterKnown,
                          onTap: () => _select(o),
                        ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }

  /// Tanlangan qatordagi o'ng yozuv: "29:41 qoldi" / "15 daq 53 s".
  static String _status(int option, Duration? remaining) {
    if (option == 0 || remaining == null) return '';
    if (option == AudioPlayerService.sleepChapterEnd) {
      // Aniq vaqt, boshqa joylar bilan bir xil yozuvda ("5 son", "2 daq
      // 10 son"), ilgari "0 daq 1 s".
      return LocaleKeys.v2player_timer_left.tr(
        args: [ListenFormat.exact(remaining.inSeconds)],
      );
    }
    return LocaleKeys.v2player_timer_left.tr(
      args: [ListenFormat.clock(remaining)],
    );
  }
}

/// Radio qator: 50px, pastki chegara outline, 16px yozuv (tanlangan 700),
/// o'ngda holat (13/600 primary) va 22px radio (tanlangan: 7px primary
/// halqa).
class _TimerOption extends StatelessWidget {
  const _TimerOption({
    required this.label,
    required this.selected,
    required this.status,
    required this.enabled,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final String status;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      inMutuallyExclusiveGroup: true,
      checked: selected,
      button: true,
      enabled: enabled,
      child: Opacity(
        opacity: enabled ? 1 : .4,
        child: InkWell(
          onTap: enabled ? onTap : null,
          child: Container(
            constraints: const BoxConstraints(minHeight: 50),
            decoration: BoxDecoration(
              border: Border(bottom: BorderSide(color: c.outline)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    label,
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                      color: c.ink,
                    ),
                  ),
                ),
                if (status.isNotEmpty) ...[
                  const SizedBox(width: 12),
                  Text(
                    status,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: c.primary,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ],
                const SizedBox(width: 12),
                AnimatedContainer(
                  // Tanlov darhol almashadi (eski element so'nib "yonmasin").
                  duration: Duration.zero,
                  width: 22,
                  height: 22,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: selected ? c.primary : c.divider,
                      width: selected ? 7 : 2,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
