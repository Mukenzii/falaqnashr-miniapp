import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:toastification/toastification.dart';
import '../localization/locale_keys.g.dart';
import '../router/app_router.dart';

class AppToast {
  AppToast._();

  /// Bir xil xabar juda qisqa vaqt ichida takrorlanib chiqmasligi uchun filtr.
  /// Masalan internet yo'q paytda "Save" bir necha marta bosilsa yoki bitta
  /// amal ikkita so'rov yuborsa (avatar + profil) — bir xil xato bir necha
  /// toast bo'lib ustma-ust qalashib qolardi. `dismissAll()` animatsiyali
  /// bo'lgani uchun bu oyna ichidagi show'lar baribir ekranda to'planadi.
  static const Duration _dedupeWindow = Duration(milliseconds: 2500);
  static String? _lastKey;
  static DateTime? _lastShownAt;

  /// `true` qaytarsa — bu toast o'tkazib yuboriladi (yaqinda aynan shu
  /// tur+matn ko'rsatilgan).
  /// Toast har doim ROOT navigator overlay'iga qo'yiladi.
  ///
  /// `toastification` overlay'ni berilgan `context` dan qidiradi va bitta
  /// joylashuv (topCenter) uchun bitta overlay yozuvini qayta ishlatadi. Tab
  /// sahifasining context'i bilan chiqqan toast shell branch navigator'ining
  /// overlay'iga tushadi — ustida root'ga push qilingan sahifa (masalan
  /// "Profilni tahrirlash") bo'lsa, toast uning ORTIDA qolib ko'rinmasdi.
  /// Root overlay — eng yuqori qatlam, istalgan sahifa ustida ko'rinadi.
  static OverlayState? _rootOverlay() =>
      AppRouter.rootNavigatorKey.currentState?.overlay;

  static bool _isDuplicate(ToastificationType type, String message) {
    final key = '${type.name}|$message';
    final now = DateTime.now();
    final last = _lastShownAt;
    if (_lastKey == key && last != null && now.difference(last) < _dedupeWindow) {
      return true;
    }
    _lastKey = key;
    _lastShownAt = now;
    return false;
  }

  static void showSuccess(
    BuildContext context, {
    required String message,
    String? title,
  }) {
    if (_isDuplicate(ToastificationType.success, message)) return;
    toastification.dismissAll();
    toastification.show(
      context: context,
      overlayState: _rootOverlay(),
      type: ToastificationType.success,
      style: ToastificationStyle.flatColored,
      title: Text(
        title ?? LocaleKeys.toast_success.tr(),
        style: const TextStyle(fontWeight: FontWeight.bold),
      ),
      description: Text(message),
      autoCloseDuration: const Duration(seconds: 4),
      alignment: Alignment.topCenter,
      borderRadius: BorderRadius.circular(12),
      animationDuration: const Duration(milliseconds: 300),
    );
  }

  static void showError(
    BuildContext context, {
    required String message,
    String? title,
  }) {
    if (_isDuplicate(ToastificationType.error, message)) return;
    toastification.dismissAll();
    toastification.show(
      context: context,
      overlayState: _rootOverlay(),
      type: ToastificationType.error,
      style: ToastificationStyle.flatColored,
      title: Text(
        title ?? LocaleKeys.toast_error.tr(),
        style: const TextStyle(fontWeight: FontWeight.bold),
      ),
      description: Text(message),
      autoCloseDuration: const Duration(seconds: 4),
      alignment: Alignment.topCenter,
      borderRadius: BorderRadius.circular(12),
      animationDuration: const Duration(milliseconds: 300),
    );
  }

  static void showWarning(
    BuildContext context, {
    required String message,
    String? title,
  }) {
    if (_isDuplicate(ToastificationType.warning, message)) return;
    toastification.dismissAll();
    toastification.show(
      context: context,
      overlayState: _rootOverlay(),
      type: ToastificationType.warning,
      style: ToastificationStyle.flatColored,
      title: Text(
        title ?? LocaleKeys.toast_warning.tr(),
        style: const TextStyle(fontWeight: FontWeight.bold),
      ),
      description: Text(message),
      autoCloseDuration: const Duration(seconds: 4),
      alignment: Alignment.topCenter,
      borderRadius: BorderRadius.circular(12),
      animationDuration: const Duration(milliseconds: 300),
    );
  }

  static void showInfo(
    BuildContext context, {
    required String message,
    String? title,
  }) {
    if (_isDuplicate(ToastificationType.info, message)) return;
    toastification.dismissAll();
    toastification.show(
      context: context,
      overlayState: _rootOverlay(),
      type: ToastificationType.info,
      style: ToastificationStyle.flatColored,
      title: Text(
        title ?? LocaleKeys.toast_info.tr(),
        style: const TextStyle(fontWeight: FontWeight.bold),
      ),
      description: Text(message),
      autoCloseDuration: const Duration(seconds: 3),
      alignment: Alignment.topCenter,
      borderRadius: BorderRadius.circular(12),
      animationDuration: const Duration(milliseconds: 300),
    );
  }
}
