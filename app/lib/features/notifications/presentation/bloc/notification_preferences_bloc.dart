import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/storage/bloc_cache.dart';
import '../../data/models/notification_model.dart';
import '../../domain/usecases/notifications_usecases.dart';

// ── Events ────────────────────────────────────────────────────────────────────
abstract class NotificationPreferencesEvent extends Equatable {
  const NotificationPreferencesEvent();
  @override
  List<Object?> get props => [];
}

class NotificationPreferencesLoadRequested extends NotificationPreferencesEvent {
  const NotificationPreferencesLoadRequested();
}

/// Global "Bildirishnomalar" toggle (doc §10 `enabled`).
class NotificationPreferencesEnabledToggled
    extends NotificationPreferencesEvent {
  final bool enabled;
  const NotificationPreferencesEnabledToggled(this.enabled);
  @override
  List<Object?> get props => [enabled];
}

/// Alohida tur toggle'i (NEW_BOOK / PROMO / REMINDER / LICENSE_EXPIRY / REVIEW_REPLY).
class NotificationPreferencesTypeToggled extends NotificationPreferencesEvent {
  final NotificationType type;
  final bool enabled;
  const NotificationPreferencesTypeToggled(this.type, this.enabled);
  @override
  List<Object?> get props => [type, enabled];
}

// ── State ─────────────────────────────────────────────────────────────────────
enum NotifPrefsStatus { initial, loading, success, failure }

class NotificationPreferencesState extends Equatable {
  final NotifPrefsStatus status;
  final NotificationPreferences prefs;
  final String? errorMessage;

  const NotificationPreferencesState({
    this.status = NotifPrefsStatus.initial,
    this.prefs = const NotificationPreferences(),
    this.errorMessage,
  });

  NotificationPreferencesState copyWith({
    NotifPrefsStatus? status,
    NotificationPreferences? prefs,
    String? errorMessage,
  }) =>
      NotificationPreferencesState(
        status: status ?? this.status,
        prefs: prefs ?? this.prefs,
        errorMessage: errorMessage,
      );

  @override
  List<Object?> get props => [status, prefs, errorMessage];
}

// ── Bloc ──────────────────────────────────────────────────────────────────────
class NotificationPreferencesBloc
    extends Bloc<NotificationPreferencesEvent, NotificationPreferencesState> {
  final GetNotificationPreferencesUseCase getPreferences;
  final UpdateNotificationPreferencesUseCase updatePreferences;
  final BlocCache blocCache;

  NotificationPreferencesBloc({
    required this.getPreferences,
    required this.updatePreferences,
    required this.blocCache,
  }) : super(
          NotificationPreferencesState(
            prefs: _readPrefs(blocCache),
          ),
        ) {
    on<NotificationPreferencesLoadRequested>(_onLoad);
    on<NotificationPreferencesEnabledToggled>(_onEnabledToggled);
    on<NotificationPreferencesTypeToggled>(_onTypeToggled);
  }

  static NotificationPreferences _readPrefs(BlocCache blocCache) {
    final cached = blocCache.read('notification_preferences');
    if (cached != null) {
      try {
        return NotificationPreferences.fromJson(cached);
      } catch (_) {}
    }
    return const NotificationPreferences();
  }

  Future<void> _onLoad(
    NotificationPreferencesLoadRequested event,
    Emitter<NotificationPreferencesState> emit,
  ) async {
    final isAlreadyLoaded = state.prefs != const NotificationPreferences();
    emit(state.copyWith(status: isAlreadyLoaded ? NotifPrefsStatus.success : NotifPrefsStatus.loading));
    final result = await getPreferences();
    result.fold(
      (f) => emit(state.copyWith(
        status: NotifPrefsStatus.failure,
        errorMessage: f.message,
      )),
      (prefs) {
        blocCache.write('notification_preferences', prefs.toJson());
        emit(state.copyWith(
          status: NotifPrefsStatus.success,
          prefs: prefs,
          errorMessage: null,
        ));
      },
    );
  }

  Future<void> _onEnabledToggled(
    NotificationPreferencesEnabledToggled event,
    Emitter<NotificationPreferencesState> emit,
  ) async {
    final previous = state.prefs;
    final updated = previous.copyWith(enabled: event.enabled);
    // Optimistik: UI darhol yangilanadi, xatoda rollback.
    emit(state.copyWith(prefs: updated, errorMessage: null));
    await _save(previous, updated, emit);
  }

  Future<void> _onTypeToggled(
    NotificationPreferencesTypeToggled event,
    Emitter<NotificationPreferencesState> emit,
  ) async {
    final previous = state.prefs;
    final apiType = event.type.toApiString();
    final disabled = List<String>.from(previous.disabledTypes);
    if (event.enabled) {
      disabled.remove(apiType);
    } else if (!disabled.contains(apiType)) {
      disabled.add(apiType);
    }
    final updated = previous.copyWith(disabledTypes: disabled);
    emit(state.copyWith(prefs: updated, errorMessage: null));
    await _save(previous, updated, emit);
  }

  Future<void> _save(
    NotificationPreferences previous,
    NotificationPreferences updated,
    Emitter<NotificationPreferencesState> emit,
  ) async {
    blocCache.write('notification_preferences', updated.toJson());
    final result = await updatePreferences(updated);
    result.fold(
      // Xato: oldingi holatga qaytaramiz va xabar ko'rsatamiz.
      (f) {
        blocCache.write('notification_preferences', previous.toJson());
        emit(state.copyWith(prefs: previous, errorMessage: f.message));
      },
      (_) => null,
    );
  }
}
