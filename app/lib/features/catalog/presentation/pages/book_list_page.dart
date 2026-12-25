import 'dart:async';

import 'package:dartz/dartz.dart' hide State;
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/errors/failures.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/http_cache.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../injection_container.dart';
import '../../../main/presentation/home_actions.dart';
import '../../../main/presentation/v2_icons.dart';
import '../../../main/presentation/widgets/home_book_sections.dart';
import '../../../main/presentation/widgets/v2_kit.dart';
import '../../../main/presentation/widgets/v2_skeleton.dart';
import '../../data/models/book_model.dart';
import '../../domain/usecases/books_usecases.dart';
import '../../domain/usecases/catalog_params.dart';
import '../../domain/usecases/collections_usecases.dart';
import '../../domain/usecases/home_usecases.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// "Barchasi" tugmasi ochadigan bo'lim manbasi.
enum BookListSource { newBooks, recommended, category, collection, author }

/// Sahifaga uzatiladigan argumentlar (router `extra` orqali).
class BookListArgs {
  final String title;
  final BookListSource source;
  final String? categoryId; // [BookListSource.category]
  final String? collectionId; // [BookListSource.collection]
  final String? authorId; // [BookListSource.author]

  /// Boshlang'ich format filtri: `AUDIO` | `EBOOK` (null — hammasi).
  final String? format;

  /// Sarlavha ostidagi izoh (berilmasa kolleksiya tavsifi backenddan).
  final String? description;

  const BookListArgs({
    required this.title,
    required this.source,
    this.categoryId,
    this.collectionId,
    this.authorId,
    this.format,
    this.description,
  });
}

enum _Sort { standard, rating, title }

/// V2SeeAll: bir bo'limning barcha kitoblari — izoh, format chiplari,
/// son + saralash, 3 ustunli panjara. Yangi/Tavsiya — bitta ro'yxat
/// (home endpointlari, limit 50); janr/kolleksiya/muallif — `GET /books`
/// sahifalab (infinite scroll, oxirida skeleton kartalar).
class BookListPage extends StatefulWidget {
  final BookListArgs args;

  const BookListPage({super.key, required this.args});

  @override
  State<BookListPage> createState() => _BookListPageState();
}

class _BookListPageState extends State<BookListPage> {
  static const int _pageSize = 20;

  final ScrollController _scroll = ScrollController();

  String? _format;
  late _Sort _sort;
  String? _description;

  List<CatalogBookModel> _items = const [];
  int _total = 0;
  int _page = 1;
  bool _hasMore = false;
  bool _loading = true;
  bool _loadingMore = false;
  String? _error;
  int _requestId = 0;

  bool get _paged =>
      widget.args.source != BookListSource.newBooks &&
      widget.args.source != BookListSource.recommended;

  /// Server `sort=title` ni rad etdi (400) — nom bo'yicha saralash ilovada
  /// qoladi. Staging 2026-11-07 dan qabul qiladi; bu zaxira yo'l backend
  /// prodga chiqquncha eski server uchun turadi.
  bool _titleSortUnsupported = false;

  /// Sahifalangan ro'yxatda saralash serverda: aks holda faqat yuklangan
  /// sahifalar ichida saralanib, keyingi sahifa tartibni buzardi.
  String? get _serverSort {
    if (!_paged) return null;
    return switch (_sort) {
      _Sort.standard => null,
      _Sort.rating => 'rating',
      _Sort.title => _titleSortUnsupported ? null : 'title',
    };
  }

  @override
  void initState() {
    super.initState();
    _format = widget.args.format;
    _sort = widget.args.source == BookListSource.recommended
        ? _Sort.rating
        : _Sort.standard;
    _description = widget.args.description;
    _scroll.addListener(_onScroll);
    _load();
    _loadDescription();
  }

  @override
  void dispose() {
    _scroll.removeListener(_onScroll);
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _loadDescription() async {
    final id = widget.args.collectionId;
    if (_description != null || id == null) return;
    final res = await sl<GetCollectionUseCase>()(id);
    if (!mounted) return;
    res.fold((_) {}, (col) {
      final text = col.description
          ?.localize(apiLangFromLocale(context.locale))
          .trim();
      if (text != null && text.isNotEmpty) setState(() => _description = text);
    });
  }

  BooksQueryParams _params(int page) => BooksQueryParams(
    page: page,
    limit: _pageSize,
    categoryId: widget.args.categoryId,
    collectionId: widget.args.collectionId,
    authorId: widget.args.authorId,
    format: _format,
    sort: _serverSort,
  );

  Future<void> _load() async {
    final id = ++_requestId;
    setState(() {
      _loading = true;
      _error = null;
      // Yo'ldagi "keyingi sahifa" javobi eskirdi — bayroq qotib qolmasin.
      _loadingMore = false;
    });
    if (_paged) {
      final res = await sl<GetBooksUseCase>()(_params(1));
      if (!mounted || id != _requestId) return;
      final f = res.fold((f) => f, (_) => null);
      if (f is ServerFailure &&
          f.statusCode == 400 &&
          _sort == _Sort.title &&
          !_titleSortUnsupported) {
        _titleSortUnsupported = true;
        return _load();
      }
      res.fold(
        (f) => setState(() {
          _loading = false;
          _error = f.message;
        }),
        (p) => setState(() {
          _loading = false;
          _items = p.items;
          _page = 1;
          _hasMore = p.meta.hasNextPage;
          _total = p.meta.total > 0 ? p.meta.total : p.items.length;
        }),
      );
      return;
    }
    final format = _format;
    final Either<Failure, List<CatalogBookModel>> res =
        widget.args.source == BookListSource.recommended
        ? await sl<GetRecommendedBooksUseCase>()(limit: 50, format: format)
        : await sl<GetNewBooksUseCase>()(limit: 50, format: format);
    if (!mounted || id != _requestId) return;
    res.fold(
      (f) => setState(() {
        _loading = false;
        _error = f.message;
      }),
      (books) {
        // Himoya: backend `format`ni qo'llamasa ham ro'yxat to'g'ri bo'lsin.
        final list = format == null
            ? books
            : books
                  .where((b) => format == 'AUDIO' ? b.hasAudio : b.hasEbook)
                  .toList();
        setState(() {
          _loading = false;
          _items = list;
          _hasMore = false;
          _total = list.length;
        });
      },
    );
  }

  Future<void> _loadMore() async {
    if (!_paged || !_hasMore || _loading || _loadingMore) return;
    final id = _requestId;
    setState(() => _loadingMore = true);
    final res = await sl<GetBooksUseCase>()(_params(_page + 1));
    if (!mounted || id != _requestId) return;
    res.fold(
      (_) => setState(() => _loadingMore = false),
      (p) => setState(() {
        _loadingMore = false;
        _items = [..._items, ...p.items];
        _page += 1;
        _hasMore = p.meta.hasNextPage;
        if (p.meta.total > 0) _total = p.meta.total;
      }),
    );
  }

  void _onScroll() {
    if (!_scroll.hasClients) return;
    final pos = _scroll.position;
    if (pos.pixels >= pos.maxScrollExtent - 400) _loadMore();
  }

  Future<void> _refresh() async {
    await sl<HttpCache>().invalidatePrefixes(
      _paged ? CachePolicy.catalogPaths : CachePolicy.homePaths,
    );
    await _load();
  }

  void _selectFormat(String? format) {
    if (format == _format) return;
    // Oldingi formatning kitoblari yangi chip ostida qolmasin: yuklanishda
    // skeleton, xatoda esa "Qayta urinish" ko'rinadi (eski ro'yxat emas).
    setState(() {
      _format = format;
      _items = const [];
      _total = 0;
      _hasMore = false;
    });
    _load();
  }

  // Saralash natijasi — ro'yxat (identity), saralash turi va til
  // o'zgarmaguncha qayta hisoblanmaydi (har rebuild'da emas).
  List<CatalogBookModel>? _sortedCache;
  List<CatalogBookModel>? _sortedSource;
  _Sort? _sortedBy;
  String? _sortedLang;

  List<CatalogBookModel> get _sorted {
    final lang = apiLangFromLocale(context.locale);
    final cached = _sortedCache;
    if (cached != null &&
        identical(_sortedSource, _items) &&
        _sortedBy == _sort &&
        _sortedLang == lang) {
      return cached;
    }
    _sortedSource = _items;
    _sortedBy = _sort;
    _sortedLang = lang;
    return _sortedCache = _computeSorted(lang);
  }

  List<CatalogBookModel> _computeSorted(String lang) {
    // Server saralagan — tartib o'zgartirilmaydi.
    if (_serverSort != null) return _items;
    switch (_sort) {
      case _Sort.standard:
        return _items;
      case _Sort.rating:
        final indexed = _items.asMap().entries.toList()
          ..sort((a, b) {
            final r = b.value.avgRating.compareTo(a.value.avgRating);
            if (r != 0) return r;
            final n = b.value.reviewCount.compareTo(a.value.reviewCount);
            return n != 0 ? n : a.key.compareTo(b.key);
          });
        return indexed.map((e) => e.value).toList();
      case _Sort.title:
        return [..._items]..sort(
          (a, b) => a.title
              .localize(lang)
              .toLowerCase()
              .compareTo(b.title.localize(lang).toLowerCase()),
        );
    }
  }

  String _sortLabel(_Sort s) => switch (s) {
    _Sort.standard => LocaleKeys.v2home_sort_default.tr(),
    _Sort.rating => LocaleKeys.v2home_sort_rating.tr(),
    _Sort.title => LocaleKeys.v2home_sort_name.tr(),
  };

  Future<void> _pickSort() async {
    final c = context.c;
    final picked = await showAppSheet<_Sort>(
      context,
      builder: (ctx) => Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            LocaleKeys.v2home_sort_title.tr(),
            style: v2Text(17, 22, weight: FontWeight.w700, color: c.ink),
          ),
          const SizedBox(height: 8),
          for (final s in _Sort.values)
            InkWell(
              onTap: () => Navigator.of(ctx).pop(s),
              borderRadius: BorderRadius.circular(14),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 52),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        _sortLabel(s),
                        style: v2Text(
                          16,
                          22,
                          weight: s == _sort
                              ? FontWeight.w700
                              : FontWeight.w400,
                          color: c.ink,
                        ),
                      ),
                    ),
                    if (s == _sort)
                      AppIcon(AppIcons.check, size: 22, color: c.primary),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
    if (picked == null || !mounted || picked == _sort) return;
    setState(() => _sort = picked);
    if (_paged) {
      // Saralash serverda — ro'yxat boshidan yuklanadi.
      setState(() {
        _items = const [];
        _hasMore = false;
      });
      unawaited(_load());
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Scaffold(
      backgroundColor: c.bg,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            const SizedBox(height: 52 - kDesignStatusBar),
            _header(context),
            Expanded(
              child: ResponsiveCenter(
                child: AcornRefresh(
                  onRefresh: _refresh,
                  child: CustomScrollView(
                    controller: _scroll,
                    physics: const ClampingScrollPhysics(
                      parent: AlwaysScrollableScrollPhysics(),
                    ),
                    slivers: _bodySlivers(context),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _header(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8),
      child: Row(
        children: [
          AppIconButton(
            icon: AppIcons.back,
            tooltip: LocaleKeys.v2home_back_a11y.tr(),
            onPressed: () => context.pop(),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Semantics(
              header: true,
              child: Text(
                widget.args.title,
                textAlign: TextAlign.center,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: v2Text(17, 22, weight: FontWeight.w700, color: c.ink),
              ),
            ),
          ),
          const SizedBox(width: 8),
          AppIconButton(
            icon: AppIcons.search,
            iconSize: 22,
            tooltip: LocaleKeys.v2home_search_a11y.tr(),
            onPressed: () {
              if (!HomeActions.tryNavigate()) return;
              // Qidiruv faqat `AUDIO`ni tanlaydi (boshqasi "Hammasi").
              context.push(AppRoutes.search, extra: _format);
            },
          ),
        ],
      ),
    );
  }

  /// Grid kataklari (V2BookGrid bilan bir xil: 3 ustun, gap 22 / 12,
  /// padding 0 20) — qatorlar dangasa (SliverList) quriladi.
  static const int _columns = 3;
  static const double _rowGap = 22;
  static const double _columnGap = 12;

  List<Widget> _bodySlivers(BuildContext context) {
    final c = context.c;
    final desc = _description;
    final children = <Widget>[
      const SizedBox(height: 16),
      if (desc != null && desc.isNotEmpty) ...[
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Text(desc, style: v2Text(14, 20, color: c.inkSoft)),
        ),
        const SizedBox(height: 16),
      ],
      V2ChipRow(
        children: [
          V2FilterChip(
            label: LocaleKeys.v2home_chip_all.tr(),
            selected: _format == null,
            onTap: () => _selectFormat(null),
          ),
          V2FilterChip(
            label: LocaleKeys.v2home_chip_audio.tr(),
            icon: AppIcons.headphones,
            selected: _format == 'AUDIO',
            onTap: () => _selectFormat('AUDIO'),
          ),
          V2FilterChip(
            label: LocaleKeys.v2home_chip_ebook.tr(),
            icon: AppIcons.book,
            selected: _format == 'EBOOK',
            onTap: () => _selectFormat('EBOOK'),
          ),
        ],
      ),
      const SizedBox(height: 16),
      Padding(
        padding: const EdgeInsets.only(left: 20, right: 12),
        child: Row(
          children: [
            Expanded(
              child: Text(
                _loading
                    ? ''
                    : LocaleKeys.v2home_books_count.tr(args: ['$_total']),
                style: v2Text(
                  13,
                  18,
                  weight: FontWeight.w600,
                  color: c.inkSoft,
                ),
              ),
            ),
            Semantics(
              button: true,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: _pickSort,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 44),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          _sortLabel(_sort),
                          style: v2Text(
                            14,
                            v2Normal(14),
                            weight: FontWeight.w600,
                            color: c.ink,
                          ),
                        ),
                        const SizedBox(width: 4),
                        AppIcon(HomeIcons.chevronDown, size: 18, color: c.ink),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
      // gap 16 + margin-top −8.
      const SizedBox(height: 8),
    ];

    if (_loading && _items.isEmpty) {
      children.add(
        V2Shimmer(
          child: V2BookGrid(
            itemCount: 9,
            rowGap: 22,
            itemBuilder: (_, _) => const V2GridSkeletonCell(),
          ),
        ),
      );
    } else if (_error != null && _items.isEmpty) {
      children.add(
        Padding(
          padding: const EdgeInsets.fromLTRB(32, 40, 32, 0),
          child: Column(
            children: [
              Text(
                _error ?? LocaleKeys.v2home_error.tr(),
                textAlign: TextAlign.center,
                style: v2Text(14, 20, color: c.inkSoft),
              ),
              const SizedBox(height: 16),
              AppButton.soft(
                label: LocaleKeys.v2home_retry.tr(),
                onPressed: _load,
                expand: false,
              ),
            ],
          ),
        ),
      );
    } else if (_items.isEmpty) {
      children.add(
        Padding(
          padding: const EdgeInsets.fromLTRB(32, 40, 32, 0),
          child: Text(
            LocaleKeys.v2home_no_books.tr(),
            textAlign: TextAlign.center,
            style: v2Text(14, 20, color: c.inkSoft),
          ),
        ),
      );
    }
    final head = SliverToBoxAdapter(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    );
    final bottom = SliverToBoxAdapter(
      child: SizedBox(height: MediaQuery.paddingOf(context).bottom + 30),
    );
    if (_items.isEmpty) return [head, bottom];

    final books = _sorted;
    final skeletons = (_hasMore || _loadingMore) ? 3 : 0;
    final count = books.length + skeletons;
    final rowCount = (count + _columns - 1) ~/ _columns;
    // Shimmer faqat skeleton kataklarda — oldin butun panjara V2Shimmer
    // ichida edi va uning cheksiz animatsiyasi sahifa ochiq turganda har
    // kadrni majburan chizdirardi.
    Widget cell(int i) => i < books.length
        ? _SeeAllCell(
            book: books[i],
            onTap: () => HomeActions.openBook(context, books[i].id),
          )
        : const V2Shimmer(child: V2GridSkeletonCell());
    return [
      head,
      SliverPadding(
        padding: const EdgeInsets.symmetric(horizontal: 20),
        sliver: SliverList.builder(
          itemCount: rowCount,
          itemBuilder: (context, r) {
            final start = r * _columns;
            return Padding(
              padding: EdgeInsets.only(top: r > 0 ? _rowGap : 0),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (var i = 0; i < _columns; i++) ...[
                    if (i > 0) const SizedBox(width: _columnGap),
                    Expanded(
                      child: start + i < count
                          ? cell(start + i)
                          : const SizedBox.shrink(),
                    ),
                  ],
                ],
              ),
            );
          },
        ),
      ),
      bottom,
    ];
  }
}

/// Panjara katagi: muqova (+ audio nishoni), nom, kirish yorlig'i va reyting.
class _SeeAllCell extends StatelessWidget {
  const _SeeAllCell({required this.book, required this.onTap});

  final CatalogBookModel book;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AspectRatio(
            aspectRatio: 2 / 3,
            child: Stack(
              children: [
                Positioned.fill(child: V2Cover(url: book.coverUrl)),
                if (book.hasAudio)
                  const Positioned(
                    left: 6,
                    bottom: 6,
                    child: V2CoverAudioBadge(size: 26, iconSize: 15),
                  ),
              ],
            ),
          ),
          // gap 5 + margin-top 3.
          const SizedBox(height: 8),
          Text(
            book.title.localize(lang),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: v2Text(13, 17, weight: FontWeight.w600, color: c.ink),
          ),
          const SizedBox(height: 5),
          Wrap(
            spacing: 6,
            runSpacing: 2,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              V2AccessLabel(book: book),
              if (book.avgRating > 0)
                V2Rating(
                  rating: book.avgRating,
                  size: 12,
                  lineHeight: 16,
                  iconSize: 12,
                  gap: 3,
                ),
            ],
          ),
        ],
      ),
    );
  }
}
