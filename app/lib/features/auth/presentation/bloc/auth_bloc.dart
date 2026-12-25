import '../../../../core/telegram/telegram_session.dart';
import '../../../../core/constants/api_constants.dart';
import '../../../library/presentation/progress_reporter.dart';
import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/network/http_cache.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/storage/bloc_cache.dart';
import '../../../../core/usecases/usecase.dart';
import '../../domain/usecases/send_otp_usecase.dart';
import '../../domain/usecases/verify_otp_usecase.dart';
import '../../domain/usecases/logout_usecase.dart';
import '../../domain/usecases/delete_account_usecase.dart';
import '../../domain/usecases/login_with_google_usecase.dart';
import '../../domain/usecases/login_with_apple_usecase.dart';
import '../../../devices/domain/usecases/register_device_usecase.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';

import 'package:easy_localization/easy_localization.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/services/audio_player_service.dart';
import '../../../../injection_container.dart';
import '../../../content/domain/offline_download_service.dart';
import 'auth_event.dart';
import 'auth_state.dart';
import '../../../market/domain/book_access_cache.dart';
import '../../../content/domain/decrypted_content_cache.dart';
import '../../../ebook_reader/data/epub_text_extractor.dart';
import '../../../gamification/data/gamification_repository.dart';
import '../../../activity/data/activity_offline_queue.dart';

const _googleWebClientId =
    '514555497888-v782rredm5imugg32kn2v6fucqdaqo45.apps.googleusercontent.com';
const _googleIosClientId =
    '514555497888-7501arptaptackihvq5rgrbqnoh89rv4.apps.googleusercontent.com';

class AuthBloc extends Bloc<AuthEvent, AuthState> {
  final SendOtpUseCase sendOtpUseCase;
  final VerifyOtpUseCase verifyOtpUseCase;
  final LogoutUseCase logoutUseCase;
  final DeleteAccountUseCase deleteAccountUseCase;
  final AuthHiveService authHiveService;
  final BlocCache blocCache;
  final HttpCache httpCache;
  final RegisterDeviceUseCase registerDeviceUseCase;
  final LoginWithGoogleUseCase loginWithGoogleUseCase;
  final LoginWithAppleUseCase loginWithAppleUseCase;

  AuthBloc({
    required this.sendOtpUseCase,
    required this.verifyOtpUseCase,
    required this.logoutUseCase,
    required this.deleteAccountUseCase,
    required this.authHiveService,
    required this.blocCache,
    required this.httpCache,
    required this.registerDeviceUseCase,
    required this.loginWithGoogleUseCase,
    required this.loginWithAppleUseCase,
  }) : super(const AuthState()) {
    on<AuthSendOtpRequested>(_onSendOtpRequested);
    on<AuthVerifyOtpRequested>(_onVerifyOtpRequested);
    on<AuthCheckStatusRequested>(_onCheckStatusRequested);
    on<AuthLogoutRequested>(_onLogoutRequested);
    on<AuthDeleteAccountRequested>(_onDeleteAccountRequested);
    on<AuthGoogleLoginRequested>(_onGoogleLoginRequested);
    on<AuthAppleLoginRequested>(_onAppleLoginRequested);
  }

  Future<void> _onSendOtpRequested(
    AuthSendOtpRequested event,
    Emitter<AuthState> emit,
  ) async {
    emit(
      AuthState(
        status: FormStatus.loading,
        phone: event.phone,
        fullName: event.fullName,
        lastAction: AuthAction.sendOtp,
      ),
    );

    final result = await sendOtpUseCase(
      SendOtpParams(phone: event.phone, fullName: event.fullName),
    );

    result.fold(
      (failure) {
        emit(
          AuthState(
            status: FormStatus.failure,
            phone: event.phone,
            fullName: event.fullName,
            errorMessage: failure.message,
            lastAction: AuthAction.sendOtp,
          ),
        );
      },
      (data) {
        final msg = data['message'] as String?;
        final dataBlock = data['data'] as Map<String, dynamic>?;
        final code = dataBlock != null ? dataBlock['code'] : data['code'];
        // Javobdagi kod faqat staging uchun (prod SMS yuboradi). Prod build'da
        // server xato bilan qaytarsa ham ekranga chiqmasligi shart.
        final otpCode = ApiConstants.isStaging ? code?.toString() : null;
        emit(
          AuthState(
            status: FormStatus.success,
            phone: event.phone,
            fullName: event.fullName,
            successMessage: msg ?? "Kod muvaffaqiyatli yuborildi",
            otpCode: otpCode,
            lastAction: AuthAction.sendOtp,
          ),
        );
      },
    );
  }

  Future<void> _onVerifyOtpRequested(
    AuthVerifyOtpRequested event,
    Emitter<AuthState> emit,
  ) async {
    emit(
      state.copyWith(
        status: FormStatus.loading,
        errorMessage: null,
        successMessage: null,
        lastAction: AuthAction.verifyOtp,
      ),
    );

    final deviceId = authHiveService.getDeviceId();

    final result = await verifyOtpUseCase(
      VerifyOtpParams(phone: event.phone, code: event.code, deviceId: deviceId),
    );

    await result.fold(
      (failure) async {
        emit(
          state.copyWith(
            status: FormStatus.failure,
            errorMessage: failure.message,
            lastAction: AuthAction.verifyOtp,
          ),
        );
      },
      (data) async {
        final dataBlock = data['data'] as Map<String, dynamic>? ?? data;
        final userBlock = dataBlock['user'] as Map<String, dynamic>?;
        final responseFullName = userBlock != null
            ? userBlock['fullName'] as String?
            : null;

        if ((state.fullName == null || state.fullName!.isEmpty) &&
            (responseFullName == null || responseFullName.isEmpty)) {
          emit(
            state.copyWith(
              status: FormStatus.failure,
              errorMessage: LocaleKeys.auth_phone_not_registered.tr(),
              lastAction: AuthAction.verifyOtp,
            ),
          );
          return;
        }

        final tokensBlock = dataBlock['tokens'] as Map<String, dynamic>?;
        final accessToken =
            (tokensBlock != null
                    ? tokensBlock['accessToken']
                    : dataBlock['accessToken'])
                as String?;
        final refreshToken =
            (tokensBlock != null
                    ? tokensBlock['refreshToken']
                    : dataBlock['refreshToken'])
                as String?;

        if (accessToken != null && refreshToken != null) {
          await authHiveService.saveAccessToken(accessToken);
          await authHiveService.saveRefreshToken(refreshToken);
          await authHiveService.saveUserPhone(event.phone);

          final normalizedPhone = event.phone.replaceAll(RegExp(r'\D'), '');
          final isReviewer =
              userBlock?['isReviewer'] == true ||
              normalizedPhone == '998900000000' ||
              normalizedPhone == '998901234567';
          if (isReviewer) {
            await authHiveService.saveIsReviewer(true);
          }

          // MD §3.6 — login'dan keyin qurilmani ro'yxatga olish (fire-and-forget).
          String? fcmToken;
          try {
            fcmToken = await FirebaseMessaging.instance.getToken();
          } catch (_) {}

          // Xato bo'lsa foydalanuvchini bloklamaydi, faqat log qilinadi.
          registerDeviceUseCase(fcmToken: fcmToken).then(
            (result) => result.fold(
              (failure) => debugPrint(
                '[AuthBloc] Device ro\'yxatga olishda xato: ${failure.message}',
              ),
              (device) => debugPrint(
                '[AuthBloc] Qurilma ro\'yxatga olindi: ${device.deviceId}',
              ),
            ),
          );

          emit(
            state.copyWith(
              status: FormStatus.success,
              successMessage: "Kirish muvaffaqiyatli bajarildi",
              responseData: data,
              lastAction: AuthAction.verifyOtp,
            ),
          );
        } else {
          emit(
            state.copyWith(
              status: FormStatus.failure,
              errorMessage: LocaleKeys.auth_server_token_error.tr(),
              lastAction: AuthAction.verifyOtp,
            ),
          );
        }
      },
    );
  }

  void _onCheckStatusRequested(
    AuthCheckStatusRequested event,
    Emitter<AuthState> emit,
  ) {
    final token = authHiveService.getAccessToken();
    if (token != null && token.isNotEmpty) {
      emit(state.copyWith(status: FormStatus.success));
    } else {
      emit(state.copyWith(status: FormStatus.unauthenticated));
    }
  }

  Future<void> _onLogoutRequested(
    AuthLogoutRequested event,
    Emitter<AuthState> emit,
  ) async {
    emit(state.copyWith(status: FormStatus.loading));
    try {
      await AudioPlayerService.instance.stop();
    } catch (_) {}
    try {
      await logoutUseCase(NoParams());
    } catch (_) {}
    try {
      final googleSignIn = GoogleSignIn(
        clientId: defaultTargetPlatform == TargetPlatform.iOS
            ? _googleIosClientId
            : null,
        serverClientId: _googleWebClientId,
      );
      await googleSignIn.signOut();
      await googleSignIn.disconnect();
    } catch (e) {
      debugPrint('[AuthBloc] Error signing out Google: $e');
    }
    await authHiveService.clearAuthData();
    // Web (Mini App) build: a manual log-out must survive the next open.
    await TelegramSession.markSignedOut();
    await blocCache.clear();
    await httpCache.clear();
    BookAccessCache.instance.clear();
    DecryptedContentCache.instance.clear();
    EpubTextExtractor.clearCache();
    GamificationRepository.instance.clear();
    unawaited(ActivityOfflineQueue.wipe());
    unawaited(ProgressReporter.clearLocal());
    try {
      await sl<OfflineDownloadService>().clearAllDownloads();
    } catch (_) {}
    emit(const AuthState(status: FormStatus.unauthenticated));
  }

  Future<void> _onDeleteAccountRequested(
    AuthDeleteAccountRequested event,
    Emitter<AuthState> emit,
  ) async {
    emit(state.copyWith(status: FormStatus.loading));
    try {
      await AudioPlayerService.instance.stop();
    } catch (_) {}
    final result = await deleteAccountUseCase(NoParams());
    try {
      final googleSignIn = GoogleSignIn(
        clientId: defaultTargetPlatform == TargetPlatform.iOS
            ? _googleIosClientId
            : null,
        serverClientId: _googleWebClientId,
      );
      await googleSignIn.signOut();
      await googleSignIn.disconnect();
    } catch (e) {
      debugPrint('[AuthBloc] Error signing out Google on delete: $e');
    }
    await result.fold(
      (failure) async {
        emit(
          state.copyWith(
            status: FormStatus.failure,
            errorMessage: failure.message,
          ),
        );
      },
      (_) async {
        await authHiveService.clearAuthData();
        await blocCache.clear();
        await httpCache.clear();
        BookAccessCache.instance.clear();
        DecryptedContentCache.instance.clear();
        EpubTextExtractor.clearCache();
        GamificationRepository.instance.clear();
        unawaited(ActivityOfflineQueue.wipe());
        unawaited(ProgressReporter.clearLocal());
        try {
          await sl<OfflineDownloadService>().clearAllDownloads();
        } catch (_) {}
        emit(const AuthState(status: FormStatus.unauthenticated));
      },
    );
  }

  Future<void> _onGoogleLoginRequested(
    AuthGoogleLoginRequested event,
    Emitter<AuthState> emit,
  ) async {
    debugPrint('[Google Login] Request started');
    emit(
      state.copyWith(
        status: FormStatus.loading,
        errorMessage: null,
        successMessage: null,
        lastAction: AuthAction.googleLogin,
      ),
    );

    try {
      final googleSignIn = GoogleSignIn(
        clientId: defaultTargetPlatform == TargetPlatform.iOS
            ? _googleIosClientId
            : null,
        serverClientId: _googleWebClientId,
      );
      final googleAccount = await googleSignIn.signIn();
      if (googleAccount == null) {
        debugPrint('[Google Login] User cancelled Google Sign-in dialog');
        emit(
          state.copyWith(
            status: FormStatus.initial,
            errorMessage: null,
            lastAction: AuthAction.googleLogin,
          ),
        );
        return;
      }

      final googleAuth = await googleAccount.authentication;
      final idToken = googleAuth.idToken;

      if (idToken == null || idToken.isEmpty) {
        debugPrint(
          '[Google Login] Authentication failed: idToken is null or empty',
        );
        emit(
          state.copyWith(
            status: FormStatus.failure,
            errorMessage: LocaleKeys.auth_google_token_error.tr(),
            lastAction: AuthAction.googleLogin,
          ),
        );
        return;
      }

      final deviceId = authHiveService.getDeviceId();
      debugPrint(
        '[Google Login] idToken retrieved successfully. Sending to backend: deviceId=$deviceId',
      );

      final result = await loginWithGoogleUseCase(
        LoginWithGoogleParams(idToken: idToken, deviceId: deviceId),
      );

      await result.fold(
        (failure) async {
          debugPrint('[Google Login] Backend Login Failed: ${failure.message}');
          emit(
            state.copyWith(
              status: FormStatus.failure,
              errorMessage: failure.message,
              lastAction: AuthAction.googleLogin,
            ),
          );
        },
        (data) async {
          debugPrint('[Google Login] Backend Login Succeeded: $data');
          final dataBlock = data['data'] as Map<String, dynamic>? ?? data;
          final tokensBlock = dataBlock['tokens'] as Map<String, dynamic>?;
          final accessToken =
              (tokensBlock != null
                      ? tokensBlock['accessToken']
                      : dataBlock['accessToken'])
                  as String?;
          final refreshToken =
              (tokensBlock != null
                      ? tokensBlock['refreshToken']
                      : dataBlock['refreshToken'])
                  as String?;

          if (accessToken != null && refreshToken != null) {
            await authHiveService.saveAccessToken(accessToken);
            await authHiveService.saveRefreshToken(refreshToken);

            // Register device (FCM)
            String? fcmToken;
            try {
              fcmToken = await FirebaseMessaging.instance.getToken();
            } catch (_) {}

            registerDeviceUseCase(fcmToken: fcmToken).then(
              (res) => res.fold(
                (f) => debugPrint(
                  '[AuthBloc] Device register failure: ${f.message}',
                ),
                (d) => debugPrint(
                  '[AuthBloc] Device registered successfully: ${d.deviceId}',
                ),
              ),
            );

            emit(
              state.copyWith(
                status: FormStatus.success,
                successMessage: LocaleKeys.auth_google_login_success.tr(),
                responseData: data,
                lastAction: AuthAction.googleLogin,
              ),
            );
          } else {
            debugPrint(
              '[Google Login] Tokens are missing in response: accessToken=$accessToken, refreshToken=$refreshToken',
            );
            emit(
              state.copyWith(
                status: FormStatus.failure,
                errorMessage: LocaleKeys.auth_server_token_error.tr(),
                lastAction: AuthAction.googleLogin,
              ),
            );
          }
        },
      );
    } catch (e) {
      debugPrint('[Google Login] Exception caught during sign in: $e');
      if (e is Error) {
        debugPrintStack(stackTrace: e.stackTrace);
      }
      emit(
        state.copyWith(
          status: FormStatus.failure,
          errorMessage: e.toString(),
          lastAction: AuthAction.googleLogin,
        ),
      );
    }
  }

  Future<void> _onAppleLoginRequested(
    AuthAppleLoginRequested event,
    Emitter<AuthState> emit,
  ) async {
    debugPrint('[Apple Login] Request started');
    emit(
      state.copyWith(
        status: FormStatus.loading,
        errorMessage: null,
        successMessage: null,
        lastAction: AuthAction.appleLogin,
      ),
    );

    try {
      final credential = await SignInWithApple.getAppleIDCredential(
        scopes: [
          AppleIDAuthorizationScopes.email,
          AppleIDAuthorizationScopes.fullName,
        ],
      );

      final identityToken = credential.identityToken;
      if (identityToken == null || identityToken.isEmpty) {
        debugPrint(
          '[Apple Login] Authentication failed: identityToken is null or empty',
        );
        emit(
          state.copyWith(
            status: FormStatus.failure,
            errorMessage: LocaleKeys.auth_apple_token_error.tr(),
            lastAction: AuthAction.appleLogin,
          ),
        );
        return;
      }

      String? fullName;
      if (credential.givenName != null || credential.familyName != null) {
        final givenName = credential.givenName ?? '';
        final familyName = credential.familyName ?? '';
        fullName = '$givenName $familyName'.trim();
        if (fullName.isEmpty) {
          fullName = null;
        }
      }

      final deviceId = authHiveService.getDeviceId();
      debugPrint(
        '[Apple Login] identityToken retrieved successfully. fullName=$fullName. Sending to backend: deviceId=$deviceId',
      );

      final result = await loginWithAppleUseCase(
        LoginWithAppleParams(
          identityToken: identityToken,
          fullName: fullName,
          deviceId: deviceId,
        ),
      );

      await result.fold(
        (failure) async {
          debugPrint('[Apple Login] Backend Login Failed: ${failure.message}');
          emit(
            state.copyWith(
              status: FormStatus.failure,
              errorMessage: failure.message,
              lastAction: AuthAction.appleLogin,
            ),
          );
        },
        (data) async {
          debugPrint('[Apple Login] Backend Login Succeeded: $data');
          final dataBlock = data['data'] as Map<String, dynamic>? ?? data;
          final tokensBlock = dataBlock['tokens'] as Map<String, dynamic>?;
          final accessToken =
              (tokensBlock != null
                      ? tokensBlock['accessToken']
                      : dataBlock['accessToken'])
                  as String?;
          final refreshToken =
              (tokensBlock != null
                      ? tokensBlock['refreshToken']
                      : dataBlock['refreshToken'])
                  as String?;

          if (accessToken != null && refreshToken != null) {
            await authHiveService.saveAccessToken(accessToken);
            await authHiveService.saveRefreshToken(refreshToken);

            // Register device (FCM)
            String? fcmToken;
            try {
              fcmToken = await FirebaseMessaging.instance.getToken();
            } catch (_) {}

            registerDeviceUseCase(fcmToken: fcmToken).then(
              (res) => res.fold(
                (f) => debugPrint(
                  '[AuthBloc] Device register failure: ${f.message}',
                ),
                (d) => debugPrint(
                  '[AuthBloc] Device registered successfully: ${d.deviceId}',
                ),
              ),
            );

            emit(
              state.copyWith(
                status: FormStatus.success,
                successMessage: LocaleKeys.auth_apple_login_success.tr(),
                responseData: data,
                lastAction: AuthAction.appleLogin,
              ),
            );
          } else {
            debugPrint(
              '[Apple Login] Tokens are missing in response: accessToken=$accessToken, refreshToken=$refreshToken',
            );
            emit(
              state.copyWith(
                status: FormStatus.failure,
                errorMessage: LocaleKeys.auth_server_token_error.tr(),
                lastAction: AuthAction.appleLogin,
              ),
            );
          }
        },
      );
    } on SignInWithAppleAuthorizationException catch (e) {
      debugPrint(
        '[Apple Login] SignInWithAppleAuthorizationException caught: code=${e.code}, message=${e.message}',
      );
      final msgLower = e.message.toLowerCase();
      if (e.code == AuthorizationErrorCode.canceled ||
          e.code == AuthorizationErrorCode.unknown ||
          msgLower.contains('cancel') ||
          msgLower.contains('1001')) {
        emit(
          state.copyWith(
            status: FormStatus.initial,
            errorMessage: null,
            lastAction: AuthAction.appleLogin,
          ),
        );
      } else {
        emit(
          state.copyWith(
            status: FormStatus.failure,
            errorMessage: e.message,
            lastAction: AuthAction.appleLogin,
          ),
        );
      }
    } catch (e) {
      debugPrint('[Apple Login] Exception caught during sign in: $e');
      final errorStr = e.toString().toLowerCase();
      if (errorStr.contains('cancel') || errorStr.contains('1001')) {
        emit(
          state.copyWith(
            status: FormStatus.initial,
            errorMessage: null,
            lastAction: AuthAction.appleLogin,
          ),
        );
        return;
      }
      if (e is Error) {
        debugPrintStack(stackTrace: e.stackTrace);
      }
      emit(
        state.copyWith(
          status: FormStatus.failure,
          errorMessage: e.toString(),
          lastAction: AuthAction.appleLogin,
        ),
      );
    }
  }
}
