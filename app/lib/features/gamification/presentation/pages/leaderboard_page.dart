import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_bottom_nav.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../gamification_actions.dart' show gamPrizesEnabled;
import '../v2_icons.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';
import '../../../profile/presentation/widgets/framed_avatar.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// Reyting — V2LeaderFriends (do'stlar · hafta), V2LeaderMonth (global · oy),
/// V2LeaderYear (global · yil). Yutuqlar tabi ichida — pastki menyu
/// ko'rinadi.
///
/// Demo (faqat debug/profile): "N kun qoldi" ni bosish — V2LeaderWin
/// (prototipdagi "Demo: oy yakunlandi → g'olib").
/// Davr tablari — `app-config.leaderboards.tabs[scope].periods` dan (admin
/// yillik reytingni o'chirsa "Yil" ko'rinmaydi); yo'q bo'lsa — uchalasi.
List<LbPeriod> leaderboardPeriods(LbScope scope) {
  final tabs = AppConfigService.current.section('leaderboards')?['tabs'];
  if (tabs is! List) return LbPeriod.values;
  for (final t in tabs) {
    if (t is! Map || t['scope'] != scope.name) continue;
    final raw = t['periods'];
    if (raw is! List) break;
    final periods = [
      for (final p in LbPeriod.values)
        if (raw.contains(p.name)) p,
    ];
    return periods.isEmpty ? LbPeriod.values : periods;
  }
  return LbPeriod.values;
}

class LeaderboardPage extends StatefulWidget {
  const LeaderboardPage({
    super.key,
    this.scope = LbScope.friends,
    this.period = LbPeriod.week,
  });

  final LbScope scope;
  final LbPeriod period;

  static LbScope scopeFrom(String? v) =>
      v == 'global' ? LbScope.global : LbScope.friends;

  static LbPeriod periodFrom(String? v) => switch (v) {
    'month' => LbPeriod.month,
    'year' => LbPeriod.year,
    _ => LbPeriod.week,
  };

  @override
  State<LeaderboardPage> createState() => _LeaderboardPageState();
}

class _LeaderboardPageState extends State<LeaderboardPage> {
  /// Ko'rinadigan reyting turlari — `social.friends` /
  /// `social.leaderboardGlobal` flag'lari bilan (ikkalasi o'chiq bo'lsa ham
  /// sahifa bo'sh qolmasin — so'ralgani).
  late final List<LbScope> _scopes = () {
    final list = [
      if (AppConfigService.flag('social.friends')) LbScope.friends,
      if (AppConfigService.flag('social.leaderboardGlobal')) LbScope.global,
    ];
    return list.isEmpty ? [widget.scope] : list;
  }();

  late LbScope _scope = _scopes.contains(widget.scope)
      ? widget.scope
      : _scopes.first;
  late LbPeriod _period = _periods(_scope).contains(widget.period)
      ? widget.period
      : _periods(_scope).first;

  static List<LbPeriod> _periods(LbScope scope) => leaderboardPeriods(scope);

  final bool _prizes = gamPrizesEnabled;

  void _openPrizes() => context.push(
    AppRoutes.gamLeaderPrizes,
    extra: _period == LbPeriod.year ? LbPeriod.year : LbPeriod.month,
  );

  /// Tur tablari va davr chiplari — ma'lumot kutmaydi: birinchi ochilishda
  /// ham darhol chiziladi (skelet faqat podium va ro'yxat o'rnida). [daysLeft]
  /// kelguncha "N kun qoldi" yozuvi bo'sh turadi.
  List<Widget> _controls(BuildContext context, int? daysLeft) {
    final c = context.c;
    return [
      // Bitta tur qolsa — tablar ko'rsatilmaydi.
      if (_scopes.length > 1)
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
          child: GamTabs(
            labels: [
              for (final sc in _scopes)
                switch (sc) {
                  LbScope.friends => LocaleKeys.v2gam_scope_friends,
                  LbScope.global => LocaleKeys.v2gam_scope_global,
                }.tr(),
            ],
            index: _scopes.indexOf(_scope),
            onChanged: (i) => setState(() {
              _scope = _scopes[i];
              final periods = _periods(_scope);
              if (!periods.contains(_period)) _period = periods.first;
            }),
          ),
        ),
      Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
        child: Row(
          children: [
            for (final (i, p) in _periods(_scope).indexed) ...[
              if (i > 0) const SizedBox(width: 8),
              GamPeriodChip(
                label: switch (p) {
                  LbPeriod.week => LocaleKeys.v2gam_period_week,
                  LbPeriod.month => LocaleKeys.v2gam_period_month,
                  LbPeriod.year => LocaleKeys.v2gam_period_year,
                }.tr(),
                selected: p == _period,
                onTap: () => setState(() => _period = p),
              ),
            ],
            const Spacer(),
            if (daysLeft != null)
              GestureDetector(
                onTap: kReleaseMode
                    ? null
                    : () => context.push(AppRoutes.gamLeaderWin),
                child: Row(
                  children: [
                    AppIcon(GamIcons.clock, size: 16, color: c.inkSoft),
                    const SizedBox(width: 6),
                    Text(
                      LocaleKeys.v2gam_days_left.plural(daysLeft),
                      style: gs(12, w: FontWeight.w600, c: c.inkSoft),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final nav = AppBottomNavMetrics.of(context);
    final meBottom = nav.floatingBottom;
    return GamStatusBar(
      child: Scaffold(
        backgroundColor: c.bg,
        body: GamFuture<GamLeaderboard>(
          reloadKey: '$_scope-$_period',
          placeholderHeight: 0,
          // Birinchi ochilishda — yakuniy joylashuv skeleti (tablar, davr,
          // banner, podium, qatorlar): kontent kelganda sahifa sakramaydi.
          // Tur/davr almashganda oldingi ro'yxat ko'rinib turadi.
          placeholder: (context) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ..._controls(context, null),
              const Padding(
                padding: EdgeInsets.fromLTRB(20, 12, 20, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    GamSkeletonBox(
                      height: 64,
                      margin: EdgeInsets.zero,
                      radius: 20,
                    ),
                    SizedBox(height: 16),
                    GamSkeletonBox(height: 196, margin: EdgeInsets.zero),
                  ],
                ),
              ),
            ],
          ),
          load: () =>
              GamificationRepository.instance.fetchLeaderboard(_scope, _period),
          // Yuklanish/xato holatida ham sarlavha va "Orqaga" ko'rinsin.
          frame: (context, child) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: EdgeInsets.fromLTRB(8, gamTop(context, 54), 8, 6),
                child: GamTopBar(
                  gap: 4,
                  title: LocaleKeys.v2gam_lb_title.tr(),
                  leading: const GamBackButton(icon: GamIcons.back),
                ),
              ),
              child,
            ],
          ),
          builder: (context, lb) => Stack(
            children: [
              Column(
                children: [
                  Padding(
                    padding: EdgeInsets.fromLTRB(8, gamTop(context, 54), 8, 6),
                    child: GamTopBar(
                      gap: 4,
                      title: LocaleKeys.v2gam_lb_title.tr(),
                      leading: const GamBackButton(icon: GamIcons.back),
                      trailing: _prizes
                          ? AppIconButton(
                              icon: GamIcons.info,
                              iconSize: 22,
                              tooltip: LocaleKeys.v2gam_prizes_and_rules.tr(),
                              onPressed: _openPrizes,
                            )
                          : null,
                    ),
                  ),
                  Expanded(
                    child: AcornRefresh(
                      onRefresh: GamificationRepository.instance.refresh,
                      edgeOffset: MediaQuery.paddingOf(context).top,
                      child: ListView(
                        physics: const ClampingScrollPhysics(
                          parent: AlwaysScrollableScrollPhysics(),
                        ),
                        padding: EdgeInsets.only(bottom: meBottom + 64 + 24),
                        children: [
                          ..._controls(context, lb.remainingDays),
                          if (_scope == LbScope.friends)
                            _InviteBanner(lb: lb)
                          else if (_prizes && lb.prizeBanner != null)
                            _PrizeBanner(
                              banner: lb.prizeBanner!,
                              // Oylik/yillik global sovrin jadvali bor —
                              // matn undan (admin'dagi jadval bilan doim mos).
                              prizePeriod:
                                  _scope == LbScope.global &&
                                      _period != LbPeriod.week
                                  ? _period
                                  : null,
                              onTap: _openPrizes,
                            ),
                          _Podium(items: lb.items.take(3).toList()),
                          Padding(
                            padding: const EdgeInsets.fromLTRB(8, 12, 8, 0),
                            child: Column(
                              children: [
                                for (final e in lb.items.skip(3)) ...[
                                  _Row(entry: e),
                                  const SizedBox(height: 2),
                                ],
                                if (lb.items.isEmpty)
                                  Padding(
                                    padding: const EdgeInsets.all(24),
                                    child: Text(
                                      LocaleKeys.v2gam_lb_empty.tr(),
                                      style: gs(14, lh: 20, c: c.inkSoft),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
              // Kontent "o'zim" qatori ostida so'nadi.
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                height: 200,
                child: IgnorePointer(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [c.bg.withValues(alpha: 0), c.bg],
                        stops: const [0, 60 / 200],
                      ),
                    ),
                  ),
                ),
              ),
              Positioned(
                left: 16,
                right: 16,
                bottom: meBottom,
                child: _MeRow(lb: lb),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _InviteBanner extends StatelessWidget {
  const _InviteBanner({required this.lb});

  final GamLeaderboard lb;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final reward = GamificationRepository.instance.config.value.inviteReward;
    final hint =
        lb.prizeBanner?.text.of(context) ??
        LocaleKeys.v2gam_invite_banner_hint.tr(namedArgs: {'n': '$reward'});
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
      child: Material(
        color: c.primarySoft,
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => gamShareInvite(context),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: c.surface,
                    shape: BoxShape.circle,
                  ),
                  child: AppIcon(AppIcons.profile, size: 22, color: c.primary),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        LocaleKeys.v2gam_invite_banner_title.tr(
                          namedArgs: {'n': '$reward'},
                        ),
                        style: gs(14, lh: 19, w: FontWeight.w700, c: c.ink),
                      ),
                      const SizedBox(height: 2),
                      Text(hint, style: gs(12, lh: 18, c: c.inkSoft)),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                Text(
                  LocaleKeys.v2gam_invite_action.tr(),
                  style: gs(13, w: FontWeight.w700, c: c.primary),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _PrizeBanner extends StatefulWidget {
  const _PrizeBanner({
    required this.banner,
    required this.onTap,
    this.prizePeriod,
  });

  final LbPrizeBanner banner;
  final VoidCallback onTap;

  /// Shu davrning sovrin jadvali (`GET /leaderboards/prizes`) — 1-o'rin
  /// sovrini banner matniga aylanadi. `null` — serverdagi matn.
  final LbPeriod? prizePeriod;

  @override
  State<_PrizeBanner> createState() => _PrizeBannerState();
}

class _PrizeBannerState extends State<_PrizeBanner> {
  Future<GamPrizeTable>? _table;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant _PrizeBanner old) {
    super.didUpdateWidget(old);
    if (old.prizePeriod != widget.prizePeriod) _load();
  }

  void _load() {
    final p = widget.prizePeriod;
    _table = p == null ? null : GamificationRepository.instance.fetchPrizes(p);
  }

  /// Jadvaldagi 1-o'rin sovrini → "1-o'ringa …". Jadval yo'q / xato /
  /// 1-o'rin qatori bo'sh — serverdagi banner matni.
  String _text(BuildContext context, GamPrizeTable? table) {
    if (table != null) {
      for (final t in table.tiers) {
        if (t.topN != null || t.rankFrom != 1) continue;
        final title = t.title.of(context).trim();
        if (title.isNotEmpty) {
          return LocaleKeys.v2gam_prize_banner_first.tr(args: [title]);
        }
      }
    }
    return widget.banner.text.of(context);
  }

  @override
  Widget build(BuildContext context) {
    final banner = widget.banner;
    final onTap = widget.onTap;
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            gradient: LinearGradient(
              // 120deg
              begin: const Alignment(-0.87, -0.5),
              end: const Alignment(0.87, 0.5),
              colors: [c.accentSoft, Color.lerp(c.accentSoft, c.gold, .22)!],
            ),
          ),
          child: Row(
            children: [
              const GiftBoxIcon(size: 40, style: GiftBoxStyle.ribbon),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (banner.eyebrow != null)
                      Text(
                        banner.eyebrow!.of(context),
                        style: gsOver(c.accentStrong),
                      ),
                    const SizedBox(height: 2),
                    FutureBuilder<GamPrizeTable>(
                      future: _table,
                      builder: (context, snap) => Text(
                        _text(context, snap.data),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: gs(14, lh: 19, w: FontWeight.w700, c: c.ink),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Text(
                LocaleKeys.v2gam_prizes.tr(),
                style: gs(13, w: FontWeight.w700, c: c.accentStrong),
              ),
              AppIcon(GamIcons.chevron, size: 16, color: c.accentStrong),
            ],
          ),
        ),
      ),
    );
  }
}

/// 2 · 1 · 3 shohsupa.
class _Podium extends StatelessWidget {
  const _Podium({required this.items});

  final List<LbEntry> items;

  static const _medals = [
    (Color(0xFFFBC539), Color(0xFFA85406), 70.0), // 1
    (Color(0xFFD5DAE3), Color(0xFF5B6475), 50.0), // 2
    (Color(0xFFE9A56A), Color(0xFF8A4A12), 38.0), // 3
  ];

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    final order = [if (items.length > 1) 1, 0, if (items.length > 2) 2];
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 30, 20, 0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (var k = 0; k < order.length; k++) ...[
            if (k > 0) const SizedBox(width: 10),
            Expanded(child: _place(context, items[order[k]], order[k])),
          ],
        ],
      ),
    );
  }

  Widget _place(BuildContext context, LbEntry e, int i) {
    final c = context.c;
    final (medal, text, height) = _medals[i];
    final first = i == 0;
    final size = first ? 72.0 : 60.0;
    final me = GamMe.of(context);
    final name = e.isMe
        ? LocaleKeys.v2gam_me_suffix.tr(
            namedArgs: {'name': me.firstName ?? e.displayName},
          )
        : e.displayName;
    return Column(
      children: [
        Stack(
          clipBehavior: Clip.none,
          alignment: Alignment.topCenter,
          children: [
            Container(
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                boxShadow: [BoxShadow(color: medal, spreadRadius: 3)],
              ),
              child: LbAvatar(
                entry: e,
                size: size,
                initialsFontSize: first ? 24 : 20,
              ),
            ),
            if (first) const Positioned(top: -22, child: CrownIcon()),
          ],
        ),
        const SizedBox(height: 6 + 2),
        Text(
          name,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: gs(14, w: FontWeight.w700, c: c.ink),
        ),
        const SizedBox(height: 6),
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const AcornIcon(size: 14),
            const SizedBox(width: 4),
            Text(
              formatThousands(e.points),
              style: gs(13, w: FontWeight.w700, c: c.accentStrong),
            ),
          ],
        ),
        const SizedBox(height: 6),
        Container(
          height: height,
          width: double.infinity,
          alignment: Alignment.topCenter,
          padding: const EdgeInsets.only(top: 8),
          decoration: BoxDecoration(
            borderRadius: const BorderRadius.vertical(
              top: Radius.circular(14),
              bottom: Radius.circular(4),
            ),
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [medal, Color.lerp(c.surfaceSunken, medal, .35)!],
            ),
          ),
          child: Text(
            '${e.rank}',
            style: gs(22, lh: 26, w: FontWeight.w800, c: text),
          ),
        ),
      ],
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.entry});

  final LbEntry entry;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final e = entry;
    final (icon, color) = switch (e.trend) {
      LbTrend.up => (GamIcons.trendUp, c.successStrong),
      LbTrend.down => (GamIcons.trendDown, c.errorStrong),
      LbTrend.same => (GamIcons.trendFlat, c.inkMuted),
    };
    return Container(
      constraints: const BoxConstraints(minHeight: 58),
      padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(
        color: e.isMe ? c.primarySoft : Colors.transparent,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          SizedBox(
            width: 34,
            child: Text(
              formatThousands(e.rank),
              textAlign: TextAlign.center,
              style: gs(14, w: FontWeight.w700, c: c.inkSoft),
            ),
          ),
          const SizedBox(width: 12),
          LbAvatar(entry: e),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  e.displayName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: gs(15, w: FontWeight.w700, c: c.ink),
                ),
                if (e.subtitle != null)
                  Text(
                    e.subtitle!.of(context),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: gs(12, lh: 18, c: c.inkSoft),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          AppIcon(icon, size: 16, strokeWidth: 2.4, color: color),
          const SizedBox(width: 12),
          ConstrainedBox(
            constraints: const BoxConstraints(minWidth: 64),
            child: Text(
              formatThousands(e.points),
              textAlign: TextAlign.right,
              style: gs(15, w: FontWeight.w700, c: c.accentStrong),
            ),
          ),
        ],
      ),
    );
  }
}

/// Pastda qadalgan "Siz · Ali" qatori.
class _MeRow extends StatelessWidget {
  const _MeRow({required this.lb});

  final GamLeaderboard lb;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final me = GamMe.of(context);
    final name =
        me.firstName ?? lb.me?.displayName ?? LocaleKeys.v2gam_me_fallback.tr();
    final t = lb.nextTarget;
    final rank = lb.meRank;
    // `rank: null` — reytingda ko'rinmaydi (hali ochko yo'q / yashirin).
    final hint = rank == null
        ? LocaleKeys.v2gam_lb_not_ranked.tr()
        : t == null
        ? LocaleKeys.v2gam_lb_leader.tr()
        : switch (t.type) {
            LbTargetType.user => LocaleKeys.v2gam_next_user.tr(
              namedArgs: {
                'name': t.userName ?? '',
                'n': formatThousands(t.pointsNeeded),
              },
            ),
            LbTargetType.topN => LocaleKeys.v2gam_next_top_n.tr(
              namedArgs: {
                'value': '${t.value}',
                'n': formatThousands(t.pointsNeeded),
              },
            ),
            LbTargetType.topPercent => LocaleKeys.v2gam_next_top_percent.tr(
              namedArgs: {
                'value': '${t.value}',
                'n': formatThousands(t.pointsNeeded),
              },
            ),
          };
    return Container(
      constraints: const BoxConstraints(minHeight: 64),
      padding: const EdgeInsets.symmetric(horizontal: 14),
      decoration: BoxDecoration(
        color: c.surfaceElevated,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: c.primary, width: 1.5),
        boxShadow: AppShadows.float(c.isDark),
      ),
      child: Row(
        children: [
          ConstrainedBox(
            constraints: const BoxConstraints(minWidth: 44),
            child: Text(
              rank == null ? '—' : formatThousands(rank),
              textAlign: TextAlign.center,
              style: gs(14, w: FontWeight.w700, c: c.primary),
            ),
          ),
          const SizedBox(width: 12),
          FramedAvatar(
            size: 40,
            frame: me.frame,
            child: GamCircleImage(image: me.avatar, size: 40),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  LocaleKeys.v2gam_me_row.tr(namedArgs: {'name': name}),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: gs(15, w: FontWeight.w700, c: c.ink),
                ),
                Text(
                  hint,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: gs(12, lh: 18, c: c.inkSoft),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          const AcornIcon(size: 16),
          const SizedBox(width: 4),
          Text(
            formatThousands(lb.mePoints),
            style: gs(15, w: FontWeight.w700, c: c.accentStrong),
          ),
        ],
      ),
    );
  }
}
