import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../core/localization/locale_keys.g.dart';
import '../../../core/theme/app_palette.dart';
import '../../../core/ui/app_icon.dart';
import '../../subscriptions/presentation/sub_format.dart';
import '../../subscriptions/presentation/widgets/sub_ui.dart';
import '../domain/purchase_record.dart';

/// "Silver · 1 oy obuna" yoki kitob nomi.
String purchaseTitle(PurchaseRecord record, String lang) {
  if (!record.isSubscription) return record.bookTitle ?? '—';
  final plan = planLabel(
    tier: record.tier,
    periodDays: record.periodDays,
    fallbackName: record.planName,
    lang: lang,
  );
  return plan.isEmpty
      ? LocaleKeys.v2purchases_sub_plain.tr()
      : LocaleKeys.v2purchases_sub_item.tr(args: [plan]);
}

/// "E-kitob" · "Audio" · "E-kitob + Audio"; noma'lum — bo'sh.
String bookFormatLabel(List<String> formats) {
  final ebook = formats.contains('EBOOK');
  final audio = formats.contains('AUDIO');
  if (ebook && audio) return LocaleKeys.v2purchases_format_both.tr();
  if (ebook) return LocaleKeys.v2purchases_format_ebook.tr();
  if (audio) return LocaleKeys.v2purchases_format_audio.tr();
  return '';
}

/// Holat yorlig'i. [large] — chekdagi variant (26px, ikonkali, 12/700).
Widget purchaseStatusPill(
  BuildContext context,
  PurchaseStatus status, {
  bool large = false,
}) {
  final c = context.c;
  final paid = status == PurchaseStatus.paid;
  final (label, bg, fg) = switch (status) {
    PurchaseStatus.paid => (
      LocaleKeys.v2purchases_status_paid.tr(),
      c.successSoft,
      c.successStrong,
    ),
    PurchaseStatus.failed => (
      LocaleKeys.v2purchases_status_failed.tr(),
      c.errorSoft,
      c.errorStrong,
    ),
    PurchaseStatus.refunded => (
      LocaleKeys.v2purchases_status_refunded.tr(),
      c.surfaceSunken,
      c.inkSoft,
    ),
  };
  if (!large) {
    return SubStatusPill(label: label, background: bg, foreground: fg);
  }
  return Container(
    constraints: const BoxConstraints(minHeight: 26),
    padding: const EdgeInsets.symmetric(horizontal: 10),
    decoration: BoxDecoration(
      color: bg,
      borderRadius: BorderRadius.circular(999),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (paid) ...[
          AppIcon(AppIcons.check, size: 14, strokeWidth: 2.6, color: fg),
          const SizedBox(width: 4),
        ],
        Text(
          label,
          style: subText(12, weight: FontWeight.w700, color: fg),
        ),
      ],
    ),
  );
}
