import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/network/form_status.dart';
import '../../data/models/collection_model.dart';
import '../../domain/usecases/collections_usecases.dart';
import '../../domain/usecases/catalog_params.dart';

// ── Events ──────────────────────────────────────────────────────────────────
abstract class CollectionsEvent extends Equatable {
  const CollectionsEvent();
  @override
  List<Object?> get props => [];
}

class CollectionsLoadRequested extends CollectionsEvent {
  final String? search;
  const CollectionsLoadRequested({this.search});
  @override
  List<Object?> get props => [search];
}

class CollectionsLoadMoreRequested extends CollectionsEvent {
  const CollectionsLoadMoreRequested();
}

// ── State ───────────────────────────────────────────────────────────────────
class CollectionsState extends Equatable {
  final FormStatus status;
  final List<CollectionModel> items;
  final int page;
  final bool hasReachedMax;
  final String? search;
  final String? errorMessage;

  const CollectionsState({
    this.status = FormStatus.initial,
    this.items = const [],
    this.page = 1,
    this.hasReachedMax = false,
    this.search,
    this.errorMessage,
  });

  CollectionsState copyWith({
    FormStatus? status,
    List<CollectionModel>? items,
    int? page,
    bool? hasReachedMax,
    String? search,
    String? errorMessage,
  }) {
    return CollectionsState(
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
class CollectionsBloc extends Bloc<CollectionsEvent, CollectionsState> {
  final GetCollectionsUseCase getCollectionsUseCase;
  static const int _limit = 20;

  CollectionsBloc({required this.getCollectionsUseCase}) : super(const CollectionsState()) {
    on<CollectionsLoadRequested>(_onLoad);
    on<CollectionsLoadMoreRequested>(_onLoadMore);
  }

  Future<void> _onLoad(CollectionsLoadRequested event, Emitter<CollectionsState> emit) async {
    emit(CollectionsState(status: FormStatus.loading, search: event.search));

    final result =
        await getCollectionsUseCase(CatalogListParams(page: 1, limit: _limit, search: event.search));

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

  Future<void> _onLoadMore(
      CollectionsLoadMoreRequested event, Emitter<CollectionsState> emit) async {
    if (state.hasReachedMax || state.status == FormStatus.loading) return;

    final nextPage = state.page + 1;
    final result = await getCollectionsUseCase(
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
