import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/localization/locale_keys.g.dart';
import '../../../core/router/app_router.dart';
import '../../../core/storage/auth_hive_service.dart';
import '../../../core/utils/toast_helper.dart';
import '../../../injection_container.dart';
import '../data/gamification_repository.dart';

/// Taklif havolasi (BACKEND_API §3.13): `https://falaqnashr.uz/i/<code>`
/// (zaxira: istalgan ilova havolasida `?invite=<code>`).
///
/// Kod havola ochilganda saqlanadi (ilova o'ldirilsa ham yo'qolmaydi) va
/// foydalanuvchi kirgan zahoti (yoki ro'yxatdan o'tgach) bir marta
/// `POST /invites/redeem` qilinadi. Muvaffaqiyatda qisqa toast; "o'zingizni
/// taklif qila olmaysiz" / "allaqachon" / "topilmadi" kabi 4xx — jim
/// tashlab yuboriladi. Tarmoq/5xx — kod keyingi kirishgacha saqlanadi.
class PendingInvite {
  PendingInvite._();

  static const String _prefsKey = 'pending_invite_code_v1';

  /// `/i/<code>` yo'li — router shu prefiks bilan ushlaydi.
  static const String pathPrefix = '/i/';

  static final RegExp _valid = RegExp(r'^[A-Za-z0-9_-]{3,32}$');

  static Future<void>? _inFlight;
  static String? _lastCaptured;

  /// Kiruvchi havoladan kodni ajratadi: `/i/<code>` yoki `?invite=<code>`.
  static String? codeFromUri(Uri uri) {
    String? code;
    final path = uri.path;
    if (path.startsWith(pathPrefix)) {
      code = path.substring(pathPrefix.length).split('/').first;
    }
    code ??= uri.queryParameters['invite'];
    code = code?.trim();
    if (code == null || !_valid.hasMatch(code)) return null;
    return code.toUpperCase();
  }

  /// Havoladagi kodni saqlaydi va (kirgan bo'lsa) darhol ishlatadi.
  static void capture(String code) {
    // Router redirect bir havola uchun bir necha marta chaqirilishi mumkin.
    if (_lastCaptured == code) return;
    _lastCaptured = code;
    unawaited(() async {
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(_prefsKey, code);
      } catch (e) {
        debugPrint('[invite] save failed: $e');
      }
      await tryRedeem();
    }());
  }

  static bool get _authed =>
      sl.isRegistered<AuthHiveService>() &&
      (sl<AuthHiveService>().getAccessToken()?.isNotEmpty ?? false);

  /// Saqlangan kod bo'lsa va foydalanuvchi kirgan bo'lsa — bir marta
  /// ishlatadi (single-flight). Kirish/ro'yxatdan o'tish muvaffaqiyatidan
  /// keyin chaqiriladi.
  static Future<void> tryRedeem() {
    if (!_authed) return Future<void>.value();
    return _inFlight ??= _redeem().whenComplete(() => _inFlight = null);
  }

  static Future<void> _redeem() async {
    final SharedPreferences prefs;
    try {
      prefs = await SharedPreferences.getInstance();
    } catch (_) {
      return;
    }
    final code = prefs.getString(_prefsKey);
    if (code == null || code.isEmpty) return;
    try {
      final r = await GamificationRepository.instance.redeemInvite(code);
      await prefs.remove(_prefsKey);
      final ctx = AppRouter.rootNavigatorKey.currentContext;
      if (ctx != null && ctx.mounted) {
        final name = r.inviterName.trim();
        AppToast.showSuccess(
          ctx,
          message: name.isEmpty
              ? LocaleKeys.v2gam_invite_redeemed_plain.tr()
              : LocaleKeys.v2gam_invite_redeemed.tr(namedArgs: {'name': name}),
        );
      }
    } on ApiException catch (e) {
      final status = e.statusCode;
      // 401 — sessiya yangilanmoqda; 408/429 — keyinroq qayta urinish mumkin.
      final retry =
          status == null ||
          status >= 500 ||
          status == 401 ||
          status == 408 ||
          status == 429;
      if (!retry) {
        // O'z kodi, allaqachon ishlatilgan, topilmadi — jim.
        debugPrint('[invite] redeem $status: ${e.message}');
        await prefs.remove(_prefsKey);
      }
    } catch (e) {
      debugPrint('[invite] redeem failed: $e');
    }
  }
}
