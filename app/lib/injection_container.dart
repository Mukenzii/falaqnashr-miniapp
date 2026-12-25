import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:get_it/get_it.dart';
import 'core/network/dio_client.dart';
import 'core/network/http_cache.dart';
import 'core/network/network_info.dart';
import 'core/storage/auth_hive_service.dart';
import 'core/storage/bloc_cache.dart';
import 'features/ebook_reader/data/highlight_service.dart';
import 'features/auth/data/datasources/auth_remote_datasource.dart';
import 'features/auth/data/repositories/auth_repository_impl.dart';
import 'features/auth/domain/repositories/auth_repository.dart';
import 'features/auth/domain/usecases/send_otp_usecase.dart';
import 'features/auth/domain/usecases/verify_otp_usecase.dart';
import 'features/auth/domain/usecases/logout_usecase.dart';
import 'features/auth/domain/usecases/delete_account_usecase.dart';
import 'features/auth/domain/usecases/login_with_google_usecase.dart';
import 'features/auth/domain/usecases/login_with_apple_usecase.dart';
import 'features/auth/presentation/bloc/auth_bloc.dart';
import 'features/profile/data/datasources/profile_remote_datasource.dart';
import 'features/profile/data/repositories/profile_repository_impl.dart';
import 'features/profile/domain/repositories/profile_repository.dart';
import 'features/profile/domain/usecases/get_profile_usecase.dart';
import 'features/profile/domain/usecases/update_profile_usecase.dart';
import 'features/profile/domain/usecases/upload_avatar_usecase.dart';
import 'features/profile/domain/usecases/delete_avatar_usecase.dart';
import 'features/profile/presentation/bloc/profile_bloc.dart';
import 'features/catalog/data/datasources/catalog_remote_datasource.dart';
import 'features/catalog/data/repositories/catalog_repository_impl.dart';
import 'features/catalog/domain/repositories/catalog_repository.dart';
import 'features/catalog/domain/usecases/books_usecases.dart';
import 'features/catalog/domain/usecases/authors_usecases.dart';
import 'features/catalog/domain/usecases/categories_usecases.dart';
import 'features/catalog/domain/usecases/collections_usecases.dart';
import 'features/catalog/domain/usecases/home_usecases.dart';
import 'features/catalog/domain/usecases/reviews_usecases.dart';
import 'features/catalog/domain/usecases/catalog_extras_usecases.dart';
import 'features/catalog/presentation/bloc/books_bloc.dart';
import 'features/catalog/presentation/bloc/authors_bloc.dart';
import 'features/catalog/presentation/bloc/categories_bloc.dart';
import 'features/catalog/presentation/bloc/collections_bloc.dart';
import 'features/catalog/presentation/bloc/home_bloc.dart';
import 'features/catalog/presentation/bloc/book_details_bloc.dart';
import 'features/catalog/presentation/bloc/reviews_bloc.dart';
import 'features/library/data/datasources/library_remote_datasource.dart';
import 'features/library/data/repositories/library_repository_impl.dart';
import 'features/library/domain/repositories/library_repository.dart';
import 'features/library/domain/usecases/library_usecases.dart';
import 'features/library/presentation/bloc/library_bloc.dart';
import 'core/services/device_crypto_service.dart';
import 'core/services/payment_service.dart';
import 'features/subscriptions/data/payme_cards_service.dart';
import 'core/services/review_mode_service.dart';
import 'features/devices/data/datasources/devices_remote_datasource.dart';
import 'features/devices/data/repositories/devices_repository_impl.dart';
import 'features/devices/domain/repositories/devices_repository.dart';
import 'features/devices/domain/usecases/register_device_usecase.dart';
import 'features/content/data/datasources/content_remote_datasource.dart';
import 'features/content/domain/content_service.dart';
import 'features/content/domain/offline_download_service.dart';
import 'features/subscriptions/data/datasources/subscriptions_remote_datasource.dart';
import 'features/subscriptions/data/repositories/subscriptions_repository_impl.dart';
import 'features/subscriptions/domain/repositories/subscriptions_repository.dart';
import 'features/subscriptions/domain/usecases/subscriptions_usecases.dart';
import 'features/purchases/data/datasources/purchases_remote_datasource.dart';
import 'features/purchases/data/repositories/purchases_repository_impl.dart';
import 'features/purchases/domain/repositories/purchases_repository.dart';
import 'features/purchases/domain/usecases/purchases_usecases.dart';
import 'features/notifications/data/datasources/notifications_remote_datasource.dart';
import 'features/notifications/data/repositories/notifications_repository_impl.dart';
import 'features/notifications/domain/repositories/notifications_repository.dart';
import 'features/notifications/domain/usecases/notifications_usecases.dart';
import 'features/notifications/presentation/bloc/notifications_bloc.dart';
import 'features/notifications/presentation/bloc/notification_preferences_bloc.dart';
import 'features/settings/data/datasources/settings_remote_datasource.dart';
import 'features/settings/data/repositories/settings_repository_impl.dart';
import 'features/settings/domain/repositories/settings_repository.dart';
import 'features/settings/domain/usecases/get_settings_usecase.dart';
import 'features/settings/presentation/cubit/settings_cubit.dart';
import 'features/account_link/data/datasources/account_link_remote_datasource.dart';
import 'features/account_link/data/repositories/account_link_repository_impl.dart';
import 'features/account_link/domain/repositories/account_link_repository.dart';
import 'features/account_link/domain/usecases/account_link_usecases.dart';
import 'features/account_link/presentation/bloc/account_link_bloc.dart';
import 'features/app_config/data/app_config_remote_datasource.dart';
import 'features/app_config/domain/app_config_service.dart';
import 'features/gamification/data/gamification_repository.dart';

final sl = GetIt.instance;

Future<void> initInjection() async {
  // Features - Bloc, Repository, Usecases, Data sources

  // 1. Auth Feature
  sl.registerFactory(
    () => AuthBloc(
      sendOtpUseCase: sl(),
      verifyOtpUseCase: sl(),
      logoutUseCase: sl(),
      deleteAccountUseCase: sl(),
      authHiveService: sl(),
      blocCache: sl(),
      httpCache: sl(),
      registerDeviceUseCase: sl(),
      loginWithGoogleUseCase: sl(),
      loginWithAppleUseCase: sl(),
    ),
  );

  sl.registerLazySingleton(() => SendOtpUseCase(repository: sl()));
  sl.registerLazySingleton(() => VerifyOtpUseCase(repository: sl()));
  sl.registerLazySingleton(() => LogoutUseCase(repository: sl()));
  sl.registerLazySingleton(() => DeleteAccountUseCase(repository: sl()));
  sl.registerLazySingleton(() => LoginWithGoogleUseCase(repository: sl()));
  sl.registerLazySingleton(() => LoginWithAppleUseCase(repository: sl()));

  sl.registerLazySingleton<AuthRepository>(
    () => AuthRepositoryImpl(remoteDataSource: sl()),
  );

  sl.registerLazySingleton<AuthRemoteDataSource>(
    () => AuthRemoteDataSourceImpl(sl()),
  );

  // 1b. Settings Feature (GET /api/v1/settings — contacts)
  // Singleton: ilova ochilganda (MainShell) yangilanadi, Yordam sahifasi
  // tayyor holatni darhol ko'rsatadi.
  sl.registerLazySingleton(
    () => SettingsCubit(getSettingsUseCase: sl(), blocCache: sl()),
  );
  sl.registerLazySingleton(() => GetSettingsUseCase(repository: sl()));
  sl.registerLazySingleton<SettingsRepository>(
    () => SettingsRepositoryImpl(remoteDataSource: sl()),
  );
  sl.registerLazySingleton<SettingsRemoteDataSource>(
    () => SettingsRemoteDataSourceImpl(sl()),
  );

  // 1c. Account Link Feature (super-account: link phone/google/apple)
  sl.registerFactory(
    () => AccountLinkBloc(
      linkPhoneRequestUseCase: sl(),
      linkPhoneVerifyUseCase: sl(),
      linkGoogleUseCase: sl(),
      linkAppleUseCase: sl(),
    ),
  );
  sl.registerLazySingleton(() => LinkPhoneRequestUseCase(repository: sl()));
  sl.registerLazySingleton(() => LinkPhoneVerifyUseCase(repository: sl()));
  sl.registerLazySingleton(() => LinkGoogleUseCase(repository: sl()));
  sl.registerLazySingleton(() => LinkAppleUseCase(repository: sl()));
  sl.registerLazySingleton<AccountLinkRepository>(
    () => AccountLinkRepositoryImpl(remoteDataSource: sl()),
  );
  sl.registerLazySingleton<AccountLinkRemoteDataSource>(
    () => AccountLinkRemoteDataSourceImpl(sl()),
  );

  // 2. Profile Feature
  sl.registerFactory(
    () => ProfileBloc(
      getProfileUseCase: sl(),
      updateProfileUseCase: sl(),
      uploadAvatarUseCase: sl(),
      deleteAvatarUseCase: sl(),
    ),
  );

  sl.registerLazySingleton(() => GetProfileUseCase(repository: sl()));
  sl.registerLazySingleton(() => UpdateProfileUseCase(repository: sl()));
  sl.registerLazySingleton(() => UploadAvatarUseCase(repository: sl()));
  sl.registerLazySingleton(() => DeleteAvatarUseCase(repository: sl()));

  sl.registerLazySingleton<ProfileRepository>(
    () => ProfileRepositoryImpl(remoteDataSource: sl()),
  );

  sl.registerLazySingleton<ProfileRemoteDataSource>(
    () => ProfileRemoteDataSourceImpl(sl()),
  );

  // 3. Catalog Feature (books / authors / categories / collections / home)
  sl.registerFactory(() => BooksBloc(getBooksUseCase: sl()));
  sl.registerFactory(() => AuthorsBloc(getAuthorsUseCase: sl()));
  sl.registerFactory(() => CategoriesBloc(getCategoriesUseCase: sl()));
  sl.registerFactory(() => CollectionsBloc(getCollectionsUseCase: sl()));
  sl.registerFactory(
    () => HomeBloc(
      getBannersUseCase: sl(),
      getNewBooksUseCase: sl(),
      getRecommendedBooksUseCase: sl(),
    ),
  );
  sl.registerFactory(() => BookDetailsBloc(getBookUseCase: sl()));
  sl.registerFactory(
    () => ReviewsBloc(getReviewsUseCase: sl(), deleteMyReviewUseCase: sl()),
  );

  sl.registerLazySingleton(() => GetBooksUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetPopularBooksUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetBookUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetAuthorsUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetAuthorUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetCategoriesUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetCategoryUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetCollectionsUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetCollectionUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetBannersUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetNewBooksUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetRecommendedBooksUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetReviewsUseCase(repository: sl()));
  sl.registerLazySingleton(() => PutMyReviewUseCase(repository: sl()));
  sl.registerLazySingleton(() => DeleteMyReviewUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetReviewSummaryUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetSimilarBooksUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetBookChaptersUseCase(repository: sl()));
  sl.registerLazySingleton(() => SearchCatalogUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetSearchSuggestionsUseCase(repository: sl()));
  sl.registerLazySingleton(() => SetAuthorFollowUseCase(repository: sl()));

  sl.registerLazySingleton<CatalogRepository>(
    () => CatalogRepositoryImpl(remoteDataSource: sl()),
  );

  sl.registerLazySingleton<CatalogRemoteDataSource>(
    () => CatalogRemoteDataSourceImpl(sl()),
  );

  // 4. Library Feature (saved / purchased / progress / continue)
  sl.registerFactory(
    () => LibraryBloc(
      getLibraryUseCase: sl(),
      getContinueReadingUseCase: sl(),
      libraryRepository: sl(),
    ),
  );

  sl.registerLazySingleton(() => GetLibraryUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetContinueReadingUseCase(repository: sl()));
  sl.registerLazySingleton(() => SaveBookUseCase(repository: sl()));
  sl.registerLazySingleton(() => UnsaveBookUseCase(repository: sl()));
  sl.registerLazySingleton(() => PutProgressUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetProgressUseCase(repository: sl()));
  sl.registerLazySingleton(() => CreateBookmarkUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetBookmarksUseCase(repository: sl()));
  sl.registerLazySingleton(() => DeleteBookmarkUseCase(repository: sl()));

  sl.registerLazySingleton<LibraryRepository>(
    () => LibraryRepositoryImpl(remoteDataSource: sl()),
  );

  sl.registerLazySingleton<LibraryRemoteDataSource>(
    () => LibraryRemoteDataSourceImpl(sl()),
  );

  // 5. Devices + Content (shifrlangan kontent)
  sl.registerLazySingleton<DeviceCryptoService>(() => DeviceCryptoService());

  sl.registerLazySingleton(
    () => RegisterDeviceUseCase(
      repository: sl(),
      cryptoService: sl(),
      authHiveService: sl(),
    ),
  );

  sl.registerLazySingleton<DevicesRepository>(
    () => DevicesRepositoryImpl(remoteDataSource: sl()),
  );

  sl.registerLazySingleton<DevicesRemoteDataSource>(
    () => DevicesRemoteDataSourceImpl(sl()),
  );

  sl.registerLazySingleton<ContentService>(
    () => ContentService(
      remoteDataSource: sl(),
      cryptoService: sl(),
      authHiveService: sl(),
      // Qurilma kaliti serverdagi bilan mos kelmay qolsa (secure storage
      // kalitni yo'qotgan, ilova backup'dan tiklangan) — yangi RSA juftlik
      // yaratib, qurilmani qayta ro'yxatdan o'tkazamiz. Shundan keyin server
      // DEK'ni yangi public key bilan o'raydi va kitob ochiladi.
      rotateDeviceKey: () async {
        await sl<DeviceCryptoService>().regenerateKeyPair();
        final res = await sl<RegisterDeviceUseCase>()();
        return res.isRight();
      },
    ),
  );

  sl.registerLazySingleton<ContentRemoteDataSource>(
    () => ContentRemoteDataSourceImpl(sl()),
  );

  // Offline yuklab olish (Hive index + shifrlangan fayl).
  // Lazy — DioClient hali ro'yxatdan o'tmagan; init() oxirida chaqiriladi.
  sl.registerLazySingleton<OfflineDownloadService>(
    () => OfflineDownloadService(
      remoteDataSource: sl(),
      cryptoService: sl(),
      authHiveService: sl(),
    ),
  );

  // 6. Subscriptions (obuna tariflari + sotib olish)
  sl.registerLazySingleton(() => GetPlansUseCase(repository: sl()));
  sl.registerLazySingleton(() => SubscribeUseCase(repository: sl()));
  sl.registerLazySingleton(() => ConfirmSubscriptionUseCase(repository: sl()));
  sl.registerLazySingleton(
    () => HasActiveSubscriptionUseCase(repository: sl()),
  );
  sl.registerLazySingleton(() => GetMySubscriptionUseCase(repository: sl()));
  sl.registerLazySingleton(() => CancelSubscriptionUseCase(repository: sl()));
  sl.registerLazySingleton(() => RestoreSubscriptionsUseCase(repository: sl()));

  sl.registerLazySingleton<SubscriptionsRepository>(
    () => SubscriptionsRepositoryImpl(remoteDataSource: sl()),
  );

  sl.registerLazySingleton<SubscriptionsRemoteDataSource>(
    () => SubscriptionsRemoteDataSourceImpl(sl()),
  );

  // 7. Purchases (kitob xaridi)
  sl.registerLazySingleton(() => CreatePurchaseUseCase(repository: sl()));
  sl.registerLazySingleton(() => ConfirmPurchaseUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetMyPurchasesUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetMyPaymentsUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetPaymentUseCase(repository: sl()));

  sl.registerLazySingleton<PurchasesRepository>(
    () => PurchasesRepositoryImpl(remoteDataSource: sl()),
  );

  sl.registerLazySingleton<PurchasesRemoteDataSource>(
    () => PurchasesRemoteDataSourceImpl(sl()),
  );

  // 8. Notifications
  sl.registerFactory(
    () => NotificationsBloc(
      getNotifications: sl(),
      getUnreadCount: sl(),
      markAsRead: sl(),
      markAllAsRead: sl(),
      blocCache: sl(),
    ),
  );

  sl.registerFactory(
    () => NotificationPreferencesBloc(
      getPreferences: sl(),
      updatePreferences: sl(),
      blocCache: sl(),
    ),
  );

  sl.registerLazySingleton(() => GetNotificationsUseCase(repository: sl()));
  sl.registerLazySingleton(() => GetUnreadCountUseCase(repository: sl()));
  sl.registerLazySingleton(() => MarkAsReadUseCase(repository: sl()));
  sl.registerLazySingleton(() => MarkAllAsReadUseCase(repository: sl()));
  sl.registerLazySingleton(
    () => GetNotificationPreferencesUseCase(repository: sl()),
  );
  sl.registerLazySingleton(
    () => UpdateNotificationPreferencesUseCase(repository: sl()),
  );

  sl.registerLazySingleton<NotificationsRepository>(
    () => NotificationsRepositoryImpl(remoteDataSource: sl()),
  );

  sl.registerLazySingleton<NotificationsRemoteDataSource>(
    () => NotificationsRemoteDataSourceImpl(sl()),
  );

  // Core
  sl.registerLazySingleton<NetworkInfo>(() => NetworkInfoImpl(sl()));

  // Hive box'lari oxirida PARALLEL ochiladi (pastga qarang) — ro'yxatdan
  // o'tkazish sinxron, `initInjection` tugaguncha hech kim ularni olmaydi.
  final blocCache = BlocCache();
  sl.registerLazySingleton<BlocCache>(() => blocCache);

  final httpCache = HttpCache();
  sl.registerLazySingleton<HttpCache>(() => httpCache);

  // EPUB iqtiboslari (lokal Hive box).
  final highlightService = HighlightService();
  await highlightService.init();
  sl.registerLazySingleton<HighlightService>(() => highlightService);

  sl.registerLazySingleton<AuthHiveService>(() => AuthHiveService());

  sl.registerLazySingleton<DioClient>(
    () => DioClient(
      dio: sl(),
      authHiveService: sl(),
      httpCache: sl(),
      connectivity: sl(),
    ),
  );

  sl.registerLazySingleton<PaymentService>(() => PaymentService(sl()));
  sl.registerLazySingleton<PaymeCardsService>(() => PaymeCardsService(sl()));

  sl.registerLazySingleton<ReviewModeService>(() => ReviewModeService(sl()));

  // External
  sl.registerLazySingleton<Connectivity>(() => Connectivity());
  sl.registerLazySingleton<Dio>(() => Dio());

  // Barcha Hive box'lari bir vaqtda ochiladi (ketma-ket emas) — startup
  // tezlashadi. Offline servis barcha deps (DioClient h.k.) ro'yxatdan o'tgach.
  await Future.wait([
    blocCache.init(),
    httpCache.init(),
    sl<OfflineDownloadService>().init(),
  ]);

  // App config (GET /app-config — flaglar, viloyatlar). BlocCache ochilgach
  // diskdagi oxirgi qiymat sinxron yuklanadi; tarmoq — main.dart'da fonda.
  sl.registerLazySingleton<AppConfigRemoteDataSource>(
    () => AppConfigRemoteDataSourceImpl(sl()),
  );
  sl.registerLazySingleton<AppConfigService>(
    () => AppConfigService(remote: sl(), cache: sl()),
  );
  sl<AppConfigService>().loadCached();
  // Gamification qoidalari (darajalar, maqsad variantlari, …) shu umumiy
  // konfiguratsiyadan — alohida /app-config so'rovi yo'q.
  sl<AppConfigService>().config.addListener(() {
    final raw = AppConfigService.current.raw;
    if (raw.isNotEmpty) GamificationRepository.instance.applyAppConfig(raw);
  });
}
