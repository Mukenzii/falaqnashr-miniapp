import 'package:falaq_nashr/core/errors/failures.dart';
import 'package:falaq_nashr/features/subscriptions/data/models/subscription_plan_model.dart';
import 'package:falaq_nashr/features/subscriptions/data/models/user_subscription_model.dart';
import 'package:falaq_nashr/features/subscriptions/presentation/widgets/format_upsell_sheet.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('SubscriptionPlanModel', () {
    test('formats, features (tartib, subtitle null) va iconUrl o\'qiladi', () {
      final p = SubscriptionPlanModel.fromJson({
        'id': 'p1',
        'name': {'uz': 'Gold 1 oy'},
        'price': 34999,
        'periodDays': 30,
        'formats': ['EBOOK', 'audio', 'EBOOK'],
        'iconUrl': null,
        'features': [
          {
            'title': {'uz': 'Birinchi', 'ru': 'Первый'},
            'subtitle': {'uz': 'Sub'},
          },
          {
            'title': {'uz': 'Ikkinchi'},
            'subtitle': null,
          },
          {'title': {}, 'subtitle': null}, // yaroqsiz — tashlanadi
          'buzuq',
        ],
      });
      expect(p.formats, ['EBOOK', 'AUDIO']);
      expect(p.iconUrl, isNull);
      expect(p.features.map((f) => f.title.localize('uz')), [
        'Birinchi',
        'Ikkinchi',
      ]);
      expect(p.features[0].title.localize('ru'), 'Первый');
      expect(p.features[0].title.localize('en'), 'Birinchi'); // uz fallback
      expect(p.features[1].subtitle, isNull);
    });

    test('eski backend (maydonlar yo\'q) → bo\'sh', () {
      final p = SubscriptionPlanModel.fromJson({'id': 'p', 'name': {'uz': 'x'}});
      expect(p.formats, isEmpty);
      expect(p.features, isEmpty);
      expect(p.iconUrl, isNull);
    });

    test('iconUrl bo\'sh satr → null, to\'ldirilgan → URL', () {
      expect(SubscriptionPlanModel.fromJson({'iconUrl': ' '}).iconUrl, isNull);
      expect(
        SubscriptionPlanModel.fromJson({'iconUrl': 'https://x/y.png'}).iconUrl,
        'https://x/y.png',
      );
    });
  });

  group('UserSubscriptionModel.formats', () {
    test('formats o\'qiladi va coversFormat ishlaydi', () {
      final s = UserSubscriptionModel.fromJson({
        'id': 's',
        'status': 'ACTIVE',
        'formats': ['EBOOK'],
      });
      expect(s.formats, ['EBOOK']);
      expect(s.coversFormat('EBOOK'), isTrue);
      expect(s.coversFormat('AUDIO'), isFalse);
    });

    test('formats yo\'q → cheklov noma\'lum, hammasi ruxsat', () {
      final s = UserSubscriptionModel.fromJson({'id': 's', 'status': 'ACTIVE'});
      expect(s.coversFormat('AUDIO'), isTrue);
    });
  });

  test('isFormatNotCovered faqat shu kodni taniydi', () {
    expect(
      isFormatNotCovered(
        const ServerFailure(
          message: 'm',
          statusCode: 403,
          code: 'SUBSCRIPTION_FORMAT_NOT_COVERED',
        ),
      ),
      isTrue,
    );
    expect(
      isFormatNotCovered(const ServerFailure(message: 'm', statusCode: 403)),
      isFalse,
    );
  });
}
