import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/network/form_status.dart';
import '../../data/models/category_model.dart';
import '../../domain/usecases/categories_usecases.dart';
import '../../domain/usecases/catalog_params.dart';

// ── Events ──────────────────────────────────────────────────────────────────
abstract class CategoriesEvent extends Equatable {
  const CategoriesEvent();
  @override
  List<Object?> get props => [];
}

class CategoriesLoadRequested extends CategoriesEvent {
  final String? search;
  const CategoriesLoadRequested({this.search});
  @override
  List<Object?> get props => [search];
}

class CategoriesLoadMoreRequested extends CategoriesEvent {
  const CategoriesLoadMoreRequested();
}

// ── State ───────────────────────────────────────────────────────────────────
class CategoriesState extends Equatable {
  final FormStatus status;
  final List<CategoryModel> items;
  final int page;
  final bool hasReachedMax;
  final String? search;
  final String? errorMessage;

  const CategoriesState({
    this.status = FormStatus.initial,
    this.items = const [],
    this.page = 1,
    this.hasReachedMax = false,
    this.search,
    this.errorMessage,
  });

  CategoriesState copyWith({
    FormStatus? status,
    List<CategoryModel>? items,
    int? page,
    bool? hasReachedMax,
    String? search,
    String? errorMessage,
  }) {
    return CategoriesState(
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
class CategoriesBloc extends Bloc<CategoriesEvent, CategoriesState> {
  final GetCategoriesUseCase getCategoriesUseCase;
  static const int _limit = 20;

  CategoriesBloc({required this.getCategoriesUseCase}) : super(const CategoriesState()) {
    on<CategoriesLoadRequested>(_onLoad);
    on<CategoriesLoadMoreRequested>(_onLoadMore);
  }

  Future<void> _onLoad(CategoriesLoadRequested event, Emitter<CategoriesState> emit) async {
    emit(CategoriesState(status: FormStatus.loading, search: event.search));

    final result =
        await getCategoriesUseCase(CatalogListParams(page: 1, limit: _limit, search: event.search));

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

  Future<void> _onLoadMore(CategoriesLoadMoreRequested event, Emitter<CategoriesState> emit) async {
    if (state.hasReachedMax || state.status == FormStatus.loading) return;

    final nextPage = state.page + 1;
    final result = await getCategoriesUseCase(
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
