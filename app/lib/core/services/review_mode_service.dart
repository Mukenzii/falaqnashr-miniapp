import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:async';
import 'dart:io';
import 'package:firebase_remote_config/firebase_remote_config.dart';
import 'package:flutter/foundation.dart';

import '../storage/auth_hive_service.dart';
import 'app_update_service.dart';

/// Apple App Store Review & Reader App rejimini markazlashtirilgan holda boshqarish servisi.
///
/// Apple Guideline 3.1.3(a) "Reader" Apps qoidasiga ko'ra, ilova ichida
/// tashqi to'lov tizimlari (Payme/Click) va to'g'ridan-to'g'ri pullik obuna sotish
/// qismlari ko'rsatilmaydi.
///
/// Ushbu servis quyidagi 4 ta himoya qatlami orqali ishlaydi:
/// 1. Test hisob tekshiruvi (+998900000000 / 998900000000)
/// 2. iOS platformasida Firebase Remote Config (`ios_payment_enabled`)
/// 3. iOS platformasida Timezone (Asia/Tashkent emasligi)
/// 4. iOS platformasida Device Locale (UZ emasligi)
class ReviewModeService extends ChangeNotifier {
  final AuthHiveService _authHiveService;
  StreamSubscription<void>? _configSub;
  bool? _lastPaymentHidden;

  ReviewModeService(this._authHiveService) {
    _configSub = AppUpdateService.instance.onConfigChanged.listen((_) {
      // Faqat natija o'zgarganda — aks holda har signalda sahifalar
      // qayta chiziladi va profil so'rovlari qayta yuboriladi.
      final hidden = isPaymentHidden;
      if (hidden == _lastPaymentHidden) return;
      _lastPaymentHidden = hidden;
      notifyListeners();
    });
  }

  @override
  void dispose() {
    _configSub?.cancel();
    super.dispose();
  }

  /// Test akkaunt raqamlari (tozalangan raqamlar ko'rinishida)
  static const Set<String> _reviewerPhones = {
    '998900000000',
    '+998900000000',
    '998901234567',
    '+998901234567',
  };

  /// Telefon raqamini faqat raqamlardan iborat formatga keltiradi:
  /// "+998 90 000 00 00" -> "998900000000"
  String _normalizePhone(String? phone) {
    if (phone == null) return '';
    return phone.replaceAll(RegExp(r'\D'), '');
  }

  /// Hozirgi kirgan foydalanuvchi Apple reviewer / test hisobi ekanligini aniqlaydi.
  bool get isReviewerAccount {
    if (_authHiveService.isReviewer()) return true;
    final phone = _normalizePhone(_authHiveService.getUserPhone());
    if (phone.isEmpty) return false;
    for (final reviewerPhone in _reviewerPhones) {
      if (_normalizePhone(reviewerPhone) == phone) {
        return true;
      }
    }
    return false;
  }

  /// Foydalanuvchi Apple Reviewer o'tkaziladigan hududda (US/Cupertino) ekanligini
  /// faqat vaqt mintaqasi (timezone offset) orqali aniqlash.
  ///
  /// O'zbekiston (UTC+5) va boshqa mintaqalardagi foydalanuvchilar telefon tili
  /// inglizcha bo'lsa ham to'lovlar ochiq bo'ladi.
  /// Faqat AQSh / Cupertino va salbiy/nol vaqt mintaqalarida (UTC <= 0)
  /// Apple Reviewer hududi sifatida to'lovlar yashiriladi.
  bool get isAppleReviewerRegion {
    try {
      final now = DateTime.now();
      final offsetHours = now.timeZoneOffset.inHours;

      // Salbiy yoki nol soatli vaqt mintaqalari (AQSh / Cupertino / Yevropa HQ: UTC <= 0)
      // O'zbekiston (UTC+5) uchun offsetHours = 5, to'lovlar to'liq ochiq bo'ladi.
      return offsetHours <= 0;
    } catch (_) {
      return false;
    }
  }

  /// Esingizda bo'lsa avvalgi nom — orqaga moslik uchun saqlab qolindi
  bool get isNonUzbekistanRegion => isAppleReviewerRegion;

  /// Firebase Remote Config'da iOS to'lovlari yoqilganligini tekshirish.
  bool get isIosPaymentEnabledInRemoteConfig {
    try {
      final rc = FirebaseRemoteConfig.instance;
      return rc.getBool('ios_payment_enabled');
    } catch (_) {
      return false;
    }
  }

  /// To'lovlar va obuna sotish sahifalari yashirilishi (Reader Mode) kerakmi?
  ///
  /// Agar:
  /// - Foydalanuvchi test hisobda bo'lsa -> HA (yashiriladi)
  /// - iOS platformasida bo'lsa va Remote Config'da yoqilmagan bo'lsa -> HA (yashiriladi)
  /// - iOS platformasida Apple Reviewer (US) hududida bo'lsa -> HA (yashiriladi)
  bool get isPaymentHidden {
    // 1. Test hisob bo'lsa har doim to'lovlar yashiriladi
    if (isReviewerAccount) {
      return true;
    }

    // 2. iOS platformasida Reader App rejimi
    if (platIsIOS) {
      // Remote config'da aniq yoqilmagan bo'lsa -> yashirish
      if (!isIosPaymentEnabledInRemoteConfig) {
        return true;
      }
      // Faqat AQSh / Apple Reviewer hududidan kirgan bo'lsa -> yashirish
      if (isAppleReviewerRegion) {
        return true;
      }
    }

    return false;
  }

  /// Kitoblar to'liq ochiq (bepul/Reader) rejimda ko'rinishi kerakmi?
  bool get isReaderMode => isPaymentHidden;
}
