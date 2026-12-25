import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/network/form_status.dart';
import '../../data/models/review_model.dart';
import '../../domain/usecases/reviews_usecases.dart';

// ── Events ──────────────────────────────────────────────────────────────────
abstract class ReviewsEvent extends Equatable {
  const ReviewsEvent();
  @override
  List<Object?> get props => [];
}

class ReviewsLoadRequested extends ReviewsEvent {
  final String bookId;

  /// Faqat shu bahodagi sharhlar (server filtri); `null` — hammasi.
  final int? rating;
  const ReviewsLoadRequested(this.bookId, {this.rating});
  @override
  List<Object?> get props => [bookId, rating];
}

class ReviewsLoadMoreRequested extends ReviewsEvent {
  const ReviewsLoadMoreRequested();
}

class ReviewDeleteRequested extends ReviewsEvent {
  const ReviewDeleteRequested();
}

// ── State ───────────────────────────────────────────────────────────────────
class ReviewsState extends Equatable {
  final FormStatus status;
  final String bookId;
  final List<ReviewModel> items;
  final int page;
  final bool hasReachedMax;
  final String? errorMessage;
  final bool reviewDeleted;

  /// Serverdagi jami sharhlar soni (kitob sahifasida "Barchasi (N)" uchun).
  final int total;

  /// Joriy baho filtri (keyingi sahifalar ham shu bilan so'raladi).
  final int? rating;

  const ReviewsState({
    this.status = FormStatus.initial,
    this.bookId = '',
    this.items = const [],
    this.page = 1,
    this.hasReachedMax = false,
    this.errorMessage,
    this.reviewDeleted = false,
    this.total = 0,
    this.rating,
  });

  ReviewsState copyWith({
    FormStatus? status,
    String? bookId,
    List<ReviewModel>? items,
    int? page,
    bool? hasReachedMax,
    String? errorMessage,
    bool? reviewDeleted,
    int? total,
  }) {
    final rating = this.rating;
    return ReviewsState(
      status: status ?? this.status,
      bookId: bookId ?? this.bookId,
      items: items ?? this.items,
      page: page ?? this.page,
      hasReachedMax: hasReachedMax ?? this.hasReachedMax,
      errorMessage: errorMessage,
      reviewDeleted: reviewDeleted ?? false,
      total: total ?? this.total,
      rating: rating,
    );
  }

  /// Foydalanuvchi ushbu kitobga allaqachon sharh yozganmi.
  bool get hasMyReview => items.any((r) => r.isMyReview);

  @override
  List<Object?> get props => [
    status,
    bookId,
    items,
    page,
    hasReachedMax,
    errorMessage,
    reviewDeleted,
    total,
    rating,
  ];
}

// ── Bloc ────────────────────────────────────────────────────────────────────
class ReviewsBloc extends Bloc<ReviewsEvent, ReviewsState> {
  final GetReviewsUseCase getReviewsUseCase;
  final DeleteMyReviewUseCase deleteMyReviewUseCase;
  static const int _limit = 20;
  bool _loadingMore = false;

  ReviewsBloc({
    required this.getReviewsUseCase,
    required this.deleteMyReviewUseCase,
  }) : super(const ReviewsState()) {
    on<ReviewsLoadRequested>(_onLoad);
    on<ReviewsLoadMoreRequested>(_onLoadMore);
    on<ReviewDeleteRequested>(_onDelete);
  }

  Future<void> _onLoad(ReviewsLoadRequested event, Emitter<ReviewsState> emit) async {
    if (state.items.isNotEmpty &&
        state.bookId == event.bookId &&
        state.rating == event.rating) {
      emit(state.copyWith(status: FormStatus.loading, errorMessage: null));
    } else {
      // Filtr almashdi — eski filtrning sharhlari yangi chip ostida qolmasin.
      emit(
        ReviewsState(
          status: FormStatus.loading,
          bookId: event.bookId,
          rating: event.rating,
        ),
      );
    }

    final result = await getReviewsUseCase(
      event.bookId,
      page: 1,
      limit: _limit,
      rating: event.rating,
    );
    // Shu orada boshqa filtr so'ralgan — eskirgan javob.
    if (state.rating != event.rating || state.bookId != event.bookId) return;
    result.fold(
      (failure) {
        if (state.items.isEmpty) {
          emit(state.copyWith(
            status: FormStatus.failure,
            errorMessage: failure.message,
          ));
        } else {
          emit(state.copyWith(status: FormStatus.success));
        }
      },
      (paginated) => emit(state.copyWith(
        status: FormStatus.success,
        bookId: event.bookId,
        items: paginated.items,
        page: 1,
        hasReachedMax: !paginated.meta.hasNextPage,
        total: paginated.meta.total,
        errorMessage: null,
      )),
    );
  }

  Future<void> _onLoadMore(
    ReviewsLoadMoreRequested event,
    Emitter<ReviewsState> emit,
  ) async {
    // Scroll har pikselda so'raydi — yo'lda turgan so'rov bo'lsa, xuddi shu
    // sahifa ikkinchi marta qo'shilmasin (sharhlar takrorlanardi).
    if (state.hasReachedMax ||
        state.status == FormStatus.loading ||
        _loadingMore) {
      return;
    }
    _loadingMore = true;
    final bookId = state.bookId;
    final rating = state.rating;
    final nextPage = state.page + 1;
    final result = await getReviewsUseCase(
      bookId,
      page: nextPage,
      limit: _limit,
      rating: rating,
    );
    _loadingMore = false;
    // Shu orada ro'yxat qayta yuklangan (boshqa kitob/filtr) — eskirgan.
    if (state.bookId != bookId ||
        state.rating != rating ||
        state.page != nextPage - 1) {
      return;
    }
    result.fold(
      (failure) => emit(state.copyWith(
        status: FormStatus.failure,
        errorMessage: failure.message,
      )),
      (paginated) => emit(state.copyWith(
        status: FormStatus.success,
        items: [...state.items, ...paginated.items],
        page: nextPage,
        hasReachedMax: !paginated.meta.hasNextPage,
        total: paginated.meta.total,
      )),
    );
  }

  Future<void> _onDelete(
    ReviewDeleteRequested event,
    Emitter<ReviewsState> emit,
  ) async {
    final result = await deleteMyReviewUseCase(state.bookId);
    result.fold(
      (failure) => emit(state.copyWith(errorMessage: failure.message)),
      (_) => emit(state.copyWith(
        items: state.items.where((r) => !r.isMyReview).toList(),
        total: state.total > 0 ? state.total - 1 : 0,
        errorMessage: null,
        reviewDeleted: true,
      )),
    );
  }
}
