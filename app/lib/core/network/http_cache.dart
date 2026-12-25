import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:hive_flutter/hive_flutter.dart';

/// GET javoblarining diskdagi keshi (Hive).
///
/// Xom JSON body saqlanadi — modellarga `toJson` qo'shish shart emas, mavjud
/// `fromJson` bilan o'qiladi. Kesh yozuvi: `{ savedAt, body }`.
///
/// v2 backend ba'zi maydonlarni faqat `x-lang` tilida qaytaradi — shuning
/// uchun kesh kalitiga so'rov tili ham kiradi ([keyFor] `lang`): bir tildagi
/// javob boshqa tilda hech qachon berilmaydi (til almashtirilayotgan paytda
/// yo'lda turgan so'rov ham). Til almashtirilganda kesh baribir tozalanadi
/// (`applyAppLanguage`) — eski tildagi yozuvlar joy egallamasin.
class HttpCache {
  static const String _boxName = 'http_cache_v1';

  /// Eng uzun TTL (12 soat) dan kattaroq — undan eski yozuv hech qachon
  /// o'qilmaydi (offline rejimda ham TTL amal qiladi), faqat joy egallaydi.
  static const Duration _maxAge = Duration(hours: 24);

  /// Box to'liq xotirada turadi — yozuvlar soni chegaralanadi (eng
  /// eskilari o'chiriladi), aks holda har ochilgan kitob/sahifa abadiy qolardi.
  static const int _maxEntries = 250;

  /// Tozalash ishga tushishdan keyin, UI band bo'lmaganda.
  static const Duration _sweepDelay = Duration(seconds: 8);

  late final Box _box;

  Future<void> init() async {
    _box = await Hive.openBox(_boxName);
    Future<void>.delayed(_sweepDelay, sweep);
  }

  /// Muddati o'tgan va chegaradan ortiq (eng eski) yozuvlarni o'chiradi.
  Future<void> sweep() async {
    try {
      final now = DateTime.now();
      final doomed = <dynamic>[];
      final alive = <(dynamic, DateTime)>[];
      for (final key in _box.keys) {
        final raw = _box.get(key);
        final savedAt = raw is Map
            ? DateTime.tryParse(raw['savedAt'] as String? ?? '')
            : null;
        if (savedAt == null || now.difference(savedAt) > _maxAge) {
          doomed.add(key);
        } else {
          alive.add((key, savedAt));
        }
      }
      if (alive.length > _maxEntries) {
        alive.sort((a, b) => a.$2.compareTo(b.$2)); // eskisi birinchi
        doomed.addAll(alive.take(alive.length - _maxEntries).map((e) => e.$1));
      }
      if (doomed.isNotEmpty) await _box.deleteAll(doomed);
    } catch (e) {
      debugPrint('[HttpCache] sweep xatosi: $e');
    }
  }

  /// `path` + tartiblangan query + so'rov tili (`x-lang`) dan barqaror kalit
  /// yasaydi. Til kalit OXIRIDA — [invalidatePrefixes] (path prefiksi)
  /// barcha tillardagi yozuvlarni o'chiradi.
  static String keyFor(
    String path,
    Map<String, dynamic>? query, {
    String? lang,
  }) {
    final langPart = lang == null || lang.isEmpty ? '' : '#lang=$lang';
    if (query == null || query.isEmpty) return '$path$langPart';
    final entries =
        query.entries
            .where((e) => e.value != null)
            .map((e) => '${e.key}=${e.value}')
            .toList()
          ..sort();
    return '$path?${entries.join('&')}$langPart';
  }

  /// Invalidatsiyalar hisoblagichi: GET boshlanganda olinadi — javob kelguncha
  /// shu kalit invalidatsiya qilingan bo'lsa, eski javob keshga yozilmaydi
  /// ([invalidatedSince]). Aks holda progress PUT bilan bir vaqtda ketgan
  /// `/library/continue` eski foizni yana 5 daqiqaga keshlab qo'yardi.
  int get generation => _generation;
  int _generation = 0;

  /// Oxirgi invalidatsiyalar: (hisoblagich, prefikslar; `null` — hammasi).
  final List<(int, List<String>?)> _recent = [];
  static const int _recentLimit = 64;

  void _markInvalidated(List<String>? prefixes) {
    _generation++;
    _recent.add((_generation, prefixes));
    if (_recent.length > _recentLimit) _recent.removeAt(0);
  }

  /// [since] hisoblagichidan keyin [key] invalidatsiya qilinganmi. Tarix
  /// yetmasa (juda ko'p invalidatsiya) — ehtiyot uchun `true`.
  bool invalidatedSince(String key, int since) {
    if (since >= _generation) return false;
    if (_recent.isEmpty || _recent.first.$1 > since + 1) return true;
    for (final (gen, prefixes) in _recent) {
      if (gen <= since) continue;
      if (prefixes == null || prefixes.any(key.startsWith)) return true;
    }
    return false;
  }

  // ── Stale-while-revalidate (faqat so'ralganda) ─────────────────────────

  static const Symbol _staleZoneKey = #httpCacheAllowStale;

  /// [fn] ichida yuborilgan GET'lar keshda TTL'dan o'tgan (lekin [_maxAge]
  /// dan yosh) nusxa bo'lsa, tarmoqni kutmay o'shani oladi. Chaqiruvchi
  /// so'ng oddiy (zone'siz) so'rov bilan yangilashi SHART — masalan
  /// Kutubxona birinchi ochilishda spinner o'rniga oxirgi ro'yxatni darhol
  /// ko'rsatadi, keyin jimgina yangilaydi. Boshqa so'rovlarga ta'siri yo'q.
  static Future<T> allowStale<T>(Future<T> Function() fn) =>
      runZoned(fn, zoneValues: {_staleZoneKey: true});

  static bool get staleAllowed => Zone.current[_staleZoneKey] == true;

  /// TTL'ga qaramay (lekin [_maxAge] ichida) body; o'chirmaydi.
  dynamic readAny(String key) {
    final raw = _box.get(key);
    if (raw is! Map) return null;
    final savedAt = DateTime.tryParse(raw['savedAt'] as String? ?? '');
    if (savedAt == null || DateTime.now().difference(savedAt) > _maxAge) {
      return null;
    }
    final body = raw['body'];
    if (body is! String) return null;
    try {
      return jsonDecode(body);
    } catch (_) {
      return null;
    }
  }

  /// Kesh yangi (TTL ichida) bo'lsa body qaytaradi, aks holda `null`.
  /// Eskirgan yozuv o'chiriladi.
  dynamic read(String key, Duration ttl) {
    final raw = _box.get(key);
    if (raw is! Map) return null;

    final savedAt = DateTime.tryParse(raw['savedAt'] as String? ?? '');
    if (savedAt == null) {
      _box.delete(key);
      return null;
    }
    if (DateTime.now().difference(savedAt) > ttl) {
      _box.delete(key);
      return null;
    }

    final body = raw['body'];
    if (body is! String) return null;
    try {
      return jsonDecode(body);
    } catch (_) {
      _box.delete(key);
      return null;
    }
  }

  Future<void> write(String key, dynamic body) async {
    try {
      await _box.put(key, {
        'savedAt': DateTime.now().toIso8601String(),
        'body': jsonEncode(body),
      });
      // Chegaradan sezilarli oshsa — sessiya davomida ham kichraytiramiz.
      if (_box.length > _maxEntries + _maxEntries ~/ 5) await sweep();
    } catch (_) {
      // Disk to'la / serializatsiya xatosi — kesh best-effort, oqimni buzmaydi.
    }
  }

  /// Berilgan prefikslar bilan boshlanuvchi barcha yozuvlarni o'chiradi.
  /// Mutatsiyadan keyin (masalan kitob saqlandi → `/library` eskirdi) chaqiriladi.
  Future<void> invalidatePrefixes(List<String> prefixes) async {
    if (prefixes.isEmpty) return;
    _markInvalidated(List.unmodifiable(prefixes));
    final doomed = _box.keys
        .whereType<String>()
        .where((k) => prefixes.any(k.startsWith))
        .toList();
    if (doomed.isEmpty) return;
    await _box.deleteAll(doomed);
  }

  /// Chiqishda (logout) — boshqa foydalanuvchining ma'lumoti qolib ketmasin.
  Future<void> clear() async {
    _markInvalidated(null);
    await _box.clear();
  }
}

/// Kesh siyosati: qaysi endpoint qancha yashaydi.
///
/// `null` — umuman keshlanmaydi (auth, to'lov, o'qish progressi kabi
/// har safar aniq bo'lishi shart bo'lgan yo'llar).
class CachePolicy {
  CachePolicy._();

  /// `/api/v1/books/<id>/reviews` va `/api/v1/books/<id>/reviews/summary`.
  static final RegExp _reviewsListPath = RegExp(
    r'^/api/v1/books/[^/]+/reviews(/summary)?$',
  );

  /// Pull-to-refresh uchun: bloc o'zi egalik qiladigan yo'llar.
  static const List<String> homePaths = [
    '/api/v1/banners',
    '/api/v1/books/new',
    '/api/v1/books/recommended',
  ];
  static const List<String> catalogPaths = [
    '/api/v1/books',
    '/api/v1/categories',
    '/api/v1/collections',
    '/api/v1/authors',
  ];
  static const List<String> libraryPaths = ['/api/v1/library'];
  static const List<String> profilePaths = ['/api/v1/users/me'];
  static const List<String> subscriptionPaths = [
    '/api/v1/subscriptions/plans',
    '/api/v1/subscriptions/me',
  ];

  /// Foydalanuvchiga xos maydonli barcha GET'lar (kirishda eskiradi).
  static const List<String> personalPaths = [
    '/api/v1/books',
    '/api/v1/authors',
    '/api/v1/me/',
    '/api/v1/purchases/me',
    '/api/v1/notifications/me',
    ...libraryPaths,
    ...profilePaths,
    ...subscriptionPaths,
  ];

  /// Mutatsiya (POST/PATCH/PUT/DELETE) qaysi GET keshlarini eskirtiradi.
  static List<String> invalidatedBy(String path) {
    // Kitob saqlash/olib tashlash → kutubxona ro'yxati o'zgardi. Kitob
    // javoblarining o'zida ham `isSaved` bor (foydalanuvchiga xos maydon),
    // shuning uchun ro'yxat va tafsilot keshlari ham eskiradi — aks holda
    // xatcho'p belgisi eski holatda qolib ketadi.
    if (path.contains('/save')) return [...libraryPaths, '/api/v1/books'];
    // Muallifni kuzatish/bekor qilish → muallif javoblaridagi
    // `isFollowedByMe`/`followersCount` (foydalanuvchiga xos) eskirdi.
    if (path.startsWith('/api/v1/authors/') && path.endsWith('/follow')) {
      return ['/api/v1/authors', '/api/v1/me/followed-authors'];
    }
    // O'qish progressi → "davom ettirish" bloki, kutubxona elementlaridagi
    // `myProgress` va tab sonlari (`/library/counts`: NOW_READING, FINISHED)
    // o'zgardi — butun `/library` prefiksi.
    if (path.contains('/progress')) return libraryPaths;
    // Sharh yozildi/o'chirildi → kitob reytingi va sharhlar ro'yxati o'zgardi.
    if (path.contains('/reviews') || path.contains('/my-review')) {
      return [
        '/api/v1/books',
        '/api/v1/books/new',
        '/api/v1/books/recommended',
      ];
    }
    // Bildirishnoma o'qildi / hammasi o'qildi → ro'yxat va o'qilmagan soni
    // o'zgardi (ikkalasi ham `/notifications/me` prefiksi ostida).
    if (path.startsWith('/api/v1/notifications/') &&
        (path.endsWith('/read') || path.endsWith('/read-all'))) {
      return ['/api/v1/notifications/me'];
    }
    // Bildirishnoma sozlamasi yangilandi (PUT) → preferences keshi eskirdi.
    if (path.startsWith('/api/v1/notifications/preferences')) {
      return ['/api/v1/notifications/preferences'];
    }
    // Xarid yaratildi/tasdiqlandi → xaridlar tarixi, obuna holati, kutubxona
    // va kitob kirish huquqi (`hasAccess`) o'zgargan bo'lishi mumkin.
    if (path.startsWith('/api/v1/purchases')) {
      return [
        '/api/v1/purchases/me',
        ...subscriptionPaths,
        ...libraryPaths,
        '/api/v1/books',
      ];
    }
    // Saqlangan karta o'chirildi / asosiy karta almashdi → server
    // `autoRenew`/`renewCard` ni o'zgartiradi (backend 2026-11-06 §3.1–3.2):
    // `/subscriptions/me` keshdan eski "yoqilgan" holatni qaytarmasin.
    if (path.startsWith('/api/v1/payments/payme/cards')) {
      return subscriptionPaths;
    }
    // Saqlangan karta bilan to'lov → obuna/xarid holati va kirish huquqi.
    if (path.startsWith('/api/v1/payments/payme/pay')) {
      return [
        '/api/v1/purchases/me',
        ...subscriptionPaths,
        ...libraryPaths,
        '/api/v1/books',
      ];
    }
    // Obuna bo'lish/bekor qilish/tasdiqlash → obuna holati + kitob kirish huquqi.
    if (path.startsWith('/api/v1/subscriptions')) {
      return [...subscriptionPaths, ...libraryPaths, '/api/v1/books'];
    }
    // Profil tahrirlandi / avatar → /users/me eskirdi.
    if (path.startsWith('/api/v1/users/me')) return profilePaths;
    // Akkaunt bog'landi/uzildi (telefon OTP, Google, Apple) → /users/me dagi
    // telefon raqami va `linkedAccounts` o'zgardi. Busiz bog'lashdan keyingi
    // qayta yuklash keshdan eski profilni qaytarardi va sahifa yangilanmasdi.
    if (path.startsWith('/api/v1/auth/link')) return profilePaths;
    // Kirish (OTP / Google / Apple) → mehmon sifatida keshlangan javoblardagi
    // foydalanuvchiga xos maydonlar (`isSaved`, `hasAccess`, `isMyReview`,
    // `isFollowedByMe`, obuna/xaridlar) yangi foydalanuvchiga tegishli emas.
    // `/auth/refresh` bu yerga kirmaydi — u faqat tokenni yangilaydi.
    if (path == '/api/v1/auth/otp/verify' ||
        path == '/api/v1/auth/google' ||
        path == '/api/v1/auth/apple') {
      return personalPaths;
    }
    return const [];
  }

  /// GET uchun TTL. `null` → keshlanmaydi.
  static Duration? ttlFor(String path, Map<String, dynamic>? query) {
    // Qidiruv natijalari — har safar yangi bo'lsin.
    if (query != null && (query['search'] as String?)?.isNotEmpty == true) {
      return null;
    }

    // ── Keshlanmaydigan yo'llar (aniqroq qoidalar birinchi tekshiriladi) ──
    // Auth, qurilma ro'yxati, to'lov — hech qachon keshlanmaydi.
    if (path.contains('/auth/') ||
        path.startsWith('/api/v1/devices') ||
        path.contains('/payment')) {
      return null;
    }
    // Sharhlar ro'yxati va taqsimoti (`/books/:id/reviews`, `.../summary`) —
    // qisqa TTL: kitob sahifasi qayta ochilganda (orqaga → yana) tarmoqqa
    // chiqilmaydi. Sharh yozish/tahrirlash/o'chirish/like (`/reviews` ostidagi
    // mutatsiya) `/api/v1/books` prefiksini eskirtiradi — o'z sharhi darhol
    // ko'rinadi. O'z sharhi (`/reviews/my`) va qolgan yo'llar — jonli.
    if (path.contains('/reviews') || path.contains('/my-review')) {
      if (_reviewsListPath.hasMatch(path)) return const Duration(minutes: 2);
      return null;
    }
    // O'qish holati va xatcho'plar — reader uchun kritik, doim aniq bo'lsin.
    if (path.contains('/progress') || path.contains('/bookmarks')) return null;
    // Kitob fayli / kontent kalitlari — DRM, keshlanmaydi.
    // `/preview` ham shu yerga kiradi: u DRM kalitlarini va muddatli imzolangan
    // URL qaytaradi. Keshlansa (pastdagi `/api/v1/books` qoidasi bo'yicha 15 daq)
    // URL muddati tugagach keshdan eskirgan havola qaytib, 403 "ruxsat berilmagan"
    // xatosi chiqadi.
    if (path.contains('/content') ||
        path.contains('/keys') ||
        path.contains('/preview')) {
      return null;
    }
    // Bildirishnoma sozlamalari — kamdan-kam o'zgaradi, PUT'da invalidatsiya.
    if (path.startsWith('/api/v1/notifications/preferences')) {
      return const Duration(hours: 1);
    }
    // Bildirishnomalar ro'yxati + o'qilmagan soni — qisqa TTL. NotificationsBloc
    // baribir BlocCache'dan darhol seed qiladi (bo'sh ekran ko'rinmaydi);
    // o'qilganda/hammasi o'qilganda invalidatsiya qilinadi.
    if (path.startsWith('/api/v1/notifications/me')) {
      return const Duration(minutes: 2);
    }

    // ── Xaridlar / Obuna ────────────────────────────────────────────────
    // Joriy obuna holati — juda qisqa TTL: sovuq startda bir vaqtda ketadigan
    // dublikatlar (BookAccessCache + Asosiy) birlashadi, har kitob ochilishida
    // qayta so'ralmaydi. Obuna/xarid mutatsiyasi, to'lov muvaffaqiyati, Asosiy
    // va Obuna sahifasidagi tortib yangilash keshni tozalaydi; kirish huquqini
    // baribir server tekshiradi.
    if (path == '/api/v1/subscriptions/me') return const Duration(minutes: 1);
    // Tariflar — admin kamdan-kam o'zgartiradi; to'lov summasini server
    // buyurtmadan oladi (eskirgan narx to'lovga ta'sir qilmaydi).
    if (path == '/api/v1/subscriptions/plans') {
      return const Duration(minutes: 10);
    }
    // Qolgan obuna yo'llari (subscribe/cancel/confirm) — keshlanmaydi.
    if (path.startsWith('/api/v1/subscriptions')) {
      return null;
    }
    // Xaridlar tarixi — yangi xariddan keyin invalidatsiya qilinadi.
    if (path.startsWith('/api/v1/purchases/me')) {
      return const Duration(minutes: 5);
    }
    // Qolgan purchases (masalan create/confirm) — keshlanmaydi.
    if (path.startsWith('/api/v1/purchases')) {
      return null;
    }

    // ── Keshlanadigan yo'llar ────────────────────────────────────────────
    // Ilova sozlamalari (Yordam kontaktlari) — qisqa TTL: SettingsCubit har
    // fondan qaytishda `load()` qiladi; 5 daqiqa ichida qayta-qayta so'ralmaydi.
    // Oflayn/tezkor ko'rsatish uchun oxirgi javobni SettingsCubit o'zi
    // saqlaydi (BlocCache `app_settings`).
    if (path.startsWith('/api/v1/settings')) return const Duration(minutes: 5);
    // App config — o'z keshi va ETag/304 bor (AppConfigService, BlocCache
    // `app_config_v1`); HTTP kesh 304 ni chetlab o'tib eskirgan nusxa berardi.
    if (path.startsWith('/api/v1/app-config')) return null;
    // Kamdan-kam o'zgaradigan ma'lumotnomalar.
    if (path.startsWith('/api/v1/categories') ||
        path.startsWith('/api/v1/collections') ||
        path.startsWith('/api/v1/authors')) {
      return const Duration(hours: 12);
    }
    // Bosh sahifa bloklari.
    if (path.startsWith('/api/v1/banners')) return const Duration(minutes: 30);
    if (path.startsWith('/api/v1/books/new') ||
        path.startsWith('/api/v1/books/recommended')) {
      return const Duration(minutes: 30);
    }
    // Kitoblar ro'yxati va kitob tafsiloti (yuqoridagi istisnolardan keyin).
    if (path.startsWith('/api/v1/books')) return const Duration(minutes: 15);
    // Foydalanuvchi profili — tahrirlanganda invalidatsiya qilinadi.
    if (path.startsWith('/api/v1/users/me')) return const Duration(hours: 6);
    // Kutubxona — foydalanuvchi o'zgartiradi, qisqa TTL + invalidatsiya.
    if (path.startsWith('/api/v1/library')) return const Duration(minutes: 5);

    return null;
  }
}
