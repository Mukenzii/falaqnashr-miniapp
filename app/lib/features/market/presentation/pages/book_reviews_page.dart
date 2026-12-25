import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/guest_login_sheet.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/review_model.dart';
import '../../../catalog/domain/usecases/books_usecases.dart';
import '../../../catalog/domain/usecases/catalog_extras_usecases.dart';
import '../../../catalog/presentation/bloc/reviews_bloc.dart';
import '../../../library/domain/usecases/library_usecases.dart';
import '../v2_icons.dart';
import '../widgets/v2/book_v2_atoms.dart';
import '../widgets/v2/review_v2_widgets.dart';
import 'review_write_page.dart' show ReviewWriteArgs;

/// "Sharhlar" sahifasiga argumentlar. Faqat `String bookId` ham yetadi —
/// qolganlari bo'lmasa kitob qayta o'qiladi.
class BookReviewsArgs {
  const BookReviewsArgs({
    required this.bookId,
    this.title,
    this.avgRating,
    this.reviewCount,
  });

  final String bookId;
  final String? title;
  final double? avgRating;
  final int? reviewCount;
}

/// V2Reviews — reyting xulosasi, filtr, sharhlar ro'yxati, "Sharh yozish".
class BookReviewsPage extends StatelessWidget {
  final String? bookId;
  final BookReviewsArgs? args;

  const BookReviewsPage({super.key, this.bookId, this.args});

  @override
  Widget build(BuildContext context) {
    final id = args?.bookId ?? bookId;
    if (id == null || id.isEmpty) {
      final c = context.c;
      return Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            const V2PageHeader(),
            Expanded(
              child: Center(
                child: Text(
                  LocaleKeys.v2book_not_found.tr(),
                  style: v2Cap(c, size: 15),
                ),
              ),
            ),
          ],
        ),
      );
    }
    return BlocProvider(
      create: (_) => sl<ReviewsBloc>()..add(ReviewsLoadRequested(id)),
      child: _ReviewsView(args: args ?? BookReviewsArgs(bookId: id)),
    );
  }
}

class _ReviewsView extends StatefulWidget {
  final BookReviewsArgs args;
  const _ReviewsView({required this.args});

  @override
  State<_ReviewsView> createState() => _ReviewsViewState();
}

class _ReviewsViewState extends State<_ReviewsView> {
  final ScrollController _scrollController = ScrollController();

  /// Tanlangan baho filtri (`null` — hammasi, "Yangi" saralash).
  int? _rating;

  String? _title;
  double? _avg;
  int? _count;

  /// Taqsimot — `GET /books/:id/reviews/summary` (BACKEND_API §3.24).
  Map<int, double>? _dist;

  bool _progressLoaded = false;
  double _maxPercent = 0;

  /// O'z sharhi — filtrsiz ro'yxatdan eslab qolinadi (baho filtri server
  /// tomonda: filtrlangan ro'yxatda o'z sharhi bo'lmasligi mumkin, lekin
  /// "Sharh yozish"/"Tahrirlash" tugmasi to'g'ri qolishi kerak).
  ReviewModel? _mineCache;

  String get _bookId => widget.args.bookId;

  bool get _isAuthenticated =>
      sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;

  @override
  void initState() {
    super.initState();
    _title = widget.args.title;
    _avg = widget.args.avgRating;
    _count = widget.args.reviewCount;
    _scrollController.addListener(_onScroll);
    if (_title == null || _avg == null) _loadBook();
    _loadSummary();
    _loadProgress();
  }

  @override
  void dispose() {
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 300) {
      context.read<ReviewsBloc>().add(const ReviewsLoadMoreRequested());
    }
  }

  Future<void> _loadBook() async {
    final res = await sl<GetBookUseCase>()(_bookId);
    if (!mounted) return;
    res.fold((_) {}, (book) {
      setState(() {
        _title ??= book.title.localize(apiLangFromLocale(context.locale));
        if (!_summaryLoaded) {
          _avg = book.avgRating;
          _count = book.reviewCount;
        }
      });
    });
  }

  /// O'rtacha, baholar soni va taqsimot — serverdan (kitob javobidagi
  /// `avgRating`/`reviewCount` dan ustun: matnsiz baholar ham hisoblanadi).
  Future<void> _loadSummary() async {
    final res = await sl<GetReviewSummaryUseCase>()(_bookId);
    if (!mounted) return;
    res.fold((_) {}, (sum) {
      setState(() {
        _summaryLoaded = true;
        _dist = sum.ratingCount > 0 && sum.distribution.isNotEmpty
            ? sum.distribution
            : null;
        _avg = sum.avgRating;
        _count = sum.ratingCount;
      });
    });
  }

  /// Xulosa olingach kitob javobi o'rtacha/sonni qayta yozmasin.
  bool _summaryLoaded = false;

  Future<void> _loadProgress() async {
    if (!_isAuthenticated) return;
    final res = await sl<GetProgressUseCase>()(_bookId);
    if (!mounted) return;
    res.fold((_) {}, (list) {
      setState(() {
        _progressLoaded = true;
        _maxPercent = list.fold(0.0, (m, p) => math.max(m, p.percent));
      });
    });
  }

  void _reloadAll() {
    context.read<ReviewsBloc>().add(
      ReviewsLoadRequested(_bookId, rating: _rating),
    );
    _loadSummary();
    _loadBook();
  }

  /// Baho filtri serverda (`GET /books/:id/reviews?rating=`) — sahifalash
  /// filtrlangan ro'yxat bo'yicha ishlaydi.
  void _setRating(int? rating) {
    if (rating == _rating) return;
    setState(() => _rating = rating);
    context.read<ReviewsBloc>().add(
      ReviewsLoadRequested(_bookId, rating: rating),
    );
  }

  Future<void> _write(ReviewModel? mine) async {
    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }
    if (mine == null && _progressLoaded && _maxPercent < 95) {
      AppToast.showInfo(
        context,
        message: LocaleKeys.v2book_finish_to_review.tr(),
      );
      return;
    }
    // Ikki marta tez bosilsa yozish sahifasi ikki marta ochilmasin.
    if (_writing) return;
    _writing = true;
    final bool? saved;
    try {
      saved = await context.push<bool>(
        AppRoutes.reviewWrite,
        extra: ReviewWriteArgs(
          bookId: _bookId,
          rating: mine?.rating.round(),
          text: mine?.text,
          title: _title,
        ),
      );
    } finally {
      _writing = false;
    }
    if (saved == true && mounted) {
      // Yangi/tahrirlangan sharh filtrsiz ro'yxatda ko'rinsin va "o'z sharhi"
      // keshi yangilansin (filtrlangan ro'yxatda u bo'lmasligi mumkin).
      if (_rating != null) setState(() => _rating = null);
      _reloadAll();
    }
  }

  bool _writing = false;

  Future<void> _confirmDelete() async {
    final bloc = context.read<ReviewsBloc>();
    final confirm = await showDialog<bool>(
      context: context,
      builder: (dCtx) {
        final c = dCtx.c;
        return AlertDialog(
          backgroundColor: c.surface,
          surfaceTintColor: Colors.transparent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(24),
          ),
          title: Text(
            LocaleKeys.review_delete_title.tr(),
            style: TextStyle(
              fontSize: 17,
              height: 22 / 17,
              fontWeight: FontWeight.w700,
              color: c.ink,
            ),
          ),
          content: Text(
            LocaleKeys.review_delete_confirm.tr(),
            style: TextStyle(fontSize: 14, height: 20 / 14, color: c.inkSoft),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dCtx).pop(false),
              child: Text(
                LocaleKeys.review_delete_cancel.tr(),
                style: TextStyle(
                  fontWeight: FontWeight.w600,
                  color: c.inkSoft,
                ),
              ),
            ),
            TextButton(
              onPressed: () => Navigator.of(dCtx).pop(true),
              child: Text(
                LocaleKeys.review_delete_confirm_btn.tr(),
                style: TextStyle(
                  fontWeight: FontWeight.w700,
                  color: c.errorStrong,
                ),
              ),
            ),
          ],
        );
      },
    );
    if (confirm == true) bloc.add(const ReviewDeleteRequested());
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Scaffold(
      backgroundColor: c.bg,
      body: BlocConsumer<ReviewsBloc, ReviewsState>(
        listenWhen: (prev, curr) =>
            curr.reviewDeleted != prev.reviewDeleted ||
            curr.errorMessage != prev.errorMessage ||
            curr.items.length != prev.items.length ||
            curr.hasReachedMax != prev.hasReachedMax,
        listener: (context, state) {
          if (state.reviewDeleted) {
            // O'z sharhi o'chdi — filtr yoqiq bo'lsa ham keshdan qaytmasin.
            _mineCache = null;
            AppToast.showSuccess(
              context,
              message: LocaleKeys.review_delete_success.tr(),
            );
            _loadSummary();
            _loadBook();
          } else if (state.errorMessage != null) {
            AppToast.showError(context, message: state.errorMessage!);
          }
        },
        builder: (context, state) {
          ReviewModel? mine;
          for (final r in state.items) {
            if (r.isMyReview) mine = r;
          }
          if (state.rating == null && state.status == FormStatus.success) {
            _mineCache = mine;
          } else {
            mine ??= _mineCache;
          }
          return Column(
            children: [
              V2PageHeader(
                title: LocaleKeys.v2review_title.tr(),
                subtitle: _title,
                onLeading: () => context.pop(),
              ),
              Expanded(child: _body(state)),
              V2BottomBar(
                children: [
                  Expanded(
                    child: AppButton(
                      label: mine == null
                          ? LocaleKeys.v2review_write.tr()
                          : LocaleKeys.v2review_edit_mine.tr(),
                      icon: V2Icons.pencil,
                      onPressed: () => _write(mine),
                    ),
                  ),
                ],
              ),
            ],
          );
        },
      ),
    );
  }

  // Sanasi bo'yicha saralangan ro'yxat — bloc ro'yxati (identity) o'zgarmaguncha
  // qayta saralanmaydi (filtr chipi bosilganda ham).
  List<ReviewModel>? _sortedSource;
  List<ReviewModel> _sortedItems = const [];

  List<ReviewModel> _sortedByDate(List<ReviewModel> source) {
    if (identical(source, _sortedSource)) return _sortedItems;
    _sortedSource = source;
    return _sortedItems = [...source]
      ..sort((a, b) {
        final ad = a.createdAt;
        final bd = b.createdAt;
        if (ad == null || bd == null) return 0;
        return bd.compareTo(ad);
      });
  }

  Widget _body(ReviewsState state) {
    final c = context.c;
    if (state.items.isEmpty &&
        (state.status == FormStatus.loading ||
            state.status == FormStatus.initial)) {
      return Center(child: CircularProgressIndicator(color: c.primary));
    }
    if (state.items.isEmpty && state.status == FormStatus.failure) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                state.errorMessage ?? LocaleKeys.errors_unexpected.tr(),
                textAlign: TextAlign.center,
                style: v2Cap(c, size: 15),
              ),
              const SizedBox(height: 16),
              AppButton.soft(
                label: LocaleKeys.v2book_retry.tr(),
                expand: false,
                onPressed: _reloadAll,
              ),
            ],
          ),
        ),
      );
    }

    final items = _sortedByDate(state.items);
    final visible = items;
    final count = _count ?? state.total;
    final loadingMore = !state.hasReachedMax && state.items.isNotEmpty;

    final head = <Widget>[
      V2RatingSummary(
        average: _avg ?? 0,
        count: count,
        distribution: _dist,
      ),
      SizedBox(
        height: 14 + 40 + 4,
        child: ListView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 4),
          children: [
            V2FilterChip(
              label: LocaleKeys.v2review_sort_new.tr(),
              selected: _rating == null,
              onTap: () => _setRating(null),
            ),
            for (var s = 5; s >= 1; s--) ...[
              const SizedBox(width: 8),
              V2FilterChip(
                label: '$s',
                star: true,
                selected: _rating == s,
                onTap: () => _setRating(_rating == s ? null : s),
              ),
            ],
          ],
        ),
      ),
      if (visible.isEmpty && !loadingMore)
        Padding(
          padding: const EdgeInsets.fromLTRB(32, 48, 32, 24),
          child: Text(
            _rating == null
                ? LocaleKeys.v2review_empty.tr()
                : LocaleKeys.v2review_empty_filter.tr(),
            textAlign: TextAlign.center,
            style: v2Cap(c, size: 15),
          ),
        ),
    ];
    final tail = <Widget>[
      if (loadingMore)
        Padding(
          padding: const EdgeInsets.all(16),
          child: Center(
            child: SizedBox(
              width: 20,
              height: 20,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: c.primary,
              ),
            ),
          ),
        ),
      const SizedBox(height: 16),
    ];

    // Sharhlar sahifalab o'sadi — faqat ko'rinayotgan kartalar quriladi.
    return ListView.builder(
      controller: _scrollController,
      padding: EdgeInsets.zero,
      itemCount: head.length + visible.length + tail.length,
      itemBuilder: (context, i) {
        if (i < head.length) return head[i];
        final j = i - head.length;
        if (j >= visible.length) return tail[j - visible.length];
        final r = visible[j];
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: V2ReviewTile(
            review: r,
            onEdit: r.isMyReview ? () => _write(r) : null,
            onDelete: r.isMyReview ? _confirmDelete : null,
          ),
        );
      },
    );
  }
}
