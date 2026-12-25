class AppRoutes {
  AppRoutes._();

  static const String splash = '/';
  static const String onboarding = '/onboarding';
  static const String signUp = '/sign-up';
  static const String login = '/login';
  static const String verifyCode = '/verify-code';

  static const String main = '/main';
  static const String market = '/market';
  static const String library = '/library';
  static const String profile = '/profile';
  static const String achievements = '/achievements';
  static const String language = '/language';
  static const String mode = '/mode';
  static const String purchasedHistory = '/purchased-history';
  static const String paymentCards = '/payment-cards';
  static const String notifications = '/notifications';
  static const String notificationDetail = '/notification-detail';
  static const String notificationSettings = '/notification-settings';
  static const String editProfile = '/edit-profile';
  static const String deleteAccount = '/delete-account'; // v2 profile
  static const String search = '/search';
  static const String bookList = '/book-list';

  // v2 home: "Barchasi" Asosiy tab ichida (pastki navigatsiya ko'rinib turadi).
  static const String homeBookList = '/main/book-list';
  static const String bookDetails = '/book-details';

  /// Tashqi havola prefiksi: `https://falaqnashr.uz/book/<id>`.
  /// Saytdagi manzil bilan bir xil bo'lishi shart — App Links / Universal
  /// Links shu yo'l bo'yicha tekshiriladi.
  static const String bookDeepLink = '/book';

  /// QR orqali ilovani ochish: `https://falaqnashr.uz/ochish`.
  static const String openDeepLink = '/ochish';

  /// Do'st taklifi: `https://falaqnashr.uz/i/<code>` (BACKEND_API §3.13).
  static const String inviteDeepLink = '/i';
  static const String searchedBookDetails = '/searched-book-details';
  static const String ebookReader = '/ebook-reader';
  static const String ebookListen = '/ebook-listen';
  static const String bookReviews = '/book-reviews';
  static const String authorDetails = '/author-details'; // v2 book
  static const String reviewWrite = '/review-write';
  static const String paymentMethods = '/payment-methods';
  static const String subscription = '/subscription';

  /// Xarid cheki (V2Receipt) — `extra: PurchaseRecord`. // v2 sub
  static const String receipt = '/receipt';
  static const String settings = '/settings';
  static const String support = '/support';

  // v2 gamification — Yutuqlar tabi ichida (pastki menyu ko'rinadi).
  static const String achievementsLeaderboard = '/achievements/leaderboard';
  static const String achievementsBadges = '/achievements/badges';
  static const String achievementsStreak = '/achievements/streak';

  // v2 gamification — root navigator'da (to'liq ekran).
  static const String gamRewards = '/rewards';
  static const String gamGift = '/gift';
  static const String gamWrapped = '/wrapped';
  static const String gamLeaderPrizes = '/leaderboard-prizes';
  static const String gamLeaderWin = '/leaderboard-win';
}
