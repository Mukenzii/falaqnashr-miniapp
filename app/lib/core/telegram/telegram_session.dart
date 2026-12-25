import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../constants/api_constants.dart';
import '../storage/auth_hive_service.dart';
import 'telegram_bridge_stub.dart'
    if (dart.library.js_interop) 'telegram_bridge_web.dart';

/// Telegram Mini App session glue. It adds no screens: the app's own sign-in
/// pages stay as they are.
///
/// * Signed out and this Telegram account is already linked: sign in silently.
/// * Signed in: link this Telegram account, so the next open is automatic.
/// * Logged out by hand: stay logged out until the user signs in again.
class TelegramSession {
  const TelegramSession._();

  /// Set when the user logs out by hand; silent sign-in is skipped while set.
  static const String _signedOutKey = 'telegram_auto_login_off';

  /// Called from the app's log-out: without this the next open would sign the
  /// same account straight back in through Telegram.
  static Future<void> markSignedOut() async {
    if (!kIsWeb) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_signedOutKey, true);
    } catch (_) {}
  }

  static Future<void> start(AuthHiveService auth) async {
    if (!kIsWeb) return;
    telegramReady();
    final initData = telegramInitData();
    if (initData.isEmpty) return;

    final prefs = await SharedPreferences.getInstance();
    final existing = auth.getAccessToken();
    if (existing != null && existing.isNotEmpty) {
      // Signed in (again): automatic sign-in is welcome from now on.
      await prefs.remove(_signedOutKey);
    } else if (prefs.getBool(_signedOutKey) ?? false) {
      return;
    }

    final dio = Dio(
      BaseOptions(
        baseUrl: ApiConstants.mainBaseUrl,
        connectTimeout: const Duration(seconds: 8),
        receiveTimeout: const Duration(seconds: 8),
      ),
    );
    try {
      final token = auth.getAccessToken();
      if (token != null && token.isNotEmpty) {
        await dio.post<dynamic>(
          '/api/v1/auth/link/telegram',
          data: {'initData': initData},
          options: Options(headers: {'Authorization': 'Bearer $token'}),
        );
        return;
      }
      final res = await dio.post<dynamic>(
        '/api/v1/auth/telegram',
        data: {
          'initData': initData,
          'deviceId': auth.getDeviceId(),
          'createIfMissing': false,
        },
      );
      final data = (res.data as Map)['data'] as Map?;
      final tokens = data?['tokens'] as Map?;
      final access = tokens?['accessToken'] as String?;
      final refresh = tokens?['refreshToken'] as String?;
      if (access == null || refresh == null) return;
      await auth.saveAccessToken(access);
      await auth.saveRefreshToken(refresh);
      final phone = (data?['user'] as Map?)?['phone'] as String?;
      if (phone != null && phone.isNotEmpty) await auth.saveUserPhone(phone);
      await auth.saveOnboardingSeen();
    } catch (e) {
      // Not linked yet, expired, or offline: the normal sign-in pages handle it.
      debugPrint('Telegram session: $e');
    }
  }
}
