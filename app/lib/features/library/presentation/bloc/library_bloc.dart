import 'dart:async';
import 'dart:math' as math;

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/network/form_status.dart';
import '../../../../core/network/http_cache.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../data/models/library_models.dart';
import '../../domain/repositories/library_repository.dart';
import '../../domain/usecases/library_usecases.dart';

// ── Events ──────────────────────────────────────────────────────────────────
abstract class LibraryEvent extends Equatable {
  const LibraryEvent();
  @override
  List<Object?> get props => [];
}

/// Loads the selected tab's first page plus the continue-reading widget data.
/// [silent] — fon yangilanishi (saqlash/progress o'zgarganda): ro'yxat
/// tozalanmaydi va yuklanish holati ko'rsatilmaydi.
class LibraryLoadRequested extends LibraryEvent {
  final LibraryTab tab;
  final bool silent;
  const LibraryLoadRequested({this.tab = LibraryTab.all, this.silent = false});
  @override
  List<Object?> get props => [tab, silent];
}

class LibraryLoadMoreRequested extends LibraryEvent {
  const LibraryLoadMoreRequested();
}

/// `GET /library/counts` keldi (ichki hodisa).
class _LibraryCountsLoaded extends LibraryEvent {
  final LibraryCounts counts;
  const _LibraryCountsLoaded(this.counts);
  @override
  List<Object?> get props => [counts];
}

// ── State ───────────────────────────────────────────────────────────────────
class LibraryState extends Equatable {
  final FormStatus status;
  final LibraryTab tab;
  final List<CatalogBookModel> items;
  final int page;
  final bool hasReachedMax;
  final ContinueReadingModel? continueReading;
  final String? errorMessage;

  /// Tanlangan tabdagi jami kitoblar soni (`meta.total`) — tab yorlig'ida.
  final int? total;

  /// Har kitobning `myProgress`i (bookId → foiz/holat) — `GET /library`.
  final Map<String, LibraryMyProgress> progress;

  /// Barcha tablar soni (`GET /library/counts`); `null` — hali kelmagan.
  final LibraryCounts? counts;

  const LibraryState({
    this.status = FormStatus.initial,
    this.tab = LibraryTab.all,
    this.items = const [],
    this.page = 1,
    this.hasReachedMax = false,
    this.continueReading,
    this.errorMessage,
    this.total,
    this.progress = const {},
    this.counts,
  });

  LibraryState copyWith({
    FormStatus? status,
    LibraryTab? tab,
    List<CatalogBookModel>? items,
    int? page,
    bool? hasReachedMax,
    ContinueReadingModel? continueReading,
    String? errorMessage,
    int? total,
    Map<String, LibraryMyProgress>? progress,
    LibraryCounts? counts,
  }) {
    return LibraryState(
      status: status ?? this.status,
      tab: tab ?? this.tab,
      items: items ?? this.items,
      page: page ?? this.page,
      hasReachedMax: hasReachedMax ?? this.hasReachedMax,
      continueReading: continueReading ?? this.continueReading,
      errorMessage: errorMessage,
      total: total ?? this.total,
      progress: progress ?? this.progress,
      counts: counts ?? this.counts,
    );
  }

  @override
  List<Object?> get props => [
    status,
    tab,
    items,
    page,
    hasReachedMax,
    continueReading,
    errorMessage,
    total,
    progress,
    counts,
  ];
}

// ── Bloc ────────────────────────────────────────────────────────────────────
class LibraryBloc extends Bloc<LibraryEvent, LibraryState> {
  final GetLibraryUseCase getLibraryUseCase;
  final GetContinueReadingUseCase getContinueReadingUseCase;
  final LibraryRepository libraryRepository;
  static const int _limit = 20;
  StreamSubscription? _librarySubscription;
  bool _loadingMore = false;

  LibraryBloc({
    required this.getLibraryUseCase,
    required this.getContinueReadingUseCase,
    required this.libraryRepository,
  }) : super(const LibraryState()) {
    on<LibraryLoadRequested>(_onLoad);
    on<LibraryLoadMoreRequested>(_onLoadMore);
    on<_LibraryCountsLoaded>(_onCounts);

    _librarySubscription = libraryRepository.libraryChanges.listen((_) {
      add(LibraryLoadRequested(tab: state.tab, silent: true));
    });
  }

  @override
  Future<void> close() {
    _librarySubscription?.cancel();
    return super.close();
  }

  Future<void> _onLoad(
    LibraryLoadRequested event,
    Emitter<LibraryState> emit,
  ) async {
    final silent = event.silent && event.tab == state.tab;
    if (!silent) {
      emit(
        LibraryState(
          status: FormStatus.loading,
          tab: event.tab,
          continueReading: state.continueReading,
          counts: state.counts,
        ),
      );
    }

    // v2 library: "Yuklab olingan" — faqat qurilmadagi yuklamalar (sahifa
    // OfflineDownloadService'dan o'qiydi, internetsiz ham ishlaydi).
    // Tab sonlari (`GET /library/counts`) — har yuklashda fonda (HTTP kesh
    // 5 daq, progress/saqlash invalidatsiya qiladi).
    // Oddiy (silent bo'lmagan) yuklash: HTTP kesh muddati o'tgan bo'lsa ham
    // oxirgi ro'yxat darhol ko'rsatiladi (spinner o'rniga), so'ng pastdagi
    // silent so'rov bilan yangilanadi. Tortib yangilash keshni oldin
    // o'chiradi — u yerda eski nusxa yo'q, to'g'ridan-to'g'ri tarmoq.
    Future<T> load<T>(Future<T> Function() f) =>
        silent ? f() : HttpCache.allowStale(f);

    unawaited(load(_loadCounts));

    if (event.tab == LibraryTab.downloaded) {
      emit(
        LibraryState(
          status: FormStatus.success,
          tab: LibraryTab.downloaded,
          continueReading: state.continueReading,
          hasReachedMax: true,
          counts: state.counts,
        ),
      );
      return;
    }

    // Barcha tablar (jumladan `AUDIO`, `FINISHED`) — server filtrlaydi va
    // sahifalaydi (BACKEND_API §3.20). "Barchasi" — `GET /library?tab=ALL`
    // nima qaytarsa o'sha. Ikkala so'rov parallel ketadi.
    final listFuture = load(
      () => getLibraryUseCase.withProgress(
        tab: event.tab,
        page: 1,
        limit: _limit,
      ),
    );
    final continueFuture = load(() => getContinueReadingUseCase());
    final listRes = await listFuture;
    final continueRes = await continueFuture;
    // Bu orada boshqa tab tanlangan bo'lsa — eskirgan javob (tez tab
    // almashtirishda eski tab ro'yxati yangisini bosib ketmasin).
    if (state.tab != event.tab) return;

    listRes.fold(
      (failure) {
        if (silent) return;
        emit(
          state.copyWith(
            status: FormStatus.failure,
            errorMessage: failure.message,
          ),
        );
      },
      (result) {
        final paginated = result.page;
        final items = _visible(event.tab, paginated.items, result.progress);
        final hidden = paginated.items.length - items.length;
        emit(
          LibraryState(
            status: FormStatus.success,
            tab: event.tab,
            items: items,
            page: 1,
            hasReachedMax: !paginated.meta.hasNextPage,
            total: paginated.meta.total > 0
                ? math.max(0, paginated.meta.total - hidden)
                : items.length,
            continueReading: continueRes.fold(
              (_) => state.continueReading,
              (c) => c,
            ),
            progress: result.progress,
            counts: state.counts,
          ),
        );
        // Eski nusxa ko'rsatilgan bo'lishi mumkin — yangilaymiz (kesh yangi
        // bo'lsa bu HIT, tarmoqqa chiqmaydi).
        if (!silent) add(LibraryLoadRequested(tab: event.tab, silent: true));
      },
    );
  }

  Future<void> _loadCounts() async {
    final res = await getLibraryUseCase.counts();
    if (isClosed) return;
    res.fold((_) {}, (counts) => add(_LibraryCountsLoaded(counts)));
  }

  void _onCounts(_LibraryCountsLoaded event, Emitter<LibraryState> emit) {
    if (event.counts == state.counts) return;
    emit(
      state.copyWith(counts: event.counts, errorMessage: state.errorMessage),
    );
  }

  Future<void> _onLoadMore(
    LibraryLoadMoreRequested event,
    Emitter<LibraryState> emit,
  ) async {
    if (_loadingMore ||
        state.hasReachedMax ||
        state.status != FormStatus.success) {
      return;
    }

    final tab = state.tab;
    final nextPage = state.page + 1;
    _loadingMore = true;
    final result = await getLibraryUseCase.withProgress(
      tab: tab,
      page: nextPage,
      limit: _limit,
    );
    _loadingMore = false;
    // Bu orada tab almashgan yoki ro'yxat qayta yuklangan bo'lsa — eskirgan.
    if (state.tab != tab || state.page != nextPage - 1) return;

    result.fold(
      // Keyingi sahifa kelmadi — mavjud ro'yxat qoladi (keyingi scroll'da
      // yana urinadi).
      (_) {},
      (result) {
        final items = _visible(tab, result.page.items, result.progress);
        final hidden = result.page.items.length - items.length;
        emit(
          state.copyWith(
            items: [...state.items, ...items],
            page: nextPage,
            hasReachedMax: !result.page.meta.hasNextPage,
            progress: {...state.progress, ...result.progress},
            total: state.total == null
                ? null
                : math.max(
                    state.items.length + items.length,
                    state.total! - hidden,
                  ),
          ),
        );
      },
    );
  }

  /// "Hozir o'qilyapti" — tugatilgan kitoblarsiz. Staging `?tab=NOW_READING`
  /// `myProgress.status: FINISHED` bo'lgan kitobni ham qaytaradi (masalan
  /// e-kitob tugatilgan, audio davom etyapti) — ro'yxatda "Tugatildi" bilan
  /// chiqardi. Server tuzatilgach bu filtr hech narsani olib tashlamaydi.
  static List<CatalogBookModel> _visible(
    LibraryTab tab,
    List<CatalogBookModel> items,
    Map<String, LibraryMyProgress> progress,
  ) {
    if (tab != LibraryTab.nowReading) return items;
    return items.where((b) => progress[b.id]?.isFinished != true).toList();
  }
}
