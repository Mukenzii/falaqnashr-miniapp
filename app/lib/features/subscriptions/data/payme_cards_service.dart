import 'dart:async';

import 'package:dio/dio.dart';

import '../../../core/constants/feature_switches.dart';
import '../../../core/errors/api_exception.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/storage/bloc_cache.dart';
import '../../../injection_container.dart';

/// `GET /payments/payme/cards/config` — ilova `cards.create` ni Payme bilan
/// o'zi bajarishi uchun. Kassa **kaliti** bu yerda yo'q (faqat id).
class PaymeCardsConfig {
  const PaymeCardsConfig({
    required this.enabled,
    required this.merchantId,
    required this.apiUrl,
    required this.maxCards,
  });

  static const PaymeCardsConfig disabled = PaymeCardsConfig(
    enabled: false,
    merchantId: '',
    apiUrl: '',
    maxCards: 0,
  );

  final bool enabled;
  final String merchantId;
  final String apiUrl;
  final int maxCards;

  /// Reliz kaliti ([kPaymeCardsEnabled]) o'chiq bo'lsa doim `false`.
  bool get usable =>
      kPaymeCardsEnabled &&
      enabled &&
      merchantId.isNotEmpty &&
      apiUrl.isNotEmpty;

  Map<String, dynamic> toJson() => {
    'enabled': enabled,
    'merchantId': merchantId,
    'apiUrl': apiUrl,
    'maxCards': maxCards,
  };

  factory PaymeCardsConfig.fromJson(Map<String, dynamic> j) => PaymeCardsConfig(
    enabled: j['enabled'] == true,
    merchantId: j['merchantId']?.toString() ?? '',
    apiUrl: j['apiUrl']?.toString() ?? '',
    maxCards: (j['maxCards'] as num?)?.toInt() ?? 5,
  );
}

/// Saqlangan karta. Token ilovaga hech qachon qaytmaydi — faqat maska.
class SavedCard {
  const SavedCard({
    required this.id,
    required this.maskedNumber,
    required this.expire,
    required this.isDefault,
    required this.isRecurrent,
  });

  final String id;

  /// `860006******6311`.
  final String maskedNumber;

  /// Payme formati `MMYY` (`0399`).
  final String expire;
  final bool isDefault;
  final bool isRecurrent;

  /// Oxirgi 4 raqam.
  String get last4 {
    final digits = maskedNumber.replaceAll(RegExp(r'[^0-9]'), '');
    return digits.length >= 4 ? digits.substring(digits.length - 4) : digits;
  }

  /// `03/99`.
  String get expireLabel => expire.length == 4
      ? '${expire.substring(0, 2)}/${expire.substring(2)}'
      : expire;

  CardBrand get brand => cardBrandOf(maskedNumber);

  Map<String, dynamic> toJson() => {
    'id': id,
    'maskedNumber': maskedNumber,
    'expire': expire,
    'isDefault': isDefault,
    'isRecurrent': isRecurrent,
  };

  factory SavedCard.fromJson(Map<String, dynamic> j) => SavedCard(
    id: j['id']?.toString() ?? '',
    maskedNumber: j['maskedNumber']?.toString() ?? '',
    expire: j['expire']?.toString() ?? '',
    isDefault: j['isDefault'] == true,
    isRecurrent: j['isRecurrent'] != false,
  );
}

enum CardBrand { uzcard, humo, visa, mastercard, unknown }

/// Karta raqamining boshidan to'lov tizimi (faqat ko'rsatish uchun).
CardBrand cardBrandOf(String number) {
  final d = number.replaceAll(RegExp(r'[^0-9*]'), '');
  if (d.startsWith('8600') || d.startsWith('5614')) return CardBrand.uzcard;
  if (d.startsWith('9860')) return CardBrand.humo;
  if (d.startsWith('4')) return CardBrand.visa;
  if (d.startsWith('5') || d.startsWith('2')) return CardBrand.mastercard;
  return CardBrand.unknown;
}

/// `POST /payments/payme/pay` natijasi.
class CardPayResult {
  const CardPayResult({
    required this.isPaid,
    required this.isPending,
    this.receiptId,
  });

  final bool isPaid;

  /// Natija hali noma'lum — muvaffaqiyat ham, xato ham ko'rsatilmaydi,
  /// holat so'rab turiladi (pul yechilayotgan bo'lishi mumkin).
  final bool isPending;
  final String? receiptId;
}

/// Payme Subscribe API (`cards.*`) xatosi — xabar Payme'ning o'zidan,
/// foydalanuvchi tilida.
class PaymeCardException implements Exception {
  const PaymeCardException(this.message, {this.code});
  final String message;
  final int? code;

  @override
  String toString() => message;
}

/// Saqlangan kartalar, karta bilan to'lov va avtomatik yangilash
/// (backend `PAYME_SUBSCRIBE.md`). Karta raqami va SMS kodi bizning serverga
/// tushmaydi: `cards.create/get_verify_code/verify` Payme'ga to'g'ridan
/// ketadi, serverga faqat tasdiqlangan token yuboriladi.
class PaymeCardsService {
  PaymeCardsService(this._dio);

  final DioClient _dio;

  PaymeCardsConfig? _config;
  DateTime? _configAt;

  // Diskdagi oxirgi ma'lum qiymatlar: ekranlar birinchi kadrdanoq to'g'ri
  // chizilsin (karta bloklari ~2 s keyin "sakrab" chiqmasin). BlocCache
  // logout'da tozalanadi — kartalar boshqa foydalanuvchiga o'tmaydi.
  static const String _cfgKey = 'payme_cards_cfg_v1';
  static const String _cardsKey = 'payme_cards_v1';

  BlocCache? get _disk => sl.isRegistered<BlocCache>() ? sl<BlocCache>() : null;

  /// Oxirgi ma'lum sozlama (sinxron). Hech qachon yuklanmagan — `null`.
  PaymeCardsConfig? get cachedConfig {
    if (_config != null) return _config;
    try {
      final m = _disk?.read(_cfgKey, maxAge: const Duration(days: 30));
      return m == null ? null : PaymeCardsConfig.fromJson(m);
    } catch (_) {
      return null;
    }
  }

  /// Oxirgi ma'lum kartalar ro'yxati (sinxron). Noma'lum — `null`.
  List<SavedCard>? get cachedCards {
    try {
      final m = _disk?.read(_cardsKey, maxAge: const Duration(days: 30));
      final items = m?['items'];
      return items is List
          ? items
                .whereType<Map>()
                .map((e) => SavedCard.fromJson(e.cast<String, dynamic>()))
                .toList()
          : null;
    } catch (_) {
      return null;
    }
  }

  Map<String, dynamic> _data(Response r) {
    final raw = r.data;
    final d = raw is Map ? raw['data'] : null;
    if (d is Map) return d.cast<String, dynamic>();
    throw ApiException(message: "Javob bo'sh");
  }

  /// Sozlama (10 daqiqa xotirada). Xato bo'lsa — karta yo'li o'chiq.
  Future<PaymeCardsConfig> config({bool force = false}) async {
    final at = _configAt;
    if (!force &&
        _config != null &&
        at != null &&
        DateTime.now().difference(at) < const Duration(minutes: 10)) {
      return _config!;
    }
    try {
      final r = await _dio.get(url: '/api/v1/payments/payme/cards/config');
      _config = PaymeCardsConfig.fromJson(_data(r));
      _configAt = DateTime.now();
      unawaited(_disk?.write(_cfgKey, _config!.toJson()) ?? Future.value());
      return _config!;
    } catch (_) {
      return cachedConfig ?? PaymeCardsConfig.disabled;
    }
  }

  /// Ro'yxat — standart karta birinchi.
  Future<List<SavedCard>> list() async {
    final r = await _dio.get(url: '/api/v1/payments/payme/cards');
    final items = _data(r)['items'];
    final cards = items is List
        ? items
              .whereType<Map>()
              .map((m) => SavedCard.fromJson(m.cast<String, dynamic>()))
              .toList()
        : <SavedCard>[];
    unawaited(
      _disk?.write(_cardsKey, {
            'items': [for (final c in cards) c.toJson()],
          }) ??
          Future.value(),
    );
    return cards;
  }

  /// Tasdiqlangan tokenni saqlash (server `cards.check` bilan qayta tekshiradi).
  Future<SavedCard> save(String token) async {
    final r = await _dio.post(
      url: '/api/v1/payments/payme/cards',
      data: {'token': token},
    );
    return SavedCard.fromJson(_data(r));
  }

  Future<void> setDefault(String id) =>
      _dio.patch(url: '/api/v1/payments/payme/cards/$id/default');

  Future<void> remove(String id) =>
      _dio.delete(url: '/api/v1/payments/payme/cards/$id');

  /// Saqlangan karta bilan to'lash. Summa serverda; `cardId` bo'lmasa
  /// standart karta. Idempotent.
  ///
  /// `autoRenew: true` (faqat obuna) — server buyurtma faollashganda
  /// avtomatik uzaytirishni shu to'lov kartasi bilan o'zi yoqadi (chek fonda
  /// tasdiqlansa ham). Bayroq qo'yilmasa ham to'lov muvaffaqiyatli bo'ladi —
  /// haqiqiy holat `GET /subscriptions/me` dan o'qiladi. Kitob xaridida
  /// yuborilsa 400 `PAYME_AUTO_RENEW_SUBSCRIPTION_ONLY`.
  Future<CardPayResult> pay({
    required String type,
    required String orderId,
    String? cardId,
    bool autoRenew = false,
  }) async {
    final r = await _dio.post(
      url: '/api/v1/payments/payme/pay',
      data: {
        'type': type,
        'orderId': orderId,
        'cardId': ?cardId,
        if (autoRenew) 'autoRenew': true,
      },
    );
    final d = _data(r);
    return CardPayResult(
      isPaid: d['isPaid'] == true,
      isPending: d['isPending'] == true,
      receiptId: d['receiptId']?.toString(),
    );
  }

  /// `PATCH /subscriptions/me/auto-renew` — mavjud obunada yoqish/o'chirish
  /// yoki kartani almashtirish (yangi to'lovda `pay(autoRenew:)` ishlatiladi).
  Future<void> setAutoRenew({required bool enabled, String? cardId}) =>
      _dio.patch(
        url: '/api/v1/subscriptions/me/auto-renew',
        data: {'enabled': enabled, if (enabled) 'cardId': ?cardId},
      );

  // ── Payme Subscribe API (to'g'ridan) ───────────────────────────────────

  Dio? _payme;

  Future<Map<String, dynamic>> _rpc(
    PaymeCardsConfig cfg,
    String method,
    Map<String, dynamic> params, {
    required String lang,
  }) async {
    // Alohida toza Dio: bizning Authorization/x-lang Payme'ga ketmasin.
    final dio = _payme ??= Dio(
      BaseOptions(
        connectTimeout: const Duration(seconds: 20),
        receiveTimeout: const Duration(seconds: 30),
        contentType: Headers.jsonContentType,
        responseType: ResponseType.json,
      ),
    );
    Response<dynamic> r;
    try {
      r = await dio.post<dynamic>(
        cfg.apiUrl,
        data: {
          'id': DateTime.now().millisecondsSinceEpoch,
          'method': method,
          'params': params,
        },
        options: Options(
          headers: {'X-Auth': cfg.merchantId, 'Cache-Control': 'no-cache'},
        ),
      );
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
    final body = r.data;
    if (body is! Map) {
      throw const PaymeCardException('Payme javob bermadi');
    }
    final err = body['error'];
    if (err is Map) {
      throw PaymeCardException(
        _localized(err['message'], lang) ?? 'Payme xatosi',
        code: (err['code'] as num?)?.toInt(),
      );
    }
    final result = body['result'];
    if (result is Map) return result.cast<String, dynamic>();
    throw const PaymeCardException('Payme javob bermadi');
  }

  static String? _localized(Object? m, String lang) {
    if (m is String) return m;
    if (m is Map) {
      final key = lang.startsWith('ru')
          ? 'ru'
          : lang.startsWith('en')
          ? 'en'
          : 'uz';
      return (m[key] ?? m['uz'] ?? m['ru'] ?? m.values.firstOrNull)?.toString();
    }
    return null;
  }

  /// 1-qadam: karta yaratish → tasdiqlanmagan token.
  Future<String> createCard(
    PaymeCardsConfig cfg, {
    required String number,
    required String expire,
    required String lang,
  }) async {
    final res = await _rpc(cfg, 'cards.create', {
      'card': {'number': number, 'expire': expire},
      'save': true,
    }, lang: lang);
    final token = (res['card'] as Map?)?['token']?.toString();
    if (token == null || token.isEmpty) {
      throw const PaymeCardException('Karta yaratilmadi');
    }
    return token;
  }

  /// 2-qadam: SMS kod yuborish. Qaytadi: yashirilgan telefon va qayta
  /// yuborishgacha kutish (soniya).
  Future<({String? phone, int waitSeconds})> sendCode(
    PaymeCardsConfig cfg, {
    required String token,
    required String lang,
  }) async {
    final res = await _rpc(cfg, 'cards.get_verify_code', {
      'token': token,
    }, lang: lang);
    final wait = (res['wait'] as num?)?.toInt() ?? 60000;
    return (
      phone: res['phone']?.toString(),
      // Hujjatda birligi aytilmagan; amalda millisoniya (60000).
      waitSeconds: wait > 1000 ? (wait / 1000).round() : wait,
    );
  }

  /// 3-qadam: SMS kod bilan tasdiqlash → tasdiqlangan token.
  Future<String> verify(
    PaymeCardsConfig cfg, {
    required String token,
    required String code,
    required String lang,
  }) async {
    final res = await _rpc(cfg, 'cards.verify', {
      'token': token,
      'code': code,
    }, lang: lang);
    final card = res['card'] as Map?;
    return card?['token']?.toString() ?? token;
  }
}
