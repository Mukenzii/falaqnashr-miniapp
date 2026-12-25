import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

import '../../features/gamification/presentation/pending_invite.dart';
import '../storage/auth_hive_service.dart';
import '../../injection_container.dart';
import 'app_router.dart';
import 'app_routes.dart';

/// Ilova OCHIQ turganda kelgan taklif (`/i/<code>`) va "ilovani ochish"
/// (`/ochish`) havolalarini router'dan oldin ushlaydi.
///
/// Nega kerak: GoRouter platformadan kelgan havolani `go()` qiladi — joriy
/// stack (masalan o'qish sahifasi) almashtiriladi va foydalanuvchi asosiy
/// ekranga otiladi. Taklifga esa faqat kodni saqlash ([PendingInvite.capture])
/// yetarli — foydalanuvchi turgan joyida qoladi.
///
/// Router'ning `GoRouteInformationProvider`i ham [WidgetsBindingObserver];
/// Flutter havolani kuzatuvchilarga ro'yxatga olingan tartibda beradi va
/// birinchi `true` qaytargani "yutadi". Shuning uchun bu kuzatuvchi
/// `Application.initState` da (Router qurilishidan OLDIN) qo'shiladi.
///
/// Kirmagan foydalanuvchi yoki splash/auth oqimi — havola odatdagidek
/// router'ga o'tadi (global redirect kodni saqlaydi, onboarding/kirish
/// yo'naltirishlari ishlaydi). Sovuq start — `Application._capturePendingDeepLink`.
class InviteLinkObserver with WidgetsBindingObserver {
  InviteLinkObserver({bool Function()? loggedIn, String Function()? location})
    : _loggedIn = loggedIn ?? _defaultLoggedIn,
      _location = location ?? _defaultLocation;

  final bool Function() _loggedIn;
  final String Function() _location;

  static bool _defaultLoggedIn() =>
      sl.isRegistered<AuthHiveService>() &&
      (sl<AuthHiveService>().getAccessToken()?.isNotEmpty ?? false);

  static String _defaultLocation() =>
      AppRouter.instance.routerDelegate.currentConfiguration.uri.path;

  /// Splash/auth oqimida havola router'ga beriladi (u yerda turgan joy yo'q).
  static const Set<String> _startupPaths = {
    '',
    AppRoutes.splash,
    AppRoutes.onboarding,
    AppRoutes.signUp,
    AppRoutes.login,
    AppRoutes.verifyCode,
  };

  /// Havola router'siz (navigatsiyasiz) qayta ishlanadimi.
  @visibleForTesting
  static bool shouldConsume(
    Uri uri, {
    required bool loggedIn,
    required String location,
  }) {
    if (!loggedIn || _startupPaths.contains(location)) return false;
    final path = uri.path;
    if (path == AppRoutes.openDeepLink ||
        path == '${AppRoutes.openDeepLink}/') {
      return true;
    }
    return path.startsWith(PendingInvite.pathPrefix) &&
        PendingInvite.codeFromUri(uri) != null;
  }

  @override
  Future<bool> didPushRouteInformation(RouteInformation routeInformation) {
    final uri = routeInformation.uri;
    if (!shouldConsume(uri, loggedIn: _loggedIn(), location: _location())) {
      return SynchronousFuture<bool>(false);
    }
    final code = PendingInvite.codeFromUri(uri);
    if (code != null) PendingInvite.capture(code);
    debugPrint('🔗 Havola joyida ushlandi (navigatsiyasiz): $uri');
    return SynchronousFuture<bool>(true);
  }
}
