import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/constants/share_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../../domain/gamification_models.dart';
import '../v2_icons.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';

/// V2Celebration (Celebration.dc.html) — "Kunlik maqsad bajarildi!".
/// [payload] berilmasa — joriy holatdan ("hozirgina bajarildi").
Future<void> showGoalReachedCelebration(
  BuildContext context, {
  GoalReachedPayload? payload,
}) {
  final data =
      payload ??
      GoalReachedPayload.fromSummary(
        GamificationRepository.instance.summary.value,
      );
  return showGeneralDialog<void>(
    context: context,
    useRootNavigator: true,
    barrierDismissible: true,
    barrierLabel: LocaleKeys.v2gam_close.tr(),
    barrierColor: context.c.scrim,
    transitionDuration: AppMotion.base,
    pageBuilder: (ctx, _, _) => GoalCelebration(payload: data),
    transitionBuilder: (ctx, a, _, child) =>
        FadeTransition(opacity: a, child: child),
  );
}

class GoalCelebration extends StatefulWidget {
  const GoalCelebration({super.key, required this.payload});

  final GoalReachedPayload payload;

  @override
  State<GoalCelebration> createState() => _GoalCelebrationState();
}

class _GoalCelebrationState extends State<GoalCelebration>
    with SingleTickerProviderStateMixin {
  /// "Xursand": sakrash 12px + yong'oqlar portlashi (spring, 900ms).
  late final AnimationController _joy = AnimationController(
    vsync: this,
    duration: AppMotion.celebrate,
  );

  @override
  void initState() {
    super.initState();
    Future.delayed(const Duration(milliseconds: 250), () {
      if (mounted) _joy.forward();
    });
  }

  @override
  void dispose() {
    _joy.dispose();
    super.dispose();
  }

  void _share(BuildContext context) {
    final p = widget.payload;
    gamShare(
      context,
      LocaleKeys.v2gam_share_goal_text.tr(
        namedArgs: {
          'minutes': '${p.minutesToday}',
          'streak': '${p.streakDays}',
          'link': ShareLinks.webBase,
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final p = widget.payload;
    final me = GamMe.of(context);
    final width = MediaQuery.sizeOf(context).width;
    final cardW = (width - 40).clamp(0.0, 400.0);

    // Bezaklar karta tepasiga nisbatan (karta tepasi = 110).
    Widget deco(
      Widget child, {
      double? left,
      double? right,
      required double top,
      double angle = 0,
      double dx = 0,
      double dy = 0,
    }) => Positioned(
      left: left,
      right: right,
      top: 110 + top,
      child: AnimatedBuilder(
        animation: _joy,
        builder: (context, child) {
          final t = Curves.elasticOut.transform(_joy.value);
          return Transform.translate(
            offset: Offset(dx * (1 - t), dy * (1 - t)),
            child: Transform.rotate(
              angle: angle,
              child: Transform.scale(scale: t.clamp(0.0, 1.2), child: child),
            ),
          );
        },
        child: child,
      ),
    );

    return Material(
      type: MaterialType.transparency,
      child: Stack(
        children: [
          Positioned.fill(
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => Navigator.of(context).pop(),
            ),
          ),
          Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(vertical: 24),
              child: PopIn(
                child: SizedBox(
                  width: cardW,
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Container(
                        margin: const EdgeInsets.only(top: 110),
                        padding: const EdgeInsets.fromLTRB(24, 96, 24, 20),
                        decoration: BoxDecoration(
                          color: c.surface,
                          borderRadius: BorderRadius.circular(AppRadius.hero),
                          border: Border.all(color: c.outline),
                          boxShadow: AppShadows.float(c.isDark),
                        ),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              LocaleKeys.v2gam_goal_done_title.tr(),
                              textAlign: TextAlign.center,
                              style: gs(
                                24,
                                lh: 30,
                                w: FontWeight.w800,
                                c: c.ink,
                              ),
                            ),
                            const SizedBox(height: 14),
                            Text(
                              LocaleKeys.v2gam_goal_done_body.tr(
                                namedArgs: {
                                  'minutes': '${p.minutesToday}',
                                  'streak': '${p.streakDays}',
                                  'name': me.greetingName,
                                },
                              ),
                              textAlign: TextAlign.center,
                              style: gs(15, lh: 22, c: c.inkSoft),
                            ),
                            const SizedBox(height: 14),
                            Wrap(
                              spacing: 10,
                              runSpacing: 10,
                              alignment: WrapAlignment.center,
                              children: [
                                GamChip(
                                  minHeight: 40,
                                  padding: const EdgeInsets.fromLTRB(
                                    10,
                                    6,
                                    14,
                                    6,
                                  ),
                                  fontSize: 16,
                                  fontWeight: FontWeight.w800,
                                  leading: AppIcon(
                                    AppIcons.flame,
                                    size: 22,
                                    color: c.accent,
                                  ),
                                  label: LocaleKeys.v2gam_days.plural(
                                    p.streakDays,
                                  ),
                                ),
                                GamChip(
                                  minHeight: 40,
                                  padding: const EdgeInsets.fromLTRB(
                                    10,
                                    6,
                                    14,
                                    6,
                                  ),
                                  fontSize: 16,
                                  fontWeight: FontWeight.w800,
                                  leading: const AcornIcon(size: 22),
                                  label: LocaleKeys.v2gam_acorns_plus.plural(
                                    p.acorns,
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 14),
                            Padding(
                              padding: const EdgeInsets.only(
                                top: 12,
                                bottom: 4,
                              ),
                              child: Row(
                                children: [
                                  for (
                                    var i = 0;
                                    i < p.last7Days.length;
                                    i++
                                  ) ...[
                                    if (i > 0) const SizedBox(width: 4),
                                    Expanded(child: _Day(day: p.last7Days[i])),
                                  ],
                                ],
                              ),
                            ),
                            const SizedBox(height: 14),
                            AppButton(
                              label: LocaleKeys.v2gam_continue.tr(),
                              onPressed: () => Navigator.of(context).pop(),
                            ),
                            const SizedBox(height: 14),
                            Builder(
                              builder: (ctx) => GamPillButton(
                                label: LocaleKeys.v2gam_share.tr(),
                                icon: AppIcons.share,
                                iconSize: 18,
                                height: 44,
                                fontSize: 15,
                                fontWeight: FontWeight.w600,
                                horizontalPadding: 16,
                                expand: false,
                                background: Colors.transparent,
                                foreground: c.primary,
                                onPressed: () => _share(ctx),
                              ),
                            ),
                          ],
                        ),
                      ),
                      // Maskot — sakraydi.
                      Positioned(
                        top: 0,
                        left: 0,
                        right: 0,
                        child: Center(
                          child: AnimatedBuilder(
                            animation: _joy,
                            builder: (context, child) {
                              final t = _joy.value;
                              // 0 → -12 → 0 (prujina).
                              final up = t < .35
                                  ? Curves.easeOut.transform(t / .35)
                                  : 1 -
                                        Curves.bounceOut.transform(
                                          (t - .35) / .65,
                                        );
                              return Transform.translate(
                                offset: Offset(0, -12 * up),
                                child: child,
                              );
                            },
                            child: Image.asset(
                              GamAssets.mascotFull,
                              width: 164,
                              height: 192,
                              cacheWidth: gamCacheWidth(
                                context,
                                164,
                                GamAssets.mascotFullWidth,
                              ),
                              fit: BoxFit.contain,
                            ),
                          ),
                        ),
                      ),
                      deco(
                        const AcornIcon(size: 26),
                        left: 44,
                        top: -40,
                        angle: -.314,
                        dx: 60,
                        dy: 60,
                      ),
                      deco(
                        const AcornIcon(size: 20),
                        right: 52,
                        top: -70,
                        angle: .384,
                        dx: -60,
                        dy: 70,
                      ),
                      deco(
                        const GamShape(
                          path: _spark,
                          color: Color(0xFFFBC539),
                          size: 22,
                        ),
                        right: 36,
                        top: 4,
                        dx: -40,
                      ),
                      deco(
                        const GamShape(
                          path: _spark,
                          color: Color(0xFF4D7DDD),
                          size: 16,
                        ),
                        left: 30,
                        top: 20,
                        dx: 40,
                      ),
                      deco(
                        const GamShape(
                          path: _spark,
                          color: Color(0xFFFBC539),
                          size: 14,
                        ),
                        left: 84,
                        top: -84,
                        dx: 30,
                        dy: 60,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

const _spark =
    'M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z';

/// Hafta nuqtasi: bugun — accent, bajarilgan — accentSoft.
class _Day extends StatelessWidget {
  const _Day({required this.day});

  final GamStreakDay day;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final (bg, fg, icon) = switch (day.status) {
      GamDayStatus.today => (c.accent, Colors.white, AppIcons.flame),
      GamDayStatus.done => (c.accentSoft, c.accent, AppIcons.flame),
      GamDayStatus.frozen => (c.primarySoft, c.primary, AppIcons.snowflake),
      GamDayStatus.missed => (c.surfaceSunken, c.inkMuted, AppIcons.flame),
      GamDayStatus.future => (c.surfaceSunken, c.track, AppIcons.flame),
    };
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 30,
          height: 30,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
          child: AppIcon(icon, size: 16, color: fg),
        ),
        const SizedBox(height: 4),
        Text(
          gamWeekday(day.date),
          style: gs(11, lh: 14, w: FontWeight.w600, c: c.inkSoft),
        ),
      ],
    );
  }
}
