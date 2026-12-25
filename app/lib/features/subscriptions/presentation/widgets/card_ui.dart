import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/errors/api_exception.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../notifications/presentation/widgets/v2_notif_kit.dart';
import '../../data/payme_cards_service.dart';
import 'sub_ui.dart';

// Saqlangan karta (Payme Subscribe) ekranlari uchun umumiy bloklar. Ko'rinish
// V2Payment'dagi to'lov usuli qatoriga (60px, r16, 40x28 logotip) mos.

/// Karta / provayder logotipi plashkasi (40x28, r8).
class PayBrandBadge extends StatelessWidget {
  const PayBrandBadge({super.key, required this.color, required this.text});

  factory PayBrandBadge.card(CardBrand brand) => switch (brand) {
    CardBrand.uzcard => const PayBrandBadge(
      color: Color(0xFF1C5CAB),
      text: 'UZCARD',
    ),
    CardBrand.humo => const PayBrandBadge(color: Color(0xFFEF7D00), text: 'HUMO'),
    CardBrand.visa => const PayBrandBadge(color: Color(0xFF1A1F71), text: 'VISA'),
    CardBrand.mastercard => const PayBrandBadge(
      color: Color(0xFF252525),
      text: 'MC',
    ),
    CardBrand.unknown => const PayBrandBadge(
      color: Color(0xFF6B7280),
      text: 'CARD',
    ),
  };

  final Color color;
  final String text;

  @override
  Widget build(BuildContext context) => Container(
    width: 40,
    height: 28,
    decoration: BoxDecoration(
      color: color,
      borderRadius: BorderRadius.circular(8),
    ),
    alignment: Alignment.center,
    padding: const EdgeInsets.symmetric(horizontal: 2),
    child: FittedBox(
      fit: BoxFit.scaleDown,
      child: Text(
        text,
        maxLines: 1,
        style: subText(
          10,
          weight: FontWeight.w800,
          color: const Color(0xFFFFFFFF),
        ),
      ),
    ),
  );
}

/// `•• 6311`.
String cardShortLabel(SavedCard card) => '•• ${card.last4}';

/// To'lov usuli qatori: logotip + nom (+ izoh) + radio. Tanlangan — primary
/// ramka. [onTap] null — nofaol.
class PayOptionTile extends StatelessWidget {
  const PayOptionTile({
    super.key,
    required this.leading,
    required this.title,
    this.subtitle,
    this.trailingTag,
    required this.selected,
    required this.onTap,
  });

  final Widget leading;
  final String title;
  final String? subtitle;
  final String? trailingTag;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      inMutuallyExclusiveGroup: true,
      checked: selected,
      button: true,
      label: [title, ?subtitle].join(', '),
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: selected ? c.primarySoft : c.surfaceSunken,
            borderRadius: BorderRadius.circular(16),
            border: selected ? Border.all(color: c.primary, width: 2) : null,
          ),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 60),
            child: Padding(
              padding: EdgeInsets.symmetric(
                horizontal: selected ? 12 : 14,
                vertical: 8,
              ),
              child: Row(
                children: [
                  leading,
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: subText(
                            15,
                            weight: FontWeight.w600,
                            color: c.ink,
                          ),
                        ),
                        if (subtitle != null) ...[
                          const SizedBox(height: 2),
                          Text(
                            subtitle!,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: subText(12, height: 16, color: c.inkSoft),
                          ),
                        ],
                      ],
                    ),
                  ),
                  if (trailingTag != null) ...[
                    const SizedBox(width: 8),
                    CardTag(trailingTag!),
                  ],
                  const SizedBox(width: 12),
                  Container(
                    width: 22,
                    height: 22,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: selected
                          ? Border.all(color: c.primary, width: 7)
                          : Border.all(color: c.divider, width: 2),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// "Asosiy" kabi kichik yorliq.
class CardTag extends StatelessWidget {
  const CardTag(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: c.primarySoft,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        text,
        style: subText(11, weight: FontWeight.w700, color: c.primary),
      ),
    );
  }
}

/// "+ Karta qo'shish" — chiziqli (dashed emas, outline) qator.
class AddCardTile extends StatelessWidget {
  const AddCardTile({super.key, required this.onTap, this.label});

  final VoidCallback? onTap;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final text = label ?? LocaleKeys.v2card_add.tr();
    return Semantics(
      button: true,
      label: text,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 56),
          padding: const EdgeInsets.symmetric(horizontal: 14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: c.border, width: 1.5),
          ),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 28,
                decoration: BoxDecoration(
                  color: c.primarySoft,
                  borderRadius: BorderRadius.circular(8),
                ),
                alignment: Alignment.center,
                child: Text(
                  '+',
                  style: subText(18, weight: FontWeight.w700, color: c.primary),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  text,
                  style: subText(
                    15,
                    weight: FontWeight.w600,
                    color: onTap == null ? c.inkMuted : c.primary,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Sarlavha + izoh + switch qatori (avtomatik uzaytirish).
class SwitchRow extends StatelessWidget {
  const SwitchRow({
    super.key,
    required this.title,
    required this.subtitle,
    required this.value,
    required this.onChanged,
    this.busy = false,
  });

  final String title;
  final String subtitle;
  final bool value;
  final ValueChanged<bool>? onChanged;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onChanged == null || busy ? null : () => onChanged!(!value),
      child: Container(
        padding: const EdgeInsets.fromLTRB(16, 12, 14, 12),
        decoration: BoxDecoration(
          color: c.surfaceSunken,
          borderRadius: BorderRadius.circular(16),
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    title,
                    style: subText(15, weight: FontWeight.w600, color: c.ink),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: subText(12, height: 17, color: c.inkSoft),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            if (busy)
              SizedBox(
                width: 52,
                height: 32,
                child: Center(
                  child: SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.2,
                      color: c.primary,
                    ),
                  ),
                ),
              )
            else
              ExcludeSemantics(
                child: V2Switch(
                  value: value,
                  onChanged: onChanged,
                  label: title,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Server / Payme xatosi → foydalanuvchiga tushunarli matn.
String cardErrorMessage(Object e) {
  if (e is PaymeCardException) {
    // -31303 `cards_cannot_be_saved`: kassada karta saqlash (Subscribe API)
    // yoqilmagan — foydalanuvchi aybi emas, Payme sahifasiga yo'naltiramiz.
    if (e.code == -31303) return LocaleKeys.v2card_error_unavailable.tr();
    return e.message;
  }
  if (e is ApiException) {
    switch (e.code) {
      case 'PAYME_PAYMENT_DECLINED':
        return LocaleKeys.v2pay_declined.tr();
      case 'PAYME_AMOUNT_OVER_TEST_LIMIT':
        return LocaleKeys.v2pay_over_limit.tr();
      case 'PAYME_CARD_REQUIRED':
        return LocaleKeys.v2pay_card_required.tr();
      case 'PAYME_CARD_NOT_RECURRENT':
        return LocaleKeys.v2card_error_not_recurrent.tr();
    }
    if (e.statusCode == 402) return LocaleKeys.v2pay_declined.tr();
    if (e.statusCode == 503) return LocaleKeys.v2card_error_unavailable.tr();
    if (e.message.isNotEmpty) return e.message;
  }
  return LocaleKeys.errors_something_went_wrong.tr();
}

/// Tasdiqlash sheet'i (V2 uslubida). `true` — tasdiqlandi.
Future<bool> showCardConfirmSheet(
  BuildContext context, {
  required String title,
  required String body,
  required String confirmLabel,
}) async {
  final ok = await showAppSheet<bool>(
    context,
    builder: (ctx) {
      final c = ctx.c;
      return Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            title,
            textAlign: TextAlign.center,
            style: subText(20, height: 26, weight: FontWeight.w700, color: c.ink),
          ),
          const SizedBox(height: 8),
          Text(
            body,
            textAlign: TextAlign.center,
            style: subText(15, height: 21, color: c.inkSoft),
          ),
          const SizedBox(height: 20),
          AppButton(
            label: confirmLabel,
            icon: AppIcons.trash,
            onPressed: () => Navigator.of(ctx).pop(true),
          ),
          const SizedBox(height: 6),
          AppButton.ghost(
            label: LocaleKeys.v2card_cancel.tr(),
            expand: true,
            onPressed: () => Navigator.of(ctx).pop(false),
          ),
        ],
      );
    },
  );
  return ok == true;
}
