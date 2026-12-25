import 'package:flutter/foundation.dart' show kIsWeb;
import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:easy_localization/easy_localization.dart';

import '../localization/locale_keys.g.dart';
import '../utils/localized_text.dart';
import '../utils/toast_helper.dart';
import '../router/app_bottom_nav.dart';
import '../router/app_routes.dart';
import '../router/pending_deep_link.dart';
import '../router/push_target.dart';
import '../theme/app_palette.dart';
import '../ui/app_icon.dart';
import '../widgets/app_update_prompt.dart';
import '../services/app_update_service.dart';
import '../services/notification_permission_service.dart';
import '../../features/activity/domain/activity_session.dart';
import '../../features/app_config/domain/app_config_service.dart';
import '../../features/gamification/data/gamification_repository.dart';
import '../../features/main/presentation/continue_target.dart';
import '../../features/market/domain/book_access_cache.dart';
import '../../features/settings/presentation/cubit/settings_cubit.dart';
import '../../injection_container.dart';

class MainShell extends StatefulWidget {
  const MainShell({super.key, required this.navigationShell});

  /// IndexedStack'ni boshqaradigan shell — har tab o'z holatini saqlaydi.
  final StatefulNavigationShell navigationShell;

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> with WidgetsBindingObserver {
  static const _exitWindow = Duration(seconds: 10);
  DateTime? _lastBackPress;
  int _currentIndexCache = 0;

  // MUHIM: `branchIndex` — router'dagi StatefulShellBranch tartibiga mos keladi
  // (0=Main, 1=Market, 2=Library, 3=Profile, 4=Achievements). Market tab
  // yashirin (branch kodda qoladi), shuning uchun har tab o'z branch
  // indeksini olib yuradi. v2: Asosiy · Kutubxona · [Davom et] · Yutuqlar · Profil.
  static const _leftTabs = <AppNavTab>[
    AppNavTab(
      branchIndex: 0,
      labelKey: LocaleKeys.nav_main,
      icon: AppIcons.home,
    ),
    AppNavTab(
      branchIndex: 2,
      labelKey: LocaleKeys.nav_library,
      icon: AppIcons.library,
    ),
  ];
  static const _achievementsBranch = 4;
  static const _rightTabs = <AppNavTab>[
    AppNavTab(
      branchIndex: _achievementsBranch,
      labelKey: LocaleKeys.nav_achievements,
      icon: AppIcons.trophy,
    ),
    AppNavTab(
      branchIndex: 3,
      labelKey: LocaleKeys.nav_profile,
      icon: AppIcons.profile,
    ),
  ];

  /// "Yutuqlar" tabi app-config flag'i bilan yashirilishi mumkin
  /// (`gamification.enabled` + `navigation.achievementsTab`). Branch router'da
  /// qoladi — indekslar o'zgarmaydi, faqat menyudan tugma olib tashlanadi.
  static final _rightTabsNoAchievements = _rightTabs
      .where((t) => t.branchIndex != _achievementsBranch)
      .toList(growable: false);

  late final AppConfigService _appConfig = sl<AppConfigService>();
  late bool _showAchievements = _appConfig.config.value.showAchievementsTab;

  /// Bir vaqtning o'zida ikkita eslatma chiqib qolmasligi uchun.
  bool _updatePromptVisible = false;
  bool _updateCheckRunning = false;

  StreamSubscription<void>? _configSub;
  StreamSubscription<RemoteMessage>? _pushSub;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    PendingDeepLink.bookId.addListener(_onPendingDeepLinkChanged);
    // Egalik/obuna holatini oldindan yuklaymiz — book detail birinchi kadrdayoq
    // to'g'ri tugmalarni ("O'qish/Tinglash" yoki "Sotib olish") ko'rsatsin.
    unawaited(BookAccessCache.instance.refresh());
    // Oflayn faollik navbati: internet qaytganda / fondan qaytganda yuborish.
    ActivitySession.installAutoFlush();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _checkAppUpdate();
      _refreshContinue();
      sl<SettingsCubit>().load();
      final pendingId = PendingDeepLink.bookId.value;
      if (pendingId != null && pendingId.isNotEmpty) {
        PendingDeepLink.bookId.value = null;
        _navigateToBook(pendingId);
      }
    });
    // Konsolda qiymat o'zgarsa — ilova ochiq turgan bo'lsa ham darhol.
    _configSub = AppUpdateService.instance.onConfigChanged.listen(
      (_) => _checkAppUpdate(),
    );
    _appConfig.config.addListener(_onAppConfigChanged);

    // "Yangilang" yoki "Kitob" push'i bosilganda: ilova fonda turgan bo'lsa ham,
    // butunlay yopiq bo'lgan holatdan ochilsa ham.
    if (!kIsWeb) {
      _pushSub = FirebaseMessaging.onMessageOpenedApp.listen(_handlePushOpened);
      FirebaseMessaging.instance.getInitialMessage().then((message) {
        if (message != null) _handlePushOpened(message);
      });
    }
  }

  void _onAppConfigChanged() {
    final show = _appConfig.config.value.showAchievementsTab;
    if (show == _showAchievements || !mounted) return;
    setState(() => _showAchievements = show);
    // Yashirilgan tab ochiq turgan bo'lsa — Asosiy'ga qaytamiz.
    if (!show && widget.navigationShell.currentIndex == _achievementsBranch) {
      widget.navigationShell.goBranch(0);
    }
  }

  void _onPendingDeepLinkChanged() {
    final pendingId = PendingDeepLink.bookId.value;
    if (pendingId != null && pendingId.isNotEmpty) {
      PendingDeepLink.bookId.value = null;
      _navigateToBook(pendingId);
    }
  }

  /// Push xabarnoma bosilganda: yangilash, kitob yoki `falaq://` manzili.
  void _handlePushOpened(RemoteMessage message) {
    debugPrint('🔔 [MainShell _handlePushOpened] Data: ${message.data}');
    if (message.data['action'] == 'update') {
      _checkAppUpdate(ignoreThrottle: true);
      return;
    }

    final target = PushTarget.fromData(message.data);
    if (target == null) return;
    final bookId = target.bookId;
    if (bookId != null) {
      _navigateToBook(bookId);
      return;
    }
    final route = target.route;
    if (route == null || !mounted) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (route == AppRoutes.achievements) {
        // Tab app-config bilan yashirilgan bo'lsa — shunchaki ilova ochiladi.
        if (_showAchievements) _onTap(_achievementsBranch);
      } else {
        context.push(route);
      }
    });
  }

  void _navigateToBook(String bookId) {
    if (!mounted) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.push(AppRoutes.bookDetails, extra: bookId);
    });
  }

  @override
  void dispose() {
    PendingDeepLink.bookId.removeListener(_onPendingDeepLinkChanged);
    _appConfig.config.removeListener(_onAppConfigChanged);
    _configSub?.cancel();
    _pushSub?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Foydalanuvchi tizim sozlamalarida bildirishnomani yoqib/o'chirib qaytishi
    // mumkin — fondan qaytganda holatni qayta o'qib banner'ni yangilaymiz.
    if (state == AppLifecycleState.resumed) {
      NotificationPermissionService.instance.refresh();
      _refreshContinue();
      GamificationRepository.instance.refreshIfStale();
      sl<SettingsCubit>().load();
      // Store'dan yangilanmasdan uzoq ochiq turgan sessiyalar uchun — fondan
      // qaytganda ham tekshiramiz (Remote Config keshi bilan cheklangan).
      _checkAppUpdate();
    }
  }

  /// Yangi versiya chiqqanini ilovaning o'zi eslatadi: Play jimgina
  /// avto-yangilaydi, App Store esa umuman xabar bermaydi.
  Future<void> _checkAppUpdate({bool ignoreThrottle = false}) async {
    // Bir vaqtda faqat bitta tekshiruv: check() o'zi ham config signalini
    // chiqarishi mumkin, qayta kirish tsikl hosil qilmasin.
    if (_updatePromptVisible || _updateCheckRunning) return;

    final locale = context.locale.languageCode;
    _updateCheckRunning = true;
    final AppUpdateInfo info;
    try {
      info = await AppUpdateService.instance.check(
        locale: locale,
        ignoreThrottle: ignoreThrottle,
      );
    } finally {
      _updateCheckRunning = false;
    }
    if (info.level == AppUpdateLevel.none || !mounted) return;

    _updatePromptVisible = true;
    try {
      await showAppUpdatePrompt(context, info);
    } finally {
      _updatePromptVisible = false;
    }
  }

  /// "Davom et" tugmasi uchun oxirgi kitobni yangilaydi.
  void _refreshContinue() {
    if (!mounted) return;
    unawaited(
      ContinueTargetService.instance.refresh(
        lang: apiLangFromLocale(context.locale),
      ),
    );
  }

  int _currentIndex() {
    return widget.navigationShell.currentIndex;
  }

  void _onTap(int index) {
    _lastBackPress = null;
    // Joriy tab qayta bosilsa — shu tab ichidagi ichki sahifalardan
    // (masalan /main/book-list) boshlang'ich sahifaga qaytadi.
    widget.navigationShell.goBranch(
      index,
      initialLocation: index == widget.navigationShell.currentIndex,
    );
  }

  @override
  Future<bool> didPopRoute() async {
    if (!mounted) return false;

    // Default go_router or app_router handling.
    // Falaq nashr does not have shellNavigatorKey explicitly exposed,
    // so we assume if we are on index > 0, we can hop to home.
    if (_currentIndexCache != 0) {
      _lastBackPress = null;
      _onTap(0);
      return true; // consumed
    }

    // Home tab -> exit only on a second press
    final now = DateTime.now();
    final last = _lastBackPress;
    if (last != null && now.difference(last) <= _exitWindow) {
      return false; // defer -> go_router -> app exits natively
    }
    _lastBackPress = now; // first press: swallow, open 10s window
    // Aks holda "orqaga" ishlamayotgandek tuyuladi.
    AppToast.showInfo(context, message: LocaleKeys.nav_press_back_exit.tr());
    return true;
  }

  /// Pastki menyu vidjeti keshlanadi: shell har tab ichidagi navigatsiyada
  /// (masalan /main/book-list) va MediaQuery o'zgarganda (klaviatura) qayta
  /// quriladi, lekin menyu faqat tanlangan tab yoki til almashganda yangi
  /// vidjet oladi. Bir xil instans — Flutter uni qayta qurmaydi; mavzu va
  /// MediaQuery'ga menyu o'zi bog'langan, shuning uchun ular baribir ishlaydi.
  AppBottomNav? _navBar;
  int? _navBarIndex;
  Locale? _navBarLocale;
  bool? _navBarShowAchievements;

  Widget _bottomNav(int index, Locale locale) {
    if (_navBar == null ||
        _navBarIndex != index ||
        _navBarLocale != locale ||
        _navBarShowAchievements != _showAchievements) {
      _navBarIndex = index;
      _navBarLocale = locale;
      _navBarShowAchievements = _showAchievements;
      _navBar = AppBottomNav(
        left: _leftTabs,
        right: _showAchievements ? _rightTabs : _rightTabsNoAchievements,
        currentBranch: index,
        onTap: _onTap,
      );
    }
    return _navBar!;
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    _currentIndexCache = _currentIndex();
    final nav = AppBottomNavMetrics.of(context);
    // To'liq MediaQuery kerak: quyida uning nusxasi tab sahifalariga uzatiladi
    // (viewInsets, textScaler va h.k. o'zgarishi ularga yetib borishi shart).
    final media = MediaQuery.of(context);

    return Scaffold(
      backgroundColor: c.bg,
      resizeToAvoidBottomInset: false,
      body: Stack(
        children: [
          // Kapsula kontent ustida suzadi — tab sahifalari pastki joyni
          // MediaQuery padding orqali biladi (SafeArea / ListView avtomatik).
          MediaQuery(
            data: media.copyWith(
              padding: media.padding.copyWith(bottom: nav.contentInset),
            ),
            child: widget.navigationShell,
          ),
          // Tarmoq holati xabari ilova darajasida (`Application` builder).
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: _bottomNav(_currentIndexCache, context.locale),
          ),
        ],
      ),
    );
  }
}
