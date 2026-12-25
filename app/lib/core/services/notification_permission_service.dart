import 'package:app_settings/app_settings.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// OT (operatsion tizim) darajasidagi bildirishnoma ruxsatini boshqaradi.
///
/// Server tomonidagi `notification/preferences` (qaysi turdagi xabar kelsin)
/// dan FARQ qiladi — bu Android/iOS ning o'zidagi ruxsat.
///
/// Maqsad: ruxsat imkon qadar yoqilgan tursin. Ruxsat berilmagan bo'lsa
/// [isGranted] `false` bo'ladi va Asosiy sahifada doimiy banner ko'rsatiladi;
/// banner bosilsa foydalanuvchi tizim sozlamalariga yo'naltiriladi (Android 13+
/// da rad etilgach tizim oynasi qayta chiqmaydi — yagona yo'l shu).
class NotificationPermissionService {
  NotificationPermissionService._();
  static final NotificationPermissionService instance =
      NotificationPermissionService._();

  /// Banner shu qiymatga qarab ko'rsatiladi/yashiriladi. Default `true` —
  /// birinchi o'qishdan oldin banner miltillamasin.
  final ValueNotifier<bool> isGranted = ValueNotifier<bool>(true);

  bool _granted(AuthorizationStatus s) =>
      s == AuthorizationStatus.authorized ||
      s == AuthorizationStatus.provisional;

  Future<AuthorizationStatus?> _read() async {
    try {
      final settings = await FirebaseMessaging.instance
          .getNotificationSettings();
      return settings.authorizationStatus;
    } catch (_) {
      return null;
    }
  }

  /// Joriy holatni qayta o'qib [isGranted] ni yangilaydi.
  /// Ilova fondan qaytganda chaqiriladi — foydalanuvchi sozlamada yoqib
  /// qaytsa banner darhol yo'qoladi.
  Future<void> refresh() async {
    final status = await _read();
    if (status != null) isGranted.value = _granted(status);
  }

  /// "Tizim oynasini bir marta ko'rsatdikmi" bayrog'i.
  ///
  /// Android'da kerak: `getNotificationSettings()` u yerda hech qachon
  /// [AuthorizationStatus.notDetermined] qaytarmaydi — faqat authorized/denied
  /// (bildirishnoma yoqilganmi degan tekshiruv). Ya'ni "hali so'ralmagan" va
  /// "rad etilgan" holatlarini platformadan ajratib bo'lmaydi, o'zimiz saqlaymiz.
  static const String _askedKey = 'notif_permission_asked_v1';

  /// Birinchi ochilishda tizim ruxsat oynasini chiqaradi (iOS + Android).
  /// Ruxsat berilsa banner yo'qoladi; rad etilsa banner ekranda qoladi va
  /// qayta so'ralmaydi (Android 13+ da tizim oynasi baribir qayta chiqmaydi —
  /// yagona yo'l banner orqali sozlamalarga o'tish).
  Future<void> requestIfNeeded() async {
    final status = await _read();
    if (status == null) return;

    // Allaqachon ruxsat bor — banner kerak emas.
    if (_granted(status)) {
      isGranted.value = true;
      return;
    }

    final prefs = await SharedPreferences.getInstance();
    final alreadyAsked = prefs.getBool(_askedKey) ?? false;

    // iOS: notDetermined → hali so'ralmagan.
    // Android: status doim denied bo'ladi, shuning uchun o'z bayrog'imizga tayanamiz.
    final shouldAsk =
        status == AuthorizationStatus.notDetermined || !alreadyAsked;

    if (shouldAsk) {
      try {
        final result = await FirebaseMessaging.instance.requestPermission(
          alert: true,
          badge: true,
          sound: true,
        );
        await prefs.setBool(_askedKey, true);
        isGranted.value = _granted(result.authorizationStatus);
        return;
      } catch (_) {
        // So'rov ochilmadi — holatni o'zgartirmasdan banner'ga tushamiz.
      }
    }

    isGranted.value = false;
  }

  /// Tizimning ilova bildirishnoma sozlamalarini ochadi (banner bosilganda).
  Future<void> openSystemSettings() async {
    try {
      await AppSettings.openAppSettings(
        type: AppSettingsType.notification,
        asAnotherTask: true,
      );
    } catch (_) {}
  }
}
