import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/responsive.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_models.dart';
import '../../domain/streak_calendar.dart';
import '../widgets/gam_ui.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// "Seriya" — V2StreakCalendar (StreakCalendar.dc.html): joriy seriya,
/// statistika, oy kalendari (oldingi/keyingi oy), oldingi seriyalar.
/// Yutuqlar tabi ichida — pastki menyu ko'rinadi.
class StreakCalendarPage extends StatefulWidget {
  const StreakCalendarPage({super.key});

  @override
  State<StreakCalendarPage> createState() => _StreakCalendarPageState();
}

class _StreakCalendarPageState extends State<StreakCalendarPage> {
  final _repo = GamificationRepository.instance;
  late DateTime _month = _thisMonth;

  /// Joriy o'qish kuni — qurilma sanasi emas, server kuni (Toshkent, 03:00).
  DateTime get _today {
    final days = _repo.currentSummary.last7Days;
    return gamReadingToday(
      serverDayKey: days.isEmpty ? null : days.last.dayKey,
    );
  }

  DateTime get _thisMonth {
    final t = _today;
    return DateTime(t.year, t.month);
  }

  void _shift(int delta) =>
      setState(() => _month = DateTime(_month.year, _month.month + delta));

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return GamStatusBar(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(8, gamTop(context, 52), 8, 0),
              child: GamTopBar(
                title: LocaleKeys.v2gam_streak_title.tr(),
                leading: const GamBackButton(),
              ),
            ),
            Expanded(
              child: ValueListenableBuilder<GamSummary>(
                valueListenable: _repo.summary,
                builder: (context, s, _) => GamFuture<GamStreakCalendar>(
                  reloadKey: _month,
                  // Yakuniy joylashuv: seriya kartasi (xulosadan — darhol
                  // haqiqiy), 3 ta raqam va kalendar skeleti — bitta katta
                  // kulrang blok o'rniga, sahifa sakramaydi.
                  placeholder: (context) => ListView(
                    physics: const NeverScrollableScrollPhysics(),
                    padding: const EdgeInsets.only(top: 20),
                    children: [
                      ResponsiveCenter(
                        maxWidth: 560,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            _Hero(summary: s),
                            const SizedBox(height: 20),
                            const Padding(
                              padding: EdgeInsets.symmetric(horizontal: 20),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: GamSkeletonBox(
                                      height: 72,
                                      margin: EdgeInsets.zero,
                                      radius: 16,
                                    ),
                                  ),
                                  SizedBox(width: 8),
                                  Expanded(
                                    child: GamSkeletonBox(
                                      height: 72,
                                      margin: EdgeInsets.zero,
                                      radius: 16,
                                    ),
                                  ),
                                  SizedBox(width: 8),
                                  Expanded(
                                    child: GamSkeletonBox(
                                      height: 72,
                                      margin: EdgeInsets.zero,
                                      radius: 16,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 20),
                            const GamSkeletonBox(height: 360),
                          ],
                        ),
                      ),
                    ],
                  ),
                  load: () =>
                      _repo.fetchStreakCalendar(_month.year, _month.month),
                  builder: (context, cal) => AcornRefresh(
                    onRefresh: GamificationRepository.instance.refresh,
                    edgeOffset: MediaQuery.paddingOf(context).top,
                    child: ListView(
                      physics: const ClampingScrollPhysics(
                        parent: AlwaysScrollableScrollPhysics(),
                      ),
                      padding: EdgeInsets.only(
                        top: 20,
                        bottom: MediaQuery.paddingOf(context).bottom + 24,
                      ),
                      children: [
                        ResponsiveCenter(
                          maxWidth: 560,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              _Hero(summary: s),
                              const SizedBox(height: 20),
                              _Stats(cal: cal),
                              const SizedBox(height: 20),
                              _CalendarCard(
                                cal: cal,
                                // `firstMonth` kelmasa — ko'pi bilan 12 oy
                                // orqaga.
                                canPrev: _month.isAfter(
                                  cal.firstMonth ??
                                      DateTime(
                                        _thisMonth.year - 1,
                                        _thisMonth.month,
                                      ),
                                ),
                                canNext: _month.isBefore(_thisMonth),
                                today: _today,
                                onPrev: () => _shift(-1),
                                onNext: () => _shift(1),
                              ),
                              const SizedBox(height: 20),
                              const _History(),
                              const SizedBox(height: 20),
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 20,
                                ),
                                child: Text(
                                  LocaleKeys.v2gam_streak_footnote.tr(
                                    namedArgs: {
                                      'max': '${_repo.config.value.freezesMax}',
                                    },
                                  ),
                                  style: gs(13, lh: 19, c: c.inkSoft),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

String _monthTitle(DateTime m) =>
    '${'v2gam.month_name_${m.month}'.tr()} ${m.year}';

String _dayMonth(DateTime d) => LocaleKeys.v2gam_streak_day_month.tr(
  namedArgs: {'d': '${d.day}', 'm': 'v2gam.month_gen_${d.month}'.tr()},
);

// ─────────────────────────────── Joriy seriya ─────────────────────────────

class _Hero extends StatelessWidget {
  const _Hero({required this.summary});

  final GamSummary summary;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final s = summary;
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 20),
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: c.accentSoft,
        borderRadius: BorderRadius.circular(24),
      ),
      child: Row(
        children: [
          Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(color: c.surface, shape: BoxShape.circle),
            alignment: Alignment.center,
            child: AppIcon(AppIcons.flame, size: 34, color: c.accent),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  LocaleKeys.v2gam_streak_current_over.tr(),
                  style: gsOver(c.accentStrong),
                ),
                const SizedBox(height: 2),
                Text(
                  LocaleKeys.v2gam_days.plural(s.streakDays),
                  style: gs(30, lh: 36, w: FontWeight.w800, c: c.ink),
                ),
                const SizedBox(height: 2),
                Text(
                  s.goalReached
                      ? LocaleKeys.v2gam_streak_hint_done.tr()
                      : LocaleKeys.v2gam_streak_hint_next.plural(
                          s.streakDays + 1,
                        ),
                  style: gs(13, lh: 18, c: c.inkSoft),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Stats extends StatelessWidget {
  const _Stats({required this.cal});

  final GamStreakCalendar cal;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    Widget tile(int v, String k) => Expanded(
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: c.surfaceSunken,
          borderRadius: BorderRadius.circular(16),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '$v',
              style: gs(20, lh: 26, w: FontWeight.w800, c: c.ink),
            ),
            const SizedBox(height: 2),
            Text(
              k,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: gs(12, lh: 16, c: c.inkSoft),
            ),
          ],
        ),
      ),
    );
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Row(
        children: [
          tile(cal.longest, LocaleKeys.v2gam_streak_stat_longest.tr()),
          const SizedBox(width: 8),
          tile(cal.totalReadDays, LocaleKeys.v2gam_streak_stat_read_days.tr()),
          const SizedBox(width: 8),
          tile(cal.freezes, LocaleKeys.v2gam_streak_stat_freezes.tr()),
        ],
      ),
    );
  }
}

// ─────────────────────────────── Kalendar ─────────────────────────────────

enum _Cell { goal, freeze, read, missed, today, future }

class _CalendarCard extends StatelessWidget {
  const _CalendarCard({
    required this.cal,
    required this.canPrev,
    required this.canNext,
    required this.today,
    required this.onPrev,
    required this.onNext,
  });

  final GamStreakCalendar cal;
  final bool canPrev;
  final bool canNext;

  /// Joriy o'qish kuni ([gamReadingToday]).
  final DateTime today;
  final VoidCallback onPrev;
  final VoidCallback onNext;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final month = DateTime(cal.year, cal.month);
    final daysIn = DateUtils.getDaysInMonth(cal.year, cal.month);
    final lead = month.weekday - 1; // dushanbadan

    _Cell cell(int day) {
      final date = DateTime(cal.year, cal.month, day);
      final d = cal.dayOf(day);
      if (date == today) {
        return d?.status == GamCalDayStatus.goalMet ? _Cell.goal : _Cell.today;
      }
      if (date.isAfter(today)) return _Cell.future;
      return switch (d?.status) {
        GamCalDayStatus.goalMet => _Cell.goal,
        GamCalDayStatus.freeze => _Cell.freeze,
        GamCalDayStatus.read => _Cell.read,
        _ => _Cell.missed,
      };
    }

    final cells = [for (var d = 1; d <= daysIn; d++) cell(d)];
    bool streakDay(int day) =>
        day >= 1 &&
        day <= daysIn &&
        (cells[day - 1] == _Cell.goal || cells[day - 1] == _Cell.freeze);
    // Bugun (jarayonda) lentaga qo'shiladi, lekin o'zi bo'yalmaydi.
    bool joins(int day) =>
        streakDay(day) ||
        (day >= 1 && day <= daysIn && cells[day - 1] == _Cell.today);

    final rows = <Widget>[];
    final total = lead + daysIn;
    final weeks = (total / 7).ceil();
    for (var w = 0; w < weeks; w++) {
      rows.add(
        Row(
          children: [
            for (var col = 0; col < 7; col++)
              Expanded(
                child: () {
                  final day = w * 7 + col - lead + 1;
                  if (day < 1 || day > daysIn) {
                    return const SizedBox(height: 40);
                  }
                  final run = streakDay(day);
                  final prev = run && col > 0 && streakDay(day - 1);
                  final next = run && col < 6 && joins(day + 1);
                  return _DayCell(
                    day: day,
                    cell: cells[day - 1],
                    bandLeft: prev,
                    bandRight: next,
                  );
                }(),
              ),
          ],
        ),
      );
      if (w < weeks - 1) rows.add(const SizedBox(height: 6));
    }

    final goalDays = cal.count(GamCalDayStatus.goalMet);
    final readDays = cal.count(GamCalDayStatus.read);

    // Chegarada (birinchi ma'lumotli oy / joriy oy) — xira va bosilmaydi.
    Widget navBtn(AppIconData icon, String tip, bool on, VoidCallback f) =>
        Semantics(
          button: true,
          enabled: on,
          child: AnimatedOpacity(
            opacity: on ? 1 : 0.35,
            duration: AppMotion.fast,
            child: IgnorePointer(
              ignoring: !on,
              child: AppIconButton(
                icon: icon,
                size: 40,
                iconSize: 22,
                filled: true,
                tooltip: tip,
                color: on ? c.ink : c.inkMuted,
                onPressed: on ? f : null,
              ),
            ),
          ),
        );

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: AppCard(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                navBtn(
                  AppIcons.back,
                  LocaleKeys.v2gam_streak_prev_month.tr(),
                  canPrev,
                  onPrev,
                ),
                Expanded(
                  child: Column(
                    children: [
                      Text(
                        _monthTitle(month),
                        textAlign: TextAlign.center,
                        style: gs(17, lh: 22, w: FontWeight.w700, c: c.ink),
                      ),
                      Text(
                        LocaleKeys.v2gam_streak_month_summary.tr(
                          namedArgs: {'goal': '$goalDays', 'read': '$readDays'},
                        ),
                        textAlign: TextAlign.center,
                        style: gs(12, lh: 16, c: c.inkSoft),
                      ),
                    ],
                  ),
                ),
                navBtn(
                  AppIcons.chevronRight,
                  LocaleKeys.v2gam_streak_next_month.tr(),
                  canNext,
                  onNext,
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                for (var i = 1; i <= 7; i++)
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Text(
                        'v2gam.weekday_$i'.tr(),
                        textAlign: TextAlign.center,
                        style: gs(12, lh: 16, w: FontWeight.w600, c: c.inkSoft),
                      ),
                    ),
                  ),
              ],
            ),
            ...rows,
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.only(top: 6),
              decoration: BoxDecoration(
                border: Border(top: BorderSide(color: c.outline)),
              ),
              child: Wrap(
                spacing: 14,
                runSpacing: 8,
                children: [
                  _Legend(
                    cell: _Cell.goal,
                    text: LocaleKeys.v2gam_streak_legend_goal.tr(),
                  ),
                  _Legend(
                    cell: _Cell.freeze,
                    text: LocaleKeys.v2gam_streak_legend_freeze.tr(),
                  ),
                  _Legend(
                    cell: _Cell.read,
                    text: LocaleKeys.v2gam_streak_legend_read.tr(),
                  ),
                  _Legend(
                    cell: _Cell.today,
                    text: LocaleKeys.v2gam_streak_legend_today.tr(),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Doiracha bezagi (kalendar kuni va izoh uchun umumiy).
BoxDecoration _dotDecoration(AppPalette c, _Cell cell) => switch (cell) {
  _Cell.goal => BoxDecoration(color: c.accent, shape: BoxShape.circle),
  _Cell.freeze => BoxDecoration(
    color: c.primarySoft,
    shape: BoxShape.circle,
    border: Border.all(color: c.primary, width: 2),
  ),
  _Cell.read => BoxDecoration(
    color: c.surfaceSunken,
    shape: BoxShape.circle,
    border: Border.all(color: c.accent, width: 2),
  ),
  _Cell.today => BoxDecoration(
    shape: BoxShape.circle,
    border: Border.all(color: c.primary, width: 2),
  ),
  _ => const BoxDecoration(shape: BoxShape.circle),
};

class _DayCell extends StatelessWidget {
  const _DayCell({
    required this.day,
    required this.cell,
    required this.bandLeft,
    required this.bandRight,
  });

  final int day;
  final _Cell cell;
  final bool bandLeft;
  final bool bandRight;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final band = bandLeft || bandRight;
    const r = Radius.circular(999);
    final (Color fg, FontWeight w, double opacity) = switch (cell) {
      _Cell.goal => (Colors.white, FontWeight.w700, 1),
      _Cell.freeze => (c.primary, FontWeight.w700, 1),
      _Cell.read => (c.ink, FontWeight.w600, 1),
      _Cell.today => (c.ink, FontWeight.w800, 1),
      _Cell.missed => (c.inkSoft, FontWeight.w500, 1),
      _Cell.future => (c.inkMuted, FontWeight.w500, .55),
    };
    final label = switch (cell) {
      _Cell.goal => LocaleKeys.v2gam_streak_legend_goal.tr(),
      _Cell.freeze => LocaleKeys.v2gam_streak_legend_freeze.tr(),
      _Cell.read => LocaleKeys.v2gam_streak_legend_read.tr(),
      _Cell.today => LocaleKeys.v2gam_streak_legend_today.tr(),
      _Cell.missed => LocaleKeys.v2gam_streak_legend_missed.tr(),
      _Cell.future => '',
    };
    return Semantics(
      label: '$day${label.isEmpty ? '' : ', $label'}',
      excludeSemantics: true,
      child: Container(
        height: 40,
        alignment: Alignment.center,
        decoration: band
            ? BoxDecoration(
                color: c.accentSoft,
                borderRadius: BorderRadius.horizontal(
                  left: bandLeft ? Radius.zero : r,
                  right: bandRight ? Radius.zero : r,
                ),
              )
            : null,
        child: Opacity(
          opacity: opacity,
          child: Container(
            width: 36,
            height: 36,
            alignment: Alignment.center,
            decoration: _dotDecoration(c, cell),
            child: Text(
              '$day',
              style: gs(14, lh: 18, w: w, c: fg),
            ),
          ),
        ),
      ),
    );
  }
}

class _Legend extends StatelessWidget {
  const _Legend({required this.cell, required this.text});

  final _Cell cell;
  final String text;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 14, height: 14, decoration: _dotDecoration(c, cell)),
        const SizedBox(width: 6),
        Text(text, style: gs(12, lh: 16, c: c.inkSoft)),
      ],
    );
  }
}

// ─────────────────────────────── Oldingi seriyalar ────────────────────────

class _History extends StatelessWidget {
  const _History();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Text(
            LocaleKeys.v2gam_streak_history_title.tr(),
            style: gs(18, lh: 24, w: FontWeight.w700, c: c.ink),
          ),
        ),
        const SizedBox(height: 10),
        GamFuture<List<GamStreakRun>>(
          placeholderHeight: 180,
          load: GamificationRepository.instance.fetchStreakHistory,
          builder: (context, runs) => Container(
            margin: const EdgeInsets.symmetric(horizontal: 20),
            decoration: BoxDecoration(
              color: c.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: c.outline),
            ),
            child: runs.isEmpty
                ? Padding(
                    padding: const EdgeInsets.all(16),
                    child: Text(
                      LocaleKeys.v2gam_streak_history_empty.tr(),
                      style: gs(14, lh: 20, c: c.inkSoft),
                    ),
                  )
                : Column(
                    children: [
                      for (var i = 0; i < runs.length; i++)
                        _RunRow(run: runs[i], divider: i > 0),
                    ],
                  ),
          ),
        ),
      ],
    );
  }
}

class _RunRow extends StatelessWidget {
  const _RunRow({required this.run, required this.divider});

  final GamStreakRun run;
  final bool divider;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final sameMonth =
        run.start.year == run.end.year && run.start.month == run.end.month;
    final range =
        '${sameMonth ? '${run.start.day}' : _dayMonth(run.start)} — '
        '${_dayMonth(run.end)} ${run.end.year}';
    return Container(
      constraints: const BoxConstraints(minHeight: 60),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      decoration: divider
          ? BoxDecoration(
              border: Border(top: BorderSide(color: c.outline)),
            )
          : null,
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: run.isLongest ? c.accentSoft : c.surfaceSunken,
              borderRadius: BorderRadius.circular(12),
            ),
            child: AppIcon(
              AppIcons.flame,
              size: 22,
              color: run.isLongest ? c.accent : c.inkMuted,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  LocaleKeys.v2gam_days.plural(run.days),
                  style: gs(15, lh: 20, w: FontWeight.w700, c: c.ink),
                ),
                Text(range, style: gs(13, lh: 18, c: c.inkSoft)),
              ],
            ),
          ),
          if (run.isLongest)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: c.accentSoft,
                borderRadius: BorderRadius.circular(AppRadius.pill),
              ),
              child: Text(
                LocaleKeys.v2gam_streak_longest_chip.tr(),
                style: gs(12, lh: 16, w: FontWeight.w700, c: c.accentStrong),
              ),
            ),
        ],
      ),
    );
  }
}
