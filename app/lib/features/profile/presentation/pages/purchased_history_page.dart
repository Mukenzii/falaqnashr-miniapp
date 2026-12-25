import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/widgets/book_cover.dart';
import '../../../../injection_container.dart';
import '../../../purchases/data/purchase_history_loader.dart';
import '../../../purchases/domain/purchase_record.dart';
import '../../../purchases/presentation/purchase_labels.dart';
import '../../../subscriptions/domain/subscription_catalog.dart';
import '../../../subscriptions/presentation/sub_format.dart';
import '../../../subscriptions/presentation/v2_icons.dart';
import '../../../subscriptions/presentation/widgets/sub_ui.dart';
import '../../../../core/ui/acorn_refresh.dart';

enum _Filter { all, subscriptions, books }

/// V2Purchases (→ Purchases.dc.html) + V2PurchasesEmpty: joriy obuna kartasi,
/// "Barchasi | Obunalar | Kitoblar" filtri, oylar bo'yicha guruhlangan
/// xaridlar; bosilganda chek (V2Receipt).
class PurchasedHistoryPage extends StatefulWidget {
  const PurchasedHistoryPage({super.key});

  @override
  State<PurchasedHistoryPage> createState() => _PurchasedHistoryPageState();
}

class _PurchasedHistoryPageState extends State<PurchasedHistoryPage> {
  PurchaseHistory? _history;
  bool _loading = false;
  bool _failed = false;
  _Filter _filter = _Filter.all;

  @override
  void initState() {
    super.initState();
    _history = PurchaseHistoryLoader.readCache();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  Future<void> _load({bool forceRefresh = false}) async {
    if (_loading) return;
    setState(() {
      _loading = true;
      _failed = false;
    });
    final history = await PurchaseHistoryLoader.load(
      lang: apiLangFromLocale(context.locale),
      forceRefresh: forceRefresh,
    );
    if (!mounted) return;
    setState(() {
      _loading = false;
      if (history != null) {
        _history = history;
      } else {
        _failed = true;
      }
    });
  }

  bool get _paymentHidden => sl<ReviewModeService>().isPaymentHidden;

  /// Ikki marta bosilganda sahifa ikki marta ochilmasin.
  bool _navigating = false;

  void _openSubscription() {
    if (_paymentHidden || _navigating) return;
    _navigating = true;
    context
        .push(AppRoutes.subscription)
        .then((_) {
          if (mounted) _load();
        })
        .whenComplete(() => _navigating = false);
  }

  void _openReceipt(PurchaseRecord record) {
    if (_navigating) return;
    _navigating = true;
    context
        .push(AppRoutes.receipt, extra: record)
        .whenComplete(() => _navigating = false);
  }

  @override
  Widget build(BuildContext context) {
    final history = _history;
    if (history != null && history.isEmpty && history.current == null) {
      return _EmptyView(
        filter: _filter,
        onFilter: (f) => setState(() => _filter = f),
        onCta: _paymentHidden ? null : _openSubscription,
        onRefresh: () => _load(forceRefresh: true),
      );
    }

    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    final Widget body;
    if (history == null) {
      body = _failed
          ? _ErrorState(onRetry: _load)
          : const Center(child: CircularProgressIndicator());
    } else {
      final records = history.records.where((r) {
        return switch (_filter) {
          _Filter.all => true,
          _Filter.subscriptions => r.isSubscription,
          _Filter.books => !r.isSubscription,
        };
      }).toList();

      final children = <Widget>[];
      void gap() => children.add(const SizedBox(height: 16));
      if (history.current != null) {
        children.add(
          _CurrentCard(
            record: history.current!,
            lang: lang,
            onManage: _paymentHidden ? null : _openSubscription,
          ),
        );
        gap();
      }
      children.add(
        _FilterChips(
          filter: _filter,
          inkSelected: true,
          onFilter: (f) => setState(() => _filter = f),
        ),
      );
      if (records.isEmpty) {
        children.add(
          Padding(
            padding: const EdgeInsets.fromLTRB(32, 48, 32, 0),
            child: Text(
              LocaleKeys.v2purchases_filter_empty.tr(),
              textAlign: TextAlign.center,
              style: subText(15, height: 22, color: c.inkSoft),
            ),
          ),
        );
      }
      for (final group in _groupByMonth(context, records)) {
        gap();
        children.add(
          _MonthGroup(
            title: group.$1,
            records: group.$2,
            lang: lang,
            onTap: _openReceipt,
          ),
        );
      }
      body = AcornRefresh(
        onRefresh: () => _load(forceRefresh: true),
        child: ListView(
          physics: const ClampingScrollPhysics(
            parent: AlwaysScrollableScrollPhysics(),
          ),
          padding: EdgeInsets.only(
            bottom: 24 + MediaQuery.paddingOf(context).bottom,
          ),
          children: [
            SubMaxWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: children,
              ),
            ),
          ],
        ),
      );
    }

    return SubScaffold(
      body: Column(
        children: [
          // main: padding-top 52, header grid 44 | 1fr | 44 (gap 8), so'ng 16.
          SubHeader(
            title: LocaleKeys.v2purchases_title.tr(),
            backIcon: AppIcons.back,
            backTooltip: LocaleKeys.v2sub_back.tr(),
            designTop: 52,
            bottom: 16,
            gap: 8,
          ),
          Expanded(child: body),
        ],
      ),
    );
  }

  /// Yangi oy birinchi: ("SENTABR 2026", [...]).
  static List<(String, List<PurchaseRecord>)> _groupByMonth(
    BuildContext context,
    List<PurchaseRecord> records,
  ) {
    final groups = <(String, List<PurchaseRecord>)>[];
    String? lastKey;
    for (final r in records) {
      final d = r.date;
      final key = d == null ? '' : '${d.year}-${d.month}';
      if (key != lastKey || groups.isEmpty) {
        lastKey = key;
        final title = d == null
            ? ''
            : formatDatePattern(context, d, 'LLLL y').toUpperCase();
        groups.add((title, <PurchaseRecord>[]));
      }
      groups.last.$2.add(r);
    }
    return groups;
  }
}

// ── Joriy obuna ───────────────────────────────────────────────────────────

class _CurrentCard extends StatelessWidget {
  const _CurrentCard({
    required this.record,
    required this.lang,
    required this.onManage,
  });

  final PurchaseRecord record;
  final String lang;
  final VoidCallback? onManage;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    // Dizayn: "Joriy obuna · Silver 1 oy" (daraja va muddat orasida nuqta yo'q).
    final tier = record.tier;
    final period = record.periodDays > 0
        ? periodLabel(PlanPeriod.fromDays(record.periodDays))
        : '';
    final plan = tier != null
        ? [tierName(tier), period].where((s) => s.isNotEmpty).join(' ')
        : (record.planName?.localize(lang).trim() ?? '');
    final until = record.validUntil;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Material(
        color: c.primarySoft,
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onManage,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                PlanIcon(size: 44, radius: 12, gold: tier == SubTier.gold),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        plan.isEmpty
                            ? LocaleKeys.v2purchases_current_plain.tr()
                            : LocaleKeys.v2purchases_current.tr(args: [plan]),
                        style: subText(
                          15,
                          height: 20,
                          weight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                      if (until != null) ...[
                        const SizedBox(height: 2),
                        Text(
                          LocaleKeys.v2purchases_until.tr(
                            args: [formatLongDate(context, until)],
                          ),
                          style: subText(13, height: 18, color: c.inkSoft),
                        ),
                      ],
                    ],
                  ),
                ),
                if (onManage != null) ...[
                  const SizedBox(width: 12),
                  Text(
                    LocaleKeys.v2purchases_manage.tr(),
                    style: subText(
                      14,
                      weight: FontWeight.w600,
                      color: c.primary,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ── Filtr ─────────────────────────────────────────────────────────────────

class _FilterChips extends StatelessWidget {
  const _FilterChips({
    required this.filter,
    required this.onFilter,
    required this.inkSelected,
  });

  final _Filter filter;
  final ValueChanged<_Filter> onFilter;

  /// Ro'yxatda tanlangan chip — ink fon (Purchases.dc.html), bo'sh holatda —
  /// primaryStrong (V2PurchasesEmpty `.chipOn`).
  final bool inkSelected;

  @override
  Widget build(BuildContext context) {
    final labels = {
      _Filter.all: LocaleKeys.v2purchases_filter_all.tr(),
      _Filter.subscriptions: LocaleKeys.v2purchases_filter_subscriptions.tr(),
      _Filter.books: LocaleKeys.v2purchases_filter_books.tr(),
    };
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Row(
        children: [
          for (final f in _Filter.values) ...[
            if (f != _Filter.all) const SizedBox(width: 8),
            AppChip(
              label: labels[f]!,
              selected: f == filter,
              inkSelected: inkSelected,
              onTap: () => onFilter(f),
            ),
          ],
        ],
      ),
    );
  }
}

// ── Oy guruhi ─────────────────────────────────────────────────────────────

class _MonthGroup extends StatelessWidget {
  const _MonthGroup({
    required this.title,
    required this.records,
    required this.lang,
    required this.onTap,
  });

  final String title;
  final List<PurchaseRecord> records;
  final String lang;
  final ValueChanged<PurchaseRecord> onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (title.isNotEmpty) ...[
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Text(
              title,
              style: subText(
                13,
                height: 18,
                weight: FontWeight.w700,
                color: c.inkSoft,
                letterSpacing: 0.52,
              ),
            ),
          ),
          const SizedBox(height: 8),
        ],
        Container(
          margin: const EdgeInsets.symmetric(horizontal: 20),
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: c.outline),
            boxShadow: AppShadows.card(c.isDark),
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(19),
            child: Material(
              type: MaterialType.transparency,
              child: Column(
                children: [
                  for (final (i, r) in records.indexed)
                    _PurchaseTile(
                      record: r,
                      lang: lang,
                      divider: i > 0,
                      onTap: () => onTap(r),
                    ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _PurchaseTile extends StatelessWidget {
  const _PurchaseTile({
    required this.record,
    required this.lang,
    required this.divider,
    required this.onTap,
  });

  final PurchaseRecord record;
  final String lang;
  final bool divider;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final date = record.date;
    final dateText = date == null
        ? ''
        : formatDatePattern(context, date, 'dd.MM.yyyy');
    final String extra;
    if (record.isSubscription) {
      extra = record.status == PurchaseStatus.paid && record.periodDays > 0
          ? LocaleKeys.v2purchases_added_days.tr(args: ['${record.periodDays}'])
          : '';
    } else {
      extra = bookFormatLabel(record.formats);
    }
    final detail = [dateText, extra].where((s) => s.isNotEmpty).join(' · ');
    final amount = record.amount;

    return InkWell(
      onTap: onTap,
      child: Container(
        decoration: divider
            ? BoxDecoration(
                border: Border(top: BorderSide(color: c.outline)),
              )
            : null,
        constraints: const BoxConstraints(minHeight: 64),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(
          children: [
            if (record.isSubscription)
              PlanIcon(size: 40, radius: 12, gold: record.tier == SubTier.gold)
            else
              BookCover(
                source: record.coverUrl ?? '',
                width: 40,
                height: 60,
                radius: 6,
              ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    purchaseTitle(record, lang),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: subText(
                      15,
                      height: 20,
                      weight: FontWeight.w600,
                      color: c.ink,
                    ),
                  ),
                  if (detail.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(
                      detail,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: subText(12, height: 16, color: c.inkSoft),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: 12),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (amount != null)
                  Text(
                    somText(amount),
                    style: subText(
                      15,
                      height: 20,
                      weight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                const SizedBox(height: 4),
                purchaseStatusPill(context, record.status),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

// ── Bo'sh / xato ──────────────────────────────────────────────────────────

/// V2PurchasesEmpty.
class _EmptyView extends StatelessWidget {
  const _EmptyView({
    required this.filter,
    required this.onFilter,
    required this.onCta,
    required this.onRefresh,
  });

  final _Filter filter;
  final ValueChanged<_Filter> onFilter;
  final VoidCallback? onCta;
  final Future<void> Function() onRefresh;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return SubScaffold(
      body: Column(
        children: [
          SubHeader(
            title: LocaleKeys.v2purchases_title.tr(),
            backIcon: SubIcons.back,
            backTooltip: LocaleKeys.v2sub_back.tr(),
          ),
          Expanded(
            child: AcornRefresh(
              onRefresh: onRefresh,
              child: ListView(
                physics: const ClampingScrollPhysics(
                  parent: AlwaysScrollableScrollPhysics(),
                ),
                padding: EdgeInsets.only(
                  top: 6,
                  bottom: 24 + MediaQuery.paddingOf(context).bottom,
                ),
                children: [
                  SubMaxWidth(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _FilterChips(
                          filter: filter,
                          inkSelected: false,
                          onFilter: onFilter,
                        ),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(32, 70, 32, 0),
                          child: Column(
                            children: [
                              Container(
                                width: 132,
                                height: 132,
                                decoration: BoxDecoration(
                                  color: c.primarySoft,
                                  shape: BoxShape.circle,
                                ),
                                alignment: Alignment.center,
                                child: Image.asset(
                                  'assets/images/mascots/mascot1.png',
                                  width: 116,
                                  height: 116,
                                  fit: BoxFit.contain,
                                  // Tik rasm (1076×1263): balandlik cheklaydi
                                  // — ko'rinadigan o'lchamda decode qilinadi.
                                  cacheHeight:
                                      (116 *
                                              MediaQuery.devicePixelRatioOf(
                                                context,
                                              ))
                                          .round(),
                                ),
                              ),
                              // gap 10 + margin-top 8.
                              const SizedBox(height: 18),
                              Text(
                                LocaleKeys.v2purchases_empty_title.tr(),
                                textAlign: TextAlign.center,
                                style: subText(
                                  22,
                                  height: 28,
                                  weight: FontWeight.w700,
                                  color: c.ink,
                                ),
                              ),
                              const SizedBox(height: 10),
                              Text(
                                LocaleKeys.v2purchases_empty_body.tr(),
                                textAlign: TextAlign.center,
                                style: subText(
                                  15,
                                  height: 21,
                                  color: c.inkSoft,
                                ),
                              ),
                              if (onCta != null) ...[
                                // gap 10 + margin-top 10.
                                const SizedBox(height: 20),
                                SubPillButton(
                                  label: LocaleKeys.v2purchases_empty_cta.tr(),
                                  onPressed: onCta,
                                  horizontalPadding: 28,
                                  expand: false,
                                ),
                              ],
                            ],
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
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              LocaleKeys.v2purchases_load_error.tr(),
              textAlign: TextAlign.center,
              style: subText(15, height: 22, color: c.inkSoft),
            ),
            const SizedBox(height: 16),
            AppButton.soft(
              label: LocaleKeys.v2purchases_retry.tr(),
              onPressed: onRetry,
              expand: false,
            ),
          ],
        ),
      ),
    );
  }
}
