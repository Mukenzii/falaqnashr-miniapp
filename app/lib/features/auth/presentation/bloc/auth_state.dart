import 'package:equatable/equatable.dart';
import '../../../../core/network/form_status.dart';

enum AuthAction { none, sendOtp, verifyOtp, logout, googleLogin, appleLogin }

class AuthState extends Equatable {
  final FormStatus status;
  final String? errorMessage;
  final String? successMessage;
  final String? phone;
  final String? fullName;
  final Map<String, dynamic>? responseData;
  final String? otpCode;
  final AuthAction lastAction;

  const AuthState({
    this.status = FormStatus.initial,
    this.errorMessage,
    this.successMessage,
    this.phone,
    this.fullName,
    this.responseData,
    this.otpCode,
    this.lastAction = AuthAction.none,
  });

  AuthState copyWith({
    FormStatus? status,
    String? errorMessage,
    String? successMessage,
    String? phone,
    String? fullName,
    Map<String, dynamic>? responseData,
    String? otpCode,
    AuthAction? lastAction,
  }) {
    return AuthState(
      status: status ?? this.status,
      errorMessage: errorMessage ?? this.errorMessage,
      successMessage: successMessage ?? this.successMessage,
      phone: phone ?? this.phone,
      fullName: fullName ?? this.fullName,
      responseData: responseData ?? this.responseData,
      otpCode: otpCode ?? this.otpCode,
      lastAction: lastAction ?? this.lastAction,
    );
  }

  @override
  List<Object?> get props => [
        status,
        errorMessage,
        successMessage,
        phone,
        fullName,
        responseData,
        otpCode,
        lastAction,
      ];
}
