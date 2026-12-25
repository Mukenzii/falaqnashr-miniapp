import 'package:equatable/equatable.dart';

abstract class AuthEvent extends Equatable {
  const AuthEvent();

  @override
  List<Object?> get props => [];
}

class AuthSendOtpRequested extends AuthEvent {
  final String phone;
  final String? fullName;

  const AuthSendOtpRequested({required this.phone, this.fullName});

  @override
  List<Object?> get props => [phone, fullName];
}

class AuthVerifyOtpRequested extends AuthEvent {
  final String phone;
  final String code;

  const AuthVerifyOtpRequested({required this.phone, required this.code});

  @override
  List<Object?> get props => [phone, code];
}

class AuthCheckStatusRequested extends AuthEvent {
  const AuthCheckStatusRequested();
}

class AuthLogoutRequested extends AuthEvent {
  const AuthLogoutRequested();
}

class AuthDeleteAccountRequested extends AuthEvent {
  const AuthDeleteAccountRequested();
}

class AuthGoogleLoginRequested extends AuthEvent {
  const AuthGoogleLoginRequested();
}

class AuthAppleLoginRequested extends AuthEvent {
  const AuthAppleLoginRequested();
}
