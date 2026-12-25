import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../gamification_actions.dart' show gamPrizesEnabled;
import '../v2_icons.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';
import 'leaderboard_page.dart' show leaderboardPeriods;

/// V2LeaderPrizes — "Sovrinlar va qoidalar". Tanlangan davr jadvali
/// batafsil (kulrang karta), ikkinchisi — ixcham (to'q ko'k).
class LeaderPrizesPage extends StatefulWidget {
  const LeaderPrizesPage({super.key, this.period = LbPeriod.month});

  final LbPeriod period;

  @override
  State<LeaderPrizesPage> createState() => _LeaderPrizesPageState();
}

class _LeaderPrizesPageState extends State<LeaderPrizesPage> {
  /// Admin yillik reytingni o'chirgan bo'lsa — faqat oylik sovrinlar.
  final bool _hasYear = leaderboardPeriods(
    LbScope.global,
  ).contains(LbPeriod.year);

  late LbPeriod _period = widget.period == LbPeriod.year && _hasYear
      ? LbPeriod.year
      : LbPeriod.month;

  @override
  void initState() {
    super.initState();
    // Admin sovrinlarni o'chirgan (`social.prizes`) — eski havola/push bilan
    // ochilsa ham sahifa ko'rsatilmaydi.
    if (!gamPrizesEnabled) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) Navigator.of(context).maybePop();
      });
    }
  }

  static const _ruleIcons = [
    AppIcons.openBook,
    GamIcons.clock,
    GamIcons.chartUp,
    AppIcons.profile,
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final bottom = MediaQuery.viewPaddingOf(context).bottom + 32;
    return GamStatusBar(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(8, gamTop(context, 54), 8, 6),
              child: GamTopBar(
                gap: 4,
                title: LocaleKeys.v2gam_prizes_and_rules.tr(),
                leading: const GamBackButton(icon: GamIcons.back),
              ),
            ),
            Expanded(
              // Ikkala jadval bitta natija: sahifa bir marta yuklanadi va
              // hammasi birga chiziladi (ilgari 3 ta alohida yuklash — bir
              // xil `fetchPrizes` ikki marta, bo'limlar navbatma-navbat
              // "sakrab" chiqardi). Tab almashganda so'rov yo'q.
              child: GamFuture<({GamPrizeTable month, GamPrizeTable? year})>(
                load: () => GamificationRepository.instance.fetchPrizePair(
                  withYear: _hasYear,
                ),
                frame: (context, child) => ListView(
                  padding: EdgeInsets.only(bottom: bottom),
                  children: [_tabs(), child],
                ),
                placeholder: (context) => const _PrizesSkeleton(),
                builder: (context, pair) {
                  final year = pair.year;
                  final selected = _period == LbPeriod.year && year != null
                      ? year
                      : pair.month;
                  final other = year == null
                      ? null
                      : identical(selected, year)
                      ? pair.month
                      : year;
                  return ListView(
                    padding: EdgeInsets.only(bottom: bottom),
                    children: [
                      _tabs(),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                        child: _Detailed(table: selected),
                      ),
                      if (other != null)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                          child: _Compact(table: other),
                        ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(20, 18, 20, 0),
                        child: _rules(context, selected),
                      ),
                    ],
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _tabs() {
    if (!_hasYear) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
      child: GamTabs(
        labels: [
          LocaleKeys.v2gam_prizes_monthly.tr(),
          LocaleKeys.v2gam_prizes_yearly.tr(),
        ],
        index: _period == LbPeriod.year ? 1 : 0,
        onChanged: (i) =>
            setState(() => _period = i == 1 ? LbPeriod.year : LbPeriod.month),
      ),
    );
  }

  Widget _rules(BuildContext context, GamPrizeTable t) {
    final c = context.c;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          LocaleKeys.v2gam_rules.tr(),
          style: gs(16, w: FontWeight.w700, c: c.ink),
        ),
        for (var i = 0; i < t.rules.length; i++) ...[
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 1),
                child: AppIcon(
                  _ruleIcons[i % _ruleIcons.length],
                  size: 18,
                  color: c.primary,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  t.rules[i].of(context),
                  style: gs(14, lh: 20, c: c.ink),
                ),
              ),
            ],
          ),
        ],
        if (t.disclaimer != null) ...[
          const SizedBox(height: 10),
          Text(t.disclaimer!.of(context), style: gs(12, lh: 18, c: c.inkSoft)),
        ],
      ],
    );
  }
}

/// Yuklanish skeleti — yakuniy sahifa o'lchamida (batafsil jadval, ixcham
/// karta, qoidalar), kontent kelganda joylashuv sakramaydi.
class _PrizesSkeleton extends StatelessWidget {
  const _PrizesSkeleton();

  @override
  Widget build(BuildContext context) {
    const m = EdgeInsets.zero;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const GamSkeletonBox(height: 308, margin: m, radius: 22),
          const SizedBox(height: 12),
          const GamSkeletonBox(height: 152, margin: m, radius: 22),
          const SizedBox(height: 18),
          const GamSkeletonBox(height: 20, margin: m, radius: 6),
          for (var i = 0; i < 4; i++) ...[
            const SizedBox(height: 10),
            const GamSkeletonBox(height: 40, margin: m, radius: 8),
          ],
        ],
      ),
    );
  }
}

Widget _prizeTrailing(PrizeKind kind) => switch (kind) {
  PrizeKind.acorns => const AcornIcon(size: 26),
  PrizeKind.gold => const PremiumAcorn(),
  PrizeKind.badge ||
  PrizeKind.book ||
  PrizeKind.meeting => const GiftBoxIcon(size: 28, style: GiftBoxStyle.ribbon),
};

/// Kulrang karta: sarlavha + o'rin doiralari.
class _Detailed extends StatelessWidget {
  const _Detailed({required this.table});

  final GamPrizeTable table;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    (Color, Color) rankColors(PrizeTier t) => switch (t.rankFrom) {
      1 when t.topN == null => (
        const Color(0xFFFBC539),
        const Color(0xFFA85406),
      ),
      2 => (const Color(0xFFD5DAE3), const Color(0xFF5B6475)),
      3 => (const Color(0xFFE9A56A), const Color(0xFF8A4A12)),
      _ => (c.surface, c.inkSoft),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(22),
      ),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Row(
              children: [
                table.period == LbPeriod.year
                    ? const CrownIcon(size: 32)
                    : const GiftBoxIcon(size: 32, style: GiftBoxStyle.ribbon),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        table.title.of(context),
                        style: gs(16, w: FontWeight.w700, c: c.ink),
                      ),
                      Text(
                        table.subtitle.of(context),
                        style: gs(13, lh: 18, c: c.inkSoft),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          for (final t in table.tiers)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 10),
              decoration: BoxDecoration(
                border: Border(top: BorderSide(color: c.outline)),
              ),
              child: Row(
                children: [
                  () {
                    final (bg, fg) = rankColors(t);
                    final label = t.rankLabel;
                    return Container(
                      width: 40,
                      height: 40,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: bg,
                        shape: BoxShape.circle,
                      ),
                      child: FittedBox(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          child: Text(
                            label,
                            style: gs(
                              label.length > 2 ? 12 : 16,
                              w: FontWeight.w800,
                              c: fg,
                            ),
                          ),
                        ),
                      ),
                    );
                  }(),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          t.title.of(context),
                          style: gs(15, lh: 20, w: FontWeight.w700, c: c.ink),
                        ),
                        if (t.subtitle != null) ...[
                          const SizedBox(height: 2),
                          Text(
                            t.subtitle!.of(context),
                            style: gs(13, lh: 18, c: c.inkSoft),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  _prizeTrailing(t.kind),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// To'q ko'k ixcham karta (dizayndagi "Yillik · «Yil kitobxoni 2026»").
class _Compact extends StatelessWidget {
  const _Compact({required this.table});

  final GamPrizeTable table;

  static const _ink = Color(0xFFF2F4F7);

  @override
  Widget build(BuildContext context) {
    Color rankColor(PrizeTier t) => t.topN != null
        ? const Color(0xFF9DBBF5)
        : t.rankFrom == 1
        ? const Color(0xFFFBC539)
        : const Color(0xFFD5DAE3);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        gradient: const LinearGradient(
          // 160deg
          begin: Alignment(-0.34, -0.94),
          end: Alignment(0.34, 0.94),
          colors: [Color(0xFF13264F), Color(0xFF2C55AA)],
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Row(
              children: [
                table.period == LbPeriod.year
                    ? const CrownIcon()
                    : const GiftBoxIcon(size: 30, style: GiftBoxStyle.ribbon),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        table.title.of(context),
                        style: gs(16, w: FontWeight.w700, c: _ink),
                      ),
                      Text(
                        table.subtitle.of(context),
                        style: gs(13, lh: 18, c: _ink.withValues(alpha: .8)),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(top: 4, bottom: 12),
            child: Column(
              children: [
                for (var i = 0; i < table.tiers.length; i++) ...[
                  if (i > 0) const SizedBox(height: 8),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(
                        width: 44,
                        child: Text(
                          table.tiers[i].rankLabel,
                          style: gs(
                            14,
                            lh: 19,
                            w: FontWeight.w700,
                            c: rankColor(table.tiers[i]),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          [
                            table.tiers[i].title.of(context),
                            if (table.tiers[i].subtitle != null)
                              table.tiers[i].subtitle!.of(context),
                          ].join(' '),
                          style: gs(14, lh: 19, c: _ink),
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
