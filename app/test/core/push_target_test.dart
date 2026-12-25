import 'package:falaq_nashr/core/router/app_routes.dart';
import 'package:falaq_nashr/core/router/push_target.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('PushTarget.fromData', () {
    test('refId -> book', () {
      expect(PushTarget.fromData({'refId': 'b1'})?.bookId, 'b1');
    });

    test('non-book refType ignores refId', () {
      final t = PushTarget.fromData({
        'refType': 'BADGE',
        'refId': 'x',
        'deep_link': 'falaq://rewards',
      });
      expect(t?.bookId, isNull);
      expect(t?.route, AppRoutes.gamRewards);
    });

    test('falaq://book/<id>/listen -> book', () {
      expect(
        PushTarget.fromData({'deep_link': 'falaq://book/42/listen'})?.bookId,
        '42',
      );
    });

    test('https link /book/<id>', () {
      expect(
        PushTarget.fromData({'url': 'https://falaqnashr.uz/book/abc?x=1'})
            ?.bookId,
        'abc',
      );
    });

    test('falaq://subscription and achievements', () {
      expect(
        PushTarget.fromData({'deepLink': 'falaq://subscription'})?.route,
        AppRoutes.subscription,
      );
      expect(
        PushTarget.fromData({'deep_link': 'falaq://achievements'})?.route,
        AppRoutes.achievements,
      );
    });

    test('unknown -> null', () {
      expect(PushTarget.fromData({}), isNull);
      expect(PushTarget.fromData({'deep_link': 'falaq://unknown'}), isNull);
      expect(PushTarget.fromData({'type': 'SYSTEM'}), isNull);
    });
  });
}
