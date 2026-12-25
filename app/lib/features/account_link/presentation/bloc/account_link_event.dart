import 'package:equatable/equatable.dart';

abstract class AccountLinkEvent extends Equatable {
  const AccountLinkEvent();

  @override
  List<Object?> get props => [];
}

/// Yangi telefon raqamiga OTP so'rash (raqamni bog'lash/yangilash 1-qadam).
class AccountLinkPhoneRequested extends AccountLinkEvent {
  final String phone;
  const AccountLinkPhoneRequested(this.phone);

  @override
  List<Object?> get props => [phone];
}

/// Kelgan kodni tasdiqlab raqamni bog'lash (2-qadam).
class AccountLinkPhoneVerifyRequested extends AccountLinkEvent {
  final String phone;
  final String code;
  const AccountLinkPhoneVerifyRequested({
    required this.phone,
    required this.code,
  });

  @override
  List<Object?> get props => [phone, code];
}

/// Google akkauntini bog'lash (SDK → idToken → link/google).
class AccountLinkGoogleRequested extends AccountLinkEvent {
  const AccountLinkGoogleRequested();
}

/// Apple akkauntini bog'lash (SDK → identityToken → link/apple).
class AccountLinkAppleRequested extends AccountLinkEvent {
  const AccountLinkAppleRequested();
}

/// Holatni boshlang'ich holatga qaytaradi (xabar ko'rsatgandan keyin).
class AccountLinkReset extends AccountLinkEvent {
  const AccountLinkReset();
}
