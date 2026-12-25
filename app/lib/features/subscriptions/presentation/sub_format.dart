import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/widgets.dart';

import '../../../core/localization/locale_keys.g.dart';
import '../../../core/utils/localized_text.dart';
import '../data/models/user_subscription_model.dart';
import '../domain/subscription_catalog.dart';

/// 29999 → "29 999" (dizayndagi bo'shliqli format).
String formatSom(int value) {
  final s = value.abs().toString();
  final b = StringBuffer(value < 0 ? '-' : '');
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) b.write(' ');
    b.write(s[i]);
  }
  return b.toString();
}

/// 29999 → "29 999 so'm".
String somText(int value) => '${formatSom(value)} ${LocaleKeys.v2pay_som.tr()}';

String tierName(SubTier tier) => switch (tier) {
  SubTier.silver => LocaleKeys.v2sub_tier_silver.tr(),
  SubTier.gold => LocaleKeys.v2sub_tier_gold.tr(),
};

/// "1 oy" · "3 oy" · "1 yil" · "7 kun".
String periodLabel(PlanPeriod period) {
  if (period.months <= 0) {
    return LocaleKeys.v2sub_days.plural(period.days);
  }
  if (period.isYearly) {
    return LocaleKeys.v2sub_years.plural(period.months ~/ 12);
  }
  return LocaleKeys.v2sub_months.plural(period.months);
}

/// Narx yonidagi birlik: "so'm / oy" · "so'm / 3 oy" · "so'm / yil".
String priceUnitLabel(PlanPeriod period) {
  if (period.months == 1) return LocaleKeys.v2sub_unit_month.tr();
  if (period.months == 12) return LocaleKeys.v2sub_unit_year.tr();
  return LocaleKeys.v2sub_unit_period.tr(args: [periodLabel(period)]);
}

/// "Silver · 1 oy". Daraja noma'lum bo'lsa — backenddagi tarif nomi.
String planLabel({
  required SubTier? tier,
  required int periodDays,
  LocalizedText? fallbackName,
  required String lang,
}) {
  final period = PlanPeriod.fromDays(periodDays);
  if (tier != null && periodDays > 0) {
    return '${tierName(tier)} · ${periodLabel(period)}';
  }
  final name = fallbackName?.localize(lang).trim() ?? '';
  if (name.isNotEmpty) return name;
  if (tier != null) return tierName(tier);
  return periodDays > 0 ? periodLabel(period) : '';
}

String planOfferLabel(PlanOffer offer, String lang) => planLabel(
  tier: offer.tier,
  periodDays: offer.plan.periodDays,
  fallbackName: offer.plan.name,
  lang: lang,
);

/// Foydalanuvchi obunasining nomi: katalogdagi tarif bo'lsa — o'shandan;
/// aks holda embed `plan` (daraja + oylar, bo'lmasa backend nomi).
String subscriptionLabel(
  UserSubscriptionModel sub,
  PlanOffer? offer,
  String lang,
) {
  if (offer != null) return planOfferLabel(offer, lang);
  final tier = tierOfSubscription(sub);
  final months = sub.planPeriodMonths ?? 0;
  if (tier != null && months > 0) {
    return '${tierName(tier)} · ${periodLabel(PlanPeriod.ofMonths(months))}';
  }
  final name = sub.planName?.localize(lang).trim() ?? '';
  if (name.isNotEmpty) return name;
  return tier != null ? tierName(tier) : '';
}

/// Lokal sana formati (patterni tarjimada: uz "d MMMM y" → "23 sentabr 2027").
String formatDatePattern(BuildContext context, DateTime date, String pattern) {
  return DateFormat(
    pattern,
    context.locale.languageCode,
  ).format(date.toLocal());
}

/// "23 sentabr 2027".
String formatLongDate(BuildContext context, DateTime date) =>
    formatDatePattern(context, date, LocaleKeys.v2sub_date_format.tr());
