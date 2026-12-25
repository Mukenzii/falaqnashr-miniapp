import 'package:equatable/equatable.dart';

abstract class ProfileEvent extends Equatable {
  const ProfileEvent();

  @override
  List<Object?> get props => [];
}

class ProfileLoadRequested extends ProfileEvent {
  const ProfileLoadRequested();
}

class ProfileUpdateRequested extends ProfileEvent {
  final String? fullName;
  final String? email;
  final String? language;

  const ProfileUpdateRequested({this.fullName, this.email, this.language});

  @override
  List<Object?> get props => [fullName, email, language];
}

class ProfileClearRequested extends ProfileEvent {
  const ProfileClearRequested();
}

/// User picked an image from the gallery — stored locally, uploaded on Save.
class ProfileImagePicked extends ProfileEvent {
  final String filePath;

  const ProfileImagePicked(this.filePath);

  @override
  List<Object?> get props => [filePath];
}

/// Trigger the actual avatar upload to backend (POST /users/me/avatar).
class ProfileAvatarUploadRequested extends ProfileEvent {
  final String filePath;

  const ProfileAvatarUploadRequested(this.filePath);

  @override
  List<Object?> get props => [filePath];
}

/// User removed the photo (DELETE /users/me/avatar).
class ProfileAvatarDeleteRequested extends ProfileEvent {
  /// Serverdagi rasm mascot'ga almashtirilayotgan bo'lsa `true` — muvaffaqiyatli
  /// o'chirilgach tanlangan mascot saqlanib qoladi. "Rasmni o'chirish" amalida
  /// esa `false`: foydalanuvchi umuman rasmsiz qolishni xohlagan.
  final bool keepMascot;

  const ProfileAvatarDeleteRequested({this.keepMascot = false});

  @override
  List<Object?> get props => [keepMascot];
}

/// User chose one of the built-in mascot avatars (local only, no API call).
class ProfileMascotSelected extends ProfileEvent {
  final String assetPath;

  const ProfileMascotSelected(this.assetPath);

  @override
  List<Object?> get props => [assetPath];
}

/// Profil ramkasi tanlandi (lokal; `''` — "Ramkasiz").
class ProfileFrameSelected extends ProfileEvent {
  final String code;

  const ProfileFrameSelected(this.code);

  @override
  List<Object?> get props => [code];
}

/// EditProfile "Saqlash"siz yopildi — saqlanmagan qoralama (tanlangan galereya
/// rasmi, serverdagi rasm ustidan tanlangan maskot) bekor qilinadi.
class ProfileEditDiscarded extends ProfileEvent {
  /// EditProfile ochilgandagi maskot (qaytariladigan qiymat).
  final String? initialMascot;

  const ProfileEditDiscarded({this.initialMascot});

  @override
  List<Object?> get props => [initialMascot];
}
