import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/storage/bloc_cache.dart';
import '../../../../core/usecases/usecase.dart';
import '../../data/models/app_settings_model.dart';
import '../../domain/usecases/get_settings_usecase.dart';

class SettingsState {
  final FormStatus status;
  final AppContactsModel? contacts;
  final SupportInfoModel? support;
  final String? errorMessage;

  const SettingsState({
    this.status = FormStatus.initial,
    this.contacts,
    this.support,
    this.errorMessage,
  });

  SettingsState copyWith({
    FormStatus? status,
    AppContactsModel? contacts,
    SupportInfoModel? support,
    String? errorMessage,
  }) {
    return SettingsState(
      status: status ?? this.status,
      contacts: contacts ?? this.contacts,
      support: support ?? this.support,
      errorMessage: errorMessage,
    );
  }
}

/// `GET /api/v1/settings`. Ilova har ochilganda (va fondan qaytganda)
/// serverdan yangisi olinadi; oxirgi muvaffaqiyatli javob [BlocCache]da
/// saqlanadi — "Yordam" sahifasi uni darhol, tarmoqsiz ham ko'rsatadi.
/// Ilovada statik zaxira yo'q: ma'lumot faqat backenddan.
class SettingsCubit extends Cubit<SettingsState> {
  static const String _cacheKey = 'app_settings';

  final GetSettingsUseCase getSettingsUseCase;
  final BlocCache? blocCache;

  SettingsCubit({required this.getSettingsUseCase, this.blocCache})
      : super(_initial(blocCache));

  static SettingsState _initial(BlocCache? cache) {
    final cached = cache?.read(_cacheKey, maxAge: const Duration(days: 90));
    if (cached == null) return const SettingsState();
    try {
      final m = AppSettingsModel.fromJson(cached);
      return SettingsState(contacts: m.contacts, support: m.support);
    } catch (_) {
      return const SettingsState();
    }
  }

  bool _loading = false;

  /// Keshdan (yoki serverdan) olingan ma'lumot bormi.
  bool get hasData => state.contacts != null || state.support != null;

  Future<void> load() async {
    if (_loading) return;
    _loading = true;
    emit(state.copyWith(status: FormStatus.loading, errorMessage: null));
    final result = await getSettingsUseCase(NoParams());
    _loading = false;
    if (isClosed) return;
    result.fold(
      (failure) => emit(state.copyWith(
        status: FormStatus.failure,
        errorMessage: failure.message,
      )),
      (settings) {
        if (settings.raw.isNotEmpty) {
          blocCache?.write(_cacheKey, settings.raw);
        }
        emit(state.copyWith(
          status: FormStatus.success,
          contacts: settings.contacts,
          support: settings.support,
        ));
      },
    );
  }
}
