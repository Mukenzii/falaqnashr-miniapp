import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:firebase_remote_config/firebase_remote_config.dart';
import 'package:flutter/foundation.dart';
import 'package:in_app_update/in_app_update.dart' as play;
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../debug/http_inspector.dart';

/// Yangilash eslatmasining darajasi.
enum AppUpdateLevel {
  /// Yangilash kerak emas.
  none,

  /// Yangi versiya bor — yopib qo'ysa bo'ladigan yumshoq eslatma.
  soft,

  /// Joriy versiya endi qo'llab-quvvatlanmaydi — bloklovchi ekran.
  force,
}

class AppUpdateInfo {
  const AppUpdateInfo({
    required this.level,
    required this.currentVersion,
    required this.latestVersion,
    this.storeUrl,
    this.notes,
  });

  final AppUpdateLevel level;
  final String currentVersion;
  final String latestVersion;

  /// Play Market / App Store havolasi (Remote Config'dan yoki store API'dan).
  final String? storeUrl;

  /// Joriy tildagi reliz izohi (ixtiyoriy).
  final String? notes;

  static const none = AppUpdateInfo(
    level: AppUpdateLevel.none,
    currentVersion: '',
    latestVersion: '',
  );
}

/// Ilova versiyasini Firebase Remote Config va to'g'ridan-to'g'ri store'lar
/// (Google Play va App Store API) orqali tekshiradi.
///
/// Agar Firebase Remote Config'ni yangilash esdan chiqsa ham, ilova avtomatik
/// tarzda Play Store / App Store'dagi oxirgi versiyani tekshirib eslatma beradi.
class AppUpdateService {
  AppUpdateService._();

  static final AppUpdateService instance = AppUpdateService._();

  static const _kMinSupported = 'min_supported_version';
  static const _kMinSupportedAndroid = 'min_supported_version_android';
  static const _kMinSupportedIos = 'min_supported_version_ios';

  static const _kLatest = 'latest_version';
  static const _kLatestAndroid = 'latest_version_android';
  static const _kLatestIos = 'latest_version_ios';

  static const _kUrlAndroid = 'update_store_url_android';
  static const _kUrlIos = 'update_store_url_ios';
  static const _kNotes = 'update_notes';
  static const _kSoftIntervalHours = 'update_soft_interval_hours';

  static const _prefsLastShownMs = 'app_update_prompt_last_shown_ms';
  static const _prefsLastVersion = 'app_update_prompt_last_version';

  static const _defaults = <String, dynamic>{
    _kMinSupported: '0.0.0',
    _kMinSupportedAndroid: '',
    _kMinSupportedIos: '',
    _kLatest: '0.0.0',
    _kLatestAndroid: '',
    _kLatestIos: '',
    _kUrlAndroid:
        'https://play.google.com/store/apps/details?id=com.devline.falaq_nashr',
    _kUrlIos: 'https://apps.apple.com/app/id6789527504',
    _kNotes: '{}',
    _kSoftIntervalHours: 0,
    'ios_payment_enabled': true,
    ...HttpInspector.defaults,
  };

  bool _initialized = false;

  StreamSubscription<RemoteConfigUpdate>? _realtimeSub;
  final StreamController<void> _configChanged =
      StreamController<void>.broadcast();

  /// Konsolda qiymat o'zgarib, ilovaga yetib kelganda signal beradi.
  Stream<void> get onConfigChanged => _configChanged.stream;

  /// Remote Config'ni tayyorlaydi va qiymatlarni yangilaydi.
  Future<void> ensureRemoteConfig() async {
    // Remote Config is a phone service; the Mini App build keeps the defaults.
    if (kIsWeb) return;
    final rc = FirebaseRemoteConfig.instance;
    if (!_initialized) {
      await rc.setDefaults(_defaults);
      await rc.setConfigSettings(
        RemoteConfigSettings(
          fetchTimeout: const Duration(seconds: 10),
          minimumFetchInterval: const Duration(minutes: 5),
        ),
      );
      _listenRealtime(rc);
      _initialized = true;
    }
    try {
      // Faqat yangi qiymatlar faollashganda signal beramiz. Har fetch'da
      // signal berilsa: check() -> signal -> MainShell yana check() ->
      // cheksiz tsikl (2.0.1 dagi "qotib qolish" sababi).
      final activated = await rc.fetchAndActivate();
      if (activated && !_configChanged.isClosed) _configChanged.add(null);
    } catch (e) {
      debugPrint('RemoteConfig fetch xatosi (kesh/default ishlatiladi): $e');
    }
  }

  /// Realtime Remote Config tinglovchisi.
  void _listenRealtime(FirebaseRemoteConfig rc) {
    if (_realtimeSub != null) return;
    try {
      _realtimeSub = rc.onConfigUpdated.listen((event) async {
        try {
          await rc.activate();
          debugPrint('RemoteConfig realtime yangilandi: ${event.updatedKeys}');
          if (!_configChanged.isClosed) _configChanged.add(null);
        } catch (e) {
          debugPrint('RemoteConfig activate xatosi: $e');
        }
      }, onError: (Object e) => debugPrint('RemoteConfig realtime xatosi: $e'));
    } catch (e) {
      debugPrint('RemoteConfig realtime obuna bo\'lmadi: $e');
    }
  }

  /// Yangilash kerakmi — shuni hal qiladi.
  ///
  /// 1. Dastlab Firebase Remote Config tekshiriladi (tezkor va boshqariladigan).
  /// 2. Agar Firebase o'rnatilmagan/esdan chiqqan bo'lsa — to'g'ridan-to'g'ri
  ///    Google Play (Android) yoki App Store (iOS) API orqali avto-tekshiradi.
  Future<AppUpdateInfo> check({
    String locale = 'uz',
    bool ignoreThrottle = false,
  }) async {
    if (kIsWeb) return AppUpdateInfo.none;
    try {
      await ensureRemoteConfig();

      final rc = FirebaseRemoteConfig.instance;
      final info = await PackageInfo.fromPlatform();
      final current = '${info.version}+${info.buildNumber}';

      String minSupported;
      String latest;

      if (platIsAndroid) {
        final minAndroid = rc.getString(_kMinSupportedAndroid).trim();
        minSupported = minAndroid.isNotEmpty
            ? minAndroid
            : rc.getString(_kMinSupported).trim();

        final latestAndroid = rc.getString(_kLatestAndroid).trim();
        latest = latestAndroid.isNotEmpty
            ? latestAndroid
            : rc.getString(_kLatest).trim();
      } else if (platIsIOS) {
        final minIos = rc.getString(_kMinSupportedIos).trim();
        minSupported = minIos.isNotEmpty
            ? minIos
            : rc.getString(_kMinSupported).trim();

        final latestIos = rc.getString(_kLatestIos).trim();
        latest = latestIos.isNotEmpty
            ? latestIos
            : rc.getString(_kLatest).trim();
      } else {
        minSupported = rc.getString(_kMinSupported).trim();
        latest = rc.getString(_kLatest).trim();
      }

      String? storeUrl = platIsIOS
          ? rc.getString(_kUrlIos).trim()
          : rc.getString(_kUrlAndroid).trim();
      if (storeUrl.isEmpty) storeUrl = null;

      String? notes = _notesFor(rc, locale);

      AppUpdateLevel level = AppUpdateLevel.none;
      if (minSupported.isNotEmpty &&
          minSupported != '0.0.0' &&
          compareVersions(current, minSupported) < 0) {
        level = AppUpdateLevel.force;
      } else if (latest.isNotEmpty &&
          latest != '0.0.0' &&
          compareVersions(current, latest) < 0) {
        level = AppUpdateLevel.soft;
      }

      // ── STORE FALLBACK ──────────────────────────────────────────────
      // Agar Firebase'da versiya belgilanmagan bo'lsa, to'g'ridan-to'g'ri
      // store'ning o'zidan tekshiramiz.
      if (level == AppUpdateLevel.none) {
        if (platIsAndroid) {
          final storeInfo = await _checkGooglePlay(current);
          if (storeInfo != null) {
            level = storeInfo.level;
            latest = storeInfo.latestVersion;
            storeUrl ??= storeInfo.storeUrl;
          }
        } else if (platIsIOS) {
          final storeInfo = await _checkAppStore(current);
          if (storeInfo != null) {
            level = storeInfo.level;
            latest = storeInfo.latestVersion;
            storeUrl ??= storeInfo.storeUrl;
            notes ??= storeInfo.notes;
          }
        }
      }

      // iOS'da store havolasi bo'lmasa eslatma ko'rsatmaymiz.
      if (storeUrl == null && !platIsAndroid) return AppUpdateInfo.none;
      if (level == AppUpdateLevel.none) return AppUpdateInfo.none;

      // Yumshoq eslatma interval cheklovi.
      if (level == AppUpdateLevel.soft &&
          !ignoreThrottle &&
          !await _softPromptDue(latest, rc)) {
        return AppUpdateInfo.none;
      }

      return AppUpdateInfo(
        level: level,
        currentVersion: current,
        latestVersion: latest.isEmpty ? minSupported : latest,
        storeUrl: storeUrl,
        notes: notes,
      );
    } catch (e) {
      debugPrint('AppUpdateService.check xatosi: $e');
      return AppUpdateInfo.none;
    }
  }

  /// Google Play Core In-App Update orqali Play Marketdagi yangi relizni tekshiradi.
  Future<AppUpdateInfo?> _checkGooglePlay(String current) async {
    try {
      final updateInfo = await play.InAppUpdate.checkForUpdate();
      if (updateInfo.updateAvailability ==
          play.UpdateAvailability.updateAvailable) {
        final newCode = updateInfo.availableVersionCode?.toString() ?? '';
        return AppUpdateInfo(
          level: AppUpdateLevel.soft,
          currentVersion: current,
          latestVersion: newCode.isNotEmpty ? '+$newCode' : current,
          storeUrl: _defaults[_kUrlAndroid] as String?,
        );
      }
    } catch (e) {
      debugPrint('Google Play tekshirish xatosi (odatiy holat): $e');
    }
    return null;
  }

  /// Apple App Store API (iTunes Lookup) orqali App Store'dagi oxirgi versiyani tekshiradi.
  Future<AppUpdateInfo?> _checkAppStore(String current) async {
    HttpClient? client;
    try {
      client = HttpClient()..connectionTimeout = const Duration(seconds: 4);
      final uri = Uri.parse(
        'https://itunes.apple.com/lookup?bundleId=com.devline.falaq_nashr',
      );
      final request = await client.getUrl(uri);
      final response = await request.close();
      if (response.statusCode == 200) {
        final body = await response.transform(utf8.decoder).join();
        final json = jsonDecode(body) as Map<String, dynamic>?;
        final results = json?['results'] as List<dynamic>?;
        if (results != null && results.isNotEmpty) {
          final first = results.first as Map<String, dynamic>;
          final storeVersion = first['version']?.toString().trim() ?? '';
          final trackViewUrl = first['trackViewUrl']?.toString().trim();
          final releaseNotes = first['releaseNotes']?.toString().trim();
          if (storeVersion.isNotEmpty &&
              compareVersions(current, storeVersion) < 0) {
            return AppUpdateInfo(
              level: AppUpdateLevel.soft,
              currentVersion: current,
              latestVersion: storeVersion,
              storeUrl: trackViewUrl ?? (_defaults[_kUrlIos] as String?),
              notes: releaseNotes,
            );
          }
        }
      }
    } catch (e) {
      debugPrint('App Store tekshirish xatosi (odatiy holat): $e');
    } finally {
      client?.close(force: true);
    }
    return null;
  }

  /// Yumshoq eslatma ko'rsatiladigan vaqt keldimi.
  ///
  /// Agar `update_soft_interval_hours` 0 bo'lsa yoki yangi versiya raqami
  /// o'zgargan bo'lsa — har kirganda darhol ko'rsatiladi.
  Future<bool> _softPromptDue(String latest, FirebaseRemoteConfig rc) async {
    final intervalHours = rc.getInt(_kSoftIntervalHours);
    if (intervalHours <= 0) return true;

    final prefs = await SharedPreferences.getInstance();
    final lastVersion = prefs.getString(_prefsLastVersion);
    if (lastVersion != latest) return true;

    final lastShownMs = prefs.getInt(_prefsLastShownMs) ?? 0;
    final elapsed = DateTime.now().millisecondsSinceEpoch - lastShownMs;
    return elapsed >= Duration(hours: intervalHours).inMilliseconds;
  }

  /// Yumshoq eslatma ko'rsatilgani belgilanadi (keyingisi interval o'tgach).
  Future<void> markSoftPromptShown(String latestVersion) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefsLastVersion, latestVersion);
    await prefs.setInt(
      _prefsLastShownMs,
      DateTime.now().millisecondsSinceEpoch,
    );
  }

  String? _notesFor(FirebaseRemoteConfig rc, String locale) {
    try {
      final raw = rc.getString(_kNotes).trim();
      if (raw.isEmpty) return null;
      final decoded = jsonDecode(raw);
      if (decoded is! Map) return null;
      final value = (decoded[locale] ?? decoded['uz'] ?? '').toString().trim();
      return value.isEmpty ? null : value;
    } catch (_) {
      return null;
    }
  }
}

/// `1.2.3` yoki `1.2.3+45` ko'rinishidagi versiyalarni solishtiradi.
///
/// Manfiy → [a] eskiroq, 0 → teng, musbat → [a] yangiroq.
@visibleForTesting
int compareVersions(String a, String b) {
  List<int> parts(String v) => v
      .split('+')
      .first
      .trim()
      .split('.')
      .map((p) => int.tryParse(p.replaceAll(RegExp(r'[^0-9]'), '')) ?? 0)
      .toList();

  final pa = parts(a);
  final pb = parts(b);
  final len = pa.length > pb.length ? pa.length : pb.length;
  for (var i = 0; i < len; i++) {
    final x = i < pa.length ? pa[i] : 0;
    final y = i < pb.length ? pb[i] : 0;
    if (x != y) return x.compareTo(y);
  }

  // Semver qismi teng bo'lsa — build raqami hal qiladi (masalan 1.0.0+11).
  int build(String v) =>
      v.contains('+') ? (int.tryParse(v.split('+').last.trim()) ?? 0) : 0;
  return build(a).compareTo(build(b));
}
