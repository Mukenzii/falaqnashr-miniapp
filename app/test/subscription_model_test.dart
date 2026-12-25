import 'package:flutter_test/flutter_test.dart';
import 'package:falaq_nashr/features/subscriptions/data/models/user_subscription_model.dart';

void main() {
  group('UserSubscriptionModel', () {
    test('isActive should return true for ACTIVE and future date', () {
      final sub = UserSubscriptionModel(
        id: 'sub-1',
        status: 'ACTIVE',
        expiresAt: DateTime.now().add(const Duration(days: 30)),
      );
      expect(sub.isActive, isTrue);
    });

    test('isActive should be case-insensitive (active vs ACTIVE)', () {
      final sub = UserSubscriptionModel(
        id: 'sub-2',
        status: 'active',
        expiresAt: DateTime.now().add(const Duration(days: 30)),
      );
      expect(sub.isActive, isTrue);
    });

    test('isActive should return true if expiresAt is null and status is ACTIVE', () {
      final sub = const UserSubscriptionModel(
        id: 'sub-3',
        status: 'ACTIVE',
        expiresAt: null,
      );
      expect(sub.isActive, isTrue);
    });

    test('isActive should return false for expired subscription', () {
      final sub = UserSubscriptionModel(
        id: 'sub-4',
        status: 'ACTIVE',
        expiresAt: DateTime.now().subtract(const Duration(days: 1)),
      );
      expect(sub.isActive, isFalse);
    });

    test('isActive should return false for cancelled or inactive status', () {
      final sub = UserSubscriptionModel(
        id: 'sub-5',
        status: 'CANCELLED',
        expiresAt: DateTime.now().add(const Duration(days: 30)),
      );
      expect(sub.isActive, isFalse);
    });

    test('fromJson parses string ISO dates correctly', () {
      final json = {
        'id': 'sub-6',
        'status': 'ACTIVE',
        'expiresAt': '2099-09-26T23:59:59.000Z',
      };
      final sub = UserSubscriptionModel.fromJson(json);
      expect(sub.status, 'ACTIVE');
      expect(sub.expiresAt, isNotNull);
      expect(sub.isActive, isTrue);
    });

    test('fromJson parses epoch millisecond dates correctly', () {
      final futureMs = DateTime.now().add(const Duration(days: 30)).millisecondsSinceEpoch;
      final json = {
        'id': 'sub-7',
        'status': 'active',
        'expiresAt': futureMs,
      };
      final sub = UserSubscriptionModel.fromJson(json);
      expect(sub.isActive, isTrue);
    });
  });
}
