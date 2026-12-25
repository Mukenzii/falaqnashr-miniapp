import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/network/form_status.dart';
import '../../data/models/author_model.dart';
import '../../domain/usecases/authors_usecases.dart';
import '../../domain/usecases/catalog_params.dart';

// ── Events ──────────────────────────────────────────────────────────────────
abstract class AuthorsEvent extends Equatable {
  const AuthorsEvent();
  @override
  List<Object?> get props => [];
}

class AuthorsLoadRequested extends AuthorsEvent {
  final String? search;
  const AuthorsLoadRequested({this.search});
  @override
  List<Object?> get props => [search];
}

class AuthorsLoadMoreRequested extends AuthorsEvent {
  const AuthorsLoadMoreRequested();
}

// ── State ───────────────────────────────────────────────────────────────────
class AuthorsState extends Equatable {
  final FormStatus status;
  final List<AuthorModel> items;
  final int page;
  final bool hasReachedMax;
  final String? search;
  final String? errorMessage;

  const AuthorsState({
    this.status = FormStatus.initial,
    this.items = const [],
    this.page = 1,
    this.hasReachedMax = false,
    this.search,
    this.errorMessage,
  });

  AuthorsState copyWith({
    FormStatus? status,
    List<AuthorModel>? items,
    int? page,
    bool? hasReachedMax,
    String? search,
    String? errorMessage,
  }) {
    return AuthorsState(
      status: status ?? this.status,
      items: items ?? this.items,
      page: page ?? this.page,
      hasReachedMax: hasReachedMax ?? this.hasReachedMax,
      search: search ?? this.search,
      errorMessage: errorMessage, // transient
    );
  }

  @override
  List<Object?> get props => [status, items, page, hasReachedMax, search, errorMessage];
}

// ── Bloc ────────────────────────────────────────────────────────────────────
class AuthorsBloc extends Bloc<AuthorsEvent, AuthorsState> {
  final GetAuthorsUseCase getAuthorsUseCase;
  static const int _limit = 20;

  AuthorsBloc({required this.getAuthorsUseCase}) : super(const AuthorsState()) {
    on<AuthorsLoadRequested>(_onLoad);
    on<AuthorsLoadMoreRequested>(_onLoadMore);
  }

  Future<void> _onLoad(AuthorsLoadRequested event, Emitter<AuthorsState> emit) async {
    emit(AuthorsState(status: FormStatus.loading, search: event.search));

    final result =
        await getAuthorsUseCase(CatalogListParams(page: 1, limit: _limit, search: event.search));

    result.fold(
      (failure) => emit(state.copyWith(status: FormStatus.failure, errorMessage: failure.message)),
      (paginated) => emit(state.copyWith(
        status: FormStatus.success,
        items: paginated.items,
        page: 1,
        hasReachedMax: !paginated.meta.hasNextPage,
      )),
    );
  }

  Future<void> _onLoadMore(AuthorsLoadMoreRequested event, Emitter<AuthorsState> emit) async {
    if (state.hasReachedMax || state.status == FormStatus.loading) return;

    final nextPage = state.page + 1;
    final result = await getAuthorsUseCase(
      CatalogListParams(page: nextPage, limit: _limit, search: state.search),
    );

    result.fold(
      (failure) => emit(state.copyWith(status: FormStatus.failure, errorMessage: failure.message)),
      (paginated) => emit(state.copyWith(
        status: FormStatus.success,
        items: [...state.items, ...paginated.items],
        page: nextPage,
        hasReachedMax: !paginated.meta.hasNextPage,
      )),
    );
  }
}
