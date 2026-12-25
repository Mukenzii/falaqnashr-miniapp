import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import 'highlight_actions_sheet.dart';
import 'reader_theme.dart';

/// Sessiya yakuni ma'lumotlari. Daqiqa/bet — reader o'zi o'lchaydi;
/// maqsad, seriya va yong'oq hozircha gamification mock'idan
/// (docs/v2/BACKEND_API.md §3.28 — `POST /activity/sessions/:id/end`).
@immutable
class ReaderSessionSummary {
  const ReaderSessionSummary({
    required this.todayMinutes,
    required this.goalMinutes,
    required this.streakDays,
    required this.acorns,
    required this.pagesRead,
  });

  final int todayMinutes;
  final int goalMinutes;
  final int streakDays;
  final int acorns;
  final int pagesRead;

  int get minutesLeft =>
      (goalMinutes - todayMinutes).clamp(0, goalMinutes < 0 ? 0 : goalMinutes);
}

/// V2ReaderEnd — "Bugungi o'qish". `true` qaytarsa — kitobni yopish.
Future<bool?> showReaderSessionEndSheet(
  BuildContext context, {
  required ReaderPalette palette,
  required ReaderSessionSummary summary,
}) {
  return showReaderSheet<bool>(
    context,
    palette: palette,
    builder: (_) => _SessionEnd(summary: summary),
  );
}

class _SessionEnd extends StatelessWidget {
  const _SessionEnd({required this.summary});

  final ReaderSessionSummary summary;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final s = summary;
    final goal = s.goalMinutes <= 0 ? 1 : s.goalMinutes;
    final left = s.minutesLeft;
    return Semantics(
      container: true,
      label: LocaleKeys.v2reader_session_label.tr(),
      explicitChildNodes: true,
      child: ReaderSheetFrame(
        gap: 12,
        child: SingleChildScrollView(
          child: Column(
            children: [
              const SizedBox(height: 6),
              SizedBox(
                width: 132,
                height: 132,
                child: Center(
                  // r56 + 12px chiziq (dizayndagi SVG: 132 kadr, r=56).
                  child: AppProgressRing(
                    value: s.todayMinutes / goal,
                    size: 124,
                    strokeWidth: 12,
                    color: c.primary,
                    trackColor: c.track,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          '${s.todayMinutes}',
                          style: TextStyle(
                            fontFamily: 'Inter',
                            fontSize: 32,
                            height: 36 / 32,
                            fontWeight: FontWeight.w800,
                            color: c.ink,
                          ),
                        ),
                        Text(
                          LocaleKeys.v2reader_of_goal.tr(
                            namedArgs: {'goal': '${s.goalMinutes}'},
                          ),
                          style: TextStyle(
                            fontFamily: 'Inter',
                            fontSize: 12,
                            height: 18 / 12,
                            color: c.inkSoft,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Text(
                LocaleKeys.v2reader_great_reading.tr(),
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 22,
                  height: 28 / 22,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
              const SizedBox(height: 12),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 300),
                child: Text(
                  left > 0
                      ? LocaleKeys.v2reader_goal_left.tr(
                          namedArgs: {'n': '$left'},
                        )
                      : LocaleKeys.v2reader_goal_done.tr(),
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 15,
                    height: 21 / 15,
                    color: c.inkSoft,
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Wrap(
                alignment: WrapAlignment.center,
                spacing: 10,
                runSpacing: 10,
                children: [
                  if (s.streakDays > 0)
                    _Pill(
                      leading: const AppIcon(
                        AppIcons.flame,
                        size: 18,
                        color: Color(0xFFF08C14),
                      ),
                      label: LocaleKeys.v2reader_streak_days.tr(
                        namedArgs: {'n': '${s.streakDays}'},
                      ),
                      bg: c.accentSoft,
                      fg: c.accentStrong,
                    ),
                  if (s.acorns > 0)
                    _Pill(
                      leading: const AcornIcon(size: 18),
                      label: LocaleKeys.v2reader_acorns_plus.tr(
                        namedArgs: {'n': '${s.acorns}'},
                      ),
                      bg: c.accentSoft,
                      fg: c.accentStrong,
                    ),
                  // Bu sessiyada sahifa o'qilmagan bo'lsa "0 bet" chiqmasin.
                  if (s.pagesRead > 0)
                    _Pill(
                      label: LocaleKeys.v2reader_pages_read.tr(
                        namedArgs: {'n': '${s.pagesRead}'},
                      ),
                      bg: c.surfaceSunken,
                      fg: c.ink,
                    ),
                ],
              ),
              const SizedBox(height: 16),
              AppButton(
                label: LocaleKeys.v2reader_continue_reading.tr(),
                onPressed: () => Navigator.of(context).pop(false),
              ),
              const SizedBox(height: 12),
              AppButton.ghost(
                label: LocaleKeys.v2reader_close_book.tr(),
                expand: true,
                onPressed: () => Navigator.of(context).pop(true),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({
    required this.label,
    required this.bg,
    required this.fg,
    this.leading,
  });

  final String label;
  final Color bg;
  final Color fg;
  final Widget? leading;

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(minHeight: 36),
      padding: const EdgeInsets.symmetric(horizontal: 14),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (leading != null) ...[leading!, const SizedBox(width: 6)],
          Text(
            label,
            style: TextStyle(
              fontFamily: 'Inter',
              fontSize: 14,
              height: 18 / 14,
              fontWeight: FontWeight.w700,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }
}
