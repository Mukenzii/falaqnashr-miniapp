import 'package:falaq_nashr/core/router/app_routes.dart';
import 'package:falaq_nashr/core/router/invite_link_observer.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final invite = Uri.parse('https://falaqnashr.uz/i/ABC123');

  group('InviteLinkObserver.shouldConsume', () {
    test('kirgan foydalanuvchi joyida qoladi (navigatsiya yo\'q)', () {
      expect(
        InviteLinkObserver.shouldConsume(
          invite,
          loggedIn: true,
          location: '/ebook-reader',
        ),
        isTrue,
      );
      expect(
        InviteLinkObserver.shouldConsume(
          Uri.parse('https://falaqnashr.uz/ochish'),
          loggedIn: true,
          location: '/main',
        ),
        isTrue,
      );
    });

    test('mehmon yoki splash/auth oqimi — router o\'zi boshqaradi', () {
      expect(
        InviteLinkObserver.shouldConsume(
          invite,
          loggedIn: false,
          location: '/main',
        ),
        isFalse,
      );
      expect(
        InviteLinkObserver.shouldConsume(
          invite,
          loggedIn: true,
          location: AppRoutes.splash,
        ),
        isFalse,
      );
    });

    test('kitob havolasi va noto\'g\'ri kod ushlanmaydi', () {
      expect(
        InviteLinkObserver.shouldConsume(
          Uri.parse('https://falaqnashr.uz/book/abc?invite=ABC123'),
          loggedIn: true,
          location: '/main',
        ),
        isFalse,
      );
      expect(
        InviteLinkObserver.shouldConsume(
          Uri.parse('https://falaqnashr.uz/i/!'),
          loggedIn: true,
          location: '/main',
        ),
        isFalse,
      );
    });
  });

  test('ushlangan havola router\'ga yetib bormaydi', () async {
    final observer = InviteLinkObserver(
      loggedIn: () => true,
      location: () => '/main',
    );
    expect(
      await observer.didPushRouteInformation(
        RouteInformation(uri: Uri.parse('/ochish')),
      ),
      isTrue,
    );
    expect(
      await observer.didPushRouteInformation(
        RouteInformation(uri: Uri.parse('/book/abc')),
      ),
      isFalse,
    );
  });
}
