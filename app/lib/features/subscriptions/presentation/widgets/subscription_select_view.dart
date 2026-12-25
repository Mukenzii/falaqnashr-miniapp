import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../data/models/user_subscription_model.dart';
import '../../domain/subscription_catalog.dart';
import '../sub_format.dart';
import '../v2_icons.dart';
import 'sub_ui.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// Tariflar ro'yxatining yuklanish holati.
enum SubLoadState { loading, failure, ready }

/// Tanlangan muddat va tarif. Tanlov [ValueListenable] orqali beriladi —
/// tarif/muddat bosilganda faqat tablar, kartalar va CTA qayta quriladi.
typedef SubSelection = ({PlanPeriod? period, String? id});

/// V2Subscription (→ Subscription.dc.html): hero, faol obuna, muddat tablari,
/// tarif kartalari, solishtirish jadvali va pastki CTA. Faqat UI — ma'lumot
/// va amallar [SubscriptionPage] dan keladi.
class SubscriptionSelectView extends StatelessWidget {
  const SubscriptionSelectView({
    super.key,
    required this.state,
    required this.catalog,
    required this.active,
    required this.selection,
    required this.onPeriod,
    required this.onSelect,
    required this.onCta,
    required this.onRestore,
    required this.onRetry,
    required this.onRefresh,
    this.restoring = false,
    this.activeExtra,
  });

  /// Faol obuna kartasi ostidagi qo'shimcha blok (avtomatik uzaytirish).
  final Widget? activeExtra;

  final SubLoadState state;
  final PlanCatalog catalog;

  /// Amaldagi faol obuna (bo'lmasa — null).
  final UserSubscriptionModel? active;
  final ValueListenable<SubSelection> selection;
  final ValueChanged<PlanPeriod> onPeriod;
  final ValueChanged<PlanOffer> onSelect;
  final ValueChanged<PlanOffer> onCta;
  final VoidCallback onRestore;
  final VoidCallback onRetry;
  final Future<void> Function() onRefresh;
  final bool restoring;

  /// Subscription.dc.html'dagi mahalliy `--hero` (umumiy tokendan farqli).
  static Color heroColor(AppPalette c) =>
      c.isDark ? const Color(0xFF1E1A14) : const Color(0xFFFFF8EC);

  @override
  Widget build(BuildContext context) {
    final lang = apiLangFromLocale(context.locale);
    // Tanlov faqat katalogdagi tariflar orasida almashadi, shuning uchun
    // `ready` tanlov o'zgarganda o'zgarmaydi (sahifa setState'ida qayta
    // hisoblanadi).
    final ready =
        state == SubLoadState.ready && catalog.byId(selection.value.id) != null;

    final children = <Widget>[
      _Hero(onRestore: onRestore, restoring: restoring),
      if (state == SubLoadState.loading)
        const Padding(
          padding: EdgeInsets.symmetric(vertical: 48),
          child: Center(child: CircularProgressIndicator()),
        )
      else if (!ready)
        _LoadError(onRetry: onRetry)
      else ...[
        if (active != null) ...[
          const SizedBox(height: 20),
          _ActiveBanner(
            active: active!,
            offer: catalog.byId(active!.planId),
            lang: lang,
          ),
          if (activeExtra != null) ...[
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: activeExtra,
            ),
          ],
        ],
        if (catalog.periods.length > 1) ...[
          const SizedBox(height: 20),
          ValueListenableBuilder<SubSelection>(
            valueListenable: selection,
            builder: (context, sel, _) => _PeriodTabs(
              catalog: catalog,
              period: sel.period,
              onPeriod: onPeriod,
            ),
          ),
        ],
        const SizedBox(height: 20),
        ValueListenableBuilder<SubSelection>(
          valueListenable: selection,
          builder: (context, sel, _) {
            final period = sel.period;
            return _PlanList(
              catalog: catalog,
              offers: period == null
                  ? catalog.offers
                  : catalog.offersFor(period),
              selectedId: sel.id,
              activePlanId: active?.planId,
              lang: lang,
              onSelect: onSelect,
            );
          },
        ),
        if (catalog.hasBothTiers) ...[
          const SizedBox(height: 20),
          const _CompareTable(),
        ],
        // Jadval pastidan CTA paneligacha (150 − 122).
        const SizedBox(height: 28),
      ],
    ];

    return SubScaffold(
      body: Column(
        children: [
          Expanded(
            child: AcornRefresh(
              onRefresh: onRefresh,
              edgeOffset: MediaQuery.paddingOf(context).top,
              child: SingleChildScrollView(
                physics: const ClampingScrollPhysics(
                  parent: AlwaysScrollableScrollPhysics(),
                ),
                child: SubMaxWidth(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: children,
                  ),
                ),
              ),
            ),
          ),
          if (ready)
            ValueListenableBuilder<SubSelection>(
              valueListenable: selection,
              builder: (context, sel, _) {
                final selected = catalog.byId(sel.id);
                if (selected == null) return const SizedBox.shrink();
                return _CtaBar(
                  offer: selected,
                  catalog: catalog,
                  active: active,
                  lang: lang,
                  onTap: () => onCta(selected),
                );
              },
            ),
        ],
      ),
    );
  }
}

// ── Hero ──────────────────────────────────────────────────────────────────

class _Hero extends StatelessWidget {
  const _Hero({required this.onRestore, required this.restoring});

  final VoidCallback onRestore;
  final bool restoring;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      color: SubscriptionSelectView.heroColor(c),
      padding: EdgeInsets.only(top: subTopPadding(context, 52), bottom: 22),
      child: Column(
        children: [
          // grid: 72px | 1fr | 72px, padding 0 8.
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: SizedBox(
              height: 44,
              child: Row(
                children: [
                  SizedBox(
                    width: 72,
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: AppIconButton(
                        icon: AppIcons.back,
                        tooltip: LocaleKeys.v2sub_back.tr(),
                        onPressed: () => Navigator.of(context).maybePop(),
                      ),
                    ),
                  ),
                  const Spacer(),
                  SizedBox(
                    width: 72,
                    child: Align(
                      alignment: Alignment.centerRight,
                      child: _TextAction(
                        label: LocaleKeys.v2sub_restore.tr(),
                        onTap: restoring ? null : onRestore,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 10),
          SvgPicture.asset(
            'assets/icons/premium.svg',
            width: 104,
            height: 90,
            fit: BoxFit.contain,
          ),
          const SizedBox(height: 10),
          Text(
            LocaleKeys.v2sub_title.tr(),
            textAlign: TextAlign.center,
            style: subText(
              28,
              height: 34,
              weight: FontWeight.w800,
              letterSpacing: -0.28,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 10),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 40),
            child: Text(
              LocaleKeys.v2sub_subtitle.tr(),
              textAlign: TextAlign.center,
              style: subText(15, height: 22, color: c.inkSoft),
            ),
          ),
          // gap 10 + margin-top 6.
          const SizedBox(height: 16),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: _Perk(
                      icon: AppIcons.book,
                      title: LocaleKeys.v2sub_perk_books.tr(),
                      subtitle: LocaleKeys.v2sub_perk_books_sub.tr(),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _Perk(
                      icon: AppIcons.headphones,
                      title: LocaleKeys.v2sub_perk_audio.tr(),
                      subtitle: LocaleKeys.v2sub_perk_audio_sub.tr(),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _Perk(
                      icon: AppIcons.download,
                      title: LocaleKeys.v2sub_perk_offline.tr(),
                      subtitle: LocaleKeys.v2sub_perk_offline_sub.tr(),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Matnli tugma ("Tiklash"): min-height 44, padding 0 8, 14/600 primary.
class _TextAction extends StatelessWidget {
  const _TextAction({required this.label, required this.onTap});

  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    // Hero rangli fon ustida — splash ko'rinishi uchun o'z Material'i.
    return Semantics(
      button: true,
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(12),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 44),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Center(
                widthFactor: 1,
                child: Text(
                  label,
                  maxLines: 1,
                  style: subText(
                    14,
                    weight: FontWeight.w600,
                    color: onTap == null ? c.inkMuted : c.primary,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Perk extends StatelessWidget {
  const _Perk({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  final AppIconData icon;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 12),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: c.outline),
      ),
      child: Column(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: c.primarySoft,
              borderRadius: BorderRadius.circular(12),
            ),
            alignment: Alignment.center,
            child: AppIcon(icon, size: 20, color: c.primary),
          ),
          const SizedBox(height: 6),
          Text(
            title,
            textAlign: TextAlign.center,
            style: subText(
              13,
              height: 17,
              weight: FontWeight.w700,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: subText(11, height: 15, color: c.inkSoft),
          ),
        ],
      ),
    );
  }
}

// ── Faol obuna ────────────────────────────────────────────────────────────

class _ActiveBanner extends StatelessWidget {
  const _ActiveBanner({
    required this.active,
    required this.offer,
    required this.lang,
  });

  final UserSubscriptionModel active;
  final PlanOffer? offer;
  final String lang;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final plan = subscriptionLabel(active, offer, lang);
    final title = plan.isEmpty
        ? LocaleKeys.v2sub_active.tr()
        : LocaleKeys.v2sub_active_plan.tr(args: [plan]);
    final expires = active.expiresAt;
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 20),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: c.successSoft,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: c.successStrong,
              shape: BoxShape.circle,
            ),
            alignment: Alignment.center,
            child: AppIcon(
              AppIcons.check,
              size: 20,
              strokeWidth: 2.6,
              color: c.bg,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  style: subText(
                    15,
                    height: 20,
                    weight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
                if (expires != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    LocaleKeys.v2sub_active_until.tr(
                      args: [formatLongDate(context, expires)],
                    ),
                    style: subText(13, height: 18, color: c.inkSoft),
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

// ── Muddat tablari ────────────────────────────────────────────────────────

class _PeriodTabs extends StatelessWidget {
  const _PeriodTabs({
    required this.catalog,
    required this.period,
    required this.onPeriod,
  });

  final PlanCatalog catalog;
  final PlanPeriod? period;
  final ValueChanged<PlanPeriod> onPeriod;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final tabs = <Widget>[];
    for (final p in catalog.periods) {
      if (tabs.isNotEmpty) tabs.add(const SizedBox(width: 4));
      final save = catalog.maxDiscountFor(p);
      final selected = p == period;
      tabs.add(
        Expanded(
          child: Semantics(
            selected: selected,
            button: true,
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => onPeriod(p),
              child: AnimatedContainer(
                // Tanlov darhol almashadi (eski element so'nib "yonmasin").
                duration: Duration.zero,
                constraints: const BoxConstraints(minHeight: 52),
                padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 4),
                decoration: BoxDecoration(
                  color: selected ? c.surfaceElevated : Colors.transparent,
                  borderRadius: BorderRadius.circular(12),
                  boxShadow: selected ? AppShadows.card(c.isDark) : const [],
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      periodLabel(p),
                      textAlign: TextAlign.center,
                      style: subText(
                        15,
                        height: 20,
                        weight: FontWeight.w700,
                        color: selected ? c.ink : c.inkSoft,
                      ),
                    ),
                    if (save != null) ...[
                      const SizedBox(height: 1),
                      Text(
                        LocaleKeys.v2sub_save_upto.tr(args: ['$save']),
                        textAlign: TextAlign.center,
                        style: subText(
                          11,
                          height: 14,
                          weight: FontWeight.w700,
                          color: c.save,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 20),
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(16),
      ),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: tabs,
        ),
      ),
    );
  }
}

// ── Tarif kartalari ───────────────────────────────────────────────────────

/// Dizayndagi aniq ranglar (token emas): nishon/tanlov belgisi matni va
/// Silver ikonka halqasi.
const Color _onAccent = Color(0xFF2A1600);
const Color _silverRing = Color(0xFFC9CFDA);

class _PlanList extends StatelessWidget {
  const _PlanList({
    required this.catalog,
    required this.offers,
    required this.selectedId,
    required this.activePlanId,
    required this.lang,
    required this.onSelect,
  });

  final PlanCatalog catalog;
  final List<PlanOffer> offers;
  final String? selectedId;
  final String? activePlanId;
  final String lang;
  final ValueChanged<PlanOffer> onSelect;

  @override
  Widget build(BuildContext context) {
    final cards = <Widget>[];
    for (final o in offers) {
      if (cards.isNotEmpty) cards.add(const SizedBox(height: 14));
      cards.add(
        _PlanCard(
          offer: o,
          badge: catalog.badgeFor(o),
          selected: o.id == selectedId,
          current: o.id == activePlanId,
          lang: lang,
          onTap: () => onSelect(o),
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: cards,
      ),
    );
  }
}

class _PlanCard extends StatelessWidget {
  const _PlanCard({
    required this.offer,
    required this.badge,
    required this.selected,
    required this.current,
    required this.lang,
    required this.onTap,
  });

  final PlanOffer offer;
  final PlanBadgeInfo? badge;
  final bool selected;
  final bool current;
  final String lang;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final gold = offer.tier == SubTier.gold;
    final bg = selected ? (gold ? c.accentSoft : c.primarySoft) : c.surface;
    // `box-shadow: inset` — layout'ga ta'sir qilmaydi.
    final border = selected
        ? Border.all(color: gold ? c.accent : c.primary, width: 2)
        : Border.all(color: c.border);
    final tagline = _tagline(offer, lang);

    final card = DecoratedBox(
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(24),
        border: border,
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                PlanIcon(
                  size: 48,
                  radius: 14,
                  ring: gold ? c.gold : _silverRing,
                  gold: gold,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            planOfferLabel(offer, lang),
                            style: subText(
                              18,
                              height: 24,
                              weight: FontWeight.w700,
                              color: c.ink,
                            ),
                          ),
                          if (current) const _CurrentTag(),
                        ],
                      ),
                      if (tagline.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          tagline,
                          style: subText(13, height: 18, color: c.inkSoft),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                _Radio(selected: selected, gold: gold),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                if (offer.hasEbook)
                  _FormatTag(
                    icon: AppIcons.book,
                    label: LocaleKeys.v2sub_tag_ebook.tr(),
                  ),
                if (offer.hasAudio)
                  _FormatTag(
                    icon: AppIcons.headphones,
                    label: LocaleKeys.v2sub_tag_audio.tr(),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            _PriceRow(offer: offer),
          ],
        ),
      ),
    );

    return Semantics(
      selected: selected,
      button: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            card,
            if (badge != null)
              Positioned(
                right: 16,
                top: -11,
                child: _Badge(label: _badgeLabel(badge!, lang)),
              ),
          ],
        ),
      ),
    );
  }

  /// Backend `badge` matni; bo'lmasa nishon turiga mos lokal tarjima.
  static String _badgeLabel(PlanBadgeInfo badge, String lang) {
    final fromBackend = badge.text?.localize(lang).trim() ?? '';
    if (fromBackend.isNotEmpty) return fromBackend;
    return badge.kind == PlanBadge.best
        ? LocaleKeys.v2sub_badge_best.tr()
        : LocaleKeys.v2sub_badge_recommended.tr();
  }

  /// Backend `description` (dizayndagi tagline bilan bir xil); bo'lmasa
  /// darajaga mos lokal matn.
  static String _tagline(PlanOffer offer, String lang) {
    final fromBackend = offer.plan.description?.localize(lang).trim() ?? '';
    if (fromBackend.isNotEmpty) return fromBackend;
    return switch (offer.tier) {
      SubTier.silver => LocaleKeys.v2sub_tagline_silver.tr(),
      SubTier.gold => LocaleKeys.v2sub_tagline_gold.tr(),
      null => '',
    };
  }
}

class _Badge extends StatelessWidget {
  const _Badge({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(
        color: c.accent,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: subText(
          12,
          height: 16,
          weight: FontWeight.w800,
          color: _onAccent,
        ),
      ),
    );
  }
}

class _CurrentTag extends StatelessWidget {
  const _CurrentTag();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: c.successSoft,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        LocaleKeys.v2sub_current.tr(),
        style: subText(
          11,
          height: 16,
          weight: FontWeight.w700,
          color: c.successStrong,
        ),
      ),
    );
  }
}

class _Radio extends StatelessWidget {
  const _Radio({required this.selected, required this.gold});

  final bool selected;
  final bool gold;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    if (!selected) {
      return Container(
        width: 24,
        height: 24,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: c.border, width: 2),
        ),
      );
    }
    return Container(
      width: 24,
      height: 24,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: gold ? c.accent : c.primaryStrong,
      ),
      alignment: Alignment.center,
      child: AppIcon(
        AppIcons.check,
        size: 14,
        strokeWidth: 3,
        color: gold ? _onAccent : c.onPrimary,
      ),
    );
  }
}

class _FormatTag extends StatelessWidget {
  const _FormatTag({required this.icon, required this.label});

  final AppIconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: c.primarySoft,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          AppIcon(icon, size: 14, color: c.primary),
          const SizedBox(width: 4),
          Text(
            label,
            style: subText(12, weight: FontWeight.w600, color: c.primary),
          ),
        ],
      ),
    );
  }
}

class _PriceRow extends StatelessWidget {
  const _PriceRow({required this.offer});

  final PlanOffer offer;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final old = offer.oldPrice;
    final save = offer.discountPercent;
    final perMonth = offer.perMonth;

    final left = Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (old != null) ...[
          Text(
            somText(old),
            style: subText(
              13,
              height: 16,
              color: c.inkSoft,
              decoration: TextDecoration.lineThrough,
              decorationColor: c.inkSoft,
            ),
          ),
          const SizedBox(height: 2),
        ],
        // `align-items: baseline`: birlik narxning bazaviy chizig'ida.
        Row(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.baseline,
          textBaseline: TextBaseline.alphabetic,
          children: [
            Text(
              formatSom(offer.price),
              style: subText(
                24,
                height: 30,
                weight: FontWeight.w800,
                color: c.ink,
              ),
            ),
            const SizedBox(width: 6),
            Text(
              priceUnitLabel(offer.period),
              style: subText(14, color: c.inkSoft),
            ),
          ],
        ),
      ],
    );

    final hasRight = save != null || perMonth != null;
    final right = !hasRight
        ? null
        : Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              if (save != null)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 2,
                  ),
                  decoration: BoxDecoration(
                    color: c.save,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    LocaleKeys.v2sub_save.tr(args: ['$save']),
                    style: subText(
                      12,
                      height: 16,
                      weight: FontWeight.w700,
                      color: c.onPrimary,
                    ),
                  ),
                ),
              if (save != null && perMonth != null) const SizedBox(height: 4),
              if (perMonth != null)
                Text(
                  LocaleKeys.v2sub_per_month.tr(args: [formatSom(perMonth)]),
                  style: subText(
                    12,
                    height: 16,
                    weight: FontWeight.w600,
                    color: c.inkSoft,
                  ),
                ),
            ],
          );

    return Wrap(
      alignment: WrapAlignment.spaceBetween,
      crossAxisAlignment: WrapCrossAlignment.end,
      spacing: 10,
      runSpacing: 10,
      children: [left, ?right],
    );
  }
}

// ── Solishtirish jadvali ──────────────────────────────────────────────────

class _CompareTable extends StatelessWidget {
  const _CompareTable();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final rows = <(String, bool)>[
      (LocaleKeys.v2sub_compare_ebooks.tr(), true),
      (LocaleKeys.v2sub_compare_audio.tr(), false),
      (LocaleKeys.v2sub_compare_offline.tr(), true),
      (LocaleKeys.v2sub_compare_early.tr(), true),
    ];

    Widget mark(bool yes, Color color) => Semantics(
      label: yes
          ? LocaleKeys.v2sub_compare_yes.tr()
          : LocaleKeys.v2sub_compare_no.tr(),
      child: AppIcon(
        yes ? AppIcons.check : SubIcons.dash,
        size: 22,
        strokeWidth: yes ? 2.4 : 1.8,
        color: color,
      ),
    );

    Widget line(Widget name, Widget silver, Widget gold) => Row(
      children: [
        Expanded(child: name),
        const SizedBox(width: 8),
        SizedBox(width: 60, child: Center(child: silver)),
        const SizedBox(width: 8),
        SizedBox(width: 60, child: Center(child: gold)),
      ],
    );

    return Semantics(
      label: LocaleKeys.v2sub_compare_title.tr(),
      container: true,
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 20),
        decoration: BoxDecoration(
          color: c.surface,
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: c.outline),
          boxShadow: AppShadows.card(c.isDark),
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(23),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                color: c.surfaceSunken,
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 14,
                ),
                child: line(
                  Text(
                    LocaleKeys.v2sub_compare_feature.tr(),
                    style: subText(14, weight: FontWeight.w700, color: c.ink),
                  ),
                  Text(
                    LocaleKeys.v2sub_tier_silver.tr(),
                    textAlign: TextAlign.center,
                    style: subText(
                      13,
                      weight: FontWeight.w700,
                      color: c.inkSoft,
                    ),
                  ),
                  Text(
                    LocaleKeys.v2sub_tier_gold.tr(),
                    textAlign: TextAlign.center,
                    style: subText(
                      13,
                      weight: FontWeight.w700,
                      color: c.accentStrong,
                    ),
                  ),
                ),
              ),
              for (final (name, silver) in rows)
                Container(
                  decoration: BoxDecoration(
                    border: Border(top: BorderSide(color: c.outline)),
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 12,
                  ),
                  child: line(
                    Text(
                      name,
                      style: subText(
                        14,
                        height: 20,
                        weight: FontWeight.w600,
                        color: c.ink,
                      ),
                    ),
                    mark(silver, silver ? c.primary : c.inkMuted),
                    mark(true, c.accent),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

// ── CTA ───────────────────────────────────────────────────────────────────

class _CtaBar extends StatelessWidget {
  const _CtaBar({
    required this.offer,
    required this.catalog,
    required this.active,
    required this.lang,
    required this.onTap,
  });

  final PlanOffer offer;
  final PlanCatalog catalog;
  final UserSubscriptionModel? active;
  final String lang;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final isCurrent = active != null && active!.planId == offer.id;
    final blocked = isDowngradeOffer(
      offer: offer,
      catalog: catalog,
      active: active,
    );
    final label = blocked
        ? LocaleKeys.v2sub_cta_gold_active.tr()
        : isCurrent
        ? LocaleKeys.v2sub_cta_extend.tr(args: ['${offer.plan.periodDays}'])
        : LocaleKeys.v2sub_cta_buy.tr(
            namedArgs: {
              'plan': planOfferLabel(offer, lang),
              'price': formatSom(offer.price),
            },
          );
    return SubBottomBar(
      designBottom: 28,
      children: [
        SubPillButton(
          label: label,
          onPressed: blocked ? null : onTap,
          minHeight: 56,
          fontSize: 17,
          verticalPadding: 8,
          maxLines: 2,
        ),
        const SizedBox(height: 8),
        Text(
          subscriptionCtaNote(offer: offer, catalog: catalog, active: active),
          textAlign: TextAlign.center,
          style: subText(12, height: 16, color: c.inkSoft),
        ),
      ],
    );
  }
}

/// Gold faol paytda Silver — sotib olinmaydi (Q11 qarori: Gold Silver'ni to'liq
/// o'z ichiga oladi; server ham `409 DOWNGRADE_NOT_ALLOWED` qaytaradi).
bool isDowngradeOffer({
  required PlanOffer offer,
  required PlanCatalog catalog,
  required UserSubscriptionModel? active,
}) {
  if (active == null || offer.tier != SubTier.silver) return false;
  final activeTier =
      catalog.byId(active.planId)?.tier ?? tierOfSubscription(active);
  return activeTier == SubTier.gold;
}

/// CTA ostidagi izoh (Q11): Gold faol → Silver olinmaydi; shu daraja →
/// "+N kun qo'shiladi"; Silver → Gold →
/// "Gold darhol boshlanadi…"; faol obuna yo'q → avto-yangilanmaydi.
String subscriptionCtaNote({
  required PlanOffer offer,
  required PlanCatalog catalog,
  required UserSubscriptionModel? active,
}) {
  // Payme saqlangan karta bilan avtomatik uzaytirish yoqilgan bo'lsa,
  // "avtomatik yangilanmaydi" endi to'g'ri emas (MOBILGA §5.6).
  final once = AppConfigService.current.supportsAutoRenew()
      ? LocaleKeys.v2sub_note_once_auto.tr()
      : LocaleKeys.v2sub_note_once.tr();
  if (active == null) return once;
  final activeTier =
      catalog.byId(active.planId)?.tier ?? tierOfSubscription(active);
  if (activeTier == SubTier.gold && offer.tier == SubTier.silver) {
    return LocaleKeys.v2sub_note_gold_active.tr();
  }
  if (offer.tier != null && offer.tier == activeTier) {
    return LocaleKeys.v2sub_note_extend.tr(args: ['${offer.plan.periodDays}']);
  }
  if (activeTier == SubTier.silver && offer.tier == SubTier.gold) {
    return LocaleKeys.v2sub_note_upgrade.tr();
  }
  return once;
}

class _LoadError extends StatelessWidget {
  const _LoadError({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.fromLTRB(32, 40, 32, 40),
      child: Column(
        children: [
          Text(
            LocaleKeys.v2sub_load_error.tr(),
            textAlign: TextAlign.center,
            style: subText(15, height: 22, color: c.inkSoft),
          ),
          const SizedBox(height: 16),
          AppButton.soft(
            label: LocaleKeys.v2sub_retry.tr(),
            onPressed: onRetry,
            expand: false,
          ),
        ],
      ),
    );
  }
}
