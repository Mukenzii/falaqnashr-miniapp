import 'dart:convert';
import 'dart:io';

import 'package:falaq_nashr/core/constants/feature_switches.dart';
import 'package:falaq_nashr/core/network/dio_client.dart';
import 'package:falaq_nashr/core/network/http_cache.dart';
import 'package:falaq_nashr/features/app_config/domain/app_config.dart';
import 'package:falaq_nashr/features/subscriptions/data/models/user_subscription_model.dart';
import 'package:falaq_nashr/features/subscriptions/data/payme_cards_service.dart';
import 'package:flutter_test/flutter_test.dart';

class _FakeDio extends Fake implements DioClient {}

void main() {
  group('SavedCard', () {
    test('maska, oxirgi 4 raqam, muddat va brend', () {
      final c = SavedCard.fromJson({
        'id': 'a',
        'maskedNumber': '860006******6311',
        'expire': '0399',
        'isDefault': true,
        'isRecurrent': true,
      });
      expect(c.last4, '6311');
      expect(c.expireLabel, '03/99');
      expect(c.brand, CardBrand.uzcard);
      expect(c.isDefault, isTrue);
    });

    test('brendlar', () {
      expect(cardBrandOf('9860 12** **** 0001'), CardBrand.humo);
      expect(cardBrandOf('4111********1111'), CardBrand.visa);
      expect(cardBrandOf('5414********0000'), CardBrand.mastercard);
      expect(cardBrandOf('561468******0000'), CardBrand.uzcard);
      expect(cardBrandOf(''), CardBrand.unknown);
    });

    test('config: kassa id yoki url bo\'lmasa — ishlatilmaydi', () {
      expect(
        PaymeCardsConfig.fromJson({
          'enabled': true,
          'merchantId': 'm',
          'apiUrl': 'https://x/api',
          'maxCards': 5,
        }).usable,
        // Reliz kaliti o'chiq bo'lsa server yoqsa ham ishlatilmaydi.
        kPaymeCardsEnabled ? isTrue : isFalse,
      );
      expect(
        PaymeCardsConfig.fromJson({'enabled': true, 'merchantId': ''}).usable,
        isFalse,
      );
      expect(
        PaymeCardsConfig.fromJson({
          'enabled': false,
          'merchantId': 'm',
          'apiUrl': 'u',
        }).usable,
        isFalse,
      );
    });
  });

  group('avto-uzaytirish maydonlari', () {
    test('subscriptions/me: autoRenew va renewCardId', () {
      final s = UserSubscriptionModel.fromJson({
        'id': '1',
        'status': 'ACTIVE',
        'autoRenew': true,
        'renewCard': {'id': 'card-1', 'maskedNumber': '860006******6311'},
      });
      expect(s.autoRenew, isTrue);
      expect(s.renewCardId, 'card-1');
      expect(s.renewCardLast4, '6311');
      final back = UserSubscriptionModel.fromJson(s.toJson());
      expect(back.autoRenew, isTrue);
      expect(back.renewCardId, 'card-1');
      expect(back.renewCardLast4, '6311');
    });

    test('karta o\'zgarishi va karta bilan to\'lov obuna keshini eskirtiradi', () {
      expect(
        CachePolicy.invalidatedBy('/api/v1/payments/payme/cards/abc'),
        contains('/api/v1/subscriptions/me'),
      );
      expect(
        CachePolicy.invalidatedBy('/api/v1/payments/payme/cards/abc/default'),
        contains('/api/v1/subscriptions/me'),
      );
      expect(
        CachePolicy.invalidatedBy('/api/v1/payments/payme/pay'),
        containsAll(['/api/v1/subscriptions/me', '/api/v1/purchases/me']),
      );
    });

    test('autoRenew yo\'q bo\'lsa — false, karta yo\'q', () {
      final s = UserSubscriptionModel.fromJson({
        'id': '2',
        'status': 'ACTIVE',
        'renewCard': null,
      });
      expect(s.autoRenew, isFalse);
      expect(s.renewCardLast4, isNull);
    });

    test('app-config: payments.methods[].supportsAutoRenew', () {
      AppConfig cfg(Object? methods) => AppConfig.fromJson({
        'payments': {'methods': methods},
      });
      expect(
        cfg([
          {'code': 'PAYME', 'supportsAutoRenew': true},
        ]).supportsAutoRenew(),
        // Reliz kaliti o'chiq bo'lsa server `true` desa ham `false`.
        kPaymeCardsEnabled ? isTrue : isFalse,
      );
      expect(
        cfg([
          {'code': 'PAYME', 'supportsAutoRenew': false},
        ]).supportsAutoRenew(),
        isFalse,
      );
      expect(
        cfg([
          {'code': 'PAYME', 'supportsAutoRenew': true, 'isEnabled': false},
        ]).supportsAutoRenew(),
        isFalse,
      );
      expect(cfg(null).supportsAutoRenew(), isFalse);
    });
  });

  group('Payme cards.* (to\'g\'ridan)', () {
    late HttpServer server;
    final calls = <Map<String, dynamic>>[];
    final auths = <String?>[];
    final otherHeaders = <String?>[];
    late PaymeCardsConfig cfg;

    setUp(() async {
      calls.clear();
      auths.clear();
      otherHeaders.clear();
      server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
      cfg = PaymeCardsConfig(
        enabled: true,
        merchantId: 'merchant-1',
        apiUrl: 'http://127.0.0.1:${server.port}/api',
        maxCards: 5,
      );
      server.listen((req) async {
        final body =
            jsonDecode(await utf8.decoder.bind(req).join())
                as Map<String, dynamic>;
        calls.add(body);
        auths.add(req.headers.value('x-auth'));
        otherHeaders.add(req.headers.value('authorization'));
        final params = body['params'] as Map<String, dynamic>;
        Object? result;
        Object? error;
        switch (body['method']) {
          case 'cards.create':
            final number = (params['card'] as Map)['number'];
            if (number == '4444445987459073') {
              error = {
                'code': -31300,
                'message': {
                  'ru': 'Карта заблокирована',
                  'uz': 'Karta bloklangan',
                  'en': 'Card is blocked',
                },
              };
            } else {
              result = {
                'card': {
                  'number': '860006******6311',
                  'expire': '03/99',
                  'token': 'tok-unverified',
                  'recurrent': true,
                  'verify': false,
                },
              };
            }
          case 'cards.get_verify_code':
            result = {'sent': true, 'phone': '99890*****31', 'wait': 60000};
          case 'cards.verify':
            if (params['code'] != '666666') {
              error = {'code': -31103, 'message': 'Неверный код'};
            } else {
              result = {
                'card': {'token': 'tok-verified', 'verify': true},
              };
            }
        }
        req.response.headers.contentType = ContentType.json;
        req.response.write(
          jsonEncode({
            'jsonrpc': '2.0',
            'id': body['id'],
            'result': ?result,
            'error': ?error,
          }),
        );
        await req.response.close();
      });
    });

    tearDown(() => server.close(force: true));

    test('create → get_verify_code → verify; faqat kassa id yuboriladi', () async {
      final s = PaymeCardsService(_FakeDio());
      final token = await s.createCard(
        cfg,
        number: '8600069195406311',
        expire: '0399',
        lang: 'uz',
      );
      expect(token, 'tok-unverified');
      final sent = await s.sendCode(cfg, token: token, lang: 'uz');
      expect(sent.phone, '99890*****31');
      expect(sent.waitSeconds, 60);
      final verified = await s.verify(
        cfg,
        token: token,
        code: '666666',
        lang: 'uz',
      );
      expect(verified, 'tok-verified');

      expect(calls.map((c) => c['method']), [
        'cards.create',
        'cards.get_verify_code',
        'cards.verify',
      ]);
      expect(calls.first['params'], {
        'card': {'number': '8600069195406311', 'expire': '0399'},
        'save': true,
      });
      expect(auths, everyElement('merchant-1'));
      // Bizning Bearer token Payme'ga ketmasligi kerak.
      expect(otherHeaders, everyElement(isNull));
    });

    test('Payme xatosi foydalanuvchi tilida qaytadi', () async {
      final s = PaymeCardsService(_FakeDio());
      await expectLater(
        s.createCard(
          cfg,
          number: '4444445987459073',
          expire: '0399',
          lang: 'ru',
        ),
        throwsA(
          isA<PaymeCardException>()
              .having((e) => e.message, 'message', 'Карта заблокирована')
              .having((e) => e.code, 'code', -31300),
        ),
      );
      await expectLater(
        s.createCard(
          cfg,
          number: '4444445987459073',
          expire: '0399',
          lang: 'uz',
        ),
        throwsA(
          isA<PaymeCardException>().having(
            (e) => e.message,
            'message',
            'Karta bloklangan',
          ),
        ),
      );
    });

    test('noto\'g\'ri SMS kod — matnli xato', () async {
      final s = PaymeCardsService(_FakeDio());
      await expectLater(
        s.verify(cfg, token: 't', code: '111111', lang: 'uz'),
        throwsA(
          isA<PaymeCardException>().having(
            (e) => e.message,
            'message',
            'Неверный код',
          ),
        ),
      );
    });
  });
}
