import 'dart:async';
import 'package:hydrated_bloc/hydrated_bloc.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/usecases/usecase.dart';
import '../../domain/usecases/get_profile_usecase.dart';
import '../../domain/usecases/update_profile_usecase.dart';
import '../../domain/usecases/upload_avatar_usecase.dart';
import '../../domain/usecases/delete_avatar_usecase.dart';
import 'profile_event.dart';
import 'profile_state.dart';
import '../../data/models/user_model.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../injection_container.dart';

class ProfileBloc extends HydratedBloc<ProfileEvent, ProfileState> {
  final GetProfileUseCase getProfileUseCase;
  final UpdateProfileUseCase updateProfileUseCase;
  final UploadAvatarUseCase uploadAvatarUseCase;
  final DeleteAvatarUseCase deleteAvatarUseCase;

  ProfileBloc({
    required this.getProfileUseCase,
    required this.updateProfileUseCase,
    required this.uploadAvatarUseCase,
    required this.deleteAvatarUseCase,
  }) : super(const ProfileState()) {
    on<ProfileLoadRequested>(_onProfileLoadRequested);
    on<ProfileUpdateRequested>(_onProfileUpdateRequested);
    on<ProfileClearRequested>(_onProfileClearRequested);
    on<ProfileImagePicked>(_onProfileImagePicked);
    on<ProfileAvatarUploadRequested>(_onProfileAvatarUploadRequested);
    on<ProfileAvatarDeleteRequested>(_onProfileAvatarDeleteRequested);
    on<ProfileMascotSelected>(_onProfileMascotSelected);
    on<ProfileFrameSelected>(
      (event, emit) => emit(state.copyWith(selectedFrame: event.code)),
    );
    on<ProfileEditDiscarded>(_onProfileEditDiscarded);
  }

  void _onProfileEditDiscarded(
    ProfileEditDiscarded event,
    Emitter<ProfileState> emit,
  ) {
    final hasServerPhoto = state.user?.avatarUrl?.isNotEmpty ?? false;
    // Serverda rasm bo'lsa maskot tanlovi faqat "Saqlash"da kuchga kiradi —
    // saqlanmagan bo'lsa ochilishdagi holatga qaytamiz.
    final revertMascot =
        hasServerPhoto && state.selectedMascot != event.initialMascot;
    if (state.pendingImagePath == null && !revertMascot) return;
    emit(
      state.copyWith(
        clearPendingImage: true,
        selectedMascot: revertMascot ? event.initialMascot : null,
        clearSelectedMascot: revertMascot && event.initialMascot == null,
      ),
    );
  }

  void _onProfileClearRequested(
    ProfileClearRequested event,
    Emitter<ProfileState> emit,
  ) {
    emit(const ProfileState());
  }

  /// Just store the picked path locally — no network call yet.
  void _onProfileImagePicked(
    ProfileImagePicked event,
    Emitter<ProfileState> emit,
  ) {
    emit(state.copyWith(pendingImagePath: event.filePath));
  }

  Future<void> _onProfileLoadRequested(
    ProfileLoadRequested event,
    Emitter<ProfileState> emit,
  ) async {
    emit(state.copyWith(status: FormStatus.loading));

    final result = await getProfileUseCase(NoParams());

    result.fold(
      (failure) {
        emit(
          state.copyWith(
            status: FormStatus.failure,
            errorMessage: failure.message,
          ),
        );
      },
      (user) {
        if (user.isReviewer) {
          sl<AuthHiveService>().saveIsReviewer(true);
        }
        emit(state.copyWith(status: FormStatus.success, user: user));
      },
    );
  }

  Future<void> _onProfileUpdateRequested(
    ProfileUpdateRequested event,
    Emitter<ProfileState> emit,
  ) async {
    emit(
      state.copyWith(
        status: FormStatus.loading,
        errorMessage: null,
        successMessage: null,
      ),
    );

    final result = await updateProfileUseCase(
      UpdateProfileParams(
        fullName: event.fullName,
        email: event.email,
        language: event.language,
      ),
    );

    result.fold(
      (failure) {
        emit(
          state.copyWith(
            status: FormStatus.failure,
            errorMessage: failure.message,
          ),
        );
      },
      (record) {
        final (user, message) = record;
        final current = state.user;
        emit(
          state.copyWith(
            status: FormStatus.success,
            user: current != null ? current.mergeWith(user) : user,
            successMessage: message.isNotEmpty
                ? message
                : 'Profil muvaffaqiyatli yangilandi',
          ),
        );
      },
    );
  }

  Future<void> _onProfileAvatarUploadRequested(
    ProfileAvatarUploadRequested event,
    Emitter<ProfileState> emit,
  ) async {
    emit(state.copyWith(avatarStatus: FormStatus.loading));

    final result = await uploadAvatarUseCase(event.filePath);

    result.fold(
      (failure) {
        emit(
          state.copyWith(
            avatarStatus: FormStatus.failure,
            avatarMessage: failure.message,
          ),
        );
      },
      (user) {
        // Server avatar wins — drop any locally selected mascot & pending path.
        emit(
          state.copyWith(
            avatarStatus: FormStatus.success,
            user: user,
            clearSelectedMascot: true,
            clearPendingImage: true,
            avatarMessage: 'toast.avatar_uploaded',
          ),
        );
      },
    );
  }

  Future<void> _onProfileAvatarDeleteRequested(
    ProfileAvatarDeleteRequested event,
    Emitter<ProfileState> emit,
  ) async {
    emit(state.copyWith(avatarStatus: FormStatus.loading));

    final result = await deleteAvatarUseCase(NoParams());

    result.fold(
      (failure) {
        // Amal bajarilmadi — lokal mascot tanlovini ham qaytaramiz. Aks holda
        // (masalan internet yo'q paytda) serverda eski rasm turadi-yu, ilova
        // mascot ko'rsatib, ikki sahifa ikki xil avatar chizib qoladi.
        emit(
          state.copyWith(
            avatarStatus: FormStatus.failure,
            avatarMessage: failure.message,
            clearSelectedMascot: true,
          ),
        );
      },
      (user) {
        emit(
          state.copyWith(
            avatarStatus: FormStatus.success,
            user: user,
            // Mascot'ga almashtirilayotgan bo'lsa tanlov saqlanadi; "rasmni
            // o'chirish" bo'lsa default avatarga qaytamiz.
            clearSelectedMascot: !event.keepMascot,
            avatarMessage: 'toast.avatar_deleted',
          ),
        );
      },
    );
  }

  void _onProfileMascotSelected(
    ProfileMascotSelected event,
    Emitter<ProfileState> emit,
  ) {
    // Clear any pending gallery image so the mascot takes highest UI priority.
    emit(
      state.copyWith(selectedMascot: event.assetPath, clearPendingImage: true),
    );
  }

  @override
  ProfileState? fromJson(Map<String, dynamic> json) {
    try {
      final raw = json['user'];
      final mascot = json['selectedMascot'] as String?;
      final frame = json['selectedFrame'] as String?;
      if (raw is Map<String, dynamic>) {
        return ProfileState(
          status: FormStatus.success,
          user: UserModel.fromJson(raw),
          selectedMascot: mascot,
          selectedFrame: frame,
        );
      }
    } catch (_) {}
    return null;
  }

  @override
  Map<String, dynamic>? toJson(ProfileState state) {
    if (state.user != null) {
      return {
        'user': state.user!.toJson(),
        'selectedMascot': state.selectedMascot,
        'selectedFrame': state.selectedFrame,
      };
    }
    return null;
  }
}
