import 'package:flutter/foundation.dart';

import '../../../core/storage/auth_hive_service.dart';
import '../../../core/widgets/premium_sheet.dart' show monthlyPlanPrice;
import '../../../injection_container.dart';
import '../../subscriptions/data/models/subscription_plan_model.dart';
import '../../subscriptions/data/models/user_subscription_model.dart';
import '../../subscriptions/domain/usecases/subscriptions_usecases.dart';

/// Asosiy sahifa uchun obuna holati: Gold upsell kartasi (ko'rsatish + narx)
/// va audio "Tinglash" tugmasining kirish tekshiruvi. Narxlar faqat backenddan.
@immutable
class HomeSubscriptionInfo {
  const HomeSubscriptionInfo({
    required this.plans,
    required this.activeSubs,
    required this.loggedIn,
    required this.subsKnown,
  });

  final List<SubscriptionPlanModel> plans;
  final List<UserSubscriptionModel> activeSubs;
  final bool loggedIn;

  /// Obuna holati aniqmi (`GET /subscriptions/me` muvaffaqiyatli yoki mehmon).
  /// Aniq bo'lmasa upsell ko'rsatilmaydi, "Tinglash" kitob sahifasiga olib boradi.
  final bool subsKnown;

  bool get hasActive => activeSubs.isNotEmpty;

  /// Faol obuna audioni qamraydi (Gold). `formats` noma'lum (eski backend) —
  /// qamraydi deb hisoblanadi, haqiqiy javobni server beradi.
  bool get coversAudio => activeSubs.any((s) => s.coversFormat('AUDIO'));

  /// Gold 1 oylik narxi (upsell: "oyiga 34 999 so'm").
  int? get goldMonthlyPrice => monthlyPlanPrice(plans, audio: true);

  /// Upsell kartasi kerakmi: Gold'i yo'q foydalanuvchi (mehmon ham).
  bool get showGoldUpsell => subsKnown && !coversAudio;

  static Future<HomeSubscriptionInfo> load() async {
    final loggedIn = sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    final plansFuture = sl<GetPlansUseCase>()();
    final subsFuture = loggedIn ? sl<GetMySubscriptionUseCase>()() : null;

    final plans = (await plansFuture).fold(
      (_) => const <SubscriptionPlanModel>[],
      (p) => p,
    );
    var known = true;
    final subs = subsFuture == null
        ? const <UserSubscriptionModel>[]
        : (await subsFuture).fold((_) {
            known = false;
            return const <UserSubscriptionModel>[];
          }, (list) => list.where((s) => s.isActive).toList());
    return HomeSubscriptionInfo(
      plans: plans,
      activeSubs: subs,
      loggedIn: loggedIn,
      subsKnown: known,
    );
  }
}
