import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../v2_icons.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// V2Rewards (Rewards.dc.html) — "Sovg'alar": keyingi sovg'a, ochishga
/// tayyor quti, sovg'alar yo'li (yong'oq sarflanmaydi), seriya sovg'alari,
/// inventar.
class RewardsPage extends StatelessWidget {
  const RewardsPage({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final repo = GamificationRepository.instance;
    return GamStatusBar(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Stack(
          children: [
            GamFuture<GamRewardsOverview>(
              load: repo.fetchRewards,
              // Yuklanish/xato holatida ham sarlavha va "Orqaga" ko'rinsin.
              frame: (context, child) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  SizedBox(height: gamTop(context, 52)),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    child: GamTopBar(
                      title: LocaleKeys.v2gam_rewards_title.tr(),
                      leading: const GamBackButton(),
                    ),
                  ),
                  const SizedBox(height: 16),
                  child,
                ],
              ),
              builder: (context, r) => AcornRefresh(
                onRefresh: GamificationRepository.instance.refresh,
                edgeOffset: MediaQuery.paddingOf(context).top,
                child: ListView(
                  physics: const ClampingScrollPhysics(
                    parent: AlwaysScrollableScrollPhysics(),
                  ),
                  padding: EdgeInsets.only(
                    top: gamTop(context, 52),
                    bottom: MediaQuery.viewPaddingOf(context).bottom + 40,
                  ),
                  children: [
                    ResponsiveCenter(
                      maxWidth: 560,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 8),
                            child: GamTopBar(
                              title: LocaleKeys.v2gam_rewards_title.tr(),
                              leading: const GamBackButton(),
                              trailing: AppIconButton(
                                icon: GamIcons.help,
                                iconSize: 22,
                                tooltip: LocaleKeys.v2gam_rules.tr(),
                                onPressed: () => _showRules(context),
                              ),
                            ),
                          ),
                          const SizedBox(height: 16),
                          _NextHero(overview: r),
                          for (final g in r.readyGifts) ...[
                            const SizedBox(height: 24),
                            _ReadyCard(gift: g),
                          ],
                          const SizedBox(height: 24),
                          _Road(road: r.road),
                          const SizedBox(height: 24),
                          _StreakRewards(items: r.streakRewards),
                          const SizedBox(height: 24),
                          _Inventory(items: r.inventory),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: MediaQuery.paddingOf(context).top,
              child: ColoredBox(color: c.bg),
            ),
          ],
        ),
      ),
    );
  }

  static void _showRules(BuildContext context) {
    final c = context.c;
    final lang = gamLang(context);
    showAppSheet<void>(
      context,
      builder: (ctx) => Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            LocaleKeys.v2gam_rules.tr(),
            style: gs(20, lh: 26, w: FontWeight.w700, c: c.ink),
          ),
          for (final r in GamificationRepository.instance.rewardsRules) ...[
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.only(top: 1),
                  child: AppIcon(AppIcons.check, size: 18, color: c.primary),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    LocalizedText(r).localize(lang),
                    style: gs(14, lh: 20, c: c.ink),
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 20),
          AppButton(
            label: LocaleKeys.v2gam_close.tr(),
            onPressed: () => Navigator.of(ctx).pop(),
          ),
        ],
      ),
    );
  }
}

/// Dizayndagi mahalliy `--hero`: light #FFF4E2, dark #2A2118.
Color _heroBg(AppPalette c) =>
    c.isDark ? const Color(0xFF2A2118) : c.accentSoft;

class _NextHero extends StatelessWidget {
  const _NextHero({required this.overview});

  final GamRewardsOverview overview;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final next = overview.next;
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 20),
      constraints: const BoxConstraints(minHeight: 168),
      decoration: BoxDecoration(
        color: _heroBg(c),
        borderRadius: BorderRadius.circular(28),
      ),
      child: Stack(
        children: [
          Positioned(
            right: 28,
            bottom: 0,
            child: Image.asset(
              GamAssets.mascotFull,
              width: 104,
              height: 122,
              cacheWidth: gamCacheWidth(
                context,
                104,
                GamAssets.mascotFullWidth,
              ),
              fit: BoxFit.contain,
              alignment: Alignment.bottomCenter,
            ),
          ),
          const Positioned(right: 8, bottom: 10, child: GiftBoxIcon(size: 58)),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 20, 140, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  LocaleKeys.v2gam_next_reward.tr(),
                  style: gsOver(c.accentStrong),
                ),
                const SizedBox(height: 8),
                Text(
                  next?.title.of(context) ??
                      LocaleKeys.v2gam_road_complete.tr(),
                  style: gs(20, lh: 25, w: FontWeight.w800, c: c.ink),
                ),
                if (next != null) ...[
                  const SizedBox(height: 12),
                  GamBar(
                    value: next.progress,
                    track: const Color(0x33F08C14),
                    fill: c.accent,
                  ),
                  const SizedBox(height: 8),
                  Text.rich(
                    TextSpan(
                      children: [
                        TextSpan(
                          text: formatThousands(overview.acornsTotal),
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        TextSpan(
                          text:
                              ' ${LocaleKeys.v2gam_next_reward_progress.tr(namedArgs: {'at': formatThousands(next.atAcorns), 'left': formatThousands(next.atAcorns - overview.acornsTotal)})}',
                        ),
                      ],
                    ),
                    style: gs(13, lh: 18, c: c.ink),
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

class _ReadyCard extends StatelessWidget {
  const _ReadyCard({required this.gift});

  final GamGift gift;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 20),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        boxShadow: AppShadows.card(c.isDark),
      ),
      foregroundDecoration: BoxDecoration(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        border: Border.all(color: c.accent, width: 2),
      ),
      child: Row(
        children: [
          Container(
            width: 64,
            height: 64,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: c.accentSoft,
              borderRadius: BorderRadius.circular(20),
            ),
            child: const GiftBoxIcon(size: 44),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  LocaleKeys.v2gam_ready_overline.tr(),
                  style: gsOver(c.accentStrong, ls: .44),
                ),
                const SizedBox(height: 2),
                Text(
                  gift.title.of(context),
                  style: gs(16, lh: 21, w: FontWeight.w700, c: c.ink),
                ),
                const SizedBox(height: 2),
                Text(
                  LocaleKeys.v2gam_ready_hint.tr(),
                  style: gs(13, lh: 18, c: c.inkSoft),
                ),
              ],
            ),
          ),
          const SizedBox(width: 14),
          GamPillButton(
            label: LocaleKeys.v2gam_open.tr(),
            expand: false,
            height: 44,
            fontSize: 15,
            fontWeight: FontWeight.w800,
            horizontalPadding: 16,
            background: c.accent,
            foreground: const Color(0xFF2A1600),
            onPressed: () =>
                context.push(AppRoutes.gamGift, extra: gift.giftId),
          ),
        ],
      ),
    );
  }
}

class _Road extends StatelessWidget {
  const _Road({required this.road});

  final List<GamRoadReward> road;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Expanded(
                child: Text(
                  LocaleKeys.v2gam_road_title.tr(),
                  style: gs(20, lh: 26, w: FontWeight.w700, c: c.ink),
                ),
              ),
              Text(
                LocaleKeys.v2gam_road_caption.tr(),
                style: gs(13, c: c.inkSoft),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            children: [
              for (var i = 0; i < road.length; i++)
                _RoadStep(step: road[i], last: i == road.length - 1),
            ],
          ),
        ),
      ],
    );
  }
}

class _RoadStep extends StatelessWidget {
  const _RoadStep({required this.step, required this.last});

  final GamRoadReward step;
  final bool last;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final done = step.status == GamRewardStatus.claimed;
    final next = step.status == GamRewardStatus.next;
    final ready = step.status == GamRewardStatus.ready;
    final expired = step.status == GamRewardStatus.expired;
    final Widget node = switch (step.status) {
      GamRewardStatus.claimed => Container(
        width: 44,
        height: 44,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: c.successStrong,
          shape: BoxShape.circle,
        ),
        child: AppIcon(AppIcons.check, size: 20, strokeWidth: 2.8, color: c.bg),
      ),
      GamRewardStatus.next => Container(
        width: 44,
        height: 44,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: c.accentSoft,
          shape: BoxShape.circle,
          boxShadow: [BoxShadow(color: c.accent, spreadRadius: 3)],
        ),
        child: const GiftBoxIcon(size: 24, style: GiftBoxStyle.plain),
      ),
      // Berilgan, olishni kutmoqda — to'liq aksent doira + lentali quti.
      GamRewardStatus.ready => Container(
        width: 44,
        height: 44,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: c.accent,
          shape: BoxShape.circle,
          boxShadow: [BoxShadow(color: c.accentSoft, spreadRadius: 3)],
        ),
        child: const GiftBoxIcon(size: 26, style: GiftBoxStyle.ribbon),
      ),
      _ => Container(
        width: 44,
        height: 44,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: c.surfaceSunken,
          shape: BoxShape.circle,
        ),
        child: AppIcon(AppIcons.lock, size: 18, color: c.inkMuted),
      ),
    };
    final (String? tag, Color tagBg, Color tagFg) = done
        ? (LocaleKeys.v2gam_tag_claimed.tr(), c.successSoft, c.successStrong)
        : next
        ? (
            LocaleKeys.v2gam_tag_next.tr(
              namedArgs: {'p': '${(step.progress * 100).round()}'},
            ),
            c.accentSoft,
            c.accentStrong,
          )
        : ready
        ? (LocaleKeys.v2gam_tag_ready.tr(), c.accent, const Color(0xFF2A1600))
        : expired
        ? (LocaleKeys.v2gam_tag_expired.tr(), c.surfaceSunken, c.inkMuted)
        : (null, c.surfaceSunken, c.inkSoft);
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 44,
            child: Column(
              children: [
                node,
                if (!last)
                  Expanded(
                    child: Container(
                      width: 3,
                      constraints: const BoxConstraints(minHeight: 20),
                      margin: const EdgeInsets.symmetric(vertical: 2),
                      decoration: BoxDecoration(
                        color: done ? c.successStrong : c.track,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.only(top: 2, bottom: 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(
                        LocaleKeys.v2gam_road_at.tr(
                          namedArgs: {'n': formatThousands(step.atAcorns)},
                        ),
                        style: gs(
                          13,
                          lh: 18,
                          w: FontWeight.w700,
                          c: c.accentStrong,
                        ),
                      ),
                      if (tag != null)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 1,
                          ),
                          decoration: BoxDecoration(
                            color: tagBg,
                            borderRadius: BorderRadius.circular(AppRadius.pill),
                          ),
                          child: Text(
                            tag,
                            style: gs(11, lh: 16, w: FontWeight.w700, c: tagFg),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 3),
                  Text(
                    step.title.of(context),
                    style: gs(
                      16,
                      lh: 21,
                      w: FontWeight.w600,
                      c: expired
                          ? c.inkMuted
                          : done
                          ? c.inkSoft
                          : c.ink,
                    ),
                  ),
                  if (step.subtitle != null) ...[
                    const SizedBox(height: 3),
                    Text(
                      step.subtitle!.of(context),
                      style: gs(13, lh: 18, c: c.inkSoft),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StreakRewards extends StatelessWidget {
  const _StreakRewards({required this.items});

  final List<GamStreakReward> items;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Text(
            LocaleKeys.v2gam_streak_rewards_title.tr(),
            style: gs(20, lh: 26, w: FontWeight.w700, c: c.ink),
          ),
        ),
        const SizedBox(height: 12),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (var i = 0; i < items.length; i++) ...[
                  if (i > 0) const SizedBox(width: 10),
                  Expanded(child: _tile(context, items[i])),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _tile(BuildContext context, GamStreakReward s) {
    final c = context.c;
    final ready = s.status == GamRewardStatus.ready;
    final claimed = s.status == GamRewardStatus.claimed;
    final status = ready
        ? LocaleKeys.v2gam_streak_ready.tr()
        : claimed
        ? LocaleKeys.v2gam_tag_claimed.tr()
        : LocaleKeys.v2gam_streak_progress.tr(
            namedArgs: {'c': '${s.current}', 't': '${s.streakDays}'},
          );
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 14),
      decoration: BoxDecoration(
        color: ready ? c.accentSoft : c.surfaceSunken,
        borderRadius: BorderRadius.circular(20),
      ),
      foregroundDecoration: ready
          ? BoxDecoration(
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: c.accent, width: 2),
            )
          : null,
      child: Column(
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              AppIcon(
                AppIcons.flame,
                size: 18,
                color: ready || claimed ? c.accent : c.inkMuted,
              ),
              const SizedBox(width: 3),
              Text(
                '${s.streakDays}',
                style: gs(16, w: FontWeight.w800, c: c.ink),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            s.title.of(context),
            textAlign: TextAlign.center,
            style: gs(12, lh: 16, w: FontWeight.w600, c: c.ink),
          ),
          const SizedBox(height: 6),
          Text(
            status,
            textAlign: TextAlign.center,
            style: gs(11, lh: 14, c: c.inkSoft),
          ),
        ],
      ),
    );
  }
}

/// Promokod + "Nusxa olish" (PROMO_CODE sovg'asi).
class _PromoCode extends StatelessWidget {
  const _PromoCode({required this.code});

  final String code;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      button: true,
      label: '${LocaleKeys.v2gam_inv_promo_copy.tr()}: $code',
      excludeSemantics: true,
      child: Material(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(AppRadius.md),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () async {
            await Clipboard.setData(ClipboardData(text: code));
            if (!context.mounted) return;
            AppToast.showSuccess(
              context,
              message: LocaleKeys.v2gam_inv_promo_copied.tr(),
            );
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Flexible(
                  child: Text(
                    code,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: gs(15, w: FontWeight.w800, c: c.ink, ls: 1),
                  ),
                ),
                const SizedBox(width: 8),
                Icon(Icons.copy_rounded, size: 18, color: c.primary),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Faollashtirilayotgan inventar id'lari — tugmani ikki marta bosish ikkinchi
/// so'rov (va xato toast) yubormasin.
final Set<String> _activating = {};

class _Inventory extends StatelessWidget {
  const _Inventory({required this.items});

  final List<GamInventoryItem> items;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Text(
            LocaleKeys.v2gam_my_rewards_title.tr(),
            style: gs(20, lh: 26, w: FontWeight.w700, c: c.ink),
          ),
        ),
        const SizedBox(height: 12),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: AppCard(
            radius: 22,
            child: items.isEmpty
                ? Text(
                    LocaleKeys.v2gam_no_rewards.tr(),
                    style: gs(14, lh: 20, c: c.inkSoft),
                  )
                : Column(
                    children: [
                      for (var i = 0; i < items.length; i++) ...[
                        if (i > 0) ...[
                          const SizedBox(height: 12),
                          Container(height: 1, color: c.outline),
                          const SizedBox(height: 12),
                        ],
                        _item(context, items[i]),
                      ],
                    ],
                  ),
          ),
        ),
      ],
    );
  }

  Widget _item(BuildContext context, GamInventoryItem it) {
    final c = context.c;
    final freeze = it.type == GamInventoryType.streakFreeze;
    final title = freeze
        ? LocaleKeys.v2gam_freeze_count.tr(namedArgs: {'n': '${it.count}'})
        : it.title.of(context);
    final promo = it.type == GamInventoryType.promoCode;
    final physical = it.type == GamInventoryType.physicalItem;
    final subtitle = freeze
        ? LocaleKeys.v2gam_freeze_hint.tr()
        // Jismoniy sovg'a: operator bog'lanadi, yetkazib berish navbatida.
        : it.pendingFulfillment
        ? LocaleKeys.v2gam_inv_physical_pending.tr()
        : it.status == GamRewardStatus.expired
        ? LocaleKeys.v2gam_tag_expired.tr()
        : physical && it.status == GamRewardStatus.claimed
        ? LocaleKeys.v2gam_tag_claimed.tr()
        : promo && it.percent != null && it.activateBefore == null
        ? LocaleKeys.v2gam_inv_promo_percent.tr(
            namedArgs: {'p': '${it.percent}'},
          )
        : it.status == GamRewardStatus.claimed
        ? LocaleKeys.v2gam_activated.tr()
        : it.activateBefore != null
        ? LocaleKeys.v2gam_activate_before.tr(
            namedArgs: {
              'date': DateFormat(
                'dd.MM.yyyy',
              ).format(it.activateBefore!.toLocal()),
            },
          )
        : null;
    final canActivate = !freeze && it.status == GamRewardStatus.ready;
    return Row(
      children: [
        Container(
          width: 44,
          height: 44,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: freeze ? c.primarySoft : c.accentSoft,
            borderRadius: BorderRadius.circular(AppRadius.md),
          ),
          child: freeze
              ? AppIcon(AppIcons.snowflake, size: 22, color: c.primary)
              : physical
              ? const GiftBoxIcon(size: 28, style: GiftBoxStyle.ribbon)
              : promo && it.percent != null
              ? Text(
                  '${it.percent}%',
                  style: gs(14, w: FontWeight.w800, c: c.accentStrong),
                )
              : const PremiumAcorn(),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: gs(15, lh: 20, w: FontWeight.w700, c: c.ink),
              ),
              if (subtitle != null) ...[
                SizedBox(height: freeze ? 2 : 4),
                Text(subtitle, style: gs(13, lh: 18, c: c.inkSoft)),
              ],
              if (promo && it.code != null) ...[
                const SizedBox(height: 8),
                _PromoCode(code: it.code!),
              ],
            ],
          ),
        ),
        if (canActivate) ...[
          const SizedBox(width: 12),
          GamPillButton(
            label: LocaleKeys.v2gam_activate.tr(),
            expand: false,
            height: 40,
            fontSize: 14,
            fontWeight: FontWeight.w600,
            horizontalPadding: 14,
            background: c.primaryStrong,
            foreground: c.onPrimary,
            onPressed: () async {
              if (!_activating.add(it.id)) return;
              try {
                await GamificationRepository.instance.activateReward(it.id);
              } catch (e) {
                if (context.mounted) gamShowError(context, e);
                return;
              } finally {
                _activating.remove(it.id);
              }
              if (!context.mounted) return;
              AppToast.showSuccess(
                context,
                message: LocaleKeys.v2gam_activated_toast.tr(),
              );
            },
          ),
        ],
      ],
    );
  }
}
