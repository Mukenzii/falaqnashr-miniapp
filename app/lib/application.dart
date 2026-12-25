import 'package:flutter/foundation.dart' show kIsWeb;
import 'core/telegram/miniapp_viewport.dart';
import 'core/debug/http_inspector_bubble.dart';
import 'dart:async';

import 'package:audio_service/audio_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'core/services/audio_player_service.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:toastification/toastification.dart';
import 'core/router/app_router.dart';
import 'core/router/app_routes.dart';
import 'core/router/invite_link_observer.dart';
import 'core/router/pending_deep_link.dart';
import 'core/router/push_target.dart';
import 'features/app_config/domain/app_config_service.dart';
import 'core/network/form_status.dart';
import 'core/widgets/connectivity_status_bar.dart';

import 'core/theme/app_theme.dart';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'core/bloc/theme/theme_bloc.dart';
import 'features/gamification/presentation/pending_invite.dart';
import 'features/auth/presentation/bloc/auth_bloc.dart';
import 'features/auth/presentation/bloc/auth_event.dart';
import 'features/auth/presentation/bloc/auth_state.dart';
import 'features/devices/domain/usecases/register_device_usecase.dart';
import 'features/profile/presentation/bloc/profile_bloc.dart';
import 'features/profile/presentation/bloc/profile_event.dart';
import 'injection_container.dart';

class Application extends StatefulWidget {
  const Application({super.key});

  @override
  State<Application> createState() => _ApplicationState();
}

class _ApplicationState extends State<Application> {
  StreamSubscription<bool>? _notificationClickSub;

  /// Ilova ochiq turganda kelgan `/i/<code>` / `/ochish` — stack'ni
  /// almashtirmasdan joyida ushlanadi (Router'dan OLDIN ro'yxatga olinadi).
  final InviteLinkObserver _inviteLinkObserver = InviteLinkObserver();

  /// Notification bosildi, lekin hali splash/auth ekranidamiz — asosiy ekranga
  /// chiqqanda shu kitobga o'tamiz.
  String? _pendingBookId;

  /// Kutayotgan kitob sahifasini ochadi (agar ochish mumkin bo'lsa).
  void _openPendingBook() {
    final bookId = _pendingBookId;
    if (bookId == null || !mounted) return;
    final config = AppRouter.instance.routerDelegate.currentConfiguration;
    final location = config.uri.toString();
    // Splash/auth oqimida bo'lsa hali erta — keyinroq (auth tugagach) qayta urinamiz.
    if (location == AppRoutes.splash ||
        location == AppRoutes.onboarding ||
        location == AppRoutes.signUp ||
        location == AppRoutes.login ||
        location == AppRoutes.verifyCode) {
      return;
    }
    _pendingBookId = null;
    // Shu kitob sahifasi allaqachon stack'da bo'lsa (masalan tinglash sahifasi
    // uning ustida ochilgan) — qayta push qilmaymiz.
    final alreadyOpen = config.matches.any(
      (m) =>
          m.matchedLocation == AppRoutes.bookDetails ||
          m.matchedLocation == AppRoutes.searchedBookDetails ||
          m.matchedLocation == AppRoutes.ebookListen,
    );
    if (alreadyOpen) return;
    AppRouter.instance.push(AppRoutes.bookDetails, extra: bookId);
  }

  /// Ilova tashqi havola bilan ochilgan bo'lsa (`falaqnashr.uz/book/<id>`) —
  /// kitob id'sini eslab qolamiz.
  ///
  /// To'g'ridan-to'g'ri o'sha marshrutda qololmaymiz: quyida `go(splash)`
  /// chaqiriladi va auth oqimi boshlanadi. Shuning uchun havola bildirishnoma
  /// bosilishi bilan bir xil yo'ldan boradi — auth tugagach ochiladi.
  void _capturePendingDeepLink() {
    final initial = WidgetsBinding.instance.platformDispatcher.defaultRouteName;
    // Taklif havolasi (`/i/<code>`) bilan YOPIQ ilova ochilgan: router
    // birinchi bo'lib `go(splash)` ni ko'radi va havola yo'li redirect'ga
    // yetmaydi — kod shu yerda saqlanadi, ro'yxatdan o'tgach ishlatiladi.
    // (Ilgari faqat ilova ochiq turganda ishlardi — yangi foydalanuvchi
    // aynan yopiq ilovani havola bilan ochadi.)
    final invite = PendingInvite.codeFromUri(Uri.parse(initial));
    if (invite != null) PendingInvite.capture(invite);
    final match = RegExp(r'^/book/([^/?#]+)').firstMatch(initial);
    if (match != null) {
      _pendingBookId = match.group(1);
      debugPrint('🔗 Deep link bilan ochildi: $initial');
    }
  }

  /// Ilova ishlab turganda kelgan havola: router uni `PendingDeepLink` ga
  /// yozadi, biz esa kitobni asosiy ekran ustiga push qilamiz.
  void _onPendingDeepLink() {
    final id = PendingDeepLink.bookId.value;
    if (id == null) return;
    PendingDeepLink.bookId.value = null;
    _pendingBookId = id;
    // Splash/auth oqimida bo'lsa `_openPendingBook` o'zi kutadi — auth
    // tugagach qayta chaqiriladi.
    WidgetsBinding.instance.addPostFrameCallback((_) => _openPendingBook());
  }

  @override
  void initState() {
    super.initState();
    _capturePendingDeepLink();
    // MaterialApp.router (va uning GoRouteInformationProvider kuzatuvchisi)
    // build'da quriladi — bu kuzatuvchi undan oldin turishi shart.
    WidgetsBinding.instance.addObserver(_inviteLinkObserver);
    PendingDeepLink.bookId.addListener(_onPendingDeepLink);

    // Qurilmani ro'yxatga olish (RSA public key + deviceId) AuthBloc
    // listener'ida: ishga tushishdagi auth tekshiruvi `success` bersa ham, login
    // muvaffaqiyatli bo'lsa ham bir marta chaqiriladi.

    if (!kIsWeb) FirebaseMessaging.onMessage.listen((RemoteMessage message) {
      debugPrint('======================================================');
      debugPrint('📩 [FCM Foreground Message Received]');
      debugPrint('Message ID: ${message.messageId}');
      if (message.notification != null) {
        debugPrint('Title: ${message.notification!.title}');
        debugPrint('Body: ${message.notification!.body}');
      }
      debugPrint('Data payload: ${message.data}');
      debugPrint('======================================================');

      final notification = message.notification;
      // Application context'i MaterialApp'dan YUQORIDA (Directionality/Overlay
      // yo'q) — toast root navigator context'i va overlay'i bilan chiqadi.
      final toastContext = AppRouter.rootNavigatorKey.currentContext;
      if (notification != null &&
          toastContext != null &&
          toastContext.mounted) {
        toastification.show(
          context: toastContext,
          overlayState: AppRouter.rootNavigatorKey.currentState?.overlay,
          type: ToastificationType.info,
          style: ToastificationStyle.flatColored,
          title: Text(
            notification.title ?? '',
            style: const TextStyle(fontWeight: FontWeight.bold),
          ),
          description: Text(notification.body ?? ''),
          autoCloseDuration: const Duration(seconds: 4),
          alignment: Alignment.topCenter,
          borderRadius: BorderRadius.circular(12),
          callbacks: ToastificationCallbacks(
            onTap: (item) {
              toastification.dismiss(item);
              final target = PushTarget.fromData(message.data);
              final bookId = target?.bookId;
              final route = target?.route;
              if (bookId != null) {
                AppRouter.instance.push(AppRoutes.bookDetails, extra: bookId);
              } else if (route == AppRoutes.achievements) {
                // Pastki menyu tabi — yashirilgan bo'lsa ochmaymiz.
                if (sl<AppConfigService>().config.value.showAchievementsTab) {
                  AppRouter.instance.go(route!);
                }
              } else if (route != null) {
                AppRouter.instance.push(route);
              }
            },
          ),
        );
      }
    });
    // Media notification / quick-settings plashkasi bosilganda — shunchaki
    // ilovani ochish emas, o'ynayotgan kitobning sahifasiga o'tamiz.
    _notificationClickSub = AudioService.notificationClicked.listen((clicked) {
      if (!clicked || !mounted) return;
      final bookId = AudioPlayerService.instance.activeOrLastBookId;
      if (bookId == null) return;
      // Ilova endigina ko'tarilayotgan bo'lsa (splash/auth) — bosishni eslab
      // qolamiz va asosiy ekranga chiqqach o'tamiz.
      _pendingBookId = bookId;
      _openPendingBook();
    });

    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        AppRouter.instance.go(AppRoutes.splash);
      }
    });
  }

  @override
  void dispose() {
    PendingDeepLink.bookId.removeListener(_onPendingDeepLink);
    WidgetsBinding.instance.removeObserver(_inviteLinkObserver);
    _notificationClickSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(create: (_) => ThemeBloc()),
        BlocProvider(
          create: (_) => sl<AuthBloc>()..add(const AuthCheckStatusRequested()),
        ),
        BlocProvider(create: (_) => sl<ProfileBloc>()),
      ],
      child: BlocBuilder<ThemeBloc, ThemeState>(
        builder: (context, state) {
          // ScreenUtil koeffitsienti ekran kengligiga bog'liq. Planshetda uni
          // telefon dizayni (393dp) ga nisbatan hisoblasak ~3x ga chiqib ketadi,
          // shuning uchun designSize qurilmaga qarab olinadi.
          //
          // Bu yerda hali MaterialApp yo'q, ya'ni MediaQuery ham yo'q — uni
          // View'dan o'zimiz yaratamiz, shunda ekran aylanganda designSize
          // qayta hisoblanadi.
          return MediaQuery.fromView(
            view: View.of(context),
            child: Builder(
              builder: (context) {
                // Web (Mini App) build: a short window is laid out on a
                // taller virtual screen (see MiniAppViewport); elsewhere this
                // is Responsive.designSizeFor unchanged.
                final designSize = MiniAppViewport.designSizeFor(
                  MediaQuery.sizeOf(context),
                );
                return ScreenUtilInit(
                  designSize: designSize,
                  minTextAdapt: true,
                  splitScreenMode: true,
                  builder: (context, child) {
                    return BlocListener<AuthBloc, AuthState>(
                      listener: (context, authState) {
                        final routeState = AppRouter
                            .instance
                            .routerDelegate
                            .currentConfiguration;
                        final location = routeState.uri.toString();
                        if (authState.status == FormStatus.unauthenticated) {
                          context.read<ProfileBloc>().add(
                            const ProfileClearRequested(),
                          );
                          // Ulashilgan havola bilan kelgan mehmonni ro'yxatdan
                          // o'tishga majburlamaymiz — kitob sahifasini u ham ko'radi.
                          if (_pendingBookId != null) {
                            WidgetsBinding.instance.addPostFrameCallback(
                              (_) => _openPendingBook(),
                            );
                          } else if (location != AppRoutes.splash &&
                              location != AppRoutes.onboarding &&
                              location != AppRoutes.signUp &&
                              location != AppRoutes.login &&
                              location != AppRoutes.verifyCode) {
                            AppRouter.instance.go(AppRoutes.signUp);
                          }
                        } else if (authState.status == FormStatus.success &&
                            authState.lastAction != AuthAction.sendOtp) {
                          context.read<ProfileBloc>().add(
                            const ProfileLoadRequested(),
                          );
                          // Ilova notification bosilishi bilan ko'tarilgan bo'lsa —
                          // asosiy ekran tayyor bo'lgach kitobga o'tamiz.
                          if (_pendingBookId != null) {
                            WidgetsBinding.instance.addPostFrameCallback(
                              (_) => _openPendingBook(),
                            );
                          }
                          // Taklif havolasi bilan kelgan bo'lsa — kirgach bir
                          // marta ishlatiladi (BACKEND_API §3.13).
                          unawaited(PendingInvite.tryRedeem());
                          // Qurilmani ro'yxatga olish (doc §3.6) — fire-and-forget:
                          // RSA public key + deviceId upsert, xato login oqimini buzmaydi.
                          sl<RegisterDeviceUseCase>()().then(
                            (r) => r.fold(
                              (f) => debugPrint(
                                'Device registratsiya xatosi: ${f.message}',
                              ),
                              (d) => debugPrint(
                                'Device ro\'yxatga olindi: ${d.deviceId}',
                              ),
                            ),
                          );
                        }
                      },
                      child: MaterialApp.router(
                        debugShowCheckedModeBanner: false,
                        title: 'Falaq Nashr',
                        localizationsDelegates: context.localizationDelegates,
                        supportedLocales: context.supportedLocales,
                        locale: context.locale,
                        themeMode: state.themeMode,
                        theme: AppTheme.lightTheme,
                        darkTheme: AppTheme.darkTheme,
                        routerConfig: AppRouter.instance,
                        builder: (context, child) {
                          // Tizim shrift kattaligi (Samsung'da "Font size" va
                          // "Display size") `.sp` ustiga ko'paytiriladi.
                          // Dizayn qat'iy `.h` balandlikli konteynerlarga
                          // tayangani uchun 1.0 dan katta koeffitsient pastdagi
                          // tugma va yozuvlarni qirqib yuborardi (S24 Ultra).
                          // Shuning uchun koeffitsient cheklanadi.
                          final mq = MediaQuery.of(context);
                          return MediaQuery(
                            data: mq.copyWith(
                              textScaler: mq.textScaler.clamp(
                                minScaleFactor: 1.0,
                                maxScaleFactor: 1.1,
                              ),
                            ),
                            // Web (Mini App) build: fits the phone layout into a
                            // shorter window; does nothing elsewhere.
                            child: MiniAppViewport(child: ToastificationWrapper(
                              // Tarmoq holati xabari ilova darajasida — root
                              // navigator sahifalarida (kitob, o'quvchi,
                              // tinglash, qidiruv, to'lov) ham ko'rinadi.
                              // Splash'da ko'rsatilmaydi (holat baribir
                              // kuzatiladi — `ConnectivityStatusBar.online`).
                              child: Stack(
                                fit: StackFit.expand,
                                children: [
                                  child!,
                                  ListenableBuilder(
                                    listenable:
                                        AppRouter.instance.routerDelegate,
                                    builder: (context, _) {
                                      final path = AppRouter
                                          .instance
                                          .routerDelegate
                                          .currentConfiguration
                                          .uri
                                          .path;
                                      return ConnectivityStatusBar(
                                        suppressed:
                                            path.isEmpty ||
                                            path == AppRoutes.splash,
                                      );
                                    },
                                  ),
                                  // Remote Config bilan yoqiladigan HTTP
                                  // inspektor (o'chiq paytda bo'sh).
                                  const HttpInspectorBubble(),
                                ],
                              ),
                            )),
                          );
                        },
                      ),
                    );
                  },
                );
              },
            ),
          );
        },
      ),
    );
  }
}
