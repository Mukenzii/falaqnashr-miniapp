import 'dart:async';
import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../auth/presentation/bloc/auth_state.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../../domain/gamification_models.dart';
import '../../domain/streak_calendar.dart';
import '../gamification_actions.dart' show gamRewardsEnabled, gamWrappedEnabled;
import '../gamification_celebrations.dart';
import '../overlays/badge_sheet.dart';
import '../overlays/goal_celebration.dart';
import '../overlays/goal_sheet.dart';
import '../overlays/level_up_overlay.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// "Yutuqlar" tabi — V2Achievements (Achievements.dc.html).
///
/// Demo (faqat debug/profile): daraja kartasini bosib turish — V2LevelUp,
/// maqsad kartasini — V2Celebration, nishonni — V2Badge.
class AchievementsPage extends StatefulWidget {
  const AchievementsPage({super.key});

  @override
  State<AchievementsPage> createState() => _AchievementsPageState();
}

class _AchievementsPageState extends State<AchievementsPage> {
  final _repo = GamificationRepository.instance;

  /// Statistika davri — faqat statistika kartasi qayta quriladi, butun
  /// sahifa emas.
  final _period = ValueNotifier<GamStatsPeriod>(GamStatsPeriod.week);

  /// Oxirgi chizilgan avtorizatsiya holati (faqat o'zgarganda qayta quriladi).
  late bool _authed = _repo.isAuthed;

  @override
  void initState() {
    super.initState();
    // Server bayramlari (`/me/celebrations`) — idempotent.
    installGamificationCelebrations();
    // Reyting (do'stlar · hafta) oldindan olinadi (2 daq memo) — "Do'stlar"
    // kartasi bosilganda sahifa skeletsiz, darhol chiqadi.
    final repo = GamificationRepository.instance;
    if (repo.isAuthed) {
      unawaited(
        repo
            .fetchLeaderboard(LbScope.friends, LbPeriod.week)
            .then((_) {}, onError: (Object _) {}),
      );
      // Seriya kalendari (joriy oy) — seriya kartasi bosilganda darhol.
      final days = repo.currentSummary.last7Days;
      final t = gamReadingToday(
        serverDayKey: days.isEmpty ? null : days.last.dayKey,
      );
      unawaited(
        repo
            .fetchStreakCalendar(t.year, t.month)
            .then((_) {}, onError: (Object _) {}),
      );
    }
  }

  @override
  void dispose() {
    _period.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // Kirish/chiqishdan keyin tab qayta chizilsin (token holati o'zgaradi).
    return BlocBuilder<AuthBloc, AuthState>(
      buildWhen: (_, _) => _repo.isAuthed != _authed,
      builder: (context, _) {
        _authed = _repo.isAuthed;
        return _authed ? _buildAuthed(context) : _buildGuest(context);
      },
    );
  }

  /// Mehmon: bitta kirish taklifi — bo'limlar so'rov yubormaydi (ilgari har
  /// bo'lim 401 bilan "Yuklab bo'lmadi" ko'rsatardi).
  Widget _buildGuest(BuildContext context) {
    final c = context.c;
    return GamStatusBar(
      child: Scaffold(
        backgroundColor: c.bg,
        body: ListView(
          padding: EdgeInsets.only(
            top: gamTop(context, 52),
            bottom: MediaQuery.paddingOf(context).bottom,
          ),
          children: [
            ResponsiveCenter(
              maxWidth: 560,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    child: GamTopBar(title: LocaleKeys.achievements_title.tr()),
                  ),
                  const SizedBox(height: 32),
                  const GamSignInPrompt(),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildAuthed(BuildContext context) {
    final c = context.c;
    final padding = MediaQuery.paddingOf(context);
    return GamStatusBar(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Stack(
          children: [
            ValueListenableBuilder<GamSummary>(
              valueListenable: _repo.summary,
              builder: (context, s, _) => AcornRefresh(
                onRefresh: _repo.refresh,
                edgeOffset: padding.top,
                child: ListView(
                  physics: const ClampingScrollPhysics(
                    parent: AlwaysScrollableScrollPhysics(),
                  ),
                  padding: EdgeInsets.only(
                    top: gamTop(context, 52),
                    bottom: padding.bottom,
                  ),
                  children: [
                    ResponsiveCenter(
                      maxWidth: 560,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          _header(context),
                          // Bo'limlar admin flag'lari bilan; o'chirilgani
                          // oraliq qoldirmaydi.
                          for (final section in _sections(s)) ...[
                            const SizedBox(height: 24),
                            section,
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            // Status bar ostida kontent ko'rinmasin.
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: padding.top,
              child: ColoredBox(color: c.bg),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _sections(GamSummary s) {
    bool on(String key) => AppConfigService.flag(key);
    return [
      if (on('gamification.levels')) _LevelCard(summary: s),
      if (on('gamification.streak') || on('gamification.dailyGoal'))
        _StreakGoalRow(summary: s),
      if (on('gamification.stats')) _StatsCard(periodNotifier: _period),
      // Yillik marafon — admin flag'i bilan (Q18).
      if (on('gamification.yearlyChallenge')) const _MarathonCard(),
      if (on('gamification.badges')) const _BadgesSection(),
      if (on('social.friends')) const _FriendsCard(),
    ];
  }

  Widget _header(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 8),
    child: GamTopBar(
      // Tab ildizi — "Orqaga" yo'q (dizaynda yopilgan).
      title: LocaleKeys.achievements_title.tr(),
      // Wrapped — admin flag'i bilan ([gamWrappedEnabled]).
      trailing: gamWrappedEnabled
          ? AppIconButton(
              icon: AppIcons.share,
              iconSize: 22,
              tooltip: LocaleKeys.v2gam_share.tr(),
              onPressed: () => context.push(AppRoutes.gamWrapped),
            )
          : null,
    ),
  );
}

// ─────────────────────────────── Daraja ───────────────────────────────────

class _LevelCard extends StatelessWidget {
  const _LevelCard({required this.summary});

  final GamSummary summary;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final repo = GamificationRepository.instance;
    final config = repo.config.value;
    // Server darajasi (pasaymaydi), bo'lmasa yong'oqdan.
    final level = repo.level;
    final next = config.nextLevel(level);
    final max = next?.minAcorns ?? summary.acorns;
    final progress = max <= 0 ? 1.0 : summary.acorns / max;
    return GestureDetector(
      onTap: gamRewardsEnabled
          ? () => context.push(AppRoutes.gamRewards)
          : null,
      onLongPress: kReleaseMode
          ? null
          : () => showLevelUp(
              context,
              next ?? level,
              acornsTotal: next?.minAcorns ?? summary.acorns,
            ),
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 20),
        constraints: const BoxConstraints(minHeight: 150),
        decoration: BoxDecoration(
          color: c.accentSoft,
          borderRadius: BorderRadius.circular(AppRadius.xl),
        ),
        child: Stack(
          children: [
            Positioned(
              right: 8,
              bottom: 0,
              child: Image.asset(
                GamAssets.mascotFull,
                width: 116,
                height: 136,
                cacheWidth: gamCacheWidth(
                  context,
                  116,
                  GamAssets.mascotFullWidth,
                ),
                fit: BoxFit.contain,
                alignment: Alignment.bottomCenter,
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 20, 130, 20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    LocaleKeys.v2gam_level_overline.tr(
                      namedArgs: {'n': '${level.index}'},
                    ),
                    style: gsOver(c.accentStrong),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    level.name,
                    style: gs(26, lh: 32, w: FontWeight.w800, c: c.ink),
                  ),
                  const SizedBox(height: 12),
                  GamBar(
                    value: progress,
                    track: const Color(0x2EF08C14),
                    fill: c.accent,
                  ),
                  const SizedBox(height: 8),
                  Text.rich(
                    TextSpan(
                      children: [
                        TextSpan(
                          text: formatThousands(summary.acorns),
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        TextSpan(
                          text:
                              ' ${LocaleKeys.v2gam_level_progress.tr(namedArgs: {'max': formatThousands(max)})}',
                        ),
                      ],
                    ),
                    style: gs(13, lh: 18, c: c.ink),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    next == null
                        ? LocaleKeys.v2gam_level_max.tr()
                        : LocaleKeys.v2gam_level_to_next.tr(
                            namedArgs: {
                              'level': next.name,
                              'n': formatThousands(
                                math.max(0, next.minAcorns - summary.acorns),
                              ),
                            },
                          ),
                    style: gs(12, lh: 16, c: c.inkSoft),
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

// ─────────────────────────────── Seriya + maqsad ──────────────────────────

class _StreakGoalRow extends StatelessWidget {
  const _StreakGoalRow({required this.summary});

  final GamSummary summary;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final s = summary;
    final showStreak = AppConfigService.flag('gamification.streak');
    final showGoal = AppConfigService.flag('gamification.dailyGoal');
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (showStreak)
              Expanded(
                child: AppCard(
                  radius: 22,
                  // Seriya kalendari (V2StreakCalendar).
                  onTap: () => context.push(AppRoutes.achievementsStreak),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      AppIcon(AppIcons.flame, size: 32, color: c.accent),
                      const SizedBox(height: 6),
                      Text(
                        LocaleKeys.v2gam_days.plural(s.streakDays),
                        style: gs(22, lh: 28, w: FontWeight.w800, c: c.ink),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        LocaleKeys.v2gam_streak_caption.tr(
                          namedArgs: {'best': '${s.longestStreak}'},
                        ),
                        style: gs(13, lh: 18, c: c.inkSoft),
                      ),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          AppIcon(
                            AppIcons.snowflake,
                            size: 14,
                            color: c.primary,
                          ),
                          const SizedBox(width: 4),
                          Flexible(
                            child: Text(
                              s.freezes > 0
                                  ? LocaleKeys.v2gam_freezes_count.plural(
                                      s.freezes,
                                    )
                                  : LocaleKeys.v2gam_freezes_none.tr(),
                              style: gs(12, lh: 16, c: c.inkSoft),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            if (showStreak && showGoal) const SizedBox(width: 12),
            if (showGoal)
              Expanded(
                child: GestureDetector(
                  onLongPress: kReleaseMode
                      ? null
                      : () => showGoalReachedCelebration(context),
                  child: AppCard(
                    radius: 22,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(
                          width: 52,
                          height: 52,
                          child: Center(
                            // r=21, stroke 6 (52px ichida).
                            child: TweenAnimationBuilder<double>(
                              tween: Tween(begin: 0, end: s.goalProgress),
                              duration: AppMotion.slow,
                              curve: Curves.easeOutCubic,
                              builder: (context, v, _) => AppProgressRing(
                                value: v,
                                size: 48,
                                strokeWidth: 6,
                                color: c.accent,
                                trackColor: c.track,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          LocaleKeys.v2gam_goal_progress.tr(
                            namedArgs: {
                              'today': '${s.todayMinutes}',
                              'goal': '${s.goalMinutes}',
                            },
                          ),
                          style: gs(22, lh: 28, w: FontWeight.w800, c: c.ink),
                        ),
                        if (s.pendingGoalMinutes != null) ...[
                          const SizedBox(height: 2),
                          Text(
                            LocaleKeys.v2gam_goal_pending.tr(
                              namedArgs: {'n': '${s.pendingGoalMinutes}'},
                            ),
                            style: gs(12, lh: 16, c: c.inkSoft),
                          ),
                        ],
                        const SizedBox(height: 6),
                        GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: () => showGoalSheet(context),
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(minHeight: 24),
                            child: Text(
                              LocaleKeys.v2gam_goal_change.tr(),
                              style: gs(
                                13,
                                lh: 18,
                                w: FontWeight.w600,
                                c: c.primary,
                              ),
                            ),
                          ),
                        ),
                      ],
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

// ─────────────────────────────── Statistika ───────────────────────────────

class _StatsCard extends StatelessWidget {
  const _StatsCard({required this.periodNotifier});

  final ValueNotifier<GamStatsPeriod> periodNotifier;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final repo = GamificationRepository.instance;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: AppCard(
        padding: const EdgeInsets.all(18),
        child: ValueListenableBuilder<GamStatsPeriod>(
          valueListenable: periodNotifier,
          builder: (context, period, _) => GamFuture<GamStats>(
            reloadKey: period,
            placeholderHeight: 320,
            load: () => repo.fetchStats(period),
            builder: (context, stats) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 12,
                  runSpacing: 12,
                  children: [
                    Text(
                      LocaleKeys.v2gam_stats_title.tr(),
                      style: gs(18, lh: 24, w: FontWeight.w700, c: c.ink),
                    ),
                    GamSegmented(
                      labels: [
                        LocaleKeys.v2gam_period_week.tr(),
                        LocaleKeys.v2gam_period_month.tr(),
                        LocaleKeys.v2gam_period_year.tr(),
                      ],
                      index: period.index,
                      onChanged: (i) =>
                          periodNotifier.value = GamStatsPeriod.values[i],
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Text(
                  gamDuration(stats.totalMinutes),
                  style: gs(28, lh: 34, w: FontWeight.w800, c: c.ink),
                ),
                const SizedBox(height: 2),
                Text(
                  switch (period) {
                    GamStatsPeriod.week => LocaleKeys.v2gam_stats_caption_week,
                    GamStatsPeriod.month =>
                      LocaleKeys.v2gam_stats_caption_month,
                    GamStatsPeriod.year => LocaleKeys.v2gam_stats_caption_year,
                  }.tr(),
                  style: gs(13, lh: 18, c: c.inkSoft),
                ),
                const SizedBox(height: 16),
                _StatsChart(stats: stats),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: _tile(
                        context,
                        formatThousands(stats.totalMinutes),
                        LocaleKeys.v2gam_unit_minutes.tr(),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _tile(
                        context,
                        formatThousands(stats.pages),
                        LocaleKeys.v2gam_unit_pages.tr(),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _tile(
                        context,
                        '${stats.booksFinished}',
                        LocaleKeys.v2gam_unit_books.tr(),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _tile(BuildContext context, String value, String label) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            value,
            style: gs(17, lh: 22, w: FontWeight.w700, c: c.ink),
          ),
          const SizedBox(height: 2),
          Text(label, style: gs(12, c: c.inkSoft)),
        ],
      ),
    );
  }
}

/// 150px grafik: ustunlar (maqsadga yetgan — primary, yetmagan —
/// primaryMuted) + punktir maqsad chizig'i.
///
/// Ustunni bosish / bosib turish — ustida qiymat pufakchasi ("Ju · 24 daq";
/// yil — "Oktabr · kuniga o'rtacha 12 daq"). Qo'yib yuborilganda yashirinadi
/// (oddiy bosishda — biroz turib). Ma'lumot — yuklangan [GamStats], yangi
/// so'rov yo'q. Server ustunni o'qish/tinglashga ajratmaydi — jami.
class _StatsChart extends StatefulWidget {
  const _StatsChart({required this.stats});

  final GamStats stats;

  @override
  State<_StatsChart> createState() => _StatsChartState();
}

class _StatsChartState extends State<_StatsChart> {
  static const double _height = 150;
  static const double _barMax = 128;
  static const double _labelH = 14;
  static const double _labelGap = 6;

  int? _selected;
  Timer? _hideTimer;

  @override
  void didUpdateWidget(_StatsChart old) {
    super.didUpdateWidget(old);
    if (!identical(old.stats, widget.stats)) _hide();
  }

  @override
  void dispose() {
    _hideTimer?.cancel();
    super.dispose();
  }

  void _show(int i, {Duration? autoHide}) {
    _hideTimer?.cancel();
    if (autoHide != null) _hideTimer = Timer(autoHide, _hide);
    if (i != _selected) setState(() => _selected = i);
  }

  void _hide() {
    _hideTimer?.cancel();
    if (mounted && _selected != null) setState(() => _selected = null);
  }

  /// Pufakcha / Semantics matni.
  String _tip(GamStatsBucket bucket) {
    final d = bucket.date;
    final value = gamDuration(bucket.minutes);
    switch (widget.stats.period) {
      case GamStatsPeriod.week:
        return '${gamWeekday(d)} · $value';
      case GamStatsPeriod.month:
        final day = LocaleKeys.v2gam_streak_day_month.tr(
          namedArgs: {'d': '${d.day}', 'm': 'v2gam.month_gen_${d.month}'.tr()},
        );
        return '$day · $value';
      case GamStatsPeriod.year:
        // Yil ustuni — oy bo'yicha kunlik o'rtacha (sarlavhadagi kabi).
        final avg = LocaleKeys.v2gam_stats_tip_avg.tr(namedArgs: {'v': value});
        return '${'v2gam.month_name_${d.month}'.tr()} · $avg';
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final stats = widget.stats;
    final b = stats.buckets;
    if (b.isEmpty) return const SizedBox(height: _height);
    final maxV = b.map((e) => e.minutes).reduce(math.max);
    final scale = math.max(maxV, stats.goalMinutes) + 1;
    final gap = b.length <= 7 ? 10.0 : (b.length <= 12 ? 6.0 : 3.0);
    const base = _labelH + _labelGap;
    final goalBottom = base + stats.goalMinutes / scale * _barMax - 1;
    double barH(int i) => (b[i].minutes / scale * _barMax).roundToDouble();
    return SizedBox(
      height: _height,
      child: LayoutBuilder(
        builder: (context, cons) {
          final colW = (cons.maxWidth - gap * (b.length - 1)) / b.length;
          final barW = math.min(colW, 28.0);
          final radius = math.min(8.0, barW / 2);
          String? label(int i) {
            final d = b[i].date;
            switch (stats.period) {
              case GamStatsPeriod.week:
                return gamWeekday(d);
              case GamStatsPeriod.month:
                return (b.length - 1 - i) % 7 == 0 ? '${d.day}' : null;
              case GamStatsPeriod.year:
                return gamMonthInitial(d);
            }
          }

          int indexAt(Offset p) =>
              (p.dx / (colW + gap)).floor().clamp(0, b.length - 1);
          final sel = _selected;

          return GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapDown: (d) => _show(indexAt(d.localPosition)),
            onTapUp: (d) => _show(
              indexAt(d.localPosition),
              autoHide: const Duration(seconds: 2),
            ),
            onTapCancel: _hide,
            onLongPressStart: (d) => _show(indexAt(d.localPosition)),
            onLongPressMoveUpdate: (d) => _show(indexAt(d.localPosition)),
            onLongPressEnd: (_) => _hide(),
            onLongPressCancel: _hide,
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                for (var i = 0; i < b.length; i++)
                  Positioned(
                    left: i * (colW + gap) + (colW - barW) / 2,
                    bottom: base,
                    width: barW,
                    child: Semantics(
                      container: true,
                      label: _tip(b[i]),
                      child: TweenAnimationBuilder<double>(
                        key: ValueKey('${stats.period}-$i'),
                        tween: Tween(begin: 0, end: barH(i)),
                        duration: AppMotion.slow,
                        curve: Curves.easeOutCubic,
                        builder: (context, h, _) => Container(
                          height: h,
                          decoration: BoxDecoration(
                            color: b[i].goalMet ? c.primary : c.primaryMuted,
                            borderRadius: BorderRadius.vertical(
                              top: Radius.circular(radius),
                              bottom: Radius.circular(math.min(4, radius)),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                for (var i = 0; i < b.length; i++)
                  if (label(i) case final text?)
                    Positioned(
                      left: i * (colW + gap) + colW / 2 - 15,
                      width: 30,
                      bottom: 0,
                      height: _labelH,
                      child: ExcludeSemantics(
                        child: Text(
                          text,
                          textAlign: TextAlign.center,
                          maxLines: 1,
                          style: gs(
                            11,
                            lh: 14,
                            w: FontWeight.w600,
                            c: c.inkSoft,
                          ),
                        ),
                      ),
                    ),
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: goalBottom,
                  child: GamDashedLine(color: c.accent),
                ),
                Positioned(
                  right: 0,
                  bottom: goalBottom + 4,
                  child: Container(
                    color: c.surface,
                    padding: const EdgeInsets.only(left: 4),
                    child: Text(
                      LocaleKeys.v2gam_minutes_short.tr(
                        namedArgs: {'n': '${stats.goalMinutes}'},
                      ),
                      style: gs(
                        11,
                        lh: 14,
                        w: FontWeight.w700,
                        c: c.accentStrong,
                      ),
                    ),
                  ),
                ),
                if (sel != null && sel < b.length)
                  Positioned.fill(
                    child: IgnorePointer(
                      child: ExcludeSemantics(
                        child: CustomSingleChildLayout(
                          delegate: _TipLayout(
                            centerX: sel * (colW + gap) + colW / 2,
                            barTop: _height - base - barH(sel),
                          ),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 5,
                            ),
                            decoration: BoxDecoration(
                              color: c.ink,
                              borderRadius: BorderRadius.circular(AppRadius.md),
                            ),
                            child: Text(
                              _tip(b[sel]),
                              maxLines: 1,
                              style: gs(
                                12,
                                lh: 16,
                                w: FontWeight.w700,
                                c: c.bg,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Pufakcha: ustun markazi ustida, grafik kengligidan chiqmaydi.
class _TipLayout extends SingleChildLayoutDelegate {
  const _TipLayout({required this.centerX, required this.barTop});

  final double centerX;
  final double barTop;

  @override
  BoxConstraints getConstraintsForChild(BoxConstraints constraints) =>
      BoxConstraints(maxWidth: constraints.maxWidth);

  @override
  Offset getPositionForChild(Size size, Size childSize) {
    final double x = (centerX - childSize.width / 2).clamp(
      0.0,
      math.max(0.0, size.width - childSize.width),
    );
    // Juda baland ustunda — grafik ustidan biroz chiqadi (Clip.none).
    final y = math.max(-childSize.height, barTop - childSize.height - 6);
    return Offset(x, y);
  }

  @override
  bool shouldRelayout(_TipLayout old) =>
      old.centerX != centerX || old.barTop != barTop;
}

// ─────────────────────────────── Marafon ──────────────────────────────────

class _MarathonCard extends StatelessWidget {
  const _MarathonCard();

  /// Sarlavha: admin tahrirlagan `app-config.yearlyChallenge.title` (shu tilda
  /// bo'lsa; `{year}`, `{target}`), aks holda ilova tarjimasi. Yil va maqsad —
  /// serverdan (`GET /me/challenges/yearly`), ilovada qattiq yozilmagan.
  static String _title(BuildContext context, GamYearlyChallenge y) {
    final raw = AppConfigService.current.section('yearlyChallenge')?['title'];
    final admin = raw == null
        ? null
        : LocalizedText.fromJson(raw).values[gamLang(context)]?.trim();
    if (admin != null && admin.isNotEmpty) {
      return admin
          .replaceAll('{year}', '${y.year}')
          .replaceAll('{target}', '${y.targetBooks}');
    }
    return LocaleKeys.v2gam_marathon_title.tr(
      namedArgs: {'year': '${y.year}', 'n': '${y.targetBooks}'},
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return GamFuture<GamYearlyChallenge>(
      placeholderHeight: 108,
      load: GamificationRepository.instance.fetchYearlyChallenge,
      builder: (context, y) {
        final status = y.completed
            ? LocaleKeys.v2gam_marathon_done.tr()
            : y.aheadBy > 0
            ? LocaleKeys.v2gam_marathon_ahead.plural(y.aheadBy)
            : y.aheadBy < 0
            ? LocaleKeys.v2gam_marathon_behind.plural(-y.aheadBy)
            : LocaleKeys.v2gam_marathon_on_track.tr();
        return Container(
          margin: const EdgeInsets.symmetric(horizontal: 20),
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: c.primarySoft,
            borderRadius: BorderRadius.circular(AppRadius.xl),
          ),
          child: Column(
            children: [
              Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: c.surface,
                      borderRadius: BorderRadius.circular(AppRadius.md),
                    ),
                    child: AppIcon(AppIcons.trophy, color: c.primary),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _title(context, y),
                          style: gs(16, lh: 22, w: FontWeight.w700, c: c.ink),
                        ),
                        const SizedBox(height: 2),
                        Text(status, style: gs(13, lh: 18, c: c.inkSoft)),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Text(
                    '${y.finishedBooks}',
                    style: gs(20, lh: 26, w: FontWeight.w700, c: c.primary),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              GamBar(value: y.progress, track: c.surface, fill: c.primary),
            ],
          ),
        );
      },
    );
  }
}

// ─────────────────────────────── Nishonlar ────────────────────────────────

class _BadgesSection extends StatelessWidget {
  const _BadgesSection();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return GamFuture<GamBadgeList>(
      placeholderHeight: 260,
      load: GamificationRepository.instance.fetchBadges,
      builder: (context, list) {
        final items = list.preview;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.only(left: 20, right: 20),
              child: Row(
                children: [
                  Expanded(
                    child: Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(text: LocaleKeys.v2gam_badges_title.tr()),
                          TextSpan(
                            text: ' ${list.unlocked} / ${list.total}',
                            style: gs(15, w: FontWeight.w600, c: c.inkSoft),
                          ),
                        ],
                      ),
                      style: gs(20, lh: 26, w: FontWeight.w700, c: c.ink),
                    ),
                  ),
                  GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () => context.push(AppRoutes.achievementsBadges),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 44),
                      child: Row(
                        children: [
                          Text(
                            LocaleKeys.v2gam_see_all.tr(),
                            style: gs(14, w: FontWeight.w600, c: c.primary),
                          ),
                          const SizedBox(width: 2),
                          AppIcon(
                            AppIcons.chevronRight,
                            size: 18,
                            color: c.primary,
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: BadgeGrid(badges: items),
            ),
          ],
        );
      },
    );
  }
}

/// 3 ustunli nishonlar to'ri (ustunlar orasi 10, qatorlar 16).
class BadgeGrid extends StatelessWidget {
  const BadgeGrid({super.key, required this.badges, this.showRule = false});

  final List<GamBadge> badges;
  final bool showRule;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (var r = 0; r < badges.length; r += 3) ...[
        if (r > 0) const SizedBox(height: 16),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = r; i < r + 3; i++) ...[
              if (i > r) const SizedBox(width: 10),
              Expanded(
                child: i < badges.length
                    ? BadgeTile(
                        badge: badges[i],
                        showRule: showRule,
                        onTap: () => showBadgeDetails(context, badges[i]),
                        onLongPress: kReleaseMode
                            ? null
                            : () => showBadgeUnlocked(context, badges[i]),
                      )
                    : const SizedBox(),
              ),
            ],
          ],
        ),
      ],
    ],
  );
}

// ─────────────────────────────── Do'stlar ─────────────────────────────────

class _FriendsCard extends StatelessWidget {
  const _FriendsCard();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final me = GamMe.of(context);
    final reward = GamificationRepository.instance.config.value.inviteReward;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: AppCard(
        padding: const EdgeInsets.fromLTRB(0, 8, 0, 16),
        onTap: () => context.push(
          '${AppRoutes.achievementsLeaderboard}?scope=friends&period=week',
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      LocaleKeys.v2gam_friends_week_title.tr(),
                      style: gs(18, lh: 24, w: FontWeight.w700, c: c.ink),
                    ),
                  ),
                  Text(
                    LocaleKeys.v2gam_acorns.tr(),
                    style: gs(12, c: c.inkSoft),
                  ),
                ],
              ),
            ),
            GamFuture<GamLeaderboard>(
              placeholderHeight: 168,
              // To'liq ro'yxat (initState'da oldindan olingan, 2 daq memo)
              // dan dastlabki 3 tasi — alohida `limit=3` so'rovi kerak emas.
              load: () => GamificationRepository.instance.fetchLeaderboard(
                LbScope.friends,
                LbPeriod.week,
              ),
              builder: (context, lb) => Column(
                children: [
                  for (final e in lb.items.take(3))
                    Container(
                      margin: const EdgeInsets.symmetric(horizontal: 8),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 6,
                      ),
                      constraints: const BoxConstraints(minHeight: 56),
                      decoration: BoxDecoration(
                        color: e.isMe ? c.primarySoft : Colors.transparent,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Row(
                        children: [
                          SizedBox(
                            width: 22,
                            child: Text(
                              '${e.rank}',
                              textAlign: TextAlign.center,
                              style: gs(15, w: FontWeight.w800, c: c.inkSoft),
                            ),
                          ),
                          const SizedBox(width: 12),
                          InitialsAvatar(
                            initials: e.isMe && me.firstName != null
                                ? me.firstName!.characters.first.toUpperCase()
                                : e.initials,
                            neutral: true,
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(
                              e.isMe
                                  ? LocaleKeys.v2gam_me_suffix.tr(
                                      namedArgs: {
                                        'name': me.firstName ?? e.displayName,
                                      },
                                    )
                                  : e.displayName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: gs(
                                15,
                                lh: 20,
                                w: FontWeight.w600,
                                c: c.ink,
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Text(
                            formatThousands(e.points),
                            style: gs(
                              15,
                              w: FontWeight.w700,
                              c: c.accentStrong,
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              child: Builder(
                builder: (ctx) => GamPillButton(
                  label: LocaleKeys.v2gam_invite_cta.tr(
                    namedArgs: {'n': '$reward'},
                  ),
                  height: 48,
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  background: c.primarySoft,
                  foreground: c.primary,
                  onPressed: () => gamShareInvite(ctx),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
