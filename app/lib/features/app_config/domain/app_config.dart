import 'package:flutter/widgets.dart';

import '../../../core/constants/feature_switches.dart';
import '../../../core/utils/localized_text.dart';

/// Bitta viloyat (`app-config.regions[]`): ISO 3166-2:UZ kodi + ko'p tilli nom.
/// Serverga faqat [code] yuboriladi (`PATCH /users/me { regionCode }`).
class AppRegion {
  const AppRegion({required this.code, required this.name});

  final String code;
  final LocalizedText name;

  /// Joriy ilova tilidagi nom (`uz` · `uz-Cyrl` · `ru` · `en`).
  String nameFor(Locale locale) => localizedName(apiLangFromLocale(locale));

  String localizedName(String lang) {
    final s = name.localize(lang);
    return s.isEmpty ? code : s;
  }

  static AppRegion? tryParse(dynamic json) {
    if (json is! Map) return null;
    final code = json['code']?.toString().trim() ?? '';
    if (code.isEmpty) return null;
    return AppRegion(code: code, name: LocalizedText.fromJson(json['name']));
  }
}

/// `GET /api/v1/app-config` — ochiq ilova konfiguratsiyasi (feature flaglar,
/// gamifikatsiya qoidalari, viloyatlar, …).
///
/// Himoyaviy parse: noma'lum maydonlar e'tiborsiz qoldiriladi, yo'q/buzuq
/// maydon → bugungi ilova xulq-atvoriga mos standart. Xom `data` [raw] da
/// saqlanadi — boshqa bo'limlar (`goal`, `levels`, `avatars` …) uni
/// [section] / [list] orqali o'zi o'qiydi.
class AppConfig {
  const AppConfig({
    this.configVersion = 0,
    this.featureFlags = const {},
    this.regions = const [],
    this.raw = const {},
  });

  /// Hech narsa yuklanmagan holat — barcha flaglar standart qiymatda.
  static const AppConfig empty = AppConfig();

  final int configVersion;

  /// Serverdan kelgan flaglar (faqat `bool` qiymatlilar). Tekis obyekt,
  /// kalitlarda nuqta bor: `"gamification.enabled"`.
  final Map<String, bool> featureFlags;
  final List<AppRegion> regions;
  final Map<String, dynamic> raw;

  /// Flag standartlari — `featureFlags` da kalit bo'lmasa (jumladan butun blok
  /// yo'q bo'lsa) shular ishlatiladi. Qiymatlar gamification-core.md §3 dagi
  /// seed bilan bir xil va bugungi ilova xulq-atvoriga mos (hamma narsa
  /// ko'rinadi; faqat hali tayyor bo'lmagan `wrapped`/`formatSync` o'chiq).
  static const Map<String, bool> defaultFlags = {
    'gamification.enabled': true,
    'gamification.dailyGoal': true,
    'gamification.streak': true,
    'gamification.levels': true,
    'gamification.badges': true,
    'gamification.stats': true,
    'gamification.yearlyChallenge': true,
    'gamification.rewards': true,
    'gamification.wrapped': false,
    'social.friends': true,
    'social.leaderboardGlobal': true,
    'social.prizes': true,
    'reader.highlightsSync': true,
    'book.formatSync': false,
    'search.bookRequests': true,
    'payments.promoCodes': true,
    'navigation.achievementsTab': true,
  };

  /// Flag qiymati: server → [fallback] → [defaultFlags] → `true`.
  bool flag(String key, {bool? fallback}) =>
      featureFlags[key] ?? fallback ?? defaultFlags[key] ?? true;

  /// "Yutuqlar" tabi: gamifikatsiya umuman yoqilgan VA tab flag'i yoqilgan.
  bool get showAchievementsTab =>
      flag('gamification.enabled') && flag('navigation.achievementsTab');

  /// Yuqori darajadagi obyekt bo'lim (masalan `goal`, `streak`, `gamification`).
  Map<String, dynamic>? section(String key) {
    final v = raw[key];
    return v is Map ? v.map((k, v) => MapEntry(k.toString(), v)) : null;
  }

  /// Yuqori darajadagi massiv bo'lim (masalan `levels`, `badges`, `avatars`).
  List<dynamic> list(String key) {
    final v = raw[key];
    return v is List ? v : const [];
  }

  /// `gamification.earnRules[]` dagi [code] li qoida miqdori (BACKEND_API
  /// §3.1 D1 — massiv). Qoida o'chirilgan (`isActive: false`) — `0`;
  /// konfiguratsiyada yo'q — `null` (chaqiruvchi o'z standartini qo'yadi).
  int? earnRuleAmount(String code) {
    final rules = section('gamification')?['earnRules'];
    if (rules is! List) return null;
    for (final r in rules) {
      if (r is Map && r['code'] == code) {
        if (r['isActive'] == false) return 0;
        final a = r['amount'];
        return a is num ? a.toInt() : null;
      }
    }
    return null;
  }

  /// `payments.methods[code].supportsAutoRenew` (Payme Subscribe). Usul
  /// yo'q yoki o'chiq — `false`.
  bool supportsAutoRenew([String code = 'PAYME']) {
    // Reliz kaliti o'chiq bo'lsa server nima desa ham avto-uzaytirish yo'q.
    if (!kPaymeCardsEnabled) return false;
    final methods = section('payments')?['methods'];
    if (methods is! List) return false;
    for (final m in methods) {
      if (m is Map && m['code'] == code) {
        return m['isEnabled'] != false && m['supportsAutoRenew'] == true;
      }
    }
    return false;
  }

  AppRegion? regionByCode(String? code) {
    if (code == null || code.isEmpty) return null;
    for (final r in regions) {
      if (r.code == code) return r;
    }
    return null;
  }

  /// Viloyat nomi joriy til bo'yicha; ro'yxatda yo'q bo'lsa `null`.
  String? regionName(String? code, Locale locale) =>
      regionByCode(code)?.nameFor(locale);

  factory AppConfig.fromJson(Map<String, dynamic> json) {
    final flags = <String, bool>{};
    final rawFlags = json['featureFlags'];
    if (rawFlags is Map) {
      rawFlags.forEach((k, v) {
        if (v is bool) flags[k.toString()] = v;
      });
    }

    final rawRegions = json['regions'];
    final regions = rawRegions is List
        ? rawRegions.map(AppRegion.tryParse).whereType<AppRegion>().toList()
        : const <AppRegion>[];

    final version = json['configVersion'];
    return AppConfig(
      configVersion: version is num
          ? version.toInt()
          : int.tryParse(version?.toString() ?? '') ?? 0,
      featureFlags: Map.unmodifiable(flags),
      regions: List.unmodifiable(regions),
      raw: json,
    );
  }
}
