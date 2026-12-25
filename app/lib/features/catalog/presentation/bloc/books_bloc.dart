import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/network/form_status.dart';
import '../../data/models/book_model.dart';
import '../../domain/usecases/books_usecases.dart';
import '../../domain/usecases/catalog_params.dart';

// ── Events ──────────────────────────────────────────────────────────────────
abstract class BooksEvent extends Equatable {
  const BooksEvent();
  @override
  List<Object?> get props => [];
}

/// Load the first page (replaces the current list). Pass filters to apply them.
class BooksLoadRequested extends BooksEvent {
  final String? search;
  final String? categoryId;
  final String? authorId;
  final String? collectionId;
  final String? format;
  final String? accessType;
  final String? sort;
  final int? maxDurationSeconds;

  const BooksLoadRequested({
    this.search,
    this.categoryId,
    this.authorId,
    this.collectionId,
    this.format,
    this.accessType,
    this.sort,
    this.maxDurationSeconds,
  });

  @override
  List<Object?> get props => [
    search,
    categoryId,
    authorId,
    collectionId,
    format,
    accessType,
    sort,
    maxDurationSeconds,
  ];
}

/// Load the next page and append (keeps current filters).
class BooksLoadMoreRequested extends BooksEvent {
  const BooksLoadMoreRequested();
}

// ── State ───────────────────────────────────────────────────────────────────
class BooksState extends Equatable {
  final FormStatus status;
  final List<CatalogBookModel> items;
  final int page;
  final bool hasReachedMax;
  final String? errorMessage;

  // Active filters (kept so load-more reuses them).
  final String? search;
  final String? categoryId;
  final String? authorId;
  final String? collectionId;
  final String? format;
  final String? accessType;
  final String? sort;
  final int? maxDurationSeconds;

  const BooksState({
    this.status = FormStatus.initial,
    this.items = const [],
    this.page = 1,
    this.hasReachedMax = false,
    this.errorMessage,
    this.search,
    this.categoryId,
    this.authorId,
    this.collectionId,
    this.format,
    this.accessType,
    this.sort,
    this.maxDurationSeconds,
  });

  BooksState copyWith({
    FormStatus? status,
    List<CatalogBookModel>? items,
    int? page,
    bool? hasReachedMax,
    String? errorMessage,
    String? search,
    String? categoryId,
    String? authorId,
    String? collectionId,
    String? format,
    String? accessType,
  }) {
    return BooksState(
      status: status ?? this.status,
      items: items ?? this.items,
      page: page ?? this.page,
      hasReachedMax: hasReachedMax ?? this.hasReachedMax,
      errorMessage: errorMessage, // transient
      search: search ?? this.search,
      categoryId: categoryId ?? this.categoryId,
      authorId: authorId ?? this.authorId,
      collectionId: collectionId ?? this.collectionId,
      format: format ?? this.format,
      accessType: accessType ?? this.accessType,
      sort: sort,
      maxDurationSeconds: maxDurationSeconds,
    );
  }

  @override
  List<Object?> get props => [
        status,
        items,
        page,
        hasReachedMax,
        errorMessage,
        search,
        categoryId,
        authorId,
        collectionId,
        format,
        accessType,
        sort,
        maxDurationSeconds,
      ];
}

// ── Bloc ────────────────────────────────────────────────────────────────────
class BooksBloc extends Bloc<BooksEvent, BooksState> {
  final GetBooksUseCase getBooksUseCase;
  static const int _limit = 20;

  /// Har yangi filtr yuklanishida oshadi: chiplar tez almashtirilsa, oldingi
  /// (sekinroq) so'rov javobi yangi filtr ustiga yozilib qolmasin.
  int _generation = 0;
  bool _loadingMore = false;

  BooksBloc({required this.getBooksUseCase}) : super(const BooksState()) {
    on<BooksLoadRequested>(_onLoad);
    on<BooksLoadMoreRequested>(_onLoadMore);
  }

  Future<void> _onLoad(BooksLoadRequested event, Emitter<BooksState> emit) async {
    final gen = ++_generation;
    // Fresh state holding the new filter set.
    emit(BooksState(
      status: FormStatus.loading,
      search: event.search,
      categoryId: event.categoryId,
      authorId: event.authorId,
      collectionId: event.collectionId,
      format: event.format,
      accessType: event.accessType,
      sort: event.sort,
      maxDurationSeconds: event.maxDurationSeconds,
    ));

    final result = await getBooksUseCase(BooksQueryParams(
      page: 1,
      limit: _limit,
      search: event.search,
      categoryId: event.categoryId,
      authorId: event.authorId,
      collectionId: event.collectionId,
      format: event.format,
      accessType: event.accessType,
      sort: event.sort,
      maxDurationSeconds: event.maxDurationSeconds,
    ));
    if (gen != _generation) return;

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

  Future<void> _onLoadMore(BooksLoadMoreRequested event, Emitter<BooksState> emit) async {
    if (state.hasReachedMax ||
        state.status == FormStatus.loading ||
        _loadingMore) {
      return;
    }
    final gen = _generation;
    _loadingMore = true;
    final nextPage = state.page + 1;
    final result = await getBooksUseCase(BooksQueryParams(
      page: nextPage,
      limit: _limit,
      search: state.search,
      categoryId: state.categoryId,
      authorId: state.authorId,
      collectionId: state.collectionId,
      format: state.format,
      accessType: state.accessType,
      sort: state.sort,
      maxDurationSeconds: state.maxDurationSeconds,
    ));
    _loadingMore = false;
    if (gen != _generation) return;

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
