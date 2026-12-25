import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../data/payme_cards_service.dart';
import '../../domain/payment_provider.dart';
import '../sub_format.dart';
import '../v2_icons.dart';
import 'card_ui.dart';
import 'sub_ui.dart';

/// To'lov tugmasi holati.
enum CheckoutPhase {
  /// Tugma faol.
  idle,

  /// Buyurtma yaratilmoqda / provayder sahifasi ochilmoqda.
  starting,

  /// Foydalanuvchi provayderda to'lamoqda — holat so'rab turiladi.
  waiting,
}

/// Saqlangan kartalar bloki (Payme Subscribe). `null` — karta yo'li o'chiq
/// (sozlanmagan / mehmon) va ekran avvalgidek faqat Payme sahifasini beradi.
class CheckoutCards {
  const CheckoutCards({
    required this.cards,
    required this.selectedId,
    required this.onSelect,
    required this.onAdd,
    this.autoRenew,
    this.onAutoRenew,
  });

  final List<SavedCard> cards;

  /// Tanlangan karta; `null` — Payme sahifasi orqali.
  final String? selectedId;
  final ValueChanged<String?> onSelect;

  /// Karta qo'shish; `null` — chegaraga yetilgan.
  final VoidCallback? onAdd;

  /// Avtomatik uzaytirish (faqat obuna); `null` — ko'rsatilmaydi.
  final bool? autoRenew;
  final ValueChanged<bool>? onAutoRenew;

  bool get byCard => selectedId != null;
}

/// V2Payment: buyurtma kartasi, to'lov usuli (faqat [PaymentGateway.available]
/// — hozir Payme), narx va "To'lash". Obuna va kitob xaridi uchun umumiy.
/// Promokod bloki yashirin — backend hali qo'llamaydi.
class PaymentCheckoutView extends StatelessWidget {
  const PaymentCheckoutView({
    super.key,
    required this.leading,
    required this.itemTitle,
    required this.itemSubtitle,
    required this.priceLabel,
    required this.price,
    required this.provider,
    required this.onProvider,
    required this.note,
    required this.phase,
    required this.onPay,
    required this.onCancelWaiting,
    this.onChange,
    this.onBack,
    this.itemTitleMaxLines = 1,
    this.cards,
  });

  final CheckoutCards? cards;

  final Widget leading;
  final String itemTitle;
  final String itemSubtitle;
  final int itemTitleMaxLines;

  /// "O'zgartirish" — null bo'lsa ko'rsatilmaydi (kitob xaridi).
  final VoidCallback? onChange;
  final String priceLabel;

  /// Noma'lum bo'lsa (backend narx bermagan) — narx qatorlari yashirinadi.
  final int? price;
  final PaymentProvider provider;
  final ValueChanged<PaymentProvider> onProvider;
  final String note;
  final CheckoutPhase phase;
  final VoidCallback onPay;
  final VoidCallback onCancelWaiting;
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final waiting = phase == CheckoutPhase.waiting;
    final cards = this.cards;
    final byCard = cards?.byCard ?? false;
    final idle = phase == CheckoutPhase.idle;
    final String noteText;
    if (waiting) {
      noteText = byCard
          ? LocaleKeys.v2pay_charging.tr()
          : LocaleKeys.v2pay_waiting.tr();
    } else if (byCard && cards?.autoRenew == true) {
      noteText = LocaleKeys.v2pay_note_autorenew.tr();
    } else {
      noteText = note;
    }
    return SubScaffold(
      body: Column(
        children: [
          SubHeader(
            title: LocaleKeys.v2pay_title.tr(),
            backIcon: SubIcons.back,
            backTooltip: LocaleKeys.v2sub_back.tr(),
            onBack: onBack,
          ),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.only(bottom: 24),
              child: SubMaxWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _OrderCard(
                      leading: leading,
                      title: itemTitle,
                      titleMaxLines: itemTitleMaxLines,
                      subtitle: itemSubtitle,
                      onChange: phase == CheckoutPhase.idle ? onChange : null,
                      showChange: onChange != null,
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 20, 20, 0),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            LocaleKeys.v2pay_method.tr(),
                            style: subText(
                              16,
                              weight: FontWeight.w700,
                              color: c.ink,
                            ),
                          ),
                          const SizedBox(height: 10),
                          if (cards != null) ...[
                            for (final card in cards.cards) ...[
                              PayOptionTile(
                                leading: PayBrandBadge.card(card.brand),
                                title: cardShortLabel(card),
                                subtitle: LocaleKeys.v2card_expires.tr(
                                  args: [card.expireLabel],
                                ),
                                trailingTag: card.isDefault
                                    ? LocaleKeys.v2card_default.tr()
                                    : null,
                                selected: cards.selectedId == card.id,
                                onTap: idle
                                    ? () => cards.onSelect(card.id)
                                    : null,
                              ),
                              const SizedBox(height: 8),
                            ],
                            if (cards.onAdd != null) ...[
                              AddCardTile(onTap: idle ? cards.onAdd : null),
                              const SizedBox(height: 8),
                            ],
                          ],
                          for (final (i, p)
                              in PaymentGateway.available.indexed) ...[
                            if (i > 0) const SizedBox(height: 8),
                            _ProviderTile(
                              provider: p,
                              subtitle: cards == null
                                  ? null
                                  : LocaleKeys.v2pay_via_payme.tr(),
                              selected: !byCard && p == provider,
                              onTap: idle
                                  ? () {
                                      cards?.onSelect(null);
                                      onProvider(p);
                                    }
                                  : null,
                            ),
                          ],
                          if (byCard && cards?.autoRenew != null) ...[
                            const SizedBox(height: 12),
                            SwitchRow(
                              title: LocaleKeys.v2card_auto_title.tr(),
                              subtitle: LocaleKeys.v2card_auto_checkout_sub
                                  .tr(),
                              value: cards!.autoRenew!,
                              onChanged: idle ? cards.onAutoRenew : null,
                            ),
                          ],
                        ],
                      ),
                    ),
                    if (price != null)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(20, 18, 20, 0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Flexible(
                                  child: Text(
                                    priceLabel,
                                    style: subText(15, color: c.inkSoft),
                                  ),
                                ),
                                Text(
                                  somText(price!),
                                  style: subText(15, color: c.ink),
                                ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Container(
                              padding: const EdgeInsets.only(top: 10),
                              decoration: BoxDecoration(
                                border: Border(
                                  top: BorderSide(color: c.outline),
                                ),
                              ),
                              child: Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    LocaleKeys.v2pay_total.tr(),
                                    style: subText(
                                      17,
                                      weight: FontWeight.w700,
                                      color: c.ink,
                                    ),
                                  ),
                                  Text(
                                    somText(price!),
                                    style: subText(
                                      17,
                                      weight: FontWeight.w700,
                                      color: c.ink,
                                    ),
                                  ),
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
          ),
          SubBottomBar(
            designBottom: 30,
            children: [
              SubPillButton(
                label: price == null
                    ? LocaleKeys.v2pay_pay_plain.tr()
                    : LocaleKeys.v2pay_pay.tr(args: [formatSom(price!)]),
                icon: SubIcons.lock,
                iconSize: 18,
                loading: phase != CheckoutPhase.idle,
                onPressed: onPay,
              ),
              const SizedBox(height: 8),
              Text(
                noteText,
                textAlign: TextAlign.center,
                style: subText(12, height: 18, color: c.inkSoft),
              ),
              if (waiting && !byCard) ...[
                const SizedBox(height: 4),
                AppButton.ghost(
                  label: LocaleKeys.v2pay_cancel.tr(),
                  onPressed: onCancelWaiting,
                  expand: true,
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _OrderCard extends StatelessWidget {
  const _OrderCard({
    required this.leading,
    required this.title,
    required this.titleMaxLines,
    required this.subtitle,
    required this.onChange,
    required this.showChange,
  });

  final Widget leading;
  final String title;
  final int titleMaxLines;
  final String subtitle;
  final VoidCallback? onChange;
  final bool showChange;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 8, 20, 0),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: c.accentSoft,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        children: [
          leading,
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  maxLines: titleMaxLines,
                  overflow: TextOverflow.ellipsis,
                  style: subText(17, weight: FontWeight.w700, color: c.ink),
                ),
                if (subtitle.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: subText(13, height: 18, color: c.inkSoft),
                  ),
                ],
              ],
            ),
          ),
          if (showChange) ...[
            const SizedBox(width: 14),
            GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: onChange,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Text(
                  LocaleKeys.v2pay_change.tr(),
                  style: subText(
                    14,
                    weight: FontWeight.w600,
                    color: onChange == null ? c.inkMuted : c.primary,
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Provayder logotipi (dizayndagi 40x28 rangli plashka).
({Color color, String text}) _brandOf(PaymentProvider p) => switch (p) {
  PaymentProvider.payme => (color: const Color(0xFF33CCCC), text: 'PA'),
  PaymentProvider.octobank => (color: const Color(0xFF1A54A7), text: 'OB'),
};

class _ProviderTile extends StatelessWidget {
  const _ProviderTile({
    required this.provider,
    required this.selected,
    required this.onTap,
    this.subtitle,
  });

  final PaymentProvider provider;
  final bool selected;
  final VoidCallback? onTap;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    final brand = _brandOf(provider);
    return PayOptionTile(
      leading: PayBrandBadge(color: brand.color, text: brand.text),
      title: provider.label,
      subtitle: subtitle,
      selected: selected,
      onTap: onTap,
    );
  }
}
