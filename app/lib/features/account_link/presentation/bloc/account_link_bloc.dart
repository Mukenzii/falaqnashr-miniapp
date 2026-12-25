import '../../../../core/constants/api_constants.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../domain/usecases/account_link_usecases.dart';
import 'account_link_event.dart';
import 'account_link_state.dart';

// Google OAuth klient ID'lari — auth_bloc.dart bilan bir xil (login oqimi).
const _googleWebClientId =
    '514555497888-v782rredm5imugg32kn2v6fucqdaqo45.apps.googleusercontent.com';
const _googleIosClientId =
    '514555497888-7501arptaptackihvq5rgrbqnoh89rv4.apps.googleusercontent.com';

class AccountLinkBloc extends Bloc<AccountLinkEvent, AccountLinkState> {
  final LinkPhoneRequestUseCase linkPhoneRequestUseCase;
  final LinkPhoneVerifyUseCase linkPhoneVerifyUseCase;
  final LinkGoogleUseCase linkGoogleUseCase;
  final LinkAppleUseCase linkAppleUseCase;

  AccountLinkBloc({
    required this.linkPhoneRequestUseCase,
    required this.linkPhoneVerifyUseCase,
    required this.linkGoogleUseCase,
    required this.linkAppleUseCase,
  }) : super(const AccountLinkState()) {
    on<AccountLinkPhoneRequested>(_onPhoneRequested);
    on<AccountLinkPhoneVerifyRequested>(_onPhoneVerify);
    on<AccountLinkGoogleRequested>(_onGoogleRequested);
    on<AccountLinkAppleRequested>(_onAppleRequested);
    on<AccountLinkReset>((_, emit) => emit(const AccountLinkState()));
  }

  bool _isConflict(dynamic failure) {
    try {
      return (failure as dynamic).statusCode == 409;
    } catch (_) {
      return false;
    }
  }

  /// Backend `code` maydoniga qarab xabarni foydalanuvchi tilida beradi.
  ///
  /// Server `message`ni ham yuboradi, lekin u bitta tilda — shuning uchun
  /// tanish kodlar uchun ilovaning o'z tarjimasi ishlatiladi, qolganida
  /// serverning matni zaxira bo'lib qoladi.
  String _messageFor(dynamic failure) {
    String? code;
    try {
      code = (failure as dynamic).code as String?;
    } catch (_) {
      code = null;
    }
    switch (code) {
      // Kiritilgan raqam foydalanuvchining o'zinikidek (400).
      case 'PHONE_SAME_AS_CURRENT':
        return LocaleKeys.account_link_same_phone.tr();
      // Raqam/akkaunt boshqa foydalanuvchiga bog'langan (409).
      case 'PHONE_ALREADY_LINKED':
        return LocaleKeys.account_link_conflict.tr();
      // Soatiga 5 martadan ko'p OTP so'raldi (400).
      case 'OTP_LIMIT_EXCEEDED':
        return LocaleKeys.account_link_otp_limit.tr();
    }
    return failure.message as String;
  }

  Future<void> _onPhoneRequested(
    AccountLinkPhoneRequested event,
    Emitter<AccountLinkState> emit,
  ) async {
    emit(state.copyWith(
      status: FormStatus.loading,
      action: AccountLinkAction.phoneRequest,
      phone: event.phone,
    ));

    final result = await linkPhoneRequestUseCase(event.phone);
    result.fold(
      (failure) => emit(state.copyWith(
        status: FormStatus.failure,
        action: AccountLinkAction.phoneRequest,
        phone: event.phone,
        isConflict: _isConflict(failure),
        errorMessage: _messageFor(failure),
      )),
      (data) {
        final block = data['data'];
        // Faqat staging: prod build'da javobdagi kod hech qachon ishlatilmaydi
        // (aks holda SMS'siz avtomatik to'ldirilardi).
        final code = ApiConstants.isStaging
            ? (block is Map ? block['code'] : data['code'])?.toString()
            : null;
        emit(state.copyWith(
          status: FormStatus.success,
          action: AccountLinkAction.phoneRequest,
          phone: event.phone,
          otpCode: code,
          successMessage: LocaleKeys.account_link_code_sent.tr(),
        ));
      },
    );
  }

  Future<void> _onPhoneVerify(
    AccountLinkPhoneVerifyRequested event,
    Emitter<AccountLinkState> emit,
  ) async {
    emit(state.copyWith(
      status: FormStatus.loading,
      action: AccountLinkAction.phoneVerify,
      phone: event.phone,
    ));

    final result = await linkPhoneVerifyUseCase(
      LinkPhoneVerifyParams(phone: event.phone, code: event.code),
    );
    result.fold(
      (failure) => emit(state.copyWith(
        status: FormStatus.failure,
        action: AccountLinkAction.phoneVerify,
        phone: event.phone,
        isConflict: _isConflict(failure),
        errorMessage: _messageFor(failure),
      )),
      (_) => emit(state.copyWith(
        status: FormStatus.success,
        action: AccountLinkAction.phoneVerify,
        phone: event.phone,
        successMessage: LocaleKeys.account_link_phone_success.tr(),
      )),
    );
  }

  Future<void> _onGoogleRequested(
    AccountLinkGoogleRequested event,
    Emitter<AccountLinkState> emit,
  ) async {
    emit(state.copyWith(
      status: FormStatus.loading,
      action: AccountLinkAction.google,
    ));
    try {
      final googleSignIn = GoogleSignIn(
        clientId: defaultTargetPlatform == TargetPlatform.iOS
            ? _googleIosClientId
            : null,
        serverClientId: _googleWebClientId,
      );
      // Yangi akkaunt tanlash imkonini berish uchun avval signOut.
      try {
        await googleSignIn.signOut();
      } catch (_) {}

      final account = await googleSignIn.signIn();
      if (account == null) {
        // Foydalanuvchi bekor qildi.
        emit(state.copyWith(
          status: FormStatus.initial,
          action: AccountLinkAction.google,
        ));
        return;
      }
      final auth = await account.authentication;
      final idToken = auth.idToken;
      if (idToken == null || idToken.isEmpty) {
        emit(state.copyWith(
          status: FormStatus.failure,
          action: AccountLinkAction.google,
          errorMessage: LocaleKeys.auth_google_token_error.tr(),
        ));
        return;
      }

      final result = await linkGoogleUseCase(idToken);
      result.fold(
        (failure) => emit(state.copyWith(
          status: FormStatus.failure,
          action: AccountLinkAction.google,
          isConflict: _isConflict(failure),
          errorMessage: _messageFor(failure),
        )),
        (_) => emit(state.copyWith(
          status: FormStatus.success,
          action: AccountLinkAction.google,
          successMessage: LocaleKeys.account_link_google_success.tr(),
        )),
      );
    } catch (e) {
      debugPrint('[AccountLink][Google] Exception: $e');
      emit(state.copyWith(
        status: FormStatus.failure,
        action: AccountLinkAction.google,
        errorMessage: e.toString(),
      ));
    }
  }

  Future<void> _onAppleRequested(
    AccountLinkAppleRequested event,
    Emitter<AccountLinkState> emit,
  ) async {
    emit(state.copyWith(
      status: FormStatus.loading,
      action: AccountLinkAction.apple,
    ));
    try {
      final credential = await SignInWithApple.getAppleIDCredential(
        scopes: [
          AppleIDAuthorizationScopes.email,
          AppleIDAuthorizationScopes.fullName,
        ],
      );
      final identityToken = credential.identityToken;
      if (identityToken == null || identityToken.isEmpty) {
        emit(state.copyWith(
          status: FormStatus.failure,
          action: AccountLinkAction.apple,
          errorMessage: LocaleKeys.auth_apple_token_error.tr(),
        ));
        return;
      }
      String? fullName;
      if (credential.givenName != null || credential.familyName != null) {
        fullName =
            '${credential.givenName ?? ''} ${credential.familyName ?? ''}'.trim();
        if (fullName.isEmpty) fullName = null;
      }

      final result = await linkAppleUseCase(
        LinkAppleParams(identityToken: identityToken, fullName: fullName),
      );
      result.fold(
        (failure) => emit(state.copyWith(
          status: FormStatus.failure,
          action: AccountLinkAction.apple,
          isConflict: _isConflict(failure),
          errorMessage: _messageFor(failure),
        )),
        (_) => emit(state.copyWith(
          status: FormStatus.success,
          action: AccountLinkAction.apple,
          successMessage: LocaleKeys.account_link_apple_success.tr(),
        )),
      );
    } on SignInWithAppleAuthorizationException catch (e) {
      final msgLower = e.message.toLowerCase();
      if (e.code == AuthorizationErrorCode.canceled ||
          e.code == AuthorizationErrorCode.unknown ||
          msgLower.contains('cancel')) {
        emit(state.copyWith(
          status: FormStatus.initial,
          action: AccountLinkAction.apple,
        ));
      } else {
        emit(state.copyWith(
          status: FormStatus.failure,
          action: AccountLinkAction.apple,
          errorMessage: e.message,
        ));
      }
    } catch (e) {
      debugPrint('[AccountLink][Apple] Exception: $e');
      final errorStr = e.toString().toLowerCase();
      if (errorStr.contains('cancel')) {
        emit(state.copyWith(
          status: FormStatus.initial,
          action: AccountLinkAction.apple,
        ));
        return;
      }
      emit(state.copyWith(
        status: FormStatus.failure,
        action: AccountLinkAction.apple,
        errorMessage: e.toString(),
      ));
    }
  }
}
