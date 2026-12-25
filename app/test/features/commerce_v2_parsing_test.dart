import 'package:falaq_nashr/features/notifications/data/models/notification_model.dart';
import 'package:falaq_nashr/features/purchases/data/models/payment_model.dart';
import 'package:falaq_nashr/features/purchases/domain/purchase_record.dart';
import 'package:falaq_nashr/features/subscriptions/data/models/subscription_plan_model.dart';
import 'package:falaq_nashr/features/subscriptions/data/models/user_subscription_model.dart';
import 'package:falaq_nashr/features/subscriptions/domain/subscription_catalog.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, dynamic> _plan(
  String id, {
  required int price,
  required int days,
  List<String> formats = const ['EBOOK'],
  String? tier,
  int? months,
  Object? badge,
  bool isRecommended = false,
}) => {
  'id': id,
  'name': {'uz': id},
  'price': price,
  'periodDays': days,
  'formats': formats,
  'tier': tier,
  'periodMonths': months,
  'badge': badge,
  'isRecommended': isRecommended,
};

void main() {
  group('PlanCatalog (v2 maydonlari)', () {
    test('backend tier formats ustidan ustun', () {
      final p = SubscriptionPlanModel.fromJson(
        _plan('x', price: 1, days: 30, formats: ['AUDIO', 'EBOOK'], tier: 'SILVER'),
      );
      expect(tierOfPlan(p), SubTier.silver);
    });

    test('v2 maydonlarisiz — nishon dizayn qoidasi bilan hisoblanadi', () {
      final c = PlanCatalog.from([
        SubscriptionPlanModel.fromJson(_plan('s1', price: 10, days: 30)),
        SubscriptionPlanModel.fromJson(
          _plan('g1', price: 20, days: 30, formats: ['AUDIO', 'EBOOK']),
        ),
        SubscriptionPlanModel.fromJson(
          _plan('g12', price: 200, days: 365, formats: ['AUDIO', 'EBOOK']),
        ),
      ]);
      expect(c.badgeFor(c.byId('g12')!)?.kind, PlanBadge.best);
      expect(c.badgeFor(c.byId('g1')!)?.kind, PlanBadge.recommended);
      expect(c.badgeFor(c.byId('s1')!), isNull);
    });

    test('v2 maydonlari bo\'lsa — nishon faqat backenddan', () {
      final c = PlanCatalog.from([
        SubscriptionPlanModel.fromJson(
          _plan('s1', price: 10, days: 30, tier: 'SILVER', months: 1),
        ),
        SubscriptionPlanModel.fromJson(
          _plan(
            'g1',
            price: 20,
            days: 30,
            formats: ['AUDIO', 'EBOOK'],
            tier: 'GOLD',
            months: 1,
          ),
        ),
        SubscriptionPlanModel.fromJson(
          _plan(
            'g12',
            price: 200,
            days: 365,
            formats: ['AUDIO', 'EBOOK'],
            tier: 'GOLD',
            months: 12,
            badge: {'uz': 'Eng foydali'},
          ),
        ),
        SubscriptionPlanModel.fromJson(
          _plan('s12', price: 100, days: 365, tier: 'SILVER', months: 12,
              isRecommended: true),
        ),
      ]);
      final best = c.badgeFor(c.byId('g12')!);
      expect(best?.text?.localize('uz'), 'Eng foydali');
      expect(c.badgeFor(c.byId('g1')!), isNull);
      expect(c.badgeFor(c.byId('s12')!)?.kind, PlanBadge.recommended);
      expect(c.byId('g12')!.period.months, 12);
    });
  });

  test('UserSubscriptionModel embed plan va source o\'qiladi', () {
    final s = UserSubscriptionModel.fromJson({
      'id': 'sub',
      'planId': null,
      'status': 'ACTIVE',
      'startsAt': '2026-10-30T07:43:36.674Z',
      'expiresAt': '2999-01-01T00:00:00Z',
      'formats': ['EBOOK'],
      'source': 'reward',
      'plan': {
        'id': 'p',
        'tier': 'GOLD',
        'name': {'uz': 'Gold'},
        'periodMonths': 3,
      },
    });
    expect(s.planId, 'p');
    expect(s.source, 'REWARD');
    expect(s.isPaidSource, isFalse);
    expect(tierOfSubscription(s), SubTier.gold);
    expect(s.planPeriodMonths, 3);
    expect(s.startsAt, isNotNull);
  });

  group('PaymentModel', () {
    test('obuna to\'lovi: tier, davr, haqiqiy summa, FAILED', () {
      final r = PaymentModel.tryParse({
        'id': 'pay-3',
        'kind': 'SUBSCRIPTION',
        'title': {'uz': 'Gold · 1 oy'},
        'amount': 34999,
        'originalAmount': 34999,
        'discountAmount': 0,
        'status': 'FAILED',
        'paymentMethod': 'PAYME',
        'createdAt': '2026-08-22T10:00:00Z',
        'tier': 'GOLD',
        'periodDays': 30,
        'validTo': '2026-09-22T10:00:00Z',
      }, 'uz')!.record;
      expect(r.isPayment, isTrue);
      expect(r.status, PurchaseStatus.failed);
      expect(r.tier, SubTier.gold);
      expect(r.periodDays, 30);
      expect(r.amount, 34999);
      expect(r.validUntil, isNotNull);
    });

    test('kitob to\'lovi va chek tafsiloti (total, transactionId)', () {
      final r = PaymentModel.tryParse({
        'id': 'pay-2',
        'kind': 'BOOK',
        'title': {'uz': 'Habibimiz'},
        'amount': 25000,
        'total': 25000,
        'status': 'REFUNDED',
        'createdAt': '2026-09-12T10:00:00Z',
        'bookId': 'b1',
        'formats': ['EBOOK', 'AUDIO'],
        'transactionId': 'FN-260912-00001',
      }, 'uz')!.record;
      expect(r.kind, PurchaseKind.book);
      expect(r.bookTitle, 'Habibimiz');
      expect(r.status, PurchaseStatus.refunded);
      expect(r.transactionId, 'FN-260912-00001');
      expect(r.formats, ['EBOOK', 'AUDIO']);
    });

    test('yaroqsiz element → null', () {
      expect(PaymentModel.tryParse({'id': 'x'}, 'uz'), isNull);
    });
  });

  group('NotificationModel v2', () {
    test('yangi turlar va maydonlar o\'qiladi', () {
      final n = NotificationModel.fromJson({
        'id': 'n1',
        'type': 'ACHIEVEMENT',
        'title': "Sovg'a qutisi tayyor!",
        'body': 'Oching',
        'isRead': false,
        'refId': null,
        'createdAt': '2026-10-30T07:00:00Z',
        'category': 'ACHIEVEMENTS',
        'eyebrow': 'YUTUQ',
        'meta': ['6 s 20 d', '16 bob'],
        'actions': [
          {'label': 'Ochish', 'deepLink': 'falaq://rewards'},
          {'label': 'bad'},
        ],
        'deepLink': 'falaq://rewards',
        'sender': 'Falaq Nashr',
      });
      expect(n.type, NotificationType.achievement);
      expect(n.category, 'ACHIEVEMENTS');
      expect(n.meta, hasLength(2));
      expect(n.actions, hasLength(1));
      expect(NotificationModel.fromJson(n.toJson()), n);
    });

    test('SUBSCRIPTION_EXPIRY va SYSTEM', () {
      NotificationType t(String s) => NotificationModel.fromJson({
        'id': 'x',
        'type': s,
      }).type;
      expect(t('SUBSCRIPTION_EXPIRY'), NotificationType.subscriptionExpiry);
      expect(t('SYSTEM'), NotificationType.system);
      expect(t('WHATEVER'), NotificationType.unknown);
    });

    test('preferences: reminderTime faqat o\'qiladi, yuborilmaydi', () {
      final p = NotificationPreferences.fromJson({
        'enabled': true,
        'disabledTypes': ['ACHIEVEMENT'],
        'reminderTime': '21:00',
      });
      expect(p.reminderTime, '21:00');
      expect(p.toJson().containsKey('reminderTime'), isFalse);
      expect(p.isEnabled(NotificationType.achievement), isFalse);
    });
  });
}
