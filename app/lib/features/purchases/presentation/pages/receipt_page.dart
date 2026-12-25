import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/widgets/book_cover.dart';
import '../../../subscriptions/presentation/sub_format.dart';
import '../../../subscriptions/presentation/v2_icons.dart';
import '../../../subscriptions/presentation/widgets/premium_icon.dart';
import '../../../subscriptions/presentation/widgets/sub_ui.dart';
import '../../data/purchase_history_loader.dart';
import '../../domain/purchase_record.dart';
import '../purchase_labels.dart';

/// V2Receipt — xarid cheki (obuna yoki kitob). Ro'yxatdagi yozuv darhol
/// ko'rsatiladi; to'lov yozuvi bo'lsa tafsilot `GET /payments/:id` dan
/// to'ldiriladi (tranzaksiya raqami, davr, jami). PDF va avto-yangilash yo'q.
class ReceiptPage extends StatefulWidget {
  const ReceiptPage({super.key, required this.record});

  final PurchaseRecord record;

  @override
  State<ReceiptPage> createState() => _ReceiptPageState();
}

class _ReceiptPageState extends State<ReceiptPage> {
  late PurchaseRecord _record = widget.record;
  bool _requested = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_requested || !_record.isPayment) return;
    _requested = true;
    _loadDetail(apiLangFromLocale(context.locale));
  }

  Future<void> _loadDetail(String lang) async {
    final detail = await PurchaseHistoryLoader.loadReceipt(_record.id, lang);
    if (!mounted || detail == null) return;
    setState(() => _record = _record.mergedWith(detail));
  }

  @override
  Widget build(BuildContext context) => _ReceiptView(record: _record);
}

class _ReceiptView extends StatelessWidget {
  const _ReceiptView({required this.record});

  final PurchaseRecord record;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    final rows = _rows(context, lang);
    final amount = record.amount;

    return SubScaffold(
      body: Column(
        children: [
          SubHeader(
            title: LocaleKeys.v2purchases_receipt.tr(),
            backIcon: SubIcons.back,
            backTooltip: LocaleKeys.v2sub_back.tr(),
          ),
          Expanded(
            child: SingleChildScrollView(
              padding: EdgeInsets.only(
                bottom: 24 + MediaQuery.paddingOf(context).bottom,
              ),
              child: SubMaxWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      margin: const EdgeInsets.fromLTRB(20, 10, 20, 0),
                      padding: const EdgeInsets.fromLTRB(18, 22, 18, 8),
                      decoration: BoxDecoration(
                        color: c.surface,
                        borderRadius: BorderRadius.circular(24),
                        border: Border.all(color: c.outline),
                        boxShadow: AppShadows.card(c.isDark),
                      ),
                      child: Column(
                        children: [
                          _ReceiptVisual(record: record),
                          // gap 6 + margin-top 6.
                          const SizedBox(height: 12),
                          purchaseStatusPill(
                            context,
                            record.status,
                            large: true,
                          ),
                          if (amount != null) ...[
                            const SizedBox(height: 6),
                            Text.rich(
                              TextSpan(
                                children: [
                                  TextSpan(text: '${formatSom(amount)} '),
                                  TextSpan(
                                    text: LocaleKeys.v2pay_som.tr(),
                                    style: subText(
                                      18,
                                      height: 40,
                                      weight: FontWeight.w800,
                                      color: c.ink,
                                    ),
                                  ),
                                ],
                              ),
                              textAlign: TextAlign.center,
                              style: subText(
                                32,
                                height: 40,
                                weight: FontWeight.w800,
                                color: c.ink,
                              ),
                            ),
                          ],
                          const SizedBox(height: 6),
                          Text(
                            purchaseTitle(record, lang),
                            textAlign: TextAlign.center,
                            style: subText(13, height: 18, color: c.inkSoft),
                          ),
                          // gap 6 + margin-top 10.
                          const SizedBox(height: 16),
                          for (final (label, value) in rows)
                            _ReceiptRow(label: label, value: value),
                          if (amount != null)
                            Padding(
                              padding: const EdgeInsets.only(
                                top: 14,
                                bottom: 8,
                              ),
                              child: Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    LocaleKeys.v2purchases_receipt_total.tr(),
                                    style: subText(
                                      16,
                                      weight: FontWeight.w700,
                                      color: c.ink,
                                    ),
                                  ),
                                  Text(
                                    somText(amount),
                                    style: subText(
                                      16,
                                      weight: FontWeight.w700,
                                      color: c.ink,
                                    ),
                                  ),
                                ],
                              ),
                            )
                          else
                            const SizedBox(height: 8),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                      child: Builder(
                        builder: (ctx) => AppButton.soft(
                          label: LocaleKeys.v2purchases_receipt_share.tr(),
                          icon: SubIcons.share,
                          onPressed: () => _share(ctx, lang, rows),
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Center(
                      child: _HelpButton(
                        onTap: () => context.push(AppRoutes.support),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  List<(String, String)> _rows(BuildContext context, String lang) {
    final date = record.date;
    final until = record.validUntil;
    final dateText = date == null
        ? null
        : formatDatePattern(
            context,
            date,
            LocaleKeys.v2purchases_receipt_date_format.tr(),
          );
    if (record.isSubscription) {
      final plan = planLabel(
        tier: record.tier,
        periodDays: record.periodDays,
        fallbackName: record.planName,
        lang: lang,
      );
      return [
        if (plan.isNotEmpty) (LocaleKeys.v2purchases_receipt_plan.tr(), plan),
        if (dateText != null)
          (LocaleKeys.v2purchases_receipt_date.tr(), dateText),
        if (until != null)
          (
            LocaleKeys.v2purchases_receipt_valid.tr(),
            LocaleKeys.v2purchases_receipt_valid_until.tr(
              args: [formatLongDate(context, until)],
            ),
          ),
        (LocaleKeys.v2purchases_receipt_method.tr(), record.provider.label),
        if (record.transactionId != null)
          (
            LocaleKeys.v2purchases_receipt_transaction.tr(),
            record.transactionId!,
          ),
      ];
    }
    final format = bookFormatLabel(record.formats);
    return [
      (LocaleKeys.v2purchases_receipt_book.tr(), purchaseTitle(record, lang)),
      if (format.isNotEmpty)
        (LocaleKeys.v2purchases_receipt_format.tr(), format),
      if (dateText != null)
        (LocaleKeys.v2purchases_receipt_date.tr(), dateText),
      (LocaleKeys.v2purchases_receipt_method.tr(), record.provider.label),
      if (record.transactionId != null)
        (
          LocaleKeys.v2purchases_receipt_transaction.tr(),
          record.transactionId!,
        ),
    ];
  }

  void _share(BuildContext context, String lang, List<(String, String)> rows) {
    final amount = record.amount;
    final text = StringBuffer()
      ..writeln(LocaleKeys.v2purchases_receipt_share_title.tr())
      ..writeln(purchaseTitle(record, lang));
    if (amount != null) {
      text.writeln(
        '${LocaleKeys.v2purchases_receipt_amount.tr()}: ${somText(amount)}',
      );
    }
    for (final (label, value) in rows) {
      text.writeln('$label: $value');
    }
    final box = context.findRenderObject() as RenderBox?;
    SharePlus.instance.share(
      ShareParams(
        text: text.toString().trimRight(),
        sharePositionOrigin: box != null && box.hasSize
            ? box.localToGlobal(Offset.zero) & box.size
            : null,
      ),
    );
  }
}

class _ReceiptVisual extends StatelessWidget {
  const _ReceiptVisual({required this.record});

  final PurchaseRecord record;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    if (!record.isSubscription) {
      return BookCover(
        source: record.coverUrl ?? '',
        width: 44,
        height: 66,
        radius: 6,
      );
    }
    return Container(
      width: 64,
      height: 64,
      decoration: BoxDecoration(color: c.accentSoft, shape: BoxShape.circle),
      alignment: Alignment.center,
      child: PremiumIcon(tier: record.tier, width: 42, height: 36),
    );
  }
}

/// Chek qatori: 14px, padding 12 0, pastida 1px uzuq chiziq.
class _ReceiptRow extends StatelessWidget {
  const _ReceiptRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: subText(14, color: c.inkSoft)),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  value,
                  textAlign: TextAlign.right,
                  style: subText(14, weight: FontWeight.w600, color: c.ink),
                ),
              ),
            ],
          ),
        ),
        DashedDivider(color: c.border),
      ],
    );
  }
}

/// "To'lov bo'yicha yordam" — btnG, rangi primary, ikonka 18.
class _HelpButton extends StatelessWidget {
  const _HelpButton({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Material(
      type: MaterialType.transparency,
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 44),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                AppIcon(SubIcons.info, size: 18, color: c.primary),
                const SizedBox(width: 8),
                Text(
                  LocaleKeys.v2purchases_receipt_help.tr(),
                  style: subText(15, weight: FontWeight.w600, color: c.primary),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
