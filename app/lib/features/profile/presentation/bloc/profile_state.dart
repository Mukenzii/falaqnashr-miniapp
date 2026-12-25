import 'package:equatable/equatable.dart';
import '../../../../core/network/form_status.dart';
import '../../data/models/user_model.dart';

class ProfileState extends Equatable {
  /// Status for profile load / update flows.
  final FormStatus status;

  /// Separate status for avatar upload / delete so it doesn't trigger the
  /// "save changes" spinner or pop the edit page.
  final FormStatus avatarStatus;

  final UserModel? user;
  final String? errorMessage;
  final String? successMessage;

  /// Transient message specific to avatar operations.
  final String? avatarMessage;

  /// Locally selected built-in mascot avatar (asset path). When set it takes
  /// priority over [UserModel.avatarUrl] in the UI. Persisted across restarts.
  final String? selectedMascot;

  /// Tanlangan profil ramkasi kodi (`app-config.frames[].code`). `null` —
  /// tanlanmagan (serverdagi [UserModel.frameCode] ishlatiladi), `''` —
  /// foydalanuvchi ataylab "Ramkasiz"ni tanlagan. Qayta ishga tushganda saqlanadi.
  final String? selectedFrame;

  /// Image file path picked from gallery, not yet uploaded.
  /// Cleared after successful upload or when user cancels.
  final String? pendingImagePath;

  const ProfileState({
    this.status = FormStatus.initial,
    this.avatarStatus = FormStatus.initial,
    this.user,
    this.errorMessage,
    this.successMessage,
    this.avatarMessage,
    this.selectedMascot,
    this.selectedFrame,
    this.pendingImagePath,
  });

  /// Ko'rsatiladigan ramka kodi: lokal tanlov → server → yo'q.
  String? get frameCode {
    final local = selectedFrame;
    if (local != null) return local.isEmpty ? null : local;
    return user?.frameCode;
  }

  ProfileState copyWith({
    FormStatus? status,
    FormStatus? avatarStatus,
    UserModel? user,
    String? errorMessage,
    String? successMessage,
    String? avatarMessage,
    String? selectedMascot,
    bool clearSelectedMascot = false,
    String? selectedFrame,
    String? pendingImagePath,
    bool clearPendingImage = false,
  }) {
    return ProfileState(
      status: status ?? this.status,
      avatarStatus: avatarStatus ?? this.avatarStatus,
      user: user ?? this.user,
      // Messages are transient: they only live for the emit that sets them.
      errorMessage: errorMessage,
      successMessage: successMessage,
      avatarMessage: avatarMessage,
      selectedMascot: clearSelectedMascot
          ? null
          : (selectedMascot ?? this.selectedMascot),
      selectedFrame: selectedFrame ?? this.selectedFrame,
      pendingImagePath: clearPendingImage
          ? null
          : (pendingImagePath ?? this.pendingImagePath),
    );
  }

  @override
  List<Object?> get props => [
    status,
    avatarStatus,
    user,
    errorMessage,
    successMessage,
    avatarMessage,
    selectedMascot,
    selectedFrame,
    pendingImagePath,
  ];
}
