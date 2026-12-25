import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/network/form_status.dart';
import '../../data/models/book_model.dart';
import '../../domain/usecases/books_usecases.dart';
import '../../../../core/network/http_cache.dart';

// ── Events ──────────────────────────────────────────────────────────────────
abstract class BookDetailsEvent extends Equatable {
  const BookDetailsEvent();
  @override
  List<Object?> get props => [];
}

class BookDetailsLoadRequested extends BookDetailsEvent {
  final String id;
  const BookDetailsLoadRequested(this.id);
  @override
  List<Object?> get props => [id];
}

// ── State ───────────────────────────────────────────────────────────────────
class BookDetailsState extends Equatable {
  final FormStatus status;
  final CatalogBookModel? book;
  final String? errorMessage;

  const BookDetailsState({
    this.status = FormStatus.initial,
    this.book,
    this.errorMessage,
  });

  BookDetailsState copyWith({
    FormStatus? status,
    CatalogBookModel? book,
    String? errorMessage,
  }) {
    return BookDetailsState(
      status: status ?? this.status,
      book: book ?? this.book,
      errorMessage: errorMessage,
    );
  }

  @override
  List<Object?> get props => [status, book, errorMessage];
}

// ── Bloc ────────────────────────────────────────────────────────────────────
class BookDetailsBloc extends Bloc<BookDetailsEvent, BookDetailsState> {
  final GetBookUseCase getBookUseCase;

  BookDetailsBloc({required this.getBookUseCase}) : super(const BookDetailsState()) {
    on<BookDetailsLoadRequested>(_onLoad);
  }

  Future<void> _onLoad(
    BookDetailsLoadRequested event,
    Emitter<BookDetailsState> emit,
  ) async {
    if (state.book == null || state.book!.id != event.id) {
      emit(const BookDetailsState(status: FormStatus.loading));
    }
    // Avval keshdagi oxirgi nusxa (15 daqiqalik TTL o'tgan bo'lsa ham) —
    // sahifa spinnersiz ochiladi; so'ng oddiy so'rov bilan yangilanadi
    // (kesh yangi bo'lsa HIT, tarmoqqa chiqmaydi). Xarid/obuna/saqlash
    // keshni o'chiradi — kirish huquqi bo'yicha eski nusxa berilmaydi.
    final first = await HttpCache.allowStale(() => getBookUseCase(event.id));
    first.fold((_) {}, (book) {
      emit(BookDetailsState(status: FormStatus.success, book: book));
    });
    final result = await getBookUseCase(event.id);
    result.fold(
      (failure) {
        if (state.book == null) {
          emit(BookDetailsState(status: FormStatus.failure, errorMessage: failure.message));
        }
      },
      (book) => emit(BookDetailsState(status: FormStatus.success, book: book)),
    );
  }
}
