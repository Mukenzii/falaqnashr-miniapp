import 'package:easy_localization/easy_localization.dart';
import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../data/models/banner_model.dart';
import '../../data/models/book_model.dart';
import '../../domain/usecases/home_usecases.dart';

// ── Events ──────────────────────────────────────────────────────────────────
abstract class HomeEvent extends Equatable {
  const HomeEvent();
  @override
  List<Object?> get props => [];
}

/// Loads the home screen sections (banners, new, recommended) together.
class HomeLoadRequested extends HomeEvent {
  const HomeLoadRequested();
}

// ── State ───────────────────────────────────────────────────────────────────
class HomeState extends Equatable {
  final FormStatus status;
  final List<BannerModel> banners;
  final List<CatalogBookModel> newBooks;
  final List<CatalogBookModel> recommendedBooks;
  final String? errorMessage;

  const HomeState({
    this.status = FormStatus.initial,
    this.banners = const [],
    this.newBooks = const [],
    this.recommendedBooks = const [],
    this.errorMessage,
  });

  HomeState copyWith({
    FormStatus? status,
    List<BannerModel>? banners,
    List<CatalogBookModel>? newBooks,
    List<CatalogBookModel>? recommendedBooks,
    String? errorMessage,
  }) {
    return HomeState(
      status: status ?? this.status,
      banners: banners ?? this.banners,
      newBooks: newBooks ?? this.newBooks,
      recommendedBooks: recommendedBooks ?? this.recommendedBooks,
      errorMessage: errorMessage,
    );
  }

  @override
  List<Object?> get props => [status, banners, newBooks, recommendedBooks, errorMessage];
}

// ── Bloc ────────────────────────────────────────────────────────────────────
class HomeBloc extends Bloc<HomeEvent, HomeState> {
  final GetBannersUseCase getBannersUseCase;
  final GetNewBooksUseCase getNewBooksUseCase;
  final GetRecommendedBooksUseCase getRecommendedBooksUseCase;

  HomeBloc({
    required this.getBannersUseCase,
    required this.getNewBooksUseCase,
    required this.getRecommendedBooksUseCase,
  }) : super(const HomeState()) {
    on<HomeLoadRequested>(_onLoad);
  }

  Future<void> _onLoad(HomeLoadRequested event, Emitter<HomeState> emit) async {
    emit(state.copyWith(status: FormStatus.loading, errorMessage: null));

    // Fetch all three sections in parallel — they are independent.
    final results = await Future.wait([
      getBannersUseCase(),
      getNewBooksUseCase(limit: 10),
      getRecommendedBooksUseCase(limit: 10),
    ]);

    final bannersRes = results[0];
    final newRes = results[1];
    final recRes = results[2];

    // If everything failed, surface an error; otherwise show what we got.
    final allFailed = bannersRes.isLeft() && newRes.isLeft() && recRes.isLeft();
    if (allFailed) {
      final msg = bannersRes.fold((f) => f.message, (_) => null) ??
          LocaleKeys.errors_unexpected.tr();
      emit(state.copyWith(status: FormStatus.failure, errorMessage: msg));
      return;
    }

    emit(state.copyWith(
      status: FormStatus.success,
      // Bitta bo'lim xato bersa — uning avvalgi ma'lumoti qoladi (yangilashda
      // ishlab turgan banner/javon yo'qolib qolmasin).
      banners: bannersRes.fold((_) => state.banners, (r) => r as List<BannerModel>),
      newBooks: newRes.fold((_) => state.newBooks, (r) => r as List<CatalogBookModel>),
      recommendedBooks: recRes.fold((_) => state.recommendedBooks, (r) => r as List<CatalogBookModel>),
    ));
  }
}
