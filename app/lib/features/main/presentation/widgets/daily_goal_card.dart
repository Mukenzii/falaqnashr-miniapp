import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../gamification/data/gamification_repository.dart';
import '../../../gamification/domain/gamification_models.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import 'v2_kit.dart';
import 'v2_skeleton.dart';

/// V2Home "Kunlik maqsad" vidjeti: halqa (bugun/maqsad daqiqa), qolgan vaqt,
/// mukofot, seriya va oxirgi 7 kun. Ma'lumot — [GamificationRepository]
/// (hozircha mock, backend `GET /me/gamification`).
class DailyGoalCard extends StatelessWidget {
  const DailyGoalCard({super.key, this.onTap, this.onStreakTap});

  final VoidCallback? onTap;

  /// Seriya chipi ("7 kun") — seriya kalendari.
  final VoidCallback? onStreakTap;

  static const List<String> _weekKeys = [
    LocaleKeys.v2home_week_mon,
    LocaleKeys.v2home_week_tue,
    LocaleKeys.v2home_week_wed,
    LocaleKeys.v2home_week_thu,
    LocaleKeys.v2home_week_fri,
    LocaleKeys.v2home_week_sat,
    LocaleKeys.v2home_week_sun,
  ];

  @override
  Widget build(BuildContext context) {
    final repo = GamificationRepository.instance;
    return ValueListenableBuilder<GamSummary>(
      valueListenable: repo.summary,
      builder: (context, s, _) => ValueListenableBuilder<bool>(
        valueListenable: repo.awaitingFirstSummary,
        // Kirgandan keyingi birinchi soniyalarda xulosa hali kelmagan —
        // "0 daq · maqsad 20 · 0 kun" soxta raqamlari o'rniga skelet.
        builder: (context, waiting, _) => AnimatedSwitcher(
          duration: const Duration(milliseconds: 200),
          switchInCurve: Curves.easeOut,
          switchOutCurve: Curves.easeOut,
          child: waiting
              ? const _GoalCardSkeleton(key: ValueKey('sk'))
              : KeyedSubtree(
                  key: const ValueKey('card'),
                  child: _build(context, s),
                ),
        ),
      ),
    );
  }

  Widget _build(BuildContext context, GamSummary s) {
    final c = context.c;
    final reached = s.goalReached;
    final left = math.max(0, s.goalMinutes - s.todayMinutes);

    return _GoalCardFrame(
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              _GoalRing(
                progress: s.goalProgress,
                today: s.todayMinutes,
                goal: s.goalMinutes,
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Seriya chipi sarlavha ustidagi qatorda — sarlavha halqa
                    // yonidagi butun kenglikni oladi (ilgari chip bilan
                    // siqilib, "Bugungi / maqsad / bajarildi" 3 qatorga
                    // bo'linardi).
                    Row(
                      children: [
                        Expanded(
                          // Tanlangan maqsad shu yerda (halqada faqat bugungi
                          // daqiqa) — o'zgartirilsa yangilanadi.
                          child: Text(
                            LocaleKeys.v2home_goal_title_n.tr(
                              args: ['${s.goalMinutes}'],
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: v2Text(
                              13,
                              16,
                              weight: FontWeight.w600,
                              color: c.inkSoft,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: onStreakTap,
                          child: _StreakPill(days: s.streakDays),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      reached
                          ? LocaleKeys.v2home_goal_done.tr()
                          : LocaleKeys.v2home_goal_left.tr(args: ['$left']),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: v2Text(
                        18,
                        24,
                        weight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        const AcornIcon(size: 16),
                        const SizedBox(width: 6),
                        Flexible(
                          child: Text(
                            (reached
                                    ? LocaleKeys.v2home_goal_reward_done
                                    : LocaleKeys.v2home_goal_reward)
                                .tr(args: ['${s.goalRewardAcorns}']),
                            style: v2Text(13, 18, color: c.inkSoft),
                          ),
                        ),
                      ],
                    ),
                    if (s.pendingGoalMinutes != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        LocaleKeys.v2gam_goal_pending.tr(
                          namedArgs: {'n': '${s.pendingGoalMinutes}'},
                        ),
                        style: v2Text(12, 16, color: c.inkSoft),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          DecoratedBox(
            decoration: BoxDecoration(
              border: Border(top: BorderSide(color: c.outline)),
            ),
            child: Padding(
              padding: const EdgeInsets.only(top: 14),
              child: _WeekRow(summary: s, keys: _weekKeys),
            ),
          ),
        ],
      ),
    );
  }
}

/// Karta ramkasi (yuza, chegara, soya) — haqiqiy karta va skelet uchun bir
/// xil, almashganda o'lcham/shakl sakramaydi.
class _GoalCardFrame extends StatelessWidget {
  const _GoalCardFrame({required this.child, this.onTap});

  final Widget child;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(AppRadius.xl),
          boxShadow: AppShadows.card(c.isDark),
        ),
        child: Material(
          color: c.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.xl),
            side: BorderSide(color: c.outline),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Padding(padding: const EdgeInsets.all(18), child: child),
          ),
        ),
      ),
    );
  }
}

/// Birinchi xulosa kelguncha: halqa, uch qator matn va 7 kunlik qator
/// o'rnida shimmer bloklar (haqiqiy karta bilan bir xil balandlik).
class _GoalCardSkeleton extends StatelessWidget {
  const _GoalCardSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      label: LocaleKeys.v2home_goal_title_n.tr(args: ['…']),
      child: ExcludeSemantics(
        child: _GoalCardFrame(
          child: V2Shimmer(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Row(
                  children: [
                    SkBox.circle(size: 72),
                    SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SkBox(width: 140, height: 14),
                          SizedBox(height: 10),
                          SkBox(width: 190, height: 20),
                          SizedBox(height: 10),
                          SkBox(width: 120, height: 14),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                DecoratedBox(
                  decoration: BoxDecoration(
                    border: Border(top: BorderSide(color: c.outline)),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.only(top: 14),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        for (var i = 0; i < 7; i++)
                          const Column(
                            children: [
                              SkBox(width: 18, height: 12),
                              SizedBox(height: 8),
                              SkBox.circle(size: 32),
                            ],
                          ),
                      ],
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

class _StreakPill extends StatelessWidget {
  const _StreakPill({required this.days});

  final int days;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      constraints: const BoxConstraints(minHeight: 32),
      padding: const EdgeInsets.fromLTRB(6, 4, 10, 4),
      decoration: BoxDecoration(
        color: c.accentSoft,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          AppIcon(AppIcons.flame, size: 18, color: c.accent),
          const SizedBox(width: 4),
          Text(
            LocaleKeys.v2home_streak_days.tr(args: ['$days']),
            style: v2Text(
              14,
              v2Normal(14),
              weight: FontWeight.w700,
              color: c.accentStrong,
            ),
          ),
        ],
      ),
    );
  }
}

/// Oxirgi 7 kun (bugun — oxirida). Bajarilgan kunlar seriyadan olinadi:
/// seriya N kun bo'lsa, bugundan oldingi N kun bajarilgan.
class _WeekRow extends StatelessWidget {
  const _WeekRow({required this.summary, required this.keys});

  final GamSummary summary;
  final List<String> keys;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final now = DateTime.now();
    final s = summary;
    // Server kunlari (Toshkent o'qish kuni, 03:00 da almashadi; muzlatilgan kun
    // alohida). Bo'lmasa — seriya sonidan taxmin (eski yo'l).
    final server = s.last7Days.length == 7 ? s.last7Days : null;
    final pastStreak = s.goalReached ? s.streakDays - 1 : s.streakDays;
    final cells = <Widget>[];
    for (var k = 6; k >= 0; k--) {
      final serverDay = server?[6 - k];
      final day = serverDay?.date ?? now.subtract(Duration(days: k));
      final label = keys[day.weekday - 1].tr();
      final Widget dot;
      if (k == 0) {
        dot = s.goalReached
            ? const _DoneDot()
            : _TodayDot(percent: (s.goalProgress * 100).round());
      } else if (serverDay != null) {
        dot = switch (serverDay.status) {
          GamDayStatus.done => const _DoneDot(),
          GamDayStatus.frozen => const _FrozenDot(),
          _ => const _EmptyDot(),
        };
      } else {
        dot = k <= pastStreak ? const _DoneDot() : const _EmptyDot();
      }
      cells.add(
        Expanded(
          child: Column(
            children: [
              Text(
                label,
                maxLines: 1,
                style: v2Text(
                  11,
                  14,
                  weight: FontWeight.w600,
                  color: c.inkSoft,
                ),
              ),
              const SizedBox(height: 6),
              dot,
            ],
          ),
        ),
      );
      if (k > 0) cells.add(const SizedBox(width: 4));
    }
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: cells);
  }
}

class _DoneDot extends StatelessWidget {
  const _DoneDot();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      label: LocaleKeys.v2home_goal_day_done_a11y.tr(),
      child: Container(
        width: 32,
        height: 32,
        decoration: BoxDecoration(color: c.accentSoft, shape: BoxShape.circle),
        alignment: Alignment.center,
        child: AppIcon(AppIcons.flame, size: 18, color: c.accent),
      ),
    );
  }
}

/// Muzlatgich bilan saqlangan kun — seriya uzilmagan, lekin o'qilmagan.
class _FrozenDot extends StatelessWidget {
  const _FrozenDot();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      width: 32,
      height: 32,
      decoration: BoxDecoration(color: c.primarySoft, shape: BoxShape.circle),
      alignment: Alignment.center,
      child: AppIcon(AppIcons.snowflake, size: 16, color: c.primary),
    );
  }
}

class _TodayDot extends StatelessWidget {
  const _TodayDot({required this.percent});

  final int percent;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return CustomPaint(
      painter: DashedCirclePainter(color: c.accent),
      child: SizedBox(
        width: 32,
        height: 32,
        child: Center(
          child: Text(
            '$percent%',
            maxLines: 1,
            style: v2Text(
              11,
              v2Normal(11),
              weight: FontWeight.w700,
              color: c.accentStrong,
            ),
          ),
        ),
      ),
    );
  }
}

class _EmptyDot extends StatelessWidget {
  const _EmptyDot();

  @override
  Widget build(BuildContext context) => Container(
    width: 32,
    height: 32,
    decoration: BoxDecoration(
      color: context.c.surfaceSunken,
      shape: BoxShape.circle,
    ),
  );
}

/// 72px halqa: r=30, chiziq 7, accent / track; markazda bugungi daqiqa
/// ("8" + "daq"). Maqsad soni sarlavhada ("Kunlik maqsad · 5 daq").
class _GoalRing extends StatelessWidget {
  const _GoalRing({
    required this.progress,
    required this.today,
    required this.goal,
  });

  final double progress;
  final int today;
  final int goal;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return SizedBox(
      width: 72,
      height: 72,
      child: CustomPaint(
        painter: _RingPainter(
          progress: progress,
          color: c.accent,
          track: c.track,
        ),
        child: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                '$today',
                style: v2Text(20, 22, weight: FontWeight.w700, color: c.ink),
              ),
              Text(
                LocaleKeys.v2home_goal_unit.tr(),
                maxLines: 1,
                style: v2Text(11, 13, color: c.inkSoft),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  _RingPainter({
    required this.progress,
    required this.color,
    required this.track,
  });

  final double progress;
  final Color color;
  final Color track;

  @override
  void paint(Canvas canvas, Size size) {
    const radius = 30.0;
    const stroke = 7.0;
    final rect = Rect.fromCircle(
      center: size.center(Offset.zero),
      radius: radius,
    );
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke;
    canvas.drawArc(rect, 0, 2 * math.pi, false, paint..color = track);
    final p = progress.clamp(0.0, 1.0);
    if (p <= 0) return;
    canvas.drawArc(
      rect,
      -math.pi / 2,
      2 * math.pi * p,
      false,
      paint
        ..color = color
        ..strokeCap = StrokeCap.round,
    );
  }

  @override
  bool shouldRepaint(_RingPainter old) =>
      old.progress != progress || old.color != color || old.track != track;
}
