import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/widgets.dart';

import '../../../core/localization/locale_keys.g.dart';
import '../../../injection_container.dart';
import '../../subscriptions/data/models/user_subscription_model.dart';
import '../../subscriptions/domain/subscription_catalog.dart';
import '../../subscriptions/domain/usecases/subscriptions_usecases.dart';

/// Foydalanuvchining faol obunasi (tarif nomi + muddati) — Profil "Obuna"
/// qatori va V2Delete ro'yxati uchun. `GET /subscriptions/me` + `/plans`.
@immutable
class ActiveSubInfo {
  const ActiveSubInfo({this.planName, this.expiresAt, this.tier});

  final String? planName;
  final DateTime? expiresAt;

  /// Gold / Silver — obuna belgisi rangi uchun.
  final SubTier? tier;

  Map<String, dynamic> toJson() => {
    'planName': planName,
    'expiresAt': expiresAt?.toIso8601String(),
    'tier': tier?.name,
  };

  static ActiveSubInfo? fromJson(Object? j) {
    if (j is! Map) return null;
    return ActiveSubInfo(
      planName: j['planName'] as String?,
      expiresAt: DateTime.tryParse('${j['expiresAt'] ?? ''}'),
      tier: SubTier.values.where((t) => t.name == j['tier']).firstOrNull,
    );
  }

  /// "Silver · 23 sentabr 2027 gacha".
  String? label(BuildContext context) {
    final plan = planName;
    final until = expiresAt;
    if (plan == null || plan.isEmpty) return null;
    if (until == null) return plan;
    final date = DateFormat(
      'd MMMM y',
      context.locale.languageCode,
    ).format(until.toLocal());
    return LocaleKeys.v2profile_subscription_until.tr(
      namedArgs: {'plan': plan, 'date': date},
    );
  }

  /// Faol obuna bo'lmasa (yoki so'rov xato bo'lsa) — `null`.
  static Future<ActiveSubInfo?> load(String lang) async =>
      (await tryLoad(lang)).info;

  /// [load] bilan bir xil, lekin "obuna yo'q" (`info: null, failed: false`)
  /// va "`/subscriptions/me` xato" (`failed: true`) ajratiladi — xatoda
  /// chaqiruvchi oldingi qiymatni saqlab qolishi mumkin (Profil: tarmoq
  /// uzilganda "Obuna" qatori va Gold belgisi o'chib ketmasin).
  static Future<({ActiveSubInfo? info, bool failed})> tryLoad(
    String lang,
  ) async {
    final meRes = await sl<GetMySubscriptionUseCase>()();
    if (meRes.isLeft()) return (info: null, failed: true);
    // Bir nechta faol yozuv (uzaytirilgan) — eng kech tugaydigani.
    final active = meRes.fold((_) => null, effectiveActiveSubscription);
    if (active == null) return (info: null, failed: false);
    return (info: await _describe(active, lang), failed: false);
  }

  static Future<ActiveSubInfo> _describe(
    UserSubscriptionModel active,
    String lang,
  ) async {
    // `subscriptions/me` tarifni embed qiladi (`plan.name`) — qo'shimcha
    // so'rovsiz; eski backendda — `/subscriptions/plans` dan.
    final embedded = active.planName?.localize(lang).trim() ?? '';
    if (embedded.isNotEmpty) {
      return ActiveSubInfo(
        planName: embedded,
        expiresAt: active.expiresAt,
        tier: tierOfSubscription(active),
      );
    }
    final plansRes = await sl<GetPlansUseCase>()();
    final plan = plansRes.fold(
      (_) => null,
      (plans) => plans.where((p) => p.id == active.planId).firstOrNull,
    );
    return ActiveSubInfo(
      planName: plan?.name.localize(lang),
      expiresAt: active.expiresAt,
      tier: tierOfSubscription(active, plan),
    );
  }
}
