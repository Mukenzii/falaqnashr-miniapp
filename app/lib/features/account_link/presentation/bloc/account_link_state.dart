import 'package:equatable/equatable.dart';
import '../../../../core/network/form_status.dart';

/// Qaysi amal yakunlanganini ajratish uchun (UI reaktsiyasi turlicha).
enum AccountLinkAction { phoneRequest, phoneVerify, google, apple }

class AccountLinkState extends Equatable {
  final FormStatus status;
  final AccountLinkAction? action;

  /// Bog'lanayotgan telefon raqami (OTP so'ralgach saqlanadi).
  final String? phone;

  /// Dev muhitida backend qaytaradigan OTP kodi (bo'lsa avtomatik to'ldiriladi).
  final String? otpCode;

  /// true bo'lsa 409 — usul boshqa akkauntга bog'langan.
  final bool isConflict;

  final String? errorMessage;
  final String? successMessage;

  const AccountLinkState({
    this.status = FormStatus.initial,
    this.action,
    this.phone,
    this.otpCode,
    this.isConflict = false,
    this.errorMessage,
    this.successMessage,
  });

  AccountLinkState copyWith({
    FormStatus? status,
    AccountLinkAction? action,
    String? phone,
    String? otpCode,
    bool? isConflict,
    String? errorMessage,
    String? successMessage,
  }) {
    return AccountLinkState(
      status: status ?? this.status,
      action: action ?? this.action,
      phone: phone ?? this.phone,
      otpCode: otpCode,
      isConflict: isConflict ?? false,
      errorMessage: errorMessage,
      successMessage: successMessage,
    );
  }

  @override
  List<Object?> get props => [
        status,
        action,
        phone,
        otpCode,
        isConflict,
        errorMessage,
        successMessage,
      ];
}
