import 'dart:async';
import 'package:flutter/material.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'application.dart';
import 'injection_container.dart' as di;
import 'injection_container.dart';
import 'core/storage/auth_hive_service.dart';
import 'core/telegram/telegram_session.dart';
import 'core/services/audio_player_service.dart';
import 'core/services/audio_resume.dart';
import 'core/services/screen_capture_audio_guard.dart';
import 'core/services/app_update_service.dart';
import 'core/debug/http_inspector.dart';
import 'features/app_config/domain/app_config_service.dart';

import 'package:flutter/foundation.dart';
import 'package:hydrated_bloc/hydrated_bloc.dart';
import 'package:path_provider/path_provider.dart';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'firebase_options.dart';
import 'package:falaq_nashr/features/devices/domain/usecases/register_device_usecase.dart';

@pragma('vm:entry-point')
Future<void> _firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);

  debugPrint('======================================================');
  debugPrint('📩 [FCM Background Message Received]');
  debugPrint('Message ID: ${message.messageId}');
  if (message.notification != null) {
    debugPrint('Title: ${message.notification!.title}');
    debugPrint('Body: ${message.notification!.body}');
  }
  debugPrint('Data payload: ${message.data}');
  debugPrint('======================================================');
}

Future<void> _initFirebase() async {
  // Push notifications are a phone feature; the Mini App build has none.
  if (kIsWeb) return;
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  FirebaseMessaging.onBackgroundMessage(_firebaseMessagingBackgroundHandler);

  // iOS: ilova OCHIQ turganda kelgan push'ni tizim sukut bo'yicha butunlay
  // bosib qo'yadi — na ovoz, na banner. Ovoz chiqishi uchun shu shart.
  // `alert: false` — banner tizimniki emas, ilovaning o'z toast'i ko'rsatiladi
  // (`onMessage` da), ya'ni ikkita bir xil xabar chiqmaydi.
  // Android'da bu chaqiruv ta'sirsiz.
  FirebaseMessaging.instance.setForegroundNotificationPresentationOptions(
    alert: false,
    badge: true,
    sound: true,
  );

  // Umumiy xabarlar uchun 'all' topic'iga obuna. Token faqat debug'da
  // ko'rinadi (release'da debugPrint o'chirilgan).
  FirebaseMessaging.instance
      .getToken()
      .then((token) => debugPrint('[FCM Token] $token'))
      .catchError((e) => debugPrint('[FCM Error] Token olishda xato: $e'));
  FirebaseMessaging.instance.subscribeToTopic('all').catchError((e) {
    debugPrint('[FCM Error] "all" mavzusiga obuna bo\'lishda xato: $e');
  });
}

/// Default til — o'zbek (foydalanuvchi o'zi o'zgartirmagan bo'lsa).
Future<void> _initLocalization() async {
  final prefs = await SharedPreferences.getInstance();
  final isLocaleExplicit = prefs.getBool('locale_is_explicit') ?? false;
  if (!isLocaleExplicit) {
    await prefs.setString('locale', 'uz');
  }
  await EasyLocalization.ensureInitialized();
}

Future<void> _initHydratedStorage() async {
  HydratedBloc.storage = await HydratedStorage.build(
    storageDirectory: kIsWeb
        ? HydratedStorage.webStorageDirectory
        : await getApplicationDocumentsDirectory(),
  );
}

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Release'da debugPrint jim: ~100 ta log (so'rovlar, FCM token) UI
  // isolate'ni band qilmaydi va maxfiy ma'lumot tizim logiga tushmaydi.
  if (kReleaseMode) debugPrint = (String? message, {int? wrapWidth}) {};

  // Rasm xotira keshi: default (100 MB) dan biroz katta — ko'p muqovali
  // ro'yxatlarga qaytganda qayta dekod ("flash") kamayadi. Muqovalar
  // `memCacheWidth` bilan kichik o'lchamda dekod qilinadi (~0.5 MB), shuning
  // uchun 150 MB ~250+ muqovaga yetadi. Kattaroq limit past darajali
  // Android'larda tizim ilovani xotira uchun o'ldirishiga olib kelishi mumkin.
  PaintingBinding.instance.imageCache.maximumSizeBytes = 150 << 20; // 150 MB
  PaintingBinding.instance.imageCache.maximumSize = 1000;

  // Bir-biriga bog'liq bo'lmagan ishga tushirish bosqichlari PARALLEL:
  // Firebase, lokalizatsiya, Hive+DI va HydratedStorage.
  await Future.wait([
    _initFirebase(),
    _initLocalization(),
    Hive.initFlutter().then((_) => di.initInjection()),
    _initHydratedStorage(),
  ]);

  // Token yangilanganda darhol backendga yuboramiz (Firebase + DI tayyor)
  if (!kIsWeb) FirebaseMessaging.instance.onTokenRefresh.listen((newToken) {
    if (sl.isRegistered<RegisterDeviceUseCase>()) {
      sl<RegisterDeviceUseCase>()(fcmToken: newToken);
    }
  });

  // Initialize AuthHiveService
  await sl<AuthHiveService>().init();
  await TelegramSession.start(sl<AuthHiveService>());

  // App config (flaglar, viloyatlar): keshdagi qiymat allaqachon yuklangan,
  // serverdan yangisi fonda (ETag/304) — startup kutmaydi.
  sl<AppConfigService>().start();
  // HTTP inspektor: Remote Config'dagi `http_inspector*` kalitlari bilan
  // yoqiladi; konsoldagi o'zgarish real-time keladi.
  HttpInspector.instance.start();
  unawaited(
    AppUpdateService.instance.ensureRemoteConfig().then(
      (_) => HttpInspector.instance.refresh(),
    ),
  );

  // Background audio + media notification (lock-screen / quick-settings / panel).
  // resumeLoader — ilova o'ldirilgach tizim "davom ettir" bosганda kontentni
  // qaytadan yuklaydi (aks holda quick-settings boshqa ilovaga almashib ketadi).
  AudioPlayerService.instance.resumeLoader = resumeLastAudio;
  await AudioPlayerService.instance.ensureInitialized();
  // iOS: ekran yozilayotganda audiokitob chalinmaydi (Android — manifestda).
  ScreenCaptureAudioGuard.start();

  runApp(
    EasyLocalization(
      supportedLocales: const [Locale('uz'), Locale('ru'), Locale('en')],
      path: 'assets/translations',
      fallbackLocale: const Locale('uz'),
      startLocale: const Locale('uz'),
      child: const Application(),
    ),
  );
}
