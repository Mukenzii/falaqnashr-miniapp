import 'dart:math';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../services/stable_device_id.dart';

/// Auth token/holatni local saqlaydi.
///
/// Ilgari tokenlar flutter_secure_storage (Android Keystore) orqali saqlanardi,
/// lekin MIUI va ba'zi Keystore'larda ilova sovuq ishga tushganda decrypt xatosi
/// berib, tokenlarni o'chirib yuborardi — natijada foydalanuvchi yaqinda login
/// qilgan bo'lsa ham ilova qayta ochilganda yana login so'rardi. Shuning uchun
/// tokenlar app-private SharedPreferences'ga ko'chirildi: sovuq ishga tushishda
/// ishonchli o'qiladi. Tokenlar app sandbox'ida saqlanadi (root bo'lmagan
/// qurilmada boshqa ilovalarga ko'rinmaydi), access token esa qisqa muddatli.
class AuthHiveService {
  static const String _tokenKey = 'access_token';
  static const String _refreshTokenKey = 'refresh_token';
  static const String _onboardingKey = 'onboarding_seen';
  static const String _deviceIdKey = 'device_id';
  static const String _userPhoneKey = 'user_phone';
  static const String _isReviewerKey = 'is_reviewer';

  late final SharedPreferences _prefs;

  String? _cachedAccessToken;
  String? _cachedRefreshToken;
  String? _cachedDeviceId;
  String? _cachedUserPhone;
  bool _cachedIsReviewer = false;
  bool _cachedOnboardingSeen = false;

  Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();

    _cachedOnboardingSeen = _prefs.getBool(_onboardingKey) ?? false;
    _cachedAccessToken = _prefs.getString(_tokenKey);
    _cachedRefreshToken = _prefs.getString(_refreshTokenKey);
    _cachedDeviceId = _prefs.getString(_deviceIdKey);
    _cachedUserPhone = _prefs.getString(_userPhoneKey);
    _cachedIsReviewer = _prefs.getBool(_isReviewerKey) ?? false;

    // Eski (secure storage) o'rnatishlardan bir martalik ko'chirish — foydalanuvchi
    // yangilanishdan keyin qayta login qilmasligi uchun. SharedPreferences'da hali
    // hech narsa bo'lmasa (birinchi ishga tushish yoki yangilanish) urinib ko'ramiz.
    if (_cachedAccessToken == null && _cachedDeviceId == null) {
      await _migrateFromSecureStorage();
    }

    if (_cachedDeviceId == null || _cachedDeviceId!.isEmpty) {
      // Saqlangan ID bo'lmasa (birinchi o'rnatish yoki ilova qayta
      // o'rnatilgan) — platformaning barqaror ID'sini olamiz. Shunda qayta
      // o'rnatishdan keyin ham o'sha ID qaytadi va backendda yangi qurilma
      // yozuvi yaratilmaydi (avval har o'rnatish yangi yozuv qo'shar,
      // push'lar shuncha marta takrorlanardi).
      //
      // Mavjud (saqlangan ID'li) foydalanuvchilarga tegilmaydi: deviceId
      // sessiyaga va oflayn kontent shifriga bog'langan, uni almashtirish
      // ularni tizimdan chiqarib, yuklab olingan kitoblarni ochilmas qilardi.
      _cachedDeviceId = await StableDeviceId.fetch() ?? _generateUUID();
      await _prefs.setString(_deviceIdKey, _cachedDeviceId!);
    }
  }

  /// Eski flutter_secure_storage'dagi qiymatlarni SharedPreferences'ga ko'chiradi.
  /// Best-effort: Keystore o'qishda xato bersa (aynan tuzatilayotgan muammo) —
  /// e'tiborsiz qoldiramiz, foydalanuvchi bir marta qayta login qiladi.
  Future<void> _migrateFromSecureStorage() async {
    try {
      const legacy = FlutterSecureStorage(
        aOptions: AndroidOptions(
          encryptedSharedPreferences: false,
          sharedPreferencesName: 'falaq_secure_prefs',
          preferencesKeyPrefix: 'falaq_secure_key',
        ),
        iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock),
      );

      final access = await legacy.read(key: _tokenKey);
      final refresh = await legacy.read(key: _refreshTokenKey);
      final deviceId = await legacy.read(key: _deviceIdKey);

      if (access != null && access.isNotEmpty) {
        _cachedAccessToken = access;
        await _prefs.setString(_tokenKey, access);
      }
      if (refresh != null && refresh.isNotEmpty) {
        _cachedRefreshToken = refresh;
        await _prefs.setString(_refreshTokenKey, refresh);
      }
      if (deviceId != null && deviceId.isNotEmpty) {
        _cachedDeviceId = deviceId;
        await _prefs.setString(_deviceIdKey, deviceId);
      }

      // Ko'chirib bo'lgach eskisini tozalaymiz (best-effort).
      await legacy.deleteAll();
    } catch (_) {
      // Keystore o'qishda xato — e'tiborsiz.
    }
  }

  // ── Access Token ──────────────────────────────────────────────────────────

  Future<void> saveAccessToken(String token) async {
    _cachedAccessToken = token;
    await _prefs.setString(_tokenKey, token);
  }

  String? getAccessToken() => _cachedAccessToken;

  // ── Refresh Token ─────────────────────────────────────────────────────────

  Future<void> saveRefreshToken(String token) async {
    _cachedRefreshToken = token;
    await _prefs.setString(_refreshTokenKey, token);
  }

  String? getRefreshToken() => _cachedRefreshToken;

  // ── User Phone (for reviewer/auth identification) ──────────────────────────

  Future<void> saveUserPhone(String phone) async {
    _cachedUserPhone = phone;
    await _prefs.setString(_userPhoneKey, phone);
  }

  String? getUserPhone() => _cachedUserPhone;

  // ── Reviewer / Test Mode ──────────────────────────────────────────────────

  Future<void> saveIsReviewer(bool value) async {
    _cachedIsReviewer = value;
    await _prefs.setBool(_isReviewerKey, value);
  }

  bool isReviewer() => _cachedIsReviewer;

  // ── Device ID ─────────────────────────────────────────────────────────────

  String getDeviceId() {
    final id = _cachedDeviceId;
    if (id == null || id.isEmpty) {
      throw StateError('AuthHiveService.init() chaqirilmagan yoki deviceId saqlanmagan');
    }
    return id;
  }

  // ── Onboarding ────────────────────────────────────────────────────────────

  Future<void> saveOnboardingSeen() async {
    _cachedOnboardingSeen = true;
    await _prefs.setBool(_onboardingKey, true);
  }

  bool isOnboardingSeen() => _cachedOnboardingSeen;

  // ── Logout / Clear ────────────────────────────────────────────────────────

  Future<void> clearAuthData() async {
    _cachedAccessToken = null;
    _cachedRefreshToken = null;
    _cachedUserPhone = null;
    _cachedIsReviewer = false;
    await _prefs.remove(_tokenKey);
    await _prefs.remove(_refreshTokenKey);
    await _prefs.remove(_userPhoneKey);
    await _prefs.remove(_isReviewerKey);
  }

  // Helper: RFC 4122 v4 UUID generator in pure Dart
  String _generateUUID() {
    final random = Random.secure();
    const hexDigits = '0123456789abcdef';

    String generateHex(int length) {
      return List.generate(length, (_) => hexDigits[random.nextInt(16)]).join();
    }

    return '${generateHex(8)}-${generateHex(4)}-4${generateHex(3)}-${hexDigits[8 + random.nextInt(4)]}${generateHex(3)}-${generateHex(12)}';
  }
}
