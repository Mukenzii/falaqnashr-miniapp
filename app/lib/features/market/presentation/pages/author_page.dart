import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/guest_login_sheet.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/author_model.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../catalog/domain/usecases/authors_usecases.dart';
import '../../../catalog/domain/usecases/books_usecases.dart';
import '../../../catalog/domain/usecases/catalog_extras_usecases.dart';
import '../../../catalog/domain/usecases/catalog_params.dart';
import '../v2_icons.dart';
import '../widgets/v2/book_v2_atoms.dart';
import '../widgets/v2/book_v2_sections.dart';

/// V2Author — muallif sahifasi.
///
/// Backendda: `GET /authors/:id` (ism, bio, rasm + statistika: kitob/audio
/// soni, o'rtacha baho, o'quvchi, kuzatuvchi, `isFollowedByMe`) +
/// `GET /books?authorId=`; kuzatish — `POST/DELETE /authors/:id/follow`
/// (BACKEND_API §3.23). Statistika kelmasa (eski server) — baho va sharhlar
/// soni kitoblardan hisoblanadi, "Kuzatish" ko'rsatilmaydi.
class AuthorPage extends StatefulWidget {
  const AuthorPage({super.key, this.authorId, this.initial});

  final String? authorId;
  final AuthorModel? initial;

  @override
  State<AuthorPage> createState() => _AuthorPageState();
}

class _AuthorPageState extends State<AuthorPage> {
  static const int _limit = 50;

  final ScrollController _scroll = ScrollController();
  final ValueNotifier<double> _titleT = ValueNotifier(0);

  AuthorModel? _author;
  bool _authorFailed = false;

  final List<CatalogBookModel> _books = [];
  int _total = 0;
  int _page = 1;
  bool _hasMore = false;
  bool _loadingBooks = true;
  bool _booksFailed = false;
  bool _loadingMore = false;
  int? _audioTotal;
  bool _followBusy = false;

  bool get _isAuthenticated =>
      sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;

  String? get _id => widget.authorId ?? widget.initial?.id;

  @override
  void initState() {
    super.initState();
    _author = widget.initial;
    _scroll.addListener(_onScroll);
    _load();
  }

  @override
  void dispose() {
    _scroll.removeListener(_onScroll);
    _scroll.dispose();
    _titleT.dispose();
    super.dispose();
  }

  void _onScroll() {
    final t = ((_scroll.offset - 140) / 40).clamp(0.0, 1.0);
    if ((t - _titleT.value).abs() > .02 || t == 0 || t == 1) _titleT.value = t;
    if (_hasMore &&
        !_loadingMore &&
        _scroll.position.pixels >= _scroll.position.maxScrollExtent - 300) {
      _loadMore();
    }
  }

  void _load() {
    final id = _id;
    if (id == null || id.isEmpty) {
      setState(() {
        _authorFailed = true;
        _loadingBooks = false;
      });
      return;
    }
    _loadAuthor(id);
    _loadBooks(id);
  }

  Future<void> _loadAuthor(String id) async {
    final res = await sl<GetAuthorUseCase>()(id);
    if (!mounted) return;
    res.fold(
      (_) {
        setState(() => _authorFailed = _author == null);
        _loadAudioCount(id);
      },
      (a) {
        setState(() {
          _author = a;
          _authorFailed = false;
        });
        // Eski server `audioBookCount` bermasa — `format=AUDIO` filtri.
        if (a.audioBookCount == null) _loadAudioCount(id);
      },
    );
  }

  /// "Kuzatish" / "Kuzatilmoqda" — optimistik, xatoda qaytariladi.
  Future<void> _toggleFollow() async {
    final author = _author;
    if (author == null || _followBusy) return;
    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }
    final follow = !(author.isFollowedByMe ?? false);
    final before = author;
    final count = author.followersCount ?? 0;
    setState(() {
      _followBusy = true;
      _author = author.copyWithFollow(
        isFollowedByMe: follow,
        followersCount: (count + (follow ? 1 : -1)).clamp(0, 1 << 31).toInt(),
      );
    });
    final res = await sl<SetAuthorFollowUseCase>()(author.id, follow: follow);
    if (!mounted) return;
    res.fold(
      (f) {
        setState(() {
          _followBusy = false;
          _author = before;
        });
        AppToast.showError(context, message: f.message);
      },
      (r) => setState(() {
        _followBusy = false;
        _author = (_author ?? before).copyWithFollow(
          isFollowedByMe: r.isFollowedByMe,
          followersCount: r.followersCount,
        );
      }),
    );
  }

  /// Ro'yxat avlodi: har qayta yuklashda (`_loadBooks`) oshadi — yo'lda
  /// qolgan "keyingi sahifa" javobi yangi ro'yxatga qo'shilib, kitoblar
  /// takrorlanmasin.
  int _booksGen = 0;

  Future<void> _loadBooks(String id) async {
    final gen = ++_booksGen;
    // Eskirgan "keyingi sahifa" bayrog'ini tushiramiz (u qaytib tushirmaydi).
    _loadingMore = false;
    setState(() {
      _loadingBooks = true;
      _booksFailed = false;
    });
    final res = await sl<GetBooksUseCase>()(
      BooksQueryParams(authorId: id, page: 1, limit: _limit),
    );
    if (!mounted || gen != _booksGen) return;
    res.fold(
      (_) => setState(() {
        _loadingBooks = false;
        _booksFailed = true;
      }),
      (page) {
        setState(() {
          _books
            ..clear()
            ..addAll(page.items);
          _total = page.meta.total;
          _page = 1;
          _hasMore = page.meta.hasNextPage;
          _loadingBooks = false;
        });
      },
    );
  }

  Future<void> _loadMore() async {
    final id = _id;
    if (id == null) return;
    final gen = _booksGen;
    _loadingMore = true;
    final next = _page + 1;
    final res = await sl<GetBooksUseCase>()(
      BooksQueryParams(authorId: id, page: next, limit: _limit),
    );
    if (gen != _booksGen) return; // "Qayta urinish" — eskirgan sahifa
    _loadingMore = false;
    if (!mounted) return;
    res.fold((_) {}, (page) {
      setState(() {
        _books.addAll(page.items);
        _page = next;
        _hasMore = page.meta.hasNextPage;
      });
    });
  }

  /// "2 ta audio" — `audioBookCount` (B) o'rniga `format=AUDIO` filtri.
  Future<void> _loadAudioCount(String id) async {
    final res = await sl<GetBooksUseCase>()(
      BooksQueryParams(authorId: id, format: 'AUDIO', limit: 1),
    );
    if (!mounted) return;
    res.fold((_) {}, (page) => setState(() => _audioTotal = page.meta.total));
  }

  /// Ikki marta tez bosilsa kitob sahifasi ikki marta ochilmasin: ochilgan
  /// sahifa yopilguncha qayta push qilinmaydi.
  bool _navigating = false;

  Future<void> _openBook(CatalogBookModel book) async {
    if (_navigating) return;
    _navigating = true;
    try {
      await context.push(AppRoutes.bookDetails, extra: book.id);
    } finally {
      _navigating = false;
    }
  }

  void _back() {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go(AppRoutes.main);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    final author = _author;
    final name = author?.name.localize(lang) ?? '';

    Widget body;
    if (author == null && _authorFailed) {
      body = Center(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                LocaleKeys.v2author_load_error.tr(),
                textAlign: TextAlign.center,
                style: v2Cap(c, size: 15),
              ),
              if (_id != null) ...[
                const SizedBox(height: 16),
                AppButton.soft(
                  label: LocaleKeys.v2book_retry.tr(),
                  expand: false,
                  onPressed: () {
                    setState(() => _authorFailed = false);
                    _load();
                  },
                ),
              ],
            ],
          ),
        ),
      );
    } else if (author == null) {
      body = Center(child: CircularProgressIndicator(color: c.primary));
    } else {
      body = _content(author, name, lang);
    }

    return Scaffold(
      backgroundColor: c.bg,
      body: Column(
        children: [
          ValueListenableBuilder<double>(
            valueListenable: _titleT,
            builder: (context, t, _) => V2PageHeader(
              onLeading: _back,
              title: name,
              titleOpacity: t,
            ),
          ),
          Expanded(child: body),
        ],
      ),
    );
  }

  Widget _content(AuthorModel author, String name, String lang) {
    final c = context.c;
    final bio = author.bio?.localize(lang).trim() ?? '';

    // O'rtacha baho va sharhlar soni — kitoblardan (sharhlar soni bo'yicha
    // tortilgan o'rtacha).
    var reviews = 0;
    var weighted = 0.0;
    for (final b in _books) {
      if (b.reviewCount <= 0) continue;
      reviews += b.reviewCount;
      weighted += b.avgRating * b.reviewCount;
    }

    final booksN = author.bookCount ?? _total;
    final audioN = author.audioBookCount ?? _audioTotal ?? 0;
    final meta = <String>[
      LocaleKeys.v2author_role.tr(),
      if (booksN > 0) LocaleKeys.v2author_books_n.plural(booksN),
      if (audioN > 0) LocaleKeys.v2author_audio_n.plural(audioN),
    ].join(' · ');

    // Server statistikasi: "4.6 o'rtacha baho · 2.4k o'quvchi · 1.1k
    // kuzatuvchi". Bo'lmasa — kitoblardan hisoblangan baho va sharhlar.
    final stats = author.hasStats
        ? <BookStat>[
            if ((author.avgRating ?? 0) > 0)
              BookStat(
                value: v2Rating(author.avgRating!),
                label: LocaleKeys.v2author_avg_rating.tr(),
              ),
            BookStat(
              value: _compact(author.readersCount ?? 0),
              label: LocaleKeys.v2author_readers.tr(),
            ),
            BookStat(
              value: _compact(author.followersCount ?? 0),
              label: LocaleKeys.v2author_followers.tr(),
            ),
          ]
        : <BookStat>[
            if (reviews > 0) ...[
              BookStat(
                value: v2Rating(weighted / reviews),
                label: LocaleKeys.v2author_avg_rating.tr(),
              ),
              BookStat(
                value: '$reviews',
                label: LocaleKeys.v2author_reviews.tr(),
              ),
            ],
          ];
    final following = author.isFollowedByMe ?? false;

    final head = <Widget>[
      Padding(
        padding: const EdgeInsets.fromLTRB(24, 4, 24, 0),
        child: Column(
          children: [
            V2Avatar(
              name: name,
              size: 104,
              photoUrl: author.photoUrl,
              background: c.primarySoft,
              foreground: c.primary,
              fontSize: 34,
            ),
            const SizedBox(height: 14),
            Text(
              name,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 24,
                height: 30 / 24,
                fontWeight: FontWeight.w800,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 8),
            Text(meta, textAlign: TextAlign.center, style: v2Cap(c, size: 14)),
            if (author.hasStats) ...[
              const SizedBox(height: 14),
              following
                  ? AppButton.soft(
                      label: LocaleKeys.v2author_following.tr(),
                      icon: V2Icons.check,
                      expand: false,
                      onPressed: _toggleFollow,
                    )
                  : AppButton(
                      label: LocaleKeys.v2author_follow.tr(),
                      icon: V2Icons.plus,
                      expand: false,
                      onPressed: _toggleFollow,
                    ),
            ],
          ],
        ),
      ),
      if (stats.isNotEmpty)
        BookStatsGrid(
          topMargin: 20,
          valueSize: 16,
          labelGap: 0,
          stats: stats,
        ),
      if (bio.isNotEmpty)
        BookAboutSection(
          title: LocaleKeys.v2author_about.tr(),
          text: bio,
          topPadding: 22,
          gap: 8,
        ),
      Padding(
        padding: const EdgeInsets.fromLTRB(20, 22, 20, 0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            V2SectionTitle(title: LocaleKeys.v2author_books.tr()),
            const SizedBox(height: 4),
            if (_loadingBooks)
              Padding(
                padding: const EdgeInsets.all(24),
                child: Center(
                  child: CircularProgressIndicator(color: c.primary),
                ),
              )
            else if (_books.isEmpty && _booksFailed && _id != null)
              // Kitoblar yuklanmadi — "kitob yo'q" emas, qayta urinish.
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 16),
                child: Column(
                  children: [
                    Text(
                      LocaleKeys.v2home_error.tr(),
                      textAlign: TextAlign.center,
                      style: v2Cap(c, size: 14),
                    ),
                    const SizedBox(height: 12),
                    AppButton.soft(
                      label: LocaleKeys.v2book_retry.tr(),
                      expand: false,
                      onPressed: () => _loadBooks(_id!),
                    ),
                  ],
                ),
              )
            else if (_books.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 16),
                child: Text(
                  LocaleKeys.v2author_no_books.tr(),
                  style: v2Cap(c, size: 14),
                ),
              ),
          ],
        ),
      ),
    ];

    // Kitob qatorlari (sahifalab o'sadi) — faqat ko'rinayotganlari quriladi.
    final rows = _loadingBooks ? 0 : _books.length;
    return ListView.builder(
      controller: _scroll,
      padding: EdgeInsets.only(
        bottom: 24 + MediaQuery.viewPaddingOf(context).bottom,
      ),
      itemCount: head.length + rows,
      itemBuilder: (context, i) {
        if (i < head.length) return head[i];
        final b = _books[i - head.length];
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: _AuthorBookRow(book: b, lang: lang, onTap: () => _openBook(b)),
        );
      },
    );
  }
}

/// 950 → "950", 2400 → "2.4k", 1100000 → "1.1M".
String _compact(int n) {
  String one(double v) {
    final s = v.toStringAsFixed(1);
    return s.endsWith('.0') ? s.substring(0, s.length - 2) : s;
  }

  if (n < 1000) return '$n';
  if (n < 1000000) return '${one(n / 1000)}k';
  return '${one(n / 1000000)}M';
}

/// Kitob qatori (`padding:12px 0; gap:14; border-bottom outline`).
class _AuthorBookRow extends StatelessWidget {
  const _AuthorBookRow({
    required this.book,
    required this.lang,
    required this.onTap,
  });

  final CatalogBookModel book;
  final String lang;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final formats = [
      if (book.hasEbook) LocaleKeys.v2author_fmt_ebook.tr(),
      if (book.hasAudio) LocaleKeys.v2author_fmt_audio.tr(),
    ].join(' · ');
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
                child: V2Cover(
                  url: book.coverUrl,
                  width: 64,
                  height: 96,
                  radius: 8,
                  shadow: AppShadows.card(c.isDark),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      book.title.localize(lang),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 16,
                        height: 21 / 16,
                        fontWeight: FontWeight.w600,
                        color: c.ink,
                      ),
                    ),
                    if (formats.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(formats, style: v2Cap(c)),
                    ],
                    const Spacer(),
                    if (book.reviewCount > 0)
                      Row(
                        children: [
                          AppIcon(V2Icons.star, size: 14, color: c.gold),
                          const SizedBox(width: 3),
                          Text(
                            v2Rating(book.avgRating),
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: c.ink,
                            ),
                          ),
                        ],
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
