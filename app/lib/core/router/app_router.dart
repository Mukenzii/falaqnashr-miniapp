import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/storage/auth_hive_service.dart';
import '../../core/constants/feature_switches.dart';
import '../../core/services/review_mode_service.dart';
import '../../injection_container.dart';
import 'pending_deep_link.dart';

import '../../features/splash/presentation/pages/splash_page.dart';
import '../../features/auth/presentation/pages/sign_up_page.dart';
import '../../features/auth/presentation/pages/login_page.dart';
import '../../features/on_boarding/presentation/pages/on_boarding_page.dart';
import '../../features/main/presentation/pages/main_page.dart';
import '../../features/market/presentation/pages/market_page.dart';
import '../../features/library/presentation/pages/library_page.dart';
import '../../features/profile/presentation/pages/profile_page.dart';
import '../../features/gamification/presentation/pages/achievements_page.dart';
// v2 gamification
import '../../features/gamification/domain/gamification_feed.dart';
import '../../features/gamification/presentation/pages/all_badges_page.dart';
import '../../features/gamification/presentation/pages/gift_open_page.dart';
import '../../features/gamification/presentation/pages/leader_prizes_page.dart';
import '../../features/gamification/presentation/pages/leader_win_page.dart';
import '../../features/gamification/presentation/pages/leaderboard_page.dart';
import '../../features/gamification/presentation/pages/rewards_page.dart';
import '../../features/gamification/presentation/pages/streak_calendar_page.dart';
import '../../features/gamification/presentation/pages/wrapped_page.dart';
import '../../features/profile/presentation/pages/language_page.dart';
import '../../features/profile/presentation/pages/mode_page.dart';
import '../../features/profile/presentation/pages/purchased_history_page.dart';
import '../../features/profile/presentation/pages/edit_profile_page.dart';
import '../../features/profile/presentation/pages/delete_account_page.dart'; // v2 profile
import '../../features/profile/presentation/pages/settings_page.dart';
import '../../features/profile/presentation/pages/support_page.dart';
import '../../features/notifications/presentation/pages/notifications_page.dart';
import '../../features/notifications/presentation/pages/notification_detail_page.dart';
import '../../features/notifications/presentation/pages/notification_settings_page.dart';
import '../../features/notifications/data/models/notification_model.dart'; // v2 notif
import '../../features/search/presentation/pages/search_page.dart';
import '../../features/catalog/presentation/pages/book_list_page.dart';
import '../../features/market/presentation/pages/book_details_page.dart';
import '../../features/market/presentation/pages/author_page.dart'; // v2 book
import '../../features/catalog/data/models/author_model.dart'; // v2 book
import '../../features/market/presentation/pages/book_reviews_page.dart';
import '../../features/market/presentation/pages/review_write_page.dart';
import '../../features/market/presentation/pages/payment_page.dart';
import '../../features/ebook_reader/presentation/pages/ebook_reader_page.dart';
import '../../features/content/data/models/content_keys_model.dart';
import '../../features/ebook_listen/presentation/pages/ebook_listen_page.dart';
import '../../features/subscriptions/presentation/pages/subscription_page.dart';
import '../../features/subscriptions/presentation/pages/payment_cards_page.dart';
import '../../features/purchases/domain/purchase_record.dart'; // v2 sub
import '../../features/purchases/presentation/pages/receipt_page.dart'; // v2 sub
import '../../features/gamification/presentation/pending_invite.dart';
import 'app_routes.dart';
import 'main_shell.dart';
import '../../features/ebook_reader/data/epub_document.dart';

class AppRouter {
  AppRouter._();

  static final GlobalKey<NavigatorState> rootNavigatorKey =
      GlobalKey<NavigatorState>();

  // Har bir tab o'z Navigator'iga ega — branch holati (sahifa + bloc) tirik qoladi.
  static final GlobalKey<NavigatorState> _mainNavigatorKey =
      GlobalKey<NavigatorState>(debugLabel: 'main');
  static final GlobalKey<NavigatorState> _marketNavigatorKey =
      GlobalKey<NavigatorState>(debugLabel: 'market');
  static final GlobalKey<NavigatorState> _libraryNavigatorKey =
      GlobalKey<NavigatorState>(debugLabel: 'library');
  static final GlobalKey<NavigatorState> _profileNavigatorKey =
      GlobalKey<NavigatorState>(debugLabel: 'profile');
  static final GlobalKey<NavigatorState> _achievementsNavigatorKey =
      GlobalKey<NavigatorState>(debugLabel: 'achievements');

  static final GoRouter instance = GoRouter(
    navigatorKey: rootNavigatorKey,
    initialLocation: AppRoutes.splash,

    // ── Global Redirect ────────────────────────────────────────────────────────
    // Har bir navigatsiya paytida ishga tushadi. Foydalanuvchini to'g'ri sahifaga
    // yo'naltiradi. null qaytarsa navigatsiya o'zgarmaydi.
    redirect: (context, state) {
      final location = state.matchedLocation;

      // Splash — har qanday holatda o'tishga ruxsat (SplashPage o'zi yo'naltiradi)
      if (location == AppRoutes.splash) return null;

      // Taklif havolasi (`/i/<code>` yoki `?invite=<code>`): kod onboarding/
      // kirish yo'naltirishlaridan OLDIN saqlanadi — yangi foydalanuvchi
      // ro'yxatdan o'tgach ishlatiladi (PendingInvite).
      final inviteCode = PendingInvite.codeFromUri(state.uri);
      if (inviteCode != null) PendingInvite.capture(inviteCode);

      final authService = sl<AuthHiveService>();
      final onboardingSeen = authService.isOnboardingSeen();
      final hasToken = authService.getAccessToken()?.isNotEmpty == true;

      // Onboarding ko'rilmagan bo'lsa — faqat splash va onboarding sahifasiga ruxsat
      if (!onboardingSeen && location != AppRoutes.onboarding) {
        return AppRoutes.onboarding;
      }

      // Auth sahifalarida (signUp, login, verifyCode) va token bor bo'lsa — main ga
      final isAuthPage =
          location == AppRoutes.signUp ||
          location == AppRoutes.login ||
          location == AppRoutes.verifyCode ||
          location == AppRoutes.onboarding;
      if (isAuthPage && hasToken) return AppRoutes.main;

      // Boshqa barcha holatlar — navigatsiyani o'zgartirmasdan davom etamiz
      // (mehmon rejimi, himoyalangan sahifalar — application.dart BlocListener boshqaradi)
      return null;
    },

    routes: [
      GoRoute(
        path: AppRoutes.splash,
        builder: (context, state) => const SplashPage(),
      ),

      GoRoute(
        path: AppRoutes.onboarding,
        builder: (context, state) => const OnBoardingPage(),
      ),
      GoRoute(
        path: AppRoutes.signUp,
        builder: (context, state) => const SignUpPage(),
      ),
      GoRoute(
        path: AppRoutes.login,
        builder: (context, state) => const LoginPage(),
      ),
      GoRoute(
        path: AppRoutes.verifyCode,
        // Kod sahifasi faqat login/sign-up'dan raqam bilan ochiladi
        // (Navigator.push). To'g'ridan-to'g'ri marshrut (deep link) — kirishga.
        redirect: (context, state) => AppRoutes.login,
      ),
      GoRoute(
        path: AppRoutes.language,
        builder: (context, state) => const LanguagePage(),
      ),
      GoRoute(
        path: AppRoutes.mode,
        builder: (context, state) => const ModePage(),
      ),
      GoRoute(
        path: AppRoutes.purchasedHistory,
        redirect: (context, state) =>
            sl<ReviewModeService>().isPaymentHidden ? AppRoutes.profile : null,
        builder: (context, state) => const PurchasedHistoryPage(),
      ),
      GoRoute(
        path: AppRoutes.paymentCards,
        // Reader App rejimi (iOS review / US): karta boshqaruvi to'lov
        // qismining bir qismi — subscription/paymentMethods kabi yashiriladi.
        redirect: (context, state) =>
            sl<ReviewModeService>().isPaymentHidden || !kPaymeCardsEnabled
            ? AppRoutes.profile
            : null,
        builder: (context, state) => const PaymentCardsPage(),
      ),
      GoRoute(
        path: AppRoutes.notifications,
        builder: (context, state) => const NotificationsPage(),
      ),
      GoRoute(
        path: AppRoutes.notificationDetail,
        builder: (context, state) {
          // v2 notif: ro'yxatdan NotificationModel keladi (V2NotifDetail).
          final extra = state.extra;
          if (extra is NotificationModel) {
            return NotificationDetailPage(notification: extra);
          }
          final map = extra is Map ? extra : null;
          return NotificationDetailPage(
            title: map?['title'] as String?,
            body: map?['body'] as String?,
            date: map?['date'] as String?,
          );
        },
      ),
      GoRoute(
        path: AppRoutes.notificationSettings,
        builder: (context, state) => const NotificationSettingsPage(),
      ),
      GoRoute(
        path: AppRoutes.editProfile,
        builder: (context, state) => const EditProfilePage(),
      ),
      // v2 profile: V2Delete
      GoRoute(
        path: AppRoutes.deleteAccount,
        builder: (context, state) => const DeleteAccountPage(),
      ),
      GoRoute(
        path: AppRoutes.ebookReader,
        builder: (context, state) {
          final extra = state.extra as Map<String, dynamic>?;
          final isPreview = extra?['isPreview'] as bool? ?? false;
          final bookId = extra?['bookId'] as String?;
          return EbookReaderPage(
            isPreview: isPreview,
            bookId: bookId,
            bookTitle: extra?['title'] as String?,
            authorName: extra?['author'] as String?,
            coverUrl: extra?['coverUrl'] as String?,
            isSaved: extra?['isSaved'] as bool? ?? false,
            hasAudio: extra?['hasAudio'] as bool? ?? true,
            preLoadedEpubDocument:
                extra?['preLoadedEpubDocument'] as EpubDocument?,
            preLoadedPdfBytes: extra?['preLoadedPdfBytes'] as Uint8List?,
            preLoadedToc: extra?['preLoadedToc'] as List<TocEntryModel>?,
          );
        },
      ),
      GoRoute(
        path: AppRoutes.ebookListen,
        // Slide up when opening, slide down when minimized (like a player sheet).
        pageBuilder: (context, state) => CustomTransitionPage(
          key: state.pageKey,
          child: Builder(
            builder: (context) {
              final extra = state.extra as Map<String, dynamic>?;
              return EbookListenPage(
                bookId: extra?['bookId'] as String?,
                isPreview: extra?['isPreview'] as bool? ?? false,
                title: extra?['title'] as String?,
                author: extra?['author'] as String?,
                coverUrl: extra?['coverUrl'] as String?,
                isSaved: extra?['isSaved'] as bool? ?? false,
                hasEbook: extra?['hasEbook'] as bool? ?? true,
                preloadedContent:
                    extra?['preloadedContent'] as ContentResponseModel?,
                preloadedAudioBytes:
                    extra?['preloadedAudioBytes'] as Uint8List?,
                startChapterIndex: extra?['startChapterIndex'] as int?,
              );
            },
          ),
          transitionDuration: const Duration(milliseconds: 360),
          reverseTransitionDuration: const Duration(milliseconds: 320),
          transitionsBuilder: (context, animation, secondaryAnimation, child) {
            // Symmetric decelerate curve — natural present/dismiss, no abrupt drop.
            final curved = CurvedAnimation(
              parent: animation,
              curve: Curves.fastOutSlowIn,
              reverseCurve: Curves.fastOutSlowIn,
            );
            return SlideTransition(
              position: Tween<Offset>(
                begin: const Offset(0, 1),
                end: Offset.zero,
              ).animate(curved),
              child: FadeTransition(
                opacity: CurvedAnimation(
                  parent: animation,
                  curve: const Interval(0.0, 0.35),
                ),
                child: child,
              ),
            );
          },
        ),
      ),

      // Sharh yozish — top-level (root navigator), reader ustidan ochiladi.
      GoRoute(
        path: AppRoutes.reviewWrite,
        pageBuilder: (context, state) {
          // `extra` ikki xil bo'lishi mumkin: yangi sharh uchun oddiy bookId,
          // tahrirlash uchun esa mavjud reyting/matn bilan `ReviewWriteArgs`.
          final args = state.extra is ReviewWriteArgs
              ? state.extra as ReviewWriteArgs
              : null;
          final bookId =
              args?.bookId ??
              (state.extra is String ? state.extra as String : null);
          return CustomTransitionPage(
            // state.pageKey — har push uchun noyob (qat'iy ValueKey ikki marta
            // push qilinganda "duplicate page key" assertion'ini berardi).
            key: state.pageKey,
            child: ReviewWritePage(
              bookId: bookId,
              initialRating: args?.rating,
              initialText: args?.text,
              bookTitle: args?.title, // v2 book
              bookAuthor: args?.author,
              coverUrl: args?.coverUrl,
            ),
            transitionsBuilder:
                (context, animation, secondaryAnimation, child) => child,
          );
        },
      ),

      // Detail pages — root navigator'da (shell'dan yuqorida, bottom nav ko'rinmaydi).
      // parentNavigatorKey belgilash shart emas — root level'da joylashgani uchun
      // context.push() ularni root navigator'ga push qiladi.
      // "Barchasi" ro'yxati — root navigator'da (full-screen push, bottom nav yo'q).
      GoRoute(
        path: AppRoutes.bookList,
        parentNavigatorKey: rootNavigatorKey,
        // extra'siz (deep link, qayta tiklangan holat) — qulamasin, asosiyga.
        redirect: (context, state) =>
            state.extra is BookListArgs ? null : AppRoutes.main,
        pageBuilder: (context, state) {
          final args = state.extra as BookListArgs;
          return CustomTransitionPage(
            key: state.pageKey,
            child: BookListPage(args: args),
            transitionsBuilder:
                (context, animation, secondaryAnimation, child) => child,
          );
        },
      ),
      GoRoute(
        path: AppRoutes.bookDetails,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) {
          final bookId = state.extra is String ? state.extra as String : null;
          return CustomTransitionPage(
            // state.pageKey — har push uchun noyob. Oldin ValueKey(bookId) edi:
            // o'sha kitob stack'da turganda qayta push qilinsa (media notification)
            // Navigator "duplicate key" assertion bilan yiqilardi.
            key: state.pageKey,
            child: BookDetailsPage(bookId: bookId),
            transitionsBuilder:
                (context, animation, secondaryAnimation, child) => child,
          );
        },
      ),
      // ── Deep link: https://falaqnashr.uz/book/<id> ────────────────────────
      // Bu marshrut sahifa chizmaydi: id'ni eslab qo'yib, asosiy ekranga
      // yo'naltiradi. Kitob sahifasini `Application` push qiladi — shunda
      // "orqaga" bosilganda asosiy ekranga qaytiladi. Agar bu yerda
      // to'g'ridan-to'g'ri sahifa ochilsa, GoRouter stack'ni almashtiradi va
      // orqaga qaytadigan joy qolmaydi.
      GoRoute(
        path: '${AppRoutes.bookDeepLink}/:id',
        parentNavigatorKey: rootNavigatorKey,
        redirect: (context, state) {
          final bookId = state.pathParameters['id'];
          if (bookId != null && bookId.isNotEmpty) {
            PendingDeepLink.bookId.value = bookId;
          }
          return AppRoutes.main;
        },
      ),
      // ── Deep link: https://falaqnashr.uz/i/<code> (do'st taklifi, §3.13) ──
      // Kod global redirect'da saqlangan — bu yerda faqat asosiy ekranga.
      GoRoute(
        path: '${AppRoutes.inviteDeepLink}/:code',
        parentNavigatorKey: rootNavigatorKey,
        redirect: (context, state) => AppRoutes.main,
      ),
      // ── Deep link: https://falaqnashr.uz/ochish (QR -> ilovani ochish) ────
      GoRoute(
        path: AppRoutes.openDeepLink,
        parentNavigatorKey: rootNavigatorKey,
        redirect: (context, state) => AppRoutes.main,
      ),
      GoRoute(
        path: AppRoutes.searchedBookDetails,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) {
          final bookId = state.extra is String ? state.extra as String : null;
          return CustomTransitionPage(
            key: state.pageKey, // noyob — bookDetails'dagi kabi
            // v2 book: qidiruv ham yagona v2 kitob sahifasini ochadi.
            child: BookDetailsPage(bookId: bookId),
            transitionsBuilder:
                (context, animation, secondaryAnimation, child) => child,
          );
        },
      ),
      GoRoute(
        path: AppRoutes.bookReviews,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) {
          final bookId = state.extra is String ? state.extra as String : null;
          // v2 book: `BookReviewsArgs` (nom/reyting bilan) ham qabul qilinadi.
          final args = state.extra is BookReviewsArgs
              ? state.extra as BookReviewsArgs
              : null;
          return CustomTransitionPage(
            // Qat'iy ValueKey('book_reviews_<id>') edi: "Hammasini ko'rish" ikki
            // marta tez bosilsa bir xil kalitli 2 sahifa → Navigator yiqilardi.
            key: state.pageKey,
            child: BookReviewsPage(bookId: bookId, args: args),
            transitionsBuilder:
                (context, animation, secondaryAnimation, child) => child,
          );
        },
      ),
      // v2 book: muallif sahifasi (V2Author). extra: AuthorModel yoki id.
      GoRoute(
        path: AppRoutes.authorDetails,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) {
          final extra = state.extra;
          return CustomTransitionPage(
            key: state.pageKey,
            child: AuthorPage(
              authorId: extra is AuthorModel
                  ? extra.id
                  : (extra is String ? extra : null),
              initial: extra is AuthorModel ? extra : null,
            ),
            transitionsBuilder:
                (context, animation, secondaryAnimation, child) => child,
          );
        },
      ),
      GoRoute(
        path: AppRoutes.paymentMethods,
        parentNavigatorKey: rootNavigatorKey,
        redirect: (context, state) {
          if (sl<ReviewModeService>().isPaymentHidden) {
            return AppRoutes.main;
          }
          return null;
        },
        pageBuilder: (context, state) {
          final extra = state.extra as Map<String, dynamic>?;
          return CustomTransitionPage(
            key: state.pageKey,
            child: PaymentPage(
              bookId: extra?['bookId'] as String?,
              title: extra?['title'] as String?,
              author: extra?['author'] as String?,
              price: extra?['price'] as int?,
              coverUrl: extra?['coverUrl'] as String?,
            ),
            transitionsBuilder:
                (context, animation, secondaryAnimation, child) => child,
          );
        },
      ),

      // Qidiruv — root navigator'da (full-screen push, bottom nav ko'rinmaydi).
      // Main va Market sahifalaridan push qilinadi.
      GoRoute(
        path: AppRoutes.search,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) => CustomTransitionPage(
          key: state.pageKey,
          // v2 search: audio rejimidan ochilsa `extra: 'AUDIO'` — "Audio" tabi.
          child: SearchPage(
            initialFormat: state.extra is String ? state.extra as String : null,
          ),
          transitionsBuilder: (context, animation, secondaryAnimation, child) =>
              child,
        ),
      ),

      // Obuna sahifasi — root navigator'da (full-screen push).
      // Bir nechta joydan push qilinadi (profil, premium sheet, kitob tafsiloti).
      GoRoute(
        path: AppRoutes.subscription,
        parentNavigatorKey: rootNavigatorKey,
        redirect: (context, state) {
          if (sl<ReviewModeService>().isPaymentHidden) {
            return AppRoutes.profile;
          }
          return null;
        },
        pageBuilder: (context, state) => CustomTransitionPage(
          key: state.pageKey,
          child: const SubscriptionPage(),
          transitionsBuilder: (context, animation, secondaryAnimation, child) =>
              child,
        ),
      ),
      // v2 sub: xarid cheki (xaridlar tarixi va to'lov muvaffaqiyatidan).
      GoRoute(
        path: AppRoutes.receipt,
        parentNavigatorKey: rootNavigatorKey,
        redirect: (context, state) {
          if (sl<ReviewModeService>().isPaymentHidden) {
            return AppRoutes.profile;
          }
          return state.extra is PurchaseRecord
              ? null
              : AppRoutes.purchasedHistory;
        },
        pageBuilder: (context, state) => CustomTransitionPage(
          key: state.pageKey,
          child: ReceiptPage(record: state.extra! as PurchaseRecord),
          transitionsBuilder: (context, animation, secondaryAnimation, child) =>
              child,
        ),
      ),
      GoRoute(
        path: AppRoutes.settings,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) => CustomTransitionPage(
          key: state.pageKey,
          child: const SettingsPage(),
          transitionsBuilder: (context, animation, secondaryAnimation, child) =>
              child,
        ),
      ),
      GoRoute(
        path: AppRoutes.support,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) => CustomTransitionPage(
          key: state.pageKey,
          child: const SupportPage(),
          transitionsBuilder: (context, animation, secondaryAnimation, child) =>
              child,
        ),
      ),

      // v2 gamification — to'liq ekran sahifalar (root navigator).
      GoRoute(
        path: AppRoutes.gamRewards,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) => _gamFade(state, const RewardsPage()),
      ),
      GoRoute(
        path: AppRoutes.gamGift,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) => _gamFade(
          state,
          GiftOpenPage(
            giftId: state.extra is String ? state.extra as String : null,
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.gamWrapped,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) => _gamFade(state, const WrappedPage()),
      ),
      GoRoute(
        path: AppRoutes.gamLeaderPrizes,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) => _gamFade(
          state,
          LeaderPrizesPage(
            period: state.extra is LbPeriod
                ? state.extra as LbPeriod
                : LeaderboardPage.periodFrom(
                    state.uri.queryParameters['period'],
                  ),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.gamLeaderWin,
        parentNavigatorKey: rootNavigatorKey,
        pageBuilder: (context, state) => _gamFade(
          state,
          LeaderWinPage(
            award: state.extra is GamLeaderboardAward
                ? state.extra as GamLeaderboardAward
                : null,
          ),
        ),
      ),

      // Bottom nav bilan asosiy oblast — StatefulShellRoute.indexedStack.
      // Har bir tab o'z branch'ida (Navigator + IndexedStack), holati tirik qoladi:
      // tab almashganda sahifa va bloc qayta yaratilmaydi, backendga qayta so'rov ketmaydi.
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) =>
            MainShell(navigationShell: navigationShell),
        branches: [
          // 0 — Main
          StatefulShellBranch(
            navigatorKey: _mainNavigatorKey,
            routes: [
              GoRoute(
                path: AppRoutes.main,
                pageBuilder: (context, state) => const NoTransitionPage(
                  key: ValueKey('main_page_key'),
                  child: MainPage(),
                ),
                // v2 home: "Barchasi" Asosiy tabi ichida — V2SeeAll'da
                // pastki navigatsiya ko'rinib turadi (`/main/book-list`).
                routes: [
                  GoRoute(
                    path: 'book-list',
                    redirect: (context, state) =>
                        state.extra is BookListArgs ? null : AppRoutes.main,
                    pageBuilder: (context, state) => CustomTransitionPage(
                      key: state.pageKey,
                      child: BookListPage(args: state.extra as BookListArgs),
                      transitionsBuilder: (context, animation, _, child) =>
                          child,
                    ),
                  ),
                ],
              ),
            ],
          ),
          // 1 — Market
          StatefulShellBranch(
            navigatorKey: _marketNavigatorKey,
            routes: [
              GoRoute(
                path: AppRoutes.market,
                redirect: (context, state) =>
                    sl<ReviewModeService>().isPaymentHidden
                        ? AppRoutes.main
                        : null,
                pageBuilder: (context, state) => const NoTransitionPage(
                  key: ValueKey('market_page_key'),
                  child: MarketPage(),
                ),
              ),
            ],
          ),
          // 2 — Library
          StatefulShellBranch(
            navigatorKey: _libraryNavigatorKey,
            routes: [
              GoRoute(
                path: AppRoutes.library,
                pageBuilder: (context, state) {
                  final tabQuery = state.uri.queryParameters['tab'];
                  final initialTab = tabQuery != null
                      ? int.tryParse(tabQuery)
                      : null;
                  final keyString = 'library_${tabQuery ?? "none"}';
                  return NoTransitionPage(
                    key: ValueKey(keyString),
                    child: LibraryPage(
                      key: ValueKey('page_$keyString'),
                      initialTabIndex: initialTab,
                    ),
                  );
                },
              ),
            ],
          ),
          // 3 — Profile
          StatefulShellBranch(
            navigatorKey: _profileNavigatorKey,
            routes: [
              GoRoute(
                path: AppRoutes.profile,
                pageBuilder: (context, state) => const NoTransitionPage(
                  key: ValueKey('profile_page_key'),
                  child: ProfilePage(),
                ),
              ),
            ],
          ),
          // 4 — Achievements (v2)
          StatefulShellBranch(
            navigatorKey: _achievementsNavigatorKey,
            routes: [
              GoRoute(
                path: AppRoutes.achievements,
                pageBuilder: (context, state) => const NoTransitionPage(
                  key: ValueKey('achievements_page_key'),
                  child: AchievementsPage(),
                ),
                // v2 gamification — tab ichida (pastki menyu ko'rinadi).
                routes: [
                  GoRoute(
                    path: 'leaderboard',
                    pageBuilder: (context, state) => _gamFade(
                      state,
                      LeaderboardPage(
                        scope: LeaderboardPage.scopeFrom(
                          state.uri.queryParameters['scope'],
                        ),
                        period: LeaderboardPage.periodFrom(
                          state.uri.queryParameters['period'],
                        ),
                      ),
                    ),
                  ),
                  GoRoute(
                    path: 'badges',
                    pageBuilder: (context, state) =>
                        _gamFade(state, const AllBadgesPage()),
                  ),
                  // v2 gamification — seriya kalendari (V2StreakCalendar).
                  GoRoute(
                    path: 'streak',
                    pageBuilder: (context, state) =>
                        _gamFade(state, const StreakCalendarPage()),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
    // Noma'lum manzil (masalan saytning `/book` prefiksiga tushgan, lekin
    // ilovada yo'q havola: `/books`, `/book/`) — orqaga tugmasi ham, matni
    // ham tarjima qilinmagan "Page not found" o'rniga splash orqali
    // odatdagi oqimga (asosiy / kirish) qaytamiz.
    onException: (context, state, router) {
      debugPrint('[router] unknown location: ${state.uri}');
      router.go(AppRoutes.splash);
    },
  );

  // v2 gamification — yumshoq paydo bo'lish (AppMotion.base).
  static CustomTransitionPage<void> _gamFade(
    GoRouterState state,
    Widget child,
  ) => CustomTransitionPage<void>(
    key: state.pageKey,
    child: child,
    transitionDuration: const Duration(milliseconds: 250),
    reverseTransitionDuration: const Duration(milliseconds: 250),
    transitionsBuilder: (context, animation, secondaryAnimation, child) =>
        FadeTransition(opacity: animation, child: child),
  );
}
