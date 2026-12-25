import 'dart:async';
import 'dart:math' as math;

import 'package:dartz/dartz.dart' show Either;
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/errors/failures.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/paginated.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../injection_container.dart';
import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../catalog/data/models/author_model.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../catalog/data/models/category_model.dart';
import '../../../catalog/data/models/search_result_model.dart';
import '../../../catalog/domain/usecases/authors_usecases.dart';
import '../../../catalog/domain/usecases/catalog_extras_usecases.dart';
import '../../../catalog/domain/usecases/catalog_params.dart';
import '../../../catalog/domain/usecases/categories_usecases.dart';
import '../../../catalog/presentation/pages/book_list_page.dart';
import '../../../main/presentation/widgets/v2_kit.dart';
import '../../../main/presentation/widgets/v2_skeleton.dart';
import '../../../profile/presentation/bloc/profile_bloc.dart';
import '../v2_icons.dart';

/// Natija tablari (V2SearchResults): Hammasi · Elektron · Audio · Mualliflar.
enum _Tab { all, ebook, audio, authors }

/// V2Search: bo'sh so'rov (so'nggi qidiruvlar, janrlar, mualliflar),
/// natijalar (kitoblar + mualliflar, mos qism ajratilgan) va "topilmadi".
///
/// Backend: natijalar — `GET /search?q=&type=` (tab sanoqlari, mualliflar,
/// moslik joyi: nomda ajratish oralig'i yoki tavsif parchasi), "topilmadi"
/// takliflari — `GET /search/suggestions`, ommabop mualliflar —
/// `GET /authors?sort=popular`.
class SearchPage extends StatefulWidget {
  const SearchPage({super.key, this.initialFormat});

  /// `AUDIO` — audio rejimidan ochilgan: "Audio" tabi va audio izohi.
  final String? initialFormat;

  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  static const int _pageSize = 20;

  final TextEditingController _controller = TextEditingController();
  final FocusNode _focus = FocusNode();
  final ScrollController _resultsScroll = ScrollController();
  Timer? _debounce;

  late _Tab _tab = switch (widget.initialFormat) {
    'AUDIO' => _Tab.audio,
    // "Barchasi" sahifasida "Elektron" chipi tanlangan holda ochilgan.
    'EBOOK' => _Tab.ebook,
    _ => _Tab.all,
  };

  List<String> _recent = [];
  List<CategoryModel> _categories = const [];
  List<AuthorModel> _popularAuthors = const [];

  /// Faol (yuborilgan) so'rov.
  String _query = '';
  int _requestId = 0;
  bool _loading = false;
  bool _loadingMore = false;

  /// Janrlar/mualliflar birinchi marta yuklanmoqda — bo'sh oq ekran o'rniga
  /// shu shakldagi skelet chiziladi.
  bool _discoverLoading = true;
  String? _error;
  List<SearchBookHit> _books = const [];
  int _booksPage = 1;
  bool _booksHasMore = false;
  List<AuthorModel> _authors = const [];

  /// Server sanoqlari (`counts`) — shu so'rov uchun, har tabda bir xil.
  SearchCounts? _counts;
  String? _countsQuery;

  /// "Hech narsa topilmadi" takliflari (`GET /search/suggestions`).
  List<SearchSuggestionModel> _suggestions = const [];
  String? _suggestionsFor;

  @override
  void initState() {
    super.initState();
    _resultsScroll.addListener(_onResultsScroll);
    _loadRecent();
    _loadDiscover();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _controller.dispose();
    _focus.dispose();
    _resultsScroll.dispose();
    super.dispose();
  }

  // ── So'nggi qidiruvlar (lokal, foydalanuvchi bo'yicha) ─────────────────

  String _storageKey() {
    final loggedIn = sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    if (!loggedIn) return 'recent_searches_guest';
    final authState = context.read<AuthBloc>().state;
    final profileState = context.read<ProfileBloc>().state;
    final userId = profileState.user?.id ?? authState.phone ?? 'authenticated';
    return 'recent_searches_$userId';
  }

  Future<void> _loadRecent() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    final list = prefs.getStringList(_storageKey()) ?? [];
    setState(() => _recent = list);
  }

  Future<void> _saveRecent() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    await prefs.setStringList(_storageKey(), _recent);
  }

  void _remember(String query) {
    final q = query.trim();
    if (q.isEmpty) return;
    setState(() {
      _recent.remove(q);
      _recent.insert(0, q);
      if (_recent.length > 10) _recent = _recent.sublist(0, 10);
    });
    _saveRecent();
  }

  void _forget(String query) {
    setState(() => _recent.remove(query));
    _saveRecent();
  }

  void _clearRecent() {
    setState(() => _recent = []);
    _saveRecent();
  }

  // ── Janrlar va ommabop mualliflar ──────────────────────────────────────

  Future<void> _loadDiscover() async {
    final catsFuture = sl<GetCategoriesUseCase>()(
      const CatalogListParams(limit: 20),
    );
    // Ommabop: admin pinlari + `readersCount`↓ (BACKEND_API §3.22). Eski
    // server `sort` ni 400 bilan rad etsa — standart tartib.
    Future<Either<Failure, Paginated<AuthorModel>>> popularAuthors() async {
      final r = await sl<GetAuthorsUseCase>()(
        const CatalogListParams(limit: 8, sort: 'popular'),
      );
      if (r.isRight()) return r;
      return sl<GetAuthorsUseCase>()(const CatalogListParams(limit: 8));
    }

    final authorsFuture = popularAuthors();
    final cats = await catsFuture;
    final authors = await authorsFuture;
    if (!mounted) return;
    setState(() {
      _discoverLoading = false;
      cats.fold((_) {}, (p) => _categories = p.items);
      authors.fold((_) {}, (p) => _popularAuthors = p.items);
    });
  }

  // ── Qidiruv ────────────────────────────────────────────────────────────

  /// `GET /search?type=`.
  static String _typeOf(_Tab tab) => switch (tab) {
    _Tab.all => 'all',
    _Tab.ebook => 'ebook',
    _Tab.audio => 'audio',
    _Tab.authors => 'authors',
  };

  /// Qidiruvdagi muallif → muallif sahifasi uchun model (statistikani
  /// sahifa o'zi `GET /authors/:id` dan oladi).
  static AuthorModel _toAuthor(SearchAuthorModel a) => AuthorModel(
    id: a.id,
    name: a.name,
    photoUrl: a.photoUrl,
    bookCount: a.bookCount,
  );

  /// Bo'sh so'rov ekrani (discover) ko'rsatilyaptimi — matn kiritilganda
  /// sahifa faqat shu holat o'zgarsa qayta quriladi (har harfda emas;
  /// tozalash tugmasi va fokus halqasi o'zlari tinglaydi).
  bool get _isDiscover => _query.isEmpty && _controller.text.trim().isEmpty;
  bool _builtDiscover = true;

  void _onChanged(String value) {
    if (_isDiscover != _builtDiscover) setState(() {});
    // Tarixga yozish faqat yuborilganda ([_submit]) yoki natija ochilganda
    // ([_openBook]/[_openAuthor]) — har bo'shliqda chala so'rov yozilmasin.
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 450), _search);
  }

  void _submit(String value) {
    _debounce?.cancel();
    _focus.unfocus();
    _remember(value);
    _search();
  }

  void _useQuery(String q) {
    _controller.text = q;
    _controller.selection = TextSelection.collapsed(offset: q.length);
    _submit(q);
  }

  void _clear() {
    _debounce?.cancel();
    // Yo'lda turgan so'rov javobi tozalangan maydonga qaytib chiqmasin.
    _requestId++;
    _controller.clear();
    setState(() {
      _query = '';
      _books = const [];
      _authors = const [];
      _error = null;
      _loading = false;
      _loadingMore = false;
    });
    _focus.requestFocus();
  }

  void _selectTab(_Tab tab) {
    if (tab == _tab) return;
    setState(() => _tab = tab);
    _search();
  }

  Future<void> _search() async {
    final q = _controller.text.trim();
    final id = ++_requestId;
    if (q.isEmpty) {
      setState(() {
        _query = '';
        _loading = false;
        _loadingMore = false;
        _error = null;
        _books = const [];
        _authors = const [];
      });
      return;
    }
    final tab = _tab;
    setState(() {
      _query = q;
      _loading = true;
      _error = null;
      // Eski so'rovning "keyingi sahifa"si yo'lda qolgan bo'lsa — uning
      // javobi tashlab yuboriladi, bayroq esa shu yerda tushiriladi.
      _loadingMore = false;
    });
    if (_resultsScroll.hasClients) _resultsScroll.jumpTo(0);

    final res = await sl<SearchCatalogUseCase>()(
      q,
      type: _typeOf(tab),
      limit: _pageSize,
    );
    if (!mounted || id != _requestId) return;

    res.fold(
      (f) => setState(() {
        _loading = false;
        _books = const [];
        _authors = const [];
        _booksHasMore = false;
        _error = f.message;
      }),
      (r) {
        final books = tab == _Tab.authors
            ? const <SearchBookHit>[]
            : r.books.items;
        setState(() {
          _loading = false;
          _error = null;
          _books = books;
          _booksPage = 1;
          _booksHasMore = tab != _Tab.authors && r.books.meta.hasNextPage;
          _authors = tab == _Tab.all || tab == _Tab.authors
              ? r.authors.map(_toAuthor).toList()
              : const [];
          _counts = r.counts;
          _countsQuery = q;
        });
        if (books.isEmpty && r.authors.isEmpty) _loadSuggestions(q);
      },
    );
  }

  /// "Balki shularni qidirgansiz" — server takliflari; bo'sh bo'lsa
  /// ekranda birinchi 3 janr qoladi.
  Future<void> _loadSuggestions(String q) async {
    if (_suggestionsFor == q) return;
    _suggestionsFor = q;
    _suggestions = const [];
    final res = await sl<GetSearchSuggestionsUseCase>()(q);
    if (!mounted || _suggestionsFor != q) return;
    res.fold((_) {}, (list) {
      if (list.isNotEmpty) setState(() => _suggestions = list);
    });
  }

  Future<void> _loadMore() async {
    if (!_booksHasMore || _loading || _loadingMore || _tab == _Tab.authors) {
      return;
    }
    final id = _requestId;
    setState(() => _loadingMore = true);
    final res = await sl<SearchCatalogUseCase>()(
      _query,
      type: _typeOf(_tab),
      page: _booksPage + 1,
      limit: _pageSize,
    );
    if (!mounted || id != _requestId) return;
    res.fold(
      (_) => setState(() => _loadingMore = false),
      (r) => setState(() {
        _loadingMore = false;
        _books = [..._books, ...r.books.items];
        _booksPage += 1;
        _booksHasMore = r.books.meta.hasNextPage;
      }),
    );
  }

  void _onResultsScroll() {
    final pos = _resultsScroll.position;
    if (pos.pixels >= pos.maxScrollExtent - 300) _loadMore();
  }

  // ── O'tishlar ──────────────────────────────────────────────────────────

  DateTime? _lastNavAt;

  /// Ikki marta bosilganda sahifa ikki marta ochilmasin.
  bool _canNavigate() {
    final now = DateTime.now();
    final last = _lastNavAt;
    if (last != null &&
        now.difference(last) < const Duration(milliseconds: 700)) {
      return false;
    }
    _lastNavAt = now;
    return true;
  }

  void _openBook(CatalogBookModel b) {
    if (!_canNavigate()) return;
    _remember(b.title.localize(apiLangFromLocale(context.locale)));
    context.push(AppRoutes.searchedBookDetails, extra: b.id);
  }

  void _openCategory(CategoryModel cat) {
    if (!_canNavigate()) return;
    context.push(
      AppRoutes.bookList,
      extra: BookListArgs(
        title: cat.name.localize(apiLangFromLocale(context.locale)),
        source: BookListSource.category,
        categoryId: cat.id,
      ),
    );
  }

  /// Muallif sahifasi hali yo'q — muallif kitoblari ro'yxati ochiladi.
  void _openAuthor(AuthorModel a) {
    if (!_canNavigate()) return;
    // Faqat yozib (Enter'siz) natijadagi muallif bosilsa ham so'rov tarixga
    // tushsin (kitob bosilganda — kitob nomi, [_openBook]). Kashf etish
    // ekranidagi mashhur muallifda yozilgan matn yo'q — hech narsa yozilmaydi.
    _remember(_controller.text);
    context.push(AppRoutes.authorDetails, extra: a);
  }

  // ── Qurilish ───────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final discover = _isDiscover;
    _builtDiscover = discover;
    // Klaviatura holati faqat PopScope'da o'qiladi — klaviatura animatsiyasida
    // butun sahifa har kadrda qayta qurilmasin.
    return _KeyboardPopScope(
      onBlocked: _focus.unfocus,
      child: GestureDetector(
        onTap: () => FocusScope.of(context).unfocus(),
        child: Scaffold(
          backgroundColor: c.bg,
          resizeToAvoidBottomInset: false,
          body: SafeArea(
            bottom: false,
            child: ResponsiveCenter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _searchBar(context),
                  Expanded(
                    child: discover ? _discover(context) : _results(context),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _searchBar(BuildContext context) {
    final c = context.c;
    final hint = widget.initialFormat == 'AUDIO'
        ? LocaleKeys.v2search_hint_audio.tr()
        : LocaleKeys.v2search_hint.tr();
    return Padding(
      // padding 56 20 8 (56 = status bar 47 + 9).
      padding: const EdgeInsets.fromLTRB(20, 56 - kDesignStatusBar, 20, 8),
      child: Row(
        children: [
          Expanded(
            // Fokus o'zgarganda faqat halqa (Container) qayta quriladi —
            // ichidagi Row `child` sifatida qayta ishlatiladi.
            child: ListenableBuilder(
              listenable: _focus,
              builder: (context, row) => Container(
                constraints: const BoxConstraints(minHeight: 52),
                padding: const EdgeInsets.only(left: 16, right: 12),
                decoration: BoxDecoration(
                  color: c.surfaceSunken,
                  borderRadius: BorderRadius.circular(14),
                ),
                // inset 2px primary halqa — o'lchamni o'zgartirmaydi. Fokussiz
                // ham (shaffof) turadi: `null` bo'lsa Container ichki daraxtni
                // o'zgartirib, TextField qayta yaratilardi va klaviatura ulanishi
                // uzilardi — avtofokusda yozilgan harflar maydonga tushmasdi.
                foregroundDecoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: _focus.hasFocus ? c.primary : Colors.transparent,
                    width: 2,
                  ),
                ),
                child: row,
              ),
              child: Row(
                children: [
                  AppIcon(AppIcons.search, size: 22, color: c.inkSoft),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: _controller,
                      focusNode: _focus,
                      autofocus: true,
                      textInputAction: TextInputAction.search,
                      onChanged: _onChanged,
                      onSubmitted: _submit,
                      cursorColor: c.primary,
                      cursorWidth: 2,
                      cursorHeight: 20,
                      style: v2Text(16, 22, color: c.ink),
                      decoration: InputDecoration(
                        isCollapsed: true,
                        border: InputBorder.none,
                        hintText: hint,
                        hintMaxLines: 1,
                        hintStyle: v2Text(16, 22, color: c.inkMuted),
                      ),
                    ),
                  ),
                  // Tozalash tugmasi — faqat matn bor/yo'qligi o'zgarganda.
                  ValueListenableBuilder<TextEditingValue>(
                    valueListenable: _controller,
                    builder: (context, value, _) {
                      if (value.text.isEmpty) return const SizedBox.shrink();
                      return Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const SizedBox(width: 10),
                          Semantics(
                            button: true,
                            label: LocaleKeys.v2search_clear_a11y.tr(),
                            excludeSemantics: true,
                            child: GestureDetector(
                              onTap: _clear,
                              child: Container(
                                width: 28,
                                height: 28,
                                decoration: BoxDecoration(
                                  color: c.divider,
                                  shape: BoxShape.circle,
                                ),
                                alignment: Alignment.center,
                                child: AppIcon(
                                  SearchIcons.close,
                                  size: 14,
                                  strokeWidth: 2.6,
                                  color: c.surface,
                                ),
                              ),
                            ),
                          ),
                        ],
                      );
                    },
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(width: 10),
          Semantics(
            button: true,
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => context.pop(),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 44),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: Center(
                    widthFactor: 1,
                    child: Text(
                      LocaleKeys.v2search_cancel.tr(),
                      style: v2Text(
                        15,
                        v2Normal(15),
                        weight: FontWeight.w600,
                        color: c.primary,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  // ── V2SearchRecent ─────────────────────────────────────────────────────

  Widget _discover(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    final h2 = v2Text(17, 26, weight: FontWeight.w700, color: c.ink);
    final children = <Widget>[
      if (_recent.isNotEmpty)
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      LocaleKeys.v2search_recent_title.tr(),
                      style: h2,
                    ),
                  ),
                  Semantics(
                    button: true,
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: _clearRecent,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(minHeight: 36),
                        child: Center(
                          widthFactor: 1,
                          child: Text(
                            LocaleKeys.v2search_recent_clear.tr(),
                            style: v2Text(
                              14,
                              v2Normal(14),
                              weight: FontWeight.w600,
                              color: c.primary,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              for (final q in _recent)
                InkWell(
                  onTap: () => _useQuery(q),
                  child: Container(
                    constraints: const BoxConstraints(minHeight: 48),
                    decoration: BoxDecoration(
                      border: Border(bottom: BorderSide(color: c.outline)),
                    ),
                    child: Row(
                      children: [
                        AppIcon(
                          SearchIcons.history,
                          size: 20,
                          color: c.inkMuted,
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            q,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: v2Text(16, 22, color: c.ink),
                          ),
                        ),
                        const SizedBox(width: 12),
                        V2RoundButton(
                          icon: SearchIcons.close,
                          tooltip: LocaleKeys.v2search_remove_a11y.tr(),
                          size: 36,
                          iconSize: 18,
                          background: Colors.transparent,
                          foreground: c.inkMuted,
                          onTap: () => _forget(q),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      if (_discoverLoading && _categories.isEmpty) _discoverSkeleton(),
      if (_categories.isNotEmpty)
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 22, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(LocaleKeys.v2search_genres_title.tr(), style: h2),
              const SizedBox(height: 12),
              for (var i = 0; i < _categories.length; i += 2) ...[
                if (i > 0) const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(child: _genreTile(_categories[i], lang)),
                    const SizedBox(width: 10),
                    Expanded(
                      child: i + 1 < _categories.length
                          ? _genreTile(_categories[i + 1], lang)
                          : const SizedBox.shrink(),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      if (_popularAuthors.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(top: 22),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: Text(LocaleKeys.v2search_authors_title.tr(), style: h2),
              ),
              const SizedBox(height: 12),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (var i = 0; i < _popularAuthors.length; i++) ...[
                      if (i > 0) const SizedBox(width: 14),
                      _popularAuthor(_popularAuthors[i], i, lang),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
    ];
    return _KeyboardPadded(
      builder: (context, padding) =>
          ListView(padding: padding, children: children),
    );
  }

  /// Janrlar (2×2 plitka) va ommabop mualliflar qatori shaklidagi skelet —
  /// haqiqiy blok bilan bir xil o'lcham, kelganda joy sakramaydi.
  Widget _discoverSkeleton() => V2Shimmer(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 22, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SkBox(width: 90, height: 18),
              const SizedBox(height: 16),
              for (var r = 0; r < 2; r++) ...[
                if (r > 0) const SizedBox(height: 10),
                const Row(
                  children: [
                    Expanded(child: SkBox(height: 56, radius: 14)),
                    SizedBox(width: 10),
                    Expanded(child: SkBox(height: 56, radius: 14)),
                  ],
                ),
              ],
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 26, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SkBox(width: 150, height: 18),
              const SizedBox(height: 16),
              Row(
                children: [
                  for (var i = 0; i < 4; i++) ...[
                    if (i > 0) const SizedBox(width: 14),
                    const Column(
                      children: [
                        SkBox(width: 56, height: 56, radius: 28),
                        SizedBox(height: 8),
                        SkBox(width: 56, height: 10),
                      ],
                    ),
                  ],
                ],
              ),
            ],
          ),
        ),
      ],
    ),
  );

  Widget _genreTile(CategoryModel cat, String lang) {
    final c = context.c;
    return Material(
      color: c.surfaceSunken,
      borderRadius: BorderRadius.circular(14),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => _openCategory(cat),
        child: Container(
          constraints: const BoxConstraints(minHeight: 56),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  cat.name.localize(lang),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: v2Text(
                    15,
                    v2Normal(15),
                    weight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
              ),
              if (cat.bookCount != null) ...[
                const SizedBox(width: 8),
                Text(
                  LocaleKeys.v2search_genre_count.tr(
                    args: ['${cat.bookCount}'],
                  ),
                  style: v2Text(12, 18, color: c.inkSoft),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _popularAuthor(AuthorModel a, int index, String lang) {
    final c = context.c;
    final name = a.name.localize(lang);
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => _openAuthor(a),
      child: SizedBox(
        width: 76,
        child: Column(
          children: [
            _AuthorAvatar(author: a, name: name, index: index, size: 64),
            const SizedBox(height: 6),
            Text(
              name,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
              style: v2Text(12, 15, weight: FontWeight.w600, color: c.ink),
            ),
          ],
        ),
      ),
    );
  }

  // ── V2SearchResults / V2SearchEmpty ────────────────────────────────────

  Widget _results(BuildContext context) {
    final c = context.c;
    final showAuthors = _tab == _Tab.all || _tab == _Tab.authors;
    final authors = showAuthors ? _authors : const <AuthorModel>[];
    final books = _tab == _Tab.authors ? const <SearchBookHit>[] : _books;
    // Server sanoqlari: `all` — kitoblar, mualliflar alohida.
    final counts = _countsQuery == _query ? _counts : null;
    final count = switch (_tab) {
      _Tab.authors => counts?.authors ?? _authors.length,
      _Tab.all =>
        (counts?.all ?? books.length) + (counts?.authors ?? _authors.length),
      _Tab.ebook => counts?.ebook ?? books.length,
      _Tab.audio => counts?.audio ?? books.length,
    };
    final allLabel = counts != null
        ? LocaleKeys.v2search_tab_all_count.tr(
            args: ['${counts.all + counts.authors}'],
          )
        : LocaleKeys.v2search_tab_all.tr();
    final settled = !_loading && _query.isNotEmpty;
    final empty = settled && _error == null && authors.isEmpty && books.isEmpty;
    var bookRows = 0;

    final children = <Widget>[
      V2ChipRow(
        padding: const EdgeInsets.fromLTRB(20, 6, 20, 4),
        children: [
          V2FilterChip(
            label: allLabel,
            selected: _tab == _Tab.all,
            onTap: () => _selectTab(_Tab.all),
          ),
          V2FilterChip(
            label: LocaleKeys.v2search_tab_ebook.tr(),
            selected: _tab == _Tab.ebook,
            onTap: () => _selectTab(_Tab.ebook),
          ),
          V2FilterChip(
            label: LocaleKeys.v2search_tab_audio.tr(),
            selected: _tab == _Tab.audio,
            onTap: () => _selectTab(_Tab.audio),
          ),
          V2FilterChip(
            label: LocaleKeys.v2search_tab_authors.tr(),
            selected: _tab == _Tab.authors,
            onTap: () => _selectTab(_Tab.authors),
          ),
        ],
      ),
    ];

    if (!settled) {
      children.add(
        V2Shimmer(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 20, 0),
            child: Column(
              children: [for (var i = 0; i < 4; i++) const _ResultSkeleton()],
            ),
          ),
        ),
      );
    } else if (_error != null) {
      children.add(
        Padding(
          padding: const EdgeInsets.fromLTRB(32, 48, 32, 0),
          child: Column(
            children: [
              Text(
                _error!.isEmpty ? LocaleKeys.v2search_error.tr() : _error!,
                textAlign: TextAlign.center,
                style: v2Text(15, 21, color: c.inkSoft),
              ),
              const SizedBox(height: 16),
              AppButton.soft(
                label: LocaleKeys.v2search_retry.tr(),
                onPressed: _search,
                expand: false,
              ),
            ],
          ),
        ),
      );
    } else if (empty) {
      children.addAll(_emptyState(context));
    } else {
      children.add(
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 4),
          child: Text(
            LocaleKeys.v2search_results_count.tr(args: ['$count']),
            style: v2Text(13, 18, color: c.inkSoft),
          ),
        ),
      );
      final shownAuthors = _tab == _Tab.all ? authors.take(1) : authors;
      for (final a in shownAuthors) {
        children.add(
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
            child: _AuthorCard(author: a, onTap: () => _openAuthor(a)),
          ),
        );
      }
      if (books.isNotEmpty) {
        bookRows = books.length + (_booksHasMore || _loadingMore ? 1 : 0);
      }
    }

    // Kitoblar ro'yxati sahifalab o'sadi — faqat ko'rinayotgan qatorlar
    // quriladi (oldin hammasi bitta Column'da edi).
    final query = _query;
    final head = children.length;
    return _KeyboardPadded(
      builder: (context, padding) => ListView.builder(
        controller: _resultsScroll,
        padding: padding,
        itemCount: head + bookRows,
        itemBuilder: (context, i) {
          if (i < head) return children[i];
          final j = i - head;
          return Padding(
            padding: EdgeInsets.fromLTRB(20, j == 0 ? 4 : 0, 20, 0),
            child: j < books.length
                ? _BookResult(
                    book: books[j].book,
                    match: books[j].match,
                    query: query,
                    onTap: () => _openBook(books[j].book),
                  )
                : const V2Shimmer(child: _ResultSkeleton()),
          );
        },
      ),
    );
  }

  List<Widget> _emptyState(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    // Server takliflari (`GET /search/suggestions`); bo'lmasa — birinchi
    // 3 janr.
    final server = _suggestionsFor == _query
        ? _suggestions
        : const <SearchSuggestionModel>[];
    final suggestions = <(String, VoidCallback)>[
      if (server.isNotEmpty)
        for (final s in server)
          (
            s.label.localize(lang),
            s.isCategory
                ? () => _openCategory(CategoryModel(id: s.id!, name: s.label))
                : () => _useQuery(s.label.localize(lang)),
          )
      else
        for (final cat in _categories.take(3))
          (cat.name.localize(lang), () => _openCategory(cat)),
    ];
    return [
      Padding(
        padding: const EdgeInsets.fromLTRB(32, 36, 32, 0),
        child: Column(
          children: [
            Image.asset(
              'assets/images/mascots/mascot1.png',
              width: 150,
              height: 150,
              // 1076×1263 PNG — ko'rinadigan o'lchamda dekod qilinadi
              // (contain'da balandlik cheklaydi).
              cacheHeight: (150 * MediaQuery.devicePixelRatioOf(context))
                  .round(),
              fit: BoxFit.contain,
            ),
            const SizedBox(height: 10),
            Text(
              LocaleKeys.v2search_empty_title.tr(),
              textAlign: TextAlign.center,
              style: v2Text(22, 28, weight: FontWeight.w700, color: c.ink),
            ),
            const SizedBox(height: 10),
            Text(
              LocaleKeys.v2search_empty_body.tr(args: [_query]),
              textAlign: TextAlign.center,
              style: v2Text(15, 21, color: c.inkSoft),
            ),
          ],
        ),
      ),
      if (suggestions.isNotEmpty)
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 22, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                LocaleKeys.v2search_suggestions_title.tr(),
                style: v2Text(
                  11,
                  14,
                  weight: FontWeight.w700,
                  letterSpacing: .55,
                  color: c.inkMuted,
                ),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final (label, onTap) in suggestions)
                    V2FilterChip(label: label, selected: false, onTap: onTap),
                ],
              ),
            ],
          ),
        ),
    ];
  }
}

// ── Kichik qismlar ──────────────────────────────────────────────────────────

/// Klaviatura ochiq bo'lsa "orqaga" avval klaviaturani yopadi. `viewInsets`
/// ga faqat shu widget bog'lanadi — [child] qayta qurilmaydi.
class _KeyboardPopScope extends StatelessWidget {
  const _KeyboardPopScope({required this.onBlocked, required this.child});

  final VoidCallback onBlocked;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final keyboard = MediaQuery.viewInsetsOf(context).bottom > 0;
    return PopScope<Object?>(
      canPop: !keyboard,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) onBlocked();
      },
      child: child,
    );
  }
}

/// Ro'yxatning pastki bo'shlig'i (klaviatura + tizim paneli + 20). Klaviatura
/// animatsiyasida faqat ro'yxat vidjeti yangilanadi, sahifa emas.
class _KeyboardPadded extends StatelessWidget {
  const _KeyboardPadded({required this.builder});

  final Widget Function(BuildContext context, EdgeInsets padding) builder;

  @override
  Widget build(BuildContext context) {
    return builder(
      context,
      EdgeInsets.only(
        bottom:
            MediaQuery.viewInsetsOf(context).bottom +
            MediaQuery.paddingOf(context).bottom +
            20,
      ),
    );
  }
}

/// Muallif avatari: rasm bo'lsa — rasm, aks holda bosh harflar (dizayndagi
/// 4 xil rang juftligi, ikki rejimda ham bir xil).
class _AuthorAvatar extends StatelessWidget {
  const _AuthorAvatar({
    required this.author,
    required this.name,
    required this.index,
    required this.size,
  });

  final AuthorModel author;
  final String name;
  final int index;
  final double size;

  static final List<(Color, Color)> _palette = [
    (AppPalette.light.primarySoft, AppPalette.light.primaryStrong),
    (AppPalette.light.accentSoft, AppPalette.light.accentStrong),
    (AppPalette.light.successSoft, AppPalette.light.successStrong),
    (const Color(0xFFF1ECFB), AppPalette.light.save),
  ];

  static String initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty);
    final letters = parts.take(2).map((p) => p.characters.first).join();
    return letters.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = _palette[index % _palette.length];
    final photo = author.photoUrl?.trim() ?? '';
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
      clipBehavior: Clip.antiAlias,
      alignment: Alignment.center,
      child: photo.startsWith('http')
          ? V2Cover(
              url: photo,
              width: size,
              height: size,
              radius: 999,
              shadow: false,
            )
          : Text(
              initials(name),
              style: v2Text(
                size * 20 / 64,
                v2Normal(size * 20 / 64),
                weight: FontWeight.w800,
                color: fg,
              ),
            ),
    );
  }
}

class _AuthorCard extends StatelessWidget {
  const _AuthorCard({required this.author, required this.onTap});

  final AuthorModel author;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final name = author.name.localize(apiLangFromLocale(context.locale));
    return Material(
      color: c.surfaceSunken,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              // Dizayndagi muallif kartasi — binafsha juftlik.
              _AuthorAvatar(author: author, name: name, index: 3, size: 56),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      LocaleKeys.v2search_author_label.tr(),
                      style: v2Text(
                        11,
                        14,
                        weight: FontWeight.w700,
                        letterSpacing: .55,
                        color: c.inkMuted,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: v2Text(
                        16,
                        v2Normal(16),
                        weight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              AppIcon(SearchIcons.chevron, size: 20, color: c.inkMuted),
            ],
          ),
        ),
      ),
    );
  }
}

class _BookResult extends StatelessWidget {
  const _BookResult({
    required this.book,
    required this.match,
    required this.query,
    required this.onTap,
  });

  final CatalogBookModel book;

  /// Server aniqlagan moslik (`GET /search` → `match`); `null` bo'lsa
  /// ilova o'zi qidiradi.
  final SearchMatch? match;
  final String query;
  final VoidCallback onTap;

  static final RegExp _space = RegExp(r'\s');
  static final RegExp _punct = RegExp(r'[.,;:!?«»"()]');

  /// Tavsifdagi moslik atrofidagi so'z(lar) — "Tavsifda: «binafsha gul»".
  static String? descriptionMatch(String description, String query) {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return null;
    final lower = description.toLowerCase();
    final i = lower.indexOf(q);
    if (i < 0) return null;
    var start = i;
    while (start > 0 && !_space.hasMatch(description[start - 1])) {
      start--;
    }
    var end = i + q.length;
    // Moslik tugagan so'zni va keyingi bitta so'zni olamiz.
    var words = 0;
    while (end < description.length) {
      final ch = description[end];
      if (_space.hasMatch(ch)) {
        words++;
        if (words > 1) break;
      } else if (_punct.hasMatch(ch)) {
        break;
      }
      end++;
    }
    final snippet = description.substring(start, math.min(end, start + 32));
    return snippet.trim();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    final title = book.title.localize(lang);
    final q = query.trim();
    final ranges = _titleRanges(title, q);

    String kind = _formats();
    if (ranges.isEmpty) {
      final m = match;
      final snippet = m != null && m.inDescription ? m.snippet : null;
      final String? found;
      if (snippet != null) {
        // Server parchasi uzun bo'lishi mumkin — moslik atrofini qisqartiramiz.
        found = descriptionMatch(snippet, q) ?? snippet;
      } else if (m == null) {
        found = descriptionMatch(book.description?.localize(lang) ?? '', q);
      } else {
        found = null;
      }
      if (found != null) {
        kind = LocaleKeys.v2search_in_description.tr(args: [found]);
      }
    }

    final titleStyle = v2Text(16, 21, weight: FontWeight.w600, color: c.ink);
    final hl = TextStyle(
      color: c.primary,
      fontWeight: FontWeight.w800,
      backgroundColor: c.primarySoft,
    );
    final titleSpan = ranges.isEmpty
        ? TextSpan(text: title, style: titleStyle)
        : TextSpan(style: titleStyle, children: _highlight(title, ranges, hl));

    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: BoxDecoration(
          border: Border(bottom: BorderSide(color: c.outline)),
        ),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Align(
                alignment: Alignment.topLeft,
                child: SizedBox(
                  width: 64,
                  height: 96,
                  child: Stack(
                    children: [
                      V2Cover(
                        url: book.coverUrl,
                        width: 64,
                        height: 96,
                        radius: 8,
                      ),
                      if (book.hasAudio)
                        Positioned(
                          left: 4,
                          bottom: 4,
                          child: Container(
                            width: 24,
                            height: 24,
                            decoration: BoxDecoration(
                              color: c.primaryStrong,
                              shape: BoxShape.circle,
                            ),
                            alignment: Alignment.center,
                            child: const AppIcon(
                              SearchIcons.headphones,
                              size: 14,
                              color: Colors.white,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text.rich(
                        titleSpan,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        book.authorNames(lang),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: v2Text(13, 18, color: c.inkSoft),
                      ),
                      const Spacer(),
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          if (book.avgRating > 0) ...[
                            AppIcon(SearchIcons.star, size: 14, color: c.gold),
                            const SizedBox(width: 3),
                            Text(
                              formatRating(book.avgRating),
                              style: v2Text(
                                12,
                                v2Normal(12),
                                weight: FontWeight.w700,
                                color: c.ink,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              '·',
                              style: v2Text(12, v2Normal(12), color: c.inkSoft),
                            ),
                            const SizedBox(width: 8),
                          ],
                          Expanded(
                            child: Text(
                              kind,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: v2Text(12, v2Normal(12), color: c.inkSoft),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Nomdagi ajratiladigan oraliqlar: server `match.ranges` (nomga mos
  /// kelsa), aks holda so'rovning birinchi uchrashi.
  List<(int, int)> _titleRanges(String title, String q) {
    final m = match;
    // Server `ranges` faqat so'ralgan tildagi sarlavha uchun beradi (boshqa
    // tildagi moslikda `[]`) — kirill so'rov lotin sarlavhada ham to'g'ri.
    if (m != null && m.inTitle && m.ranges.isNotEmpty) {
      final valid = [
        for (final r in m.ranges)
          if (r.$1 >= 0 && r.$2 <= title.length) r,
      ]..sort((a, b) => a.$1.compareTo(b.$1));
      final merged = <(int, int)>[];
      for (final r in valid) {
        if (merged.isNotEmpty && r.$1 < merged.last.$2) continue;
        merged.add(r);
      }
      if (merged.isNotEmpty) return merged;
    }
    if (q.isEmpty) return const [];
    final at = title.toLowerCase().indexOf(q.toLowerCase());
    return at < 0 ? const [] : [(at, at + q.length)];
  }

  static List<TextSpan> _highlight(
    String text,
    List<(int, int)> ranges,
    TextStyle style,
  ) {
    final spans = <TextSpan>[];
    var at = 0;
    for (final (start, end) in ranges) {
      if (start > at) spans.add(TextSpan(text: text.substring(at, start)));
      spans.add(TextSpan(text: text.substring(start, end), style: style));
      at = end;
    }
    if (at < text.length) spans.add(TextSpan(text: text.substring(at)));
    return spans;
  }

  String _formats() {
    final parts = [
      if (book.hasEbook) LocaleKeys.v2search_kind_ebook.tr(),
      if (book.hasAudio) LocaleKeys.v2search_kind_audio.tr(),
    ];
    return parts.join(' · ');
  }
}

class _ResultSkeleton extends StatelessWidget {
  const _ResultSkeleton();

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.symmetric(vertical: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SkBox(width: 64, height: 96, radius: 8),
          SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(height: 4),
                SkBox(width: 180, height: 14),
                SizedBox(height: 10),
                SkBox(width: 120, height: 12),
                SizedBox(height: 34),
                SkBox(width: 90, height: 10),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
