import 'dart:async';
import 'dart:math' as math;

import 'package:dartz/dartz.dart' show Either;
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/constants/share_links.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/services/audio_player_service.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/confirm_delete_download_dialog.dart';
import '../../../../core/widgets/guest_login_sheet.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/book_extras_models.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../catalog/domain/usecases/books_usecases.dart';
import '../../../catalog/domain/usecases/catalog_extras_usecases.dart';
import '../../../catalog/domain/usecases/catalog_params.dart';
import '../../../catalog/presentation/bloc/book_details_bloc.dart';
import '../../../catalog/presentation/bloc/reviews_bloc.dart';
import '../../../content/data/datasources/content_remote_datasource.dart';
import '../../../content/data/models/content_keys_model.dart';
import '../../../content/domain/content_service.dart';
import '../../../content/domain/offline_download_service.dart';
import '../../../ebook_reader/data/epub_text_extractor.dart';
import '../../../gamification/data/gamification_repository.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../../../library/data/models/library_models.dart';
import '../../../library/domain/usecases/library_usecases.dart';
import '../../../main/presentation/continue_target.dart';
import '../../../subscriptions/domain/usecases/subscriptions_usecases.dart';
import '../../../subscriptions/presentation/widgets/format_upsell_sheet.dart';
import '../../domain/book_access_cache.dart';
import '../v2_icons.dart';
import '../widgets/v2/book_v2_atoms.dart';
import '../widgets/v2/book_v2_sections.dart';
import 'book_reviews_page.dart' show BookReviewsArgs;
import 'review_write_page.dart' show ReviewWriteArgs;

/// Kitob sahifasi — v2 (V2BookEbook / V2BookAudio / V2BookDual /
/// V2BookLocked). Ma'lumot: `GET /books/:id` (BookDetailsBloc) + kirish
/// huquqi (BookAccessCache) + progress + muallif kitoblari + sharhlar.
class BookDetailsPage extends StatelessWidget {
  final String? bookId;
  const BookDetailsPage({super.key, this.bookId});

  @override
  Widget build(BuildContext context) {
    if (bookId == null) {
      return _BookMessageScaffold(message: LocaleKeys.v2book_not_found.tr());
    }
    return BlocProvider(
      create: (_) =>
          sl<BookDetailsBloc>()..add(BookDetailsLoadRequested(bookId!)),
      child: _BookDetailsView(bookId: bookId!),
    );
  }
}

enum _Fmt { ebook, audio }

/// Sahifa qaysi ko'rinishda: ochiq, yoki nima uchun yopiq.
enum _Lock { none, resolving, gold, subscription, purchase }

/// Kontent metadata'si (boblar / mundarija): oflayn yozuv, shu sessiyada
/// o'qish/tinglash uchun olingan javob yoki ochiq `GET /books/:id/chapters`
/// (BACKEND_API §3.17).
class _ChapterMeta {
  const _ChapterMeta({
    required this.title,
    this.order,
    this.durationSeconds,
    this.percent,
    this.printPage,
  });

  final String title;

  /// Audio: backend bob `order`i ("Tinglangan" belgisi shu bo'yicha).
  final int? order;
  final int? durationSeconds;

  /// E-kitob: bob kitobning necha foizida (0–100).
  final double? percent;

  /// E-kitob: bob boshidagi bosma bet (admin chapter-map'dan).
  final int? printPage;
}

class _BookMetaCache {
  static final Map<String, List<ChapterModel>> audio = {};
  static final Map<String, List<TocEntryModel>> toc = {};

  /// `GET /books/:id/chapters` javoblari (sessiya bo'yi; HTTP kesh 15 daq).
  static final Map<String, List<BookChapterItem>> serverAudio = {};
  static final Map<String, List<BookChapterItem>> serverEbook = {};
}

class _BookDetailsView extends StatefulWidget {
  final String bookId;
  const _BookDetailsView({required this.bookId});

  @override
  State<_BookDetailsView> createState() => _BookDetailsViewState();
}

class _BookDetailsViewState extends State<_BookDetailsView> {
  /// Saqlangan (bookmark) holati — faqat sarlavhadagi tugma tinglaydi,
  /// bosilganda butun sahifa qayta qurilmaydi.
  final ValueNotifier<bool> _bookmarked = ValueNotifier(false);
  bool get _isBookmarked => _bookmarked.value;
  bool _isPurchased = false;
  bool _hasActiveSub = false; // foydalanuvchida faol obuna bormi
  bool _isSavingBookmark = false;

  // Offline yuklab olish holati
  bool _downloading = false;

  /// Yuklab olish foizi — faqat progress halqasi tinglaydi (har foizda
  /// butun sahifa qayta qurilmasin).
  final ValueNotifier<double> _downloadProgress = ValueNotifier(0);

  /// CTA tugmalaridagi spinnerlar — faqat pastki panel tinglaydi.
  final ValueNotifier<bool> _readLoading = ValueNotifier(false);
  final ValueNotifier<bool> _previewLoading = ValueNotifier(false);
  final ValueNotifier<bool> _listenLoading = ValueNotifier(false);
  late final Listenable _ctaBusy = Listenable.merge([
    _readLoading,
    _previewLoading,
    _listenLoading,
  ]);
  bool get _isReadLoading => _readLoading.value;
  bool get _isPreviewLoading => _previewLoading.value;
  bool get _isListenLoading => _listenLoading.value;

  /// Bepul namuna (admin yuklaydi) — qaysi formatlarda bor.
  /// `null` — hali tekshirilmagan: pastki panelda joy egasi turadi, shunda
  /// "Bepul parcha" tugmasi chiqib-yo'qolib qolmaydi. "Bor" natijasi sessiya
  /// bo'yi, "yo'q" — 1 daqiqa keshlanadi (admin yuklasa tez ko'rinsin).
  ({bool ebook, bool audio})? _preview;
  String? _previewCheckedFor;
  static final Map<String, ({bool ebook, bool audio})> _previewCache = {};
  static final Map<String, DateTime> _previewCheckedAt = {};
  static final _uuid = RegExp(
    r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
    caseSensitive: false,
  );

  Future<void> _checkPreview(String id) async {
    if (_previewCheckedFor == id || !_uuid.hasMatch(id)) return;
    _previewCheckedFor = id;
    final cached = _previewCache[id];
    final at = _previewCheckedAt[id];
    final any = cached != null && (cached.ebook || cached.audio);
    if (cached != null &&
        (any ||
            (at != null &&
                DateTime.now().difference(at) < const Duration(minutes: 1)))) {
      _preview = cached;
      return;
    }
    final ds = sl<ContentRemoteDataSource>();
    Future<bool> has(String format) => ds
        .getPreviewKeys(id, format: format)
        .then((_) => true)
        .catchError((_) => false);
    final r = await Future.wait([
      has(ContentFormat.ebook),
      has(ContentFormat.audio),
    ]);
    final value = (ebook: r[0], audio: r[1]);
    _previewCache[id] = value;
    _previewCheckedAt[id] = DateTime.now();
    if (mounted) setState(() => _preview = value);
  }

  // Kirish huquqi (egalik/obuna) ma'lummi. false bo'lsa tugmalar o'rnida
  // yuklanish holati turadi — "Obuna sotib olish" chiqib, keyin "O'qish/
  // Tinglash"ga almashib qolmasin.
  bool _accessResolved = false;

  // ── v2 ────────────────────────────────────────────────────────────────
  /// Foydalanuvchi tanlagan format (ikki formatli kitobda).
  _Fmt? _selected;
  List<ProgressModel> _progress = const [];
  bool _progressLoaded = false;
  String? _progressFor;

  /// Sessiya davomida har kitobning oxirgi ma'lum progressi — sahifa qayta
  /// ochilganda tugma ("boshlash"/"davom ettirish") darhol to'g'ri chiqadi,
  /// so'ng fonda yangilanadi.
  static final Map<String, List<ProgressModel>> _progressMemo = {};

  /// Audio: shu qurilmada oxirgi tinglangan bob (0 dan).
  int? _lastAudioChapter;
  int? _authorBooksTotal;
  List<CatalogBookModel> _shelf = const [];
  bool _shelfByAuthor = true;

  /// Obuna audio'ni qamraydimi (faqat audio kitob + faol obuna holatida
  /// tekshiriladi). `null` — noma'lum.
  bool? _subCoversAudio;
  String? _extrasFor;
  String? _coverageFor;

  final ScrollController _scroll = ScrollController();

  /// Sarlavha foni (0..1) va nomi (0..1) — scroll'ga bog'liq.
  final ValueNotifier<double> _headerBg = ValueNotifier(0);
  final ValueNotifier<double> _headerTitle = ValueNotifier(0);
  double _titleTrigger = 330;

  bool get _isAuthenticated =>
      sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;

  @override
  void initState() {
    super.initState();
    sl<ReviewModeService>().addListener(_onReviewModeChanged);
    // Keshdan darhol (birinchi kadrda) — so'rov fonda yangilaydi.
    _applyAccessFromCache(widget.bookId);
    _loadAccess();
    // Progress kitob bilan parallel (ilgari kitob kelgach so'ralardi va tugma
    // 0.5 s "O'qishni boshlash" → "davom ettirish" ga sakrardi). Slug bilan
    // kelinganda — kitob yuklangach ([_loadExtras]).
    final memo = _progressMemo[widget.bookId];
    if (memo != null) {
      _progress = memo;
      _progressLoaded = true;
    }
    if (_uuid.hasMatch(widget.bookId)) _loadProgress(widget.bookId);
    _scroll.addListener(_onScroll);
    // Namuna endi `editions[].hasPreview` dan olinadi (so'rovsiz). Server
    // maydonni yubormasa, pastki panel kitob yuklangach so'rov bilan
    // tekshiradi.
  }

  @override
  void dispose() {
    sl<ReviewModeService>().removeListener(_onReviewModeChanged);
    _scroll.removeListener(_onScroll);
    _scroll.dispose();
    _headerBg.dispose();
    _headerTitle.dispose();
    _bookmarked.dispose();
    _downloadProgress.dispose();
    _readLoading.dispose();
    _previewLoading.dispose();
    _listenLoading.dispose();
    super.dispose();
  }

  void _onReviewModeChanged() {
    if (mounted) setState(() {});
  }

  void _onScroll() {
    final off = _scroll.offset;
    // 1/50 qadam — har pikselda sarlavha qayta chizilmasin.
    double q(double v) => (v.clamp(0.0, 1.0) * 50).round() / 50;
    final bg = q((off - 40) / 100);
    final title = q((off - _titleTrigger) / 50);
    if (bg != _headerBg.value) _headerBg.value = bg;
    if (title != _headerTitle.value) _headerTitle.value = title;
  }

  void _applyAccessFromCache(String bookId) {
    final cache = BookAccessCache.instance;
    _accessResolved = cache.isResolved;
    if (cache.isPurchased(bookId)) _isPurchased = true;
    _hasActiveSub = cache.hasActiveSub;
    _bookmarked.value = cache.isSaved(bookId);
  }

  /// Sahifaga ulashilgan havoladan kelinganda [widget.bookId] — **slug**
  /// bo'lishi mumkin ("hayz-va-nifos-hukmlari"). Slugni faqat
  /// `/books/:idOrSlug` tushunadi; qolgan endpointlar UUID kutadi va
  /// "Validation failed (uuid is expected)" xatosini qaytaradi.
  ///
  /// Shuning uchun kitob yuklangach uning haqiqiy `id` si ishlatiladi,
  /// hali yuklanmagan bo'lsa — kelgan qiymat.
  String get _bookId {
    final loaded = context.read<BookDetailsBloc>().state.book?.id;
    return (loaded != null && loaded.isNotEmpty) ? loaded : widget.bookId;
  }

  /// Slug bilan kelingan bo'lsa, egalik tekshiruvi (`_loadAccess`) noto'g'ri
  /// identifikator bilan bajarilgan bo'ladi — kitob yuklangach qayta o'tkazamiz.
  void _onBookLoaded(CatalogBookModel book) {
    if (book.id.isNotEmpty && book.id != widget.bookId) _loadAccess();
    if (book.isSaved && !_isSavingBookmark && !_isBookmarked) {
      _bookmarked.value = true;
    }
    _loadExtras(book);
  }

  /// Yuklanishda egalikni aniqlaydi: kitob allaqachon sotib olinganmi
  /// (purchases/me) yoki faol obuna bormi — shunda "Buy" emas, Read/Listen.
  Future<void> _loadAccess() async {
    await BookAccessCache.instance.refresh();
    if (!mounted) return;
    setState(() => _applyAccessFromCache(_bookId));
    final book = context.read<BookDetailsBloc>().state.book;
    if (book != null) _loadCoverage(book);
  }

  // ── v2: qo'shimcha ma'lumotlar ─────────────────────────────────────────

  void _loadExtras(CatalogBookModel book) {
    if (book.id.isEmpty || _extrasFor == book.id) return;
    _extrasFor = book.id;
    _loadProgress(book.id);
    _loadLastChapter(book.id);
    _loadShelf(book);
    _loadCoverage(book);
    _loadChapters(book);
  }

  /// Ochiq boblar ro'yxati (`GET /books/:id/chapters?format=`) — kitob
  /// ochilmagan/yuklanmagan bo'lsa ham "Boblar"/"Mundarija" ko'rinadi.
  /// AUDIO nashrida `chapterCount == 0` bo'lsa so'ralmaydi.
  Future<void> _loadChapters(CatalogBookModel book) async {
    final id = book.id;
    final audio = book.audioEdition;
    final ebook = book.ebookEdition;
    final wantAudio =
        audio != null &&
        !audio.isComingSoon &&
        audio.chapterCount != 0 &&
        !_BookMetaCache.serverAudio.containsKey(id);
    final wantEbook =
        ebook != null &&
        !ebook.isComingSoon &&
        ebook.chapterCount != 0 &&
        !_BookMetaCache.serverEbook.containsKey(id);
    if (!wantAudio && !wantEbook) return;
    final get = sl<GetBookChaptersUseCase>();
    final results = await Future.wait([
      if (wantAudio) get(id, format: ContentFormat.audio),
      if (wantEbook) get(id, format: ContentFormat.ebook),
    ]);
    var changed = false;
    for (final r in results) {
      r.fold((_) {}, (ch) {
        final map = ch.format == ContentFormat.audio
            ? _BookMetaCache.serverAudio
            : _BookMetaCache.serverEbook;
        map[id] = ch.items;
        if (ch.items.length > 1) changed = true;
      });
    }
    if (changed && mounted) setState(() {});
  }

  Future<void> _loadProgress(String bookId, {bool force = false}) async {
    if (!_isAuthenticated) {
      _progressLoaded = true;
      return;
    }
    if (!force && _progressFor == bookId) return;
    _progressFor = bookId;
    final res = await sl<GetProgressUseCase>()(bookId);
    if (!mounted) return;
    setState(() {
      res.fold((_) {}, (list) {
        _progress = list;
        _progressMemo[bookId] = list;
      });
      // Xato bo'lsa ham — tugma yuklanish holatida osilib qolmasin.
      _progressLoaded = true;
    });
  }

  Future<void> _loadLastChapter(String bookId) async {
    final audio = AudioPlayerService.instance;
    final idx = await audio.lastChapterIndexFor(bookId);
    await audio.listenedChaptersFor(bookId); // "Tinglangan ✓" belgilari
    if (!mounted) return;
    setState(() => _lastAudioChapter = idx ?? _lastAudioChapter);
  }

  /// "Shu muallifdan" (`GET /books?authorId=`), bo'lmasa "O'xshash kitoblar"
  /// (`GET /books/:id/similar`).
  Future<void> _loadShelf(CatalogBookModel book) async {
    final author = book.primaryAuthor;
    if (author != null && author.id.isNotEmpty) {
      final res = await sl<GetBooksUseCase>()(
        BooksQueryParams(authorId: author.id, limit: 12),
      );
      if (!mounted) return;
      var others = const <CatalogBookModel>[];
      res.fold((_) {}, (page) {
        _authorBooksTotal = page.meta.total;
        others = page.items.where((b) => b.id != book.id).toList();
      });
      if (others.isNotEmpty) {
        setState(() {
          _shelf = others;
          _shelfByAuthor = true;
        });
        return;
      }
      setState(() {});
    }
    final res = await sl<GetSimilarBooksUseCase>()(book.id, limit: 12);
    if (!mounted) return;
    res.fold((_) {}, (items) {
      setState(() {
        _shelf = items.where((b) => b.id != book.id).toList();
        _shelfByAuthor = false;
      });
    });
  }

  /// V2BookLocked "Gold kerak": faqat audio kitob, obuna audio'ni
  /// qamramaydi (Silver). Boshqa hollarda server o'zi 403 qaytaradi.
  Future<void> _loadCoverage(CatalogBookModel book) async {
    if (!book.isSubscription || !_hasActiveSub) return;
    if (!_audioOk(book) || _ebookOk(book)) return;
    if (_coverageFor == book.id) return;
    _coverageFor = book.id;
    final res = await sl<GetMySubscriptionUseCase>()();
    if (!mounted) return;
    res.fold((_) {}, (subs) {
      final active = subs.where((s) => s.isActive).toList();
      if (active.isEmpty) return;
      setState(
        () => _subCoversAudio = active.any((s) => s.coversFormat('AUDIO')),
      );
    });
  }

  /// Reader/pleyerdan qaytganda — progress va "Davom et" yangilanadi.
  void _onReturnFromContent() {
    if (!mounted) return;
    _loadProgress(_bookId, force: true);
    _loadLastChapter(_bookId);
    unawaited(
      ContinueTargetService.instance.refresh(
        lang: apiLangFromLocale(context.locale),
      ),
    );
  }

  // ── Formatlar ──────────────────────────────────────────────────────────

  bool _ebookOk(CatalogBookModel b) =>
      b.ebookEdition != null && !b.ebookEdition!.isComingSoon;
  bool _audioOk(CatalogBookModel b) =>
      b.audioEdition != null && !b.audioEdition!.isComingSoon;

  _Fmt _formatFor(CatalogBookModel book) {
    final ebook = _ebookOk(book);
    final audio = _audioOk(book);
    if (ebook && !audio) return _Fmt.ebook;
    if (audio && !ebook) return _Fmt.audio;
    if (_selected != null) return _selected!;
    final t = ContinueTargetService.instance.target.value;
    if (t != null && t.bookId == book.id) {
      return t.format == ContinueFormat.audio ? _Fmt.audio : _Fmt.ebook;
    }
    ProgressModel? latest;
    for (final p in _progress) {
      final a = p.updatedAt;
      if (a == null) continue;
      if (latest == null || a.isAfter(latest.updatedAt!)) latest = p;
    }
    return latest?.format == ContentFormat.audio ? _Fmt.audio : _Fmt.ebook;
  }

  ProgressModel? _prog(String format) {
    for (final p in _progress) {
      if (p.format == format) return p;
    }
    return null;
  }

  double get _maxPercent =>
      _progress.fold(0.0, (m, p) => math.max(m, p.percent));

  bool _accessible(CatalogBookModel book) =>
      sl<ReviewModeService>().isPaymentHidden ||
      book.isFree ||
      _isPurchased ||
      (book.isSubscription && _hasActiveSub);

  _Lock _lockFor(CatalogBookModel book) {
    if (_accessible(book)) {
      if (book.isSubscription &&
          !sl<ReviewModeService>().isPaymentHidden &&
          !book.isFree &&
          !_isPurchased &&
          _subCoversAudio == false &&
          _audioOk(book) &&
          !_ebookOk(book)) {
        return _Lock.gold;
      }
      return _Lock.none;
    }
    if (!_accessResolved) return _Lock.resolving;
    if (book.isPurchase) return _Lock.purchase;
    return _Lock.subscription;
  }

  /// Audio CTA ikkinchi qatori: "2-bob · 08:12".
  String? _audioWhere(CatalogBookModel book) {
    final a = AudioPlayerService.instance;
    if (a.currentBookId == book.id && a.isBookActiveNotifier.value) {
      return LocaleKeys.v2book_chapter_at.tr(
        args: [
          '${a.currentChapterIndex + 1}',
          v2Clock(a.positionNotifier.value.inSeconds),
        ],
      );
    }
    final p = _prog(ContentFormat.audio);
    if (p == null || p.position <= 0) return null;
    final ch = _lastAudioChapter;
    if (ch == null) return v2Clock(p.position);
    return LocaleKeys.v2book_chapter_at.tr(
      args: ['${ch + 1}', v2Clock(p.position)],
    );
  }

  /// E-kitob CTA ikkinchi qatori: "54-betdan".
  String? _ebookWhere() {
    final p = _prog(ContentFormat.ebook);
    if (p == null || p.position <= 0) return null;
    // Bosma bet (server) — bosh sahifa kartasidagi "28 / 280 bet" bilan bir
    // xil; bo'lmasa qurilmadagi sahifa.
    return LocaleKeys.v2book_from_page.tr(
      args: ['${p.printPage ?? p.position}'],
    );
  }

  /// Kitobning mavjud formatlarini offline yuklab oladi (doc §8).
  Future<void> _handleDownload(CatalogBookModel book, String lang) async {
    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }
    if (_downloading) return;
    final offline = sl<OfflineDownloadService>();
    final formats = <String>[
      if (_ebookOk(book)) ContentFormat.ebook,
      if (_audioOk(book)) ContentFormat.audio,
    ];
    if (formats.isEmpty) return;

    _downloadProgress.value = 0;
    setState(() => _downloading = true);

    String? errorMsg;
    var stopped = false;
    for (final format in formats) {
      if (offline.isDownloaded(book.id, format)) continue;
      final res = await offline.download(
        bookId: book.id,
        format: format,
        title: book.title.localize(lang),
        author: book.authorNames(lang),
        coverUrl: book.coverUrl,
        onProgress: (received, total) {
          // Faqat butun foiz o'zgarganda qayta quramiz (har chunk'da emas).
          if (total > 0 && mounted) {
            final p = received / total;
            if ((p * 100).floor() != (_downloadProgress.value * 100).floor()) {
              _downloadProgress.value = p;
            }
          }
        },
      );
      res.fold(
        (f) {
          // Foydalanuvchi to'xtatdi (pleyerning boblar oynasidan) — xato emas.
          if (OfflineDownloadService.isStopped(f)) {
            stopped = true;
          } else {
            errorMsg = f.message;
          }
        },
        (entry) {
          if (!entry.isFullyDownloaded) stopped = true;
        },
      );
      if (errorMsg != null || stopped) break;
    }

    if (!mounted) return;
    setState(() => _downloading = false);
    if (errorMsg != null) {
      AppToast.showError(context, message: errorMsg!);
    } else if (!stopped) {
      AppToast.showSuccess(context, message: LocaleKeys.download_success.tr());
    }
  }

  Future<void> _handleDeleteDownload(
    String bookId, {
    required String title,
    String size = '',
  }) async {
    // Yuklama yuzlab MB bo'lishi mumkin — tasdiqsiz o'chirmaymiz.
    final confirmed = await confirmDeleteDownload(
      context,
      message: deleteBookDownloadMessage(title, size),
    );
    if (!confirmed || !mounted) return;
    await sl<OfflineDownloadService>().removeBook(bookId);
    if (!mounted) return;
    setState(() {});
    AppToast.showInfo(context, message: LocaleKeys.download_removed.tr());
  }

  /// Hajmni baytdan "12 Mb" / "340 Kb" ko'rinishiga keltiradi.
  String _formatSize(int bytes) {
    if (bytes <= 0) return '';
    final mb = bytes / (1024 * 1024);
    if (mb >= 1) return '${mb.toStringAsFixed(mb >= 10 ? 0 : 1)} Mb';
    return '${(bytes / 1024).toStringAsFixed(0)} Kb';
  }

  void _onDownloadTap(CatalogBookModel book, String lang) {
    final offline = sl<OfflineDownloadService>();
    if (offline.isBookDownloaded(book.id)) {
      _handleDeleteDownload(
        book.id,
        title: book.title.localize(lang),
        size: _formatSize(offline.bookSizeBytes(book.id)),
      );
    } else {
      _handleDownload(book, lang);
    }
  }

  /// Wishlist toggle — POST/DELETE /books/:id/save (idempotent).
  Future<void> _toggleBookmark() async {
    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }

    if (_isSavingBookmark) return;
    final next = !_isBookmarked;
    _isSavingBookmark = true;
    _bookmarked.value = next; // optimistic

    final result = next
        ? await sl<SaveBookUseCase>()(_bookId)
        : await sl<UnsaveBookUseCase>()(_bookId);

    if (!mounted) return;
    _isSavingBookmark = false;
    result.fold((failure) {
      _bookmarked.value = !next; // rollback
      AppToast.showError(context, message: failure.message);
    }, (_) => BookAccessCache.instance.setSaved(_bookId, next));
  }

  void _share(CatalogBookModel book) {
    // Faqat havola ulashiladi: sarlavha, muallif, tavsif va muqova havola
    // kartasining o'zida ko'rinadi, matn takrorlansa xabar ikki karra to'ladi.
    final shareText = ShareLinks.book(book.id, slug: book.slug);
    final box = context.findRenderObject() as RenderBox?;
    SharePlus.instance.share(
      ShareParams(
        text: shareText,
        sharePositionOrigin: box != null
            ? box.localToGlobal(Offset.zero) & box.size
            : null,
      ),
    );
  }

  void _handleBuyAction(CatalogBookModel book, String lang) async {
    if (sl<ReviewModeService>().isPaymentHidden) {
      return;
    }

    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }

    // Ikki marta tez bosilsa obuna/to'lov sahifasi ikki marta ochilmasin.
    if (_navigating) return;
    if (book.isSubscription) {
      await _pushOnce(AppRoutes.subscription);
      if (mounted) {
        _coverageFor = null;
        _loadAccess();
      }
      return;
    }

    _navigating = true;
    final bool? isPaid;
    try {
      isPaid = await context.push<bool>(
        AppRoutes.paymentMethods,
        extra: {
          'bookId': book.id,
          'title': book.title.localize(lang),
          'author': book.authorNames(lang),
          'price': book.price,
          'coverUrl': book.coverUrl,
        },
      );
    } finally {
      _navigating = false;
    }
    if (isPaid == true && mounted) {
      BookAccessCache.instance.markPurchased(book.id);
      setState(() => _isPurchased = true);
      AppToast.showSuccess(
        context,
        message: LocaleKeys.book_details_purchase_success.tr(),
      );
    }
  }

  /// "Tinglash" bosilganda: to'liq rejimda bob metadata'sini oldindan yuklaymiz
  /// (tugmada qisqa spinner), so'ng listen page'ga tayyor holda o'tamiz — shunda
  /// bob nomi va mundarija tugmasi sahifa ochilishida darhol ko'rinadi (kech
  /// "pop-in" bo'lmaydi). Preview rejimda metadata yo'q — to'g'ridan o'tamiz.
  void _handleListenAction(
    CatalogBookModel book,
    String lang,
    bool accessible, {
    int? startChapterIndex,
  }) async {
    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }
    if (_isListenLoading) return;

    final extra = <String, dynamic>{
      'bookId': _bookId,
      'isPreview': !accessible,
      'title': book.title.localize(lang),
      'author': book.authorNames(lang),
      'coverUrl': book.coverUrl,
      'isSaved': _isBookmarked,
      'hasEbook': _ebookOk(book),
      'startChapterIndex': ?startChapterIndex,
    };

    if (!accessible) {
      _pushOnce(AppRoutes.ebookListen, extra: extra);
      return;
    }

    _listenLoading.value = true;
    final result = await sl<ContentService>().getFullContentResponse(
      _bookId,
      format: ContentFormat.audio,
    );
    if (!mounted) return;
    _listenLoading.value = false;

    result.fold(
      (failure) {
        // Obuna audio formatni qamramaydi (Silver) → "Gold'ga o'tish" taklifi.
        if (isFormatNotCovered(failure)) {
          showFormatUpsellSheet(context, message: failure.message);
          return;
        }
        // Boshqa xato (metadata) — baribir o'tamiz, listen page o'zi qayta urinadi.
        context
            .push(AppRoutes.ebookListen, extra: extra)
            .then((_) => _onReturnFromContent());
      },
      (content) {
        // v2: boblar ro'yxati kitob sahifasida ham ko'rinsin (shu sessiya).
        _BookMetaCache.audio[book.id] = content.chapters;
        extra['preloadedContent'] = content;
        context
            .push(AppRoutes.ebookListen, extra: extra)
            .then((_) => _onReturnFromContent());
      },
    );
  }

  void _handleReadAction(CatalogBookModel book, String lang) async {
    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }

    if (_isReadLoading || _isPreviewLoading) return;

    _readLoading.value = true;

    try {
      final offline = sl<OfflineDownloadService>();
      final service = sl<ContentService>();
      final Either<Failure, DecryptedContent> result;

      if (offline.isDownloaded(_bookId, ContentFormat.ebook)) {
        final offRes = await offline.open(_bookId, ContentFormat.ebook);
        result = offRes.isLeft()
            ? await service.fetchFullContent(
                _bookId,
                format: ContentFormat.ebook,
              )
            : offRes;
      } else {
        result = await service.fetchFullContent(
          _bookId,
          format: ContentFormat.ebook,
        );
      }

      if (!mounted) return;

      result.fold(
        (failure) {
          if (mounted) {
            if (isFormatNotCovered(failure)) {
              showFormatUpsellSheet(context, message: failure.message);
            } else {
              AppToast.showError(context, message: failure.message);
            }
          }
        },
        (content) {
          if (content.toc.isNotEmpty) _BookMetaCache.toc[book.id] = content.toc;
          if (content.isPdf) {
            if (mounted) {
              context
                  .push(
                    AppRoutes.ebookReader,
                    extra: {
                      'isPreview': false,
                      'bookId': _bookId,
                      'title': book.title.localize(lang),
                      'author': book.authorNames(lang),
                      'isSaved': _isBookmarked,
                      'hasAudio': _audioOk(book),
                      'coverUrl': book.coverUrl,
                      'preLoadedPdfBytes': content.bytes,
                    },
                  )
                  .then((_) => _onReturnFromContent());
            }
          } else if (content.isEpub) {
            _extractAndNavigateEpub(
              content.bytes,
              book,
              lang,
              isPreview: false,
              toc: content.toc,
            );
          } else {
            if (mounted) {
              debugPrint("Qo'llab-quvvatlanmaydigan format: ${content.mime}");
              AppToast.showError(
                context,
                message: LocaleKeys.errors_book_open_error.tr(),
              );
            }
          }
        },
      );
    } catch (e, st) {
      // Sabab logda qolsin — aks holda foydalanuvchi "Kutilmagan xatolik"
      // ko'radi-yu, nima bo'lganini hech kim bilmaydi.
      debugPrint('❌ Kitobni ochishda xatolik: $e\n$st');
      if (mounted) {
        AppToast.showError(context, message: LocaleKeys.errors_unexpected.tr());
      }
    } finally {
      if (mounted) {
        _readLoading.value = false;
      }
    }
  }

  void _handlePreviewAction(CatalogBookModel book, String lang) async {
    // TEMP: auth tekshiruvi o'chirildi — mehmonda ham preview ochiladi.
    if (_isReadLoading || _isPreviewLoading) return;

    _previewLoading.value = true;

    try {
      final remoteDS = sl<ContentRemoteDataSource>();

      String? errorMessage;

      // Backenddan qaysi preview'lar mavjudligini tekshiramiz:
      final results = await Future.wait([
        if (_ebookOk(book))
          remoteDS
              .getPreviewKeys(_bookId, format: ContentFormat.ebook)
              .then<PreviewKeysModel?>((k) => k)
              .catchError((e) {
                if (e is ApiException) errorMessage = e.message;
                return null;
              })
        else
          Future.value(null),
        if (_audioOk(book))
          remoteDS
              .getPreviewKeys(_bookId, format: ContentFormat.audio)
              .then<PreviewKeysModel?>((k) => k)
              .catchError((e) {
                if (e is ApiException) errorMessage ??= e.message;
                return null;
              })
        else
          Future.value(null),
      ]);

      final hasEbookPreview = results[0] != null;
      final hasAudioPreview = results[1] != null;

      if (!mounted) return;

      if (hasEbookPreview && hasAudioPreview) {
        // Ikkalasi ham mavjud — spinner'ni o'chirib, sheet chiqarib tanlatamiz
        _previewLoading.value = false;
        _showPreviewFormatSheet(
          book,
          lang,
          hasEbookPreview: true,
          hasAudioPreview: true,
        );
      } else if (hasAudioPreview) {
        // Faqat audio preview bor — sheet chiqarmasdan to'g'ri listen page ochiladi
        _fetchAndOpenPreview(
          book,
          lang,
          format: ContentFormat.audio,
          hasEbookPreview: false,
          hasAudioPreview: true,
        );
      } else if (hasEbookPreview) {
        // Faqat ebook preview bor — sheet chiqarmasdan to'g'ri reader page ochiladi
        _fetchAndOpenPreview(
          book,
          lang,
          format: ContentFormat.ebook,
          hasEbookPreview: true,
          hasAudioPreview: false,
        );
      } else {
        // Hech qanday bepul namuna topilmadi — backenddan kelgan aniq xabarni ko'rsatamiz
        _previewLoading.value = false;
        AppToast.showError(
          context,
          message:
              errorMessage ?? LocaleKeys.book_details_preview_not_found.tr(),
        );
      }
    } catch (e) {
      if (mounted) {
        _previewLoading.value = false;
        final msg = e is ApiException
            ? e.message
            : LocaleKeys.errors_unexpected.tr();
        AppToast.showError(context, message: msg);
      }
    }
  }

  Future<void> _fetchAndOpenPreview(
    CatalogBookModel book,
    String lang, {
    required String format,
    required bool hasEbookPreview,
    required bool hasAudioPreview,
  }) async {
    // Audio namuna oldindan yuklab olinmaydi — listen page uni R2'dan stream
    // qiladi (sahifa darhol ochiladi, fayl hajmi kutilmaydi).
    if (format == ContentFormat.audio) {
      _previewLoading.value = false;
      context.push(
        AppRoutes.ebookListen,
        extra: {
          'isPreview': true,
          'bookId': _bookId,
          'title': book.title.localize(lang),
          'author': book.authorNames(lang),
          'coverUrl': book.coverUrl,
          'isSaved': _isBookmarked,
          'hasEbook': hasEbookPreview,
        },
      );
      return;
    }

    _previewLoading.value = true;
    try {
      final service = sl<ContentService>();
      final result = await service.fetchPreview(_bookId, format: format);
      if (!mounted) return;

      result.fold(
        (failure) {
          AppToast.showError(context, message: failure.message);
        },
        (content) {
          _openPreviewContent(
            content,
            book,
            lang,
            hasEbookPreview: hasEbookPreview,
            hasAudioPreview: hasAudioPreview,
          );
        },
      );
    } catch (e, st) {
      // Sabab logda qolsin — aks holda foydalanuvchi "Kutilmagan xatolik"
      // ko'radi-yu, nima bo'lganini hech kim bilmaydi.
      debugPrint('❌ Kitobni ochishda xatolik: $e\n$st');
      if (mounted) {
        AppToast.showError(context, message: LocaleKeys.errors_unexpected.tr());
      }
    } finally {
      if (mounted) {
        _previewLoading.value = false;
      }
    }
  }

  void _openPreviewContent(
    DecryptedContent content,
    CatalogBookModel book,
    String lang, {
    required bool hasEbookPreview,
    required bool hasAudioPreview,
  }) {
    if (content.isPdf) {
      context.push(
        AppRoutes.ebookReader,
        extra: {
          'isPreview': true,
          'bookId': _bookId,
          'title': book.title.localize(lang),
          'author': book.authorNames(lang),
          'isSaved': _isBookmarked,
          'hasAudio': hasAudioPreview,
          'coverUrl': book.coverUrl,
          'preLoadedPdfBytes': content.bytes,
        },
      );
    } else if (content.isEpub) {
      _extractAndNavigateEpub(
        content.bytes,
        book,
        lang,
        isPreview: true,
        toc: content.toc,
        hasAudioOverride: hasAudioPreview,
      );
    } else if (content.isAudio) {
      context.push(
        AppRoutes.ebookListen,
        extra: {
          'isPreview': true,
          'bookId': _bookId,
          'title': book.title.localize(lang),
          'author': book.authorNames(lang),
          'coverUrl': book.coverUrl,
          'isSaved': _isBookmarked,
          'hasEbook': hasEbookPreview,
          'preloadedAudioBytes': content.bytes,
        },
      );
    } else {
      debugPrint("Qo'llab-quvvatlanmaydigan format: ${content.mime}");
      AppToast.showError(
        context,
        message: LocaleKeys.errors_book_open_error.tr(),
      );
    }
  }

  void _showPreviewFormatSheet(
    CatalogBookModel book,
    String lang, {
    required bool hasEbookPreview,
    required bool hasAudioPreview,
  }) {
    void pick(BuildContext ctx, String format) {
      Navigator.pop(ctx);
      _fetchAndOpenPreview(
        book,
        lang,
        format: format,
        hasEbookPreview: hasEbookPreview,
        hasAudioPreview: hasAudioPreview,
      );
    }

    showAppSheet<void>(
      context,
      builder: (ctx) {
        final c = ctx.c;
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              LocaleKeys.book_details_preview_select_title.tr(),
              style: TextStyle(
                fontSize: 19,
                height: 24 / 19,
                fontWeight: FontWeight.w700,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 14),
            _PreviewOption(
              icon: V2Icons.openBook,
              label: LocaleKeys.book_details_preview_ebook.tr(),
              onTap: () => pick(ctx, ContentFormat.ebook),
            ),
            const SizedBox(height: 10),
            _PreviewOption(
              icon: V2Icons.headphones,
              label: LocaleKeys.book_details_preview_audio.tr(),
              onTap: () => pick(ctx, ContentFormat.audio),
            ),
          ],
        );
      },
    );
  }

  Future<void> _extractAndNavigateEpub(
    Uint8List bytes,
    CatalogBookModel book,
    String lang, {
    required bool isPreview,
    List<TocEntryModel> toc = const [],
    bool? hasAudioOverride,
  }) async {
    try {
      final doc = await EpubTextExtractor.extractDocument(bytes);
      if (!mounted) return;
      if (doc.isEmpty) {
        AppToast.showError(
          context,
          message: LocaleKeys.errors_book_text_error.tr(),
        );
      } else {
        final route = context.push(
          AppRoutes.ebookReader,
          extra: {
            'isPreview': isPreview,
            'bookId': _bookId,
            'title': book.title.localize(lang),
            'author': book.authorNames(lang),
            'isSaved': _isBookmarked,
            'hasAudio': hasAudioOverride ?? _audioOk(book),
            'coverUrl': book.coverUrl,
            'preLoadedEpubDocument': doc,
            'preLoadedToc': toc, // mundarija (backend) reader'ga
          },
        );
        if (!isPreview) route.then((_) => _onReturnFromContent());
      }
    } catch (_) {
      if (mounted) {
        AppToast.showError(
          context,
          message: LocaleKeys.errors_book_open_error.tr(),
        );
      }
    }
  }

  // ── Navigatsiya ────────────────────────────────────────────────────────

  void _back() {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go(AppRoutes.main);
    }
  }

  /// Ikki marta tez bosilsa sahifa ikki marta ochilmasin: ochilgan sahifa
  /// yopilguncha qayta push qilinmaydi.
  bool _navigating = false;

  Future<void> _pushOnce(String location, {Object? extra}) async {
    if (_navigating) return;
    _navigating = true;
    try {
      await context.push(location, extra: extra);
    } finally {
      _navigating = false;
    }
  }

  void _openAuthor(CatalogBookModel book) {
    final author = book.primaryAuthor;
    if (author == null || author.id.isEmpty) return;
    _pushOnce(AppRoutes.authorDetails, extra: author);
  }

  /// Sarlavha ostidagi mualliflar qatori: bir nechta muallif bo'lsa —
  /// qaysi biri ochilishini tanlash (ilgari doim birinchisi ochilardi).
  void _openAuthorsLine(CatalogBookModel book, String lang) {
    final authors = [
      for (final a in book.authors)
        if (a.id.isNotEmpty) a,
    ];
    if (authors.length <= 1) {
      _openAuthor(book);
      return;
    }
    showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      backgroundColor: context.c.bg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (sheet) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final a in authors)
                ListTile(
                  title: Text(
                    a.name.localize(lang),
                    style: TextStyle(color: context.c.ink),
                  ),
                  trailing: AppIcon(
                    AppIcons.chevronRight,
                    size: 18,
                    color: context.c.inkSoft,
                  ),
                  onTap: () {
                    Navigator.of(sheet).pop();
                    _pushOnce(AppRoutes.authorDetails, extra: a);
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _openReviews(
    CatalogBookModel book,
    String lang,
    ReviewsBloc reviews,
  ) async {
    // Ikki marta tez bosilsa sahifa ikki marta ochilmasin.
    final current = GoRouter.of(context).routerDelegate.currentConfiguration;
    if (current.isNotEmpty &&
        current.last.matchedLocation == AppRoutes.bookReviews) {
      return;
    }
    final details = context.read<BookDetailsBloc>();
    await context.push(
      AppRoutes.bookReviews,
      extra: BookReviewsArgs(
        bookId: book.id,
        title: book.title.localize(lang),
        avgRating: book.avgRating,
        reviewCount: book.reviewCount,
      ),
    );
    // Barcha sharhlar sahifasidan qaytganda (tahrirlangan/o'chirilgan
    // bo'lishi mumkin) yangilaymiz.
    if (!mounted) return;
    reviews.add(ReviewsLoadRequested(book.id));
    details.add(BookDetailsLoadRequested(book.id));
  }

  Future<void> _writeReview(
    CatalogBookModel book,
    String lang,
    ReviewsBloc reviews,
  ) async {
    if (!_isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }
    if (_progressLoaded && _maxPercent < 95) {
      AppToast.showInfo(
        context,
        message: LocaleKeys.v2book_finish_to_review.tr(),
      );
      return;
    }
    final details = context.read<BookDetailsBloc>();
    final saved = await context.push<bool>(
      AppRoutes.reviewWrite,
      extra: ReviewWriteArgs(
        bookId: book.id,
        title: book.title.localize(lang),
        author: book.authorNames(lang),
        coverUrl: book.coverUrl,
      ),
    );
    if (saved == true && mounted) {
      reviews.add(ReviewsLoadRequested(book.id));
      details.add(BookDetailsLoadRequested(book.id));
    }
  }

  // ── Build ──────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final lang = apiLangFromLocale(context.locale);

    return BlocConsumer<BookDetailsBloc, BookDetailsState>(
      // Slug bilan kelingan bo'lsa, kitob yuklangach egalik tekshiruvini
      // haqiqiy UUID bilan qayta o'tkazamiz.
      listenWhen: (prev, curr) => prev.book?.id != curr.book?.id,
      listener: (context, state) {
        final book = state.book;
        if (book != null) _onBookLoaded(book);
      },
      builder: (context, state) {
        if (state.status == FormStatus.loading ||
            state.status == FormStatus.initial) {
          return _BookMessageScaffold(onBack: _back, loading: true);
        }
        if (state.status == FormStatus.failure || state.book == null) {
          return _BookMessageScaffold(
            onBack: _back,
            message: state.errorMessage ?? LocaleKeys.v2book_load_error.tr(),
            onRetry: () => context.read<BookDetailsBloc>().add(
              BookDetailsLoadRequested(widget.bookId),
            ),
          );
        }
        final book = state.book!;
        return BlocProvider<ReviewsBloc>(
          key: ValueKey('reviews_${book.id}'),
          create: (_) => sl<ReviewsBloc>()..add(ReviewsLoadRequested(book.id)),
          child: Builder(
            builder: (context) => _buildLoaded(context, book, lang),
          ),
        );
      },
    );
  }

  Widget _buildLoaded(
    BuildContext context,
    CatalogBookModel book,
    String lang,
  ) {
    final c = context.c;
    final reviewsBloc = context.read<ReviewsBloc>();
    final lock = _lockFor(book);
    final locked =
        lock == _Lock.gold ||
        lock == _Lock.subscription ||
        lock == _Lock.purchase;
    final fmt = _formatFor(book);
    final ebook = _ebookOk(book);
    final audio = _audioOk(book);
    final dual = ebook && audio;
    final accessible = _accessible(book) && lock != _Lock.gold;
    final canDownload = _isAuthenticated && accessible && (ebook || audio);
    final title = book.title.localize(lang);
    final author = book.primaryAuthor;
    final chapters = locked ? null : _chaptersSection(book, lang, fmt);
    final coverH = locked ? 210.0 : 270.0;
    _titleTrigger = coverH + 64;

    // Pastki panel balandligi — kontent oxiri uning ostida qolmasin.
    final barButton = dual && !locked && lock != _Lock.resolving ? 56.0 : 52.0;
    final bottomSpace = V2BottomBar.heightFor(context, button: barButton) + 24;

    final sections = <Widget>[
      SizedBox(height: v2HeaderHeight(context)),
      BookHero(
        coverUrl: book.coverUrl,
        title: title,
        coverWidth: locked ? 140 : 180,
        coverHeight: coverH,
        coverBadge: lock == _Lock.gold || lock == _Lock.subscription
            ? const BookPremiumCoverBadge()
            : null,
        badge: _badge(book, lock, dual),
        author: book.authors.isEmpty ? null : book.authorNames(lang),
        onAuthor: author == null ? null : () => _openAuthorsLine(book, lang),
      ),
      if (!locked) ?_formatSwitch(book, fmt),
      if (locked) _lockedCard(book, lang, lock),
      BookStatsGrid(stats: _stats(book, fmt)),
      ?chapters,
      ?_about(book, lang),
      if (author != null)
        BookAuthorCard(
          name: author.name.localize(lang),
          photoUrl: author.photoUrl,
          booksLabel: _authorBooksTotal == null || _authorBooksTotal! <= 0
              ? null
              : LocaleKeys.v2book_author_books.plural(_authorBooksTotal!),
          onTap: () => _openAuthor(book),
        ),
      BlocBuilder<ReviewsBloc, ReviewsState>(
        builder: (context, rs) {
          final showNudge =
              accessible &&
              _isAuthenticated &&
              _progressLoaded &&
              _maxPercent >= 95 &&
              rs.status == FormStatus.success &&
              !rs.hasMyReview;
          return BookReviewsPreview(
            reviews: rs.items,
            loading:
                rs.status != FormStatus.success &&
                rs.status != FormStatus.failure,
            failed: rs.status == FormStatus.failure && rs.items.isEmpty,
            onRetry: () => reviewsBloc.add(ReviewsLoadRequested(book.id)),
            onSeeAll: () => _openReviews(book, lang, reviewsBloc),
            onReviewTap: (_) => _openReviews(book, lang, reviewsBloc),
            nudge: showNudge
                ? ValueListenableBuilder(
                    valueListenable: GamificationRepository.instance.config,
                    builder: (context, config, _) => ReviewRewardNudge(
                      reward: config.reviewReward,
                      onTap: () => _writeReview(book, lang, reviewsBloc),
                    ),
                  )
                : null,
          );
        },
      ),
      if (_shelf.isNotEmpty)
        BookShelfSection(
          title: _shelfByAuthor
              ? LocaleKeys.v2book_by_author.tr()
              : LocaleKeys.v2book_similar.tr(),
          items: [
            for (final b in _shelf)
              BookShelfItem(
                id: b.id,
                title: b.title.localize(lang),
                coverUrl: b.coverUrl,
              ),
          ],
          onTap: (b) => _pushOnce(AppRoutes.bookDetails, extra: b.id),
        ),
      SizedBox(height: bottomSpace),
    ];

    return Scaffold(
      backgroundColor: c.bg,
      body: Stack(
        children: [
          Positioned.fill(
            child: SingleChildScrollView(
              controller: _scroll,
              child: Stack(
                children: [
                  Positioned(
                    top: 0,
                    left: 0,
                    right: 0,
                    child: BookBackdrop(coverUrl: book.coverUrl),
                  ),
                  Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 640),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: sections,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: _header(book, lang, dual && canDownload),
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            // Faqat CTA spinnerlari o'zgarganda — pastki panelning o'zi
            // qayta quriladi (sahifa emas).
            child: ListenableBuilder(
              listenable: _ctaBusy,
              builder: (context, _) =>
                  _bottomBar(book, lang, lock, fmt, canDownload),
            ),
          ),
        ],
      ),
    );
  }

  Widget _header(CatalogBookModel book, String lang, bool downloadInHeader) {
    return ValueListenableBuilder<double>(
      valueListenable: _headerBg,
      builder: (context, t, _) {
        final c = context.c;
        return DecoratedBox(
          decoration: BoxDecoration(
            color: c.bg.withValues(alpha: t),
            border: Border(
              bottom: BorderSide(color: c.outline.withValues(alpha: t)),
            ),
          ),
          child: ValueListenableBuilder<double>(
            valueListenable: _headerTitle,
            builder: (context, titleT, _) => V2PageHeader(
              onLeading: _back,
              title: book.title.localize(lang),
              titleOpacity: titleT,
              actions: [
                if (downloadInHeader) _headerDownload(book, lang),
                ValueListenableBuilder<bool>(
                  valueListenable: _bookmarked,
                  builder: (context, saved, _) => AppIconButton(
                    icon: saved ? V2Icons.bookmarkFilled : V2Icons.bookmark,
                    color: saved ? c.primary : c.ink,
                    tooltip: LocaleKeys.v2book_save.tr(),
                    onPressed: _toggleBookmark,
                  ),
                ),
                AppIconButton(
                  icon: V2Icons.share,
                  tooltip: LocaleKeys.v2book_share.tr(),
                  onPressed: () => _share(book),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  /// Ikki formatli kitobda yuklab olish — sarlavhada (pastki panelda
  /// ikkita CTA uchun joy kerak).
  Widget _headerDownload(CatalogBookModel book, String lang) {
    final c = context.c;
    final downloaded = sl<OfflineDownloadService>().isBookDownloaded(book.id);
    if (_downloading) {
      return SizedBox(
        width: 44,
        height: 44,
        child: Center(
          child: SizedBox(
            width: 20,
            height: 20,
            child: ValueListenableBuilder<double>(
              valueListenable: _downloadProgress,
              builder: (context, p, _) => CircularProgressIndicator(
                strokeWidth: 2,
                value: p > 0 ? p : null,
                color: c.primary,
                backgroundColor: c.track,
              ),
            ),
          ),
        ),
      );
    }
    return AppIconButton(
      icon: downloaded ? V2Icons.check : V2Icons.download,
      color: downloaded ? c.primary : c.ink,
      tooltip: downloaded
          ? LocaleKeys.v2book_downloaded.tr()
          : LocaleKeys.v2book_download.tr(),
      onPressed: () => _onDownloadTap(book, lang),
    );
  }

  Widget? _badge(CatalogBookModel book, _Lock lock, bool dual) {
    final c = context.c;
    switch (lock) {
      case _Lock.gold:
        return BookBadge(
          label: LocaleKeys.v2book_badge_gold.tr(),
          background: c.accentSoft,
          foreground: c.accentStrong,
        );
      case _Lock.subscription:
        return BookBadge(
          label: LocaleKeys.v2book_access_sub.tr(),
          background: c.accentSoft,
          foreground: c.accentStrong,
        );
      case _Lock.purchase:
        if (book.price == null) return null;
        return BookBadge(
          label: LocaleKeys.v2book_price_sum.tr(args: [_price(book.price!)]),
          background: c.accentSoft,
          foreground: c.accentStrong,
        );
      case _Lock.resolving:
      case _Lock.none:
        break;
    }
    // Ochiq: kirish turi (bepul / sotib olingan / obunada).
    String? access;
    String? accessLong;
    if (book.isFree) {
      access = LocaleKeys.v2book_access_free.tr();
      accessLong = LocaleKeys.v2book_badge_free.tr();
    } else if (sl<ReviewModeService>().isPaymentHidden) {
      access = null;
    } else if (_isPurchased) {
      access = LocaleKeys.v2book_access_purchased.tr();
      accessLong = LocaleKeys.v2book_badge_purchased.tr();
    } else if (book.isSubscription && lock == _Lock.none) {
      access = LocaleKeys.v2book_access_sub.tr();
      accessLong = LocaleKeys.v2book_badge_in_sub.tr();
    }
    if (dual) {
      return BookBadge(
        label: access == null
            ? LocaleKeys.v2book_badge_dual.tr()
            : LocaleKeys.v2book_badge_dual_access.tr(args: [access]),
        background: c.primarySoft,
        foreground: c.primary,
      );
    }
    if (accessLong == null) return null;
    return BookBadge(
      label: accessLong,
      background: c.successSoft,
      foreground: c.successStrong,
    );
  }

  String _price(int price) => formatThousands(price);

  /// Ikki formatli kitobda (yoki bir format "Tez orada" bo'lsa) tanlagich.
  Widget? _formatSwitch(CatalogBookModel book, _Fmt fmt) {
    final ebookEd = book.ebookEdition;
    final audioEd = book.audioEdition;
    if (ebookEd == null || audioEd == null) return null;
    final ebookSoon = ebookEd.isComingSoon;
    final audioSoon = audioEd.isComingSoon;
    if (ebookSoon && audioSoon) return null;
    final pages = ebookEd.pageCount;
    final dur = audioEd.durationSeconds;
    return BookFormatSwitch(
      left: BookFormatTab(
        icon: V2Icons.openBook,
        title: LocaleKeys.v2book_format_ebook.tr(),
        subtitle: ebookSoon
            ? LocaleKeys.v2book_coming_soon.tr()
            : (pages == null || pages <= 0
                  ? null
                  : LocaleKeys.v2book_pages_n.tr(args: ['$pages'])),
        selected: fmt == _Fmt.ebook,
        disabled: ebookSoon,
        onTap: () => setState(() => _selected = _Fmt.ebook),
      ),
      right: BookFormatTab(
        icon: V2Icons.headphones,
        title: LocaleKeys.v2book_format_audio.tr(),
        subtitle: audioSoon
            ? LocaleKeys.v2book_coming_soon.tr()
            : (dur == null || dur <= 0 ? null : v2DurationShort(dur)),
        selected: fmt == _Fmt.audio,
        disabled: audioSoon,
        onTap: () => setState(() => _selected = _Fmt.audio),
      ),
    );
  }

  List<BookStat> _stats(CatalogBookModel book, _Fmt fmt) {
    final stats = <BookStat>[
      BookStat(
        value: book.reviewCount > 0 ? v2Rating(book.avgRating) : '—',
        label: LocaleKeys.v2book_reviews_n.plural(book.reviewCount),
        star: true,
      ),
    ];
    final ebookStats = fmt == _Fmt.ebook || !_audioOk(book);
    if (ebookStats && book.ebookEdition != null) {
      final pages = book.ebookEdition!.pageCount;
      if (pages != null && pages > 0) {
        stats.add(
          BookStat(value: '$pages', label: LocaleKeys.v2book_stat_pages.tr()),
        );
      }
      final toc = _tocMeta(book.id);
      if (toc != null) {
        stats.add(
          BookStat(
            value: '${toc.length}',
            label: LocaleKeys.v2book_stat_chapters.tr(),
          ),
        );
      }
      final minutes =
          book.ebookEdition!.estimatedReadingMinutes ?? v2ReadingMinutes(pages);
      if (minutes != null) {
        stats.add(
          BookStat(
            value: v2ReadingTime(minutes),
            label: LocaleKeys.v2book_stat_reading.tr(),
          ),
        );
      }
    } else if (book.audioEdition != null) {
      final ed = book.audioEdition!;
      final dur = ed.durationSeconds;
      if (dur != null && dur > 0) {
        stats.add(
          BookStat(
            value: v2DurationShort(dur),
            label: LocaleKeys.v2book_stat_duration.tr(),
          ),
        );
      }
      final chapters = _audioMeta(book.id, '');
      if (chapters != null) {
        stats.add(
          BookStat(
            value: '${chapters.length}',
            label: LocaleKeys.v2book_stat_chapters.tr(),
          ),
        );
      }
      final narrator = ed.narrator?.trim();
      if (narrator != null && narrator.isNotEmpty) {
        stats.add(
          BookStat(
            value: narrator,
            label: LocaleKeys.v2book_stat_narrator.tr(),
          ),
        );
      }
    }
    return stats;
  }

  /// Audio boblari: oflayn yozuv yoki shu sessiyada olingan javob.
  List<_ChapterMeta>? _audioMeta(String bookId, String lang) {
    final entry = sl<OfflineDownloadService>().entry(
      bookId,
      ContentFormat.audio,
    );
    if (entry != null && entry.chapters.length > 1) {
      final list = [...entry.chapters]
        ..sort((a, b) => a.order.compareTo(b.order));
      return [
        for (var i = 0; i < list.length; i++)
          _ChapterMeta(
            title: _chapterTitle(
              list[i].titleValues == null
                  ? null
                  : LocalizedText(list[i].titleValues!),
              lang,
              i,
            ),
            order: list[i].order,
            durationSeconds: list[i].durationSeconds,
          ),
      ];
    }
    final cached = _BookMetaCache.audio[bookId];
    if (cached != null && cached.length > 1) {
      return [
        for (var i = 0; i < cached.length; i++)
          _ChapterMeta(
            title: _chapterTitle(cached[i].title, lang, i),
            order: cached[i].order,
            durationSeconds: cached[i].durationSeconds,
          ),
      ];
    }
    final server = _BookMetaCache.serverAudio[bookId];
    if (server != null && server.length > 1) {
      return [
        for (var i = 0; i < server.length; i++)
          _ChapterMeta(
            title: _chapterTitle(server[i].title, lang, i),
            order: server[i].order,
            durationSeconds: server[i].durationSeconds,
          ),
      ];
    }
    return null;
  }

  /// E-kitob mundarijasi: oflayn yozuv yoki shu sessiyada olingan javob.
  List<_ChapterMeta>? _tocMeta(String bookId, [String lang = 'uz']) {
    final entry = sl<OfflineDownloadService>().entry(
      bookId,
      ContentFormat.ebook,
    );
    final toc = (entry != null && entry.toc.isNotEmpty)
        ? entry.toc
        : _BookMetaCache.toc[bookId];
    final server = _BookMetaCache.serverEbook[bookId];
    if ((toc == null || toc.isEmpty) && server != null && server.length > 1) {
      return [
        for (var i = 0; i < server.length; i++)
          _ChapterMeta(
            title: _chapterTitle(server[i].title, lang, i),
            percent: server[i].percent,
            printPage: server[i].printPage,
          ),
      ];
    }
    if (toc == null || toc.isEmpty) return null;
    return [
      for (var i = 0; i < toc.length; i++)
        _ChapterMeta(
          title: _chapterTitle(toc[i].title, lang, i),
          percent: toc[i].percent,
        ),
    ];
  }

  String _chapterTitle(LocalizedText? t, String lang, int index) {
    final s = t?.localize(lang).trim() ?? '';
    return s.isNotEmpty
        ? s
        : '${index + 1}-${LocaleKeys.v2book_stat_chapters.tr()}';
  }

  /// "Boblar" (audio) / "Mundarija" (e-kitob) — metadata bo'lsagina.
  Widget? _chaptersSection(CatalogBookModel book, String lang, _Fmt fmt) {
    final audio = fmt == _Fmt.audio;
    final metas = audio ? _audioMeta(book.id, lang) : _tocMeta(book.id, lang);
    if (metas == null || metas.isEmpty) return null;

    int? current;
    int? positionSeconds;
    int? readerPage;
    if (audio) {
      final a = AudioPlayerService.instance;
      if (a.currentBookId == book.id && a.isBookActiveNotifier.value) {
        current = a.currentChapterIndex;
        positionSeconds = a.positionNotifier.value.inSeconds;
      } else if (_prog(ContentFormat.audio) != null) {
        current = _lastAudioChapter ?? 0;
        positionSeconds = _prog(ContentFormat.audio)!.position;
      }
    } else {
      final p = _prog(ContentFormat.ebook);
      if (p != null && p.percent > 0) {
        current = 0;
        for (var i = 0; i < metas.length; i++) {
          if ((metas[i].percent ?? 0) <= p.percent) current = i;
        }
        readerPage = p.position > 0 ? p.position : null;
      }
    }
    if (current != null) current = current.clamp(0, metas.length - 1).toInt();

    final start = current == null
        ? 0
        : (current - 1).clamp(0, math.max(0, metas.length - 3)).toInt();
    final end = math.min(metas.length, start + 3);
    final pageCount = book.ebookEdition?.pageCount;
    // Audio: "Tinglangan" faqat haqiqatan oxirigacha eshitilgan boblarga
    // (sakrab o'tilganlarga emas). E-kitob: joriydan oldingilar — o'qilgan.
    final listened = audio
        ? {
            ...AudioPlayerService.instance.listenedChapters(book.id),
            // Server ham biladi (boshqa qurilmada tinglangan boblar).
            ...?_prog(ContentFormat.audio)?.completedChapters,
          }
        : const <int>{};
    bool done(int i) =>
        current != null &&
        i < current &&
        (!audio || listened.contains(metas[i].order));

    BookChapterRow rowAt(int i) => BookChapterRow(
      number: i + 1,
      title: metas[i].title,
      state: i == current
          ? BookChapterState.current
          : (done(i) ? BookChapterState.done : BookChapterState.upcoming),
      label: current == null || (i != current && !done(i))
          ? LocaleKeys.v2book_ch_label.tr()
          : (i < current
                ? (audio
                      ? LocaleKeys.v2book_ch_listened.tr()
                      : LocaleKeys.v2book_ch_read.tr())
                : (audio
                      ? (positionSeconds != null && positionSeconds > 0
                            ? LocaleKeys.v2book_ch_now_audio.tr(
                                args: [v2Clock(positionSeconds)],
                              )
                            : LocaleKeys.v2book_ch_now.tr())
                      : (readerPage != null
                            ? LocaleKeys.v2book_ch_now_ebook.tr(
                                args: ['$readerPage'],
                              )
                            : LocaleKeys.v2book_ch_now.tr()))),
      trailing: audio
          ? (metas[i].durationSeconds == null
                ? ''
                : v2Clock(metas[i].durationSeconds!))
          : (metas[i].printPage != null
                ? LocaleKeys.v2book_page_n.tr(args: ['${metas[i].printPage}'])
                : (pageCount == null || metas[i].percent == null
                      ? ''
                      : LocaleKeys.v2book_page_n.tr(
                          args: [
                            '${(metas[i].percent! / 100 * pageCount).floor() + 1}',
                          ],
                        ))),
    );

    final rows = <BookChapterRow>[for (var i = start; i < end; i++) rowAt(i)];

    void open() => audio
        ? _handleListenAction(book, lang, _accessible(book))
        : _handleReadAction(book, lang);

    // "Barchasi" — to'liq boblar ro'yxati (audio: pleyer oynasi emas, kitob
    // sahifasidagi ro'yxat sheet'i); qator — aynan shu bob.
    void openAt(int i) => audio && _accessible(book)
        ? _handleListenAction(book, lang, true, startChapterIndex: i)
        : open();
    // "Barchasi" — hamma boblar ro'yxati (bob bosilsa — o'sha bob).
    void openAll() {
      if (!audio || metas.length <= rows.length) {
        open();
        return;
      }
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        backgroundColor: context.c.bg,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
        ),
        builder: (sheet) => ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.sizeOf(sheet).height * 0.85,
          ),
          child: SingleChildScrollView(
            padding: const EdgeInsets.only(top: 12, bottom: 24),
            child: BookChaptersSection(
              title: LocaleKeys.v2book_chapters_audio.tr(),
              total: metas.length,
              rows: [for (var i = 0; i < metas.length; i++) rowAt(i)],
              onRowTap: (r) {
                Navigator.of(sheet).pop();
                openAt(r.number - 1);
              },
            ),
          ),
        ),
      );
    }

    return BookChaptersSection(
      title: audio
          ? LocaleKeys.v2book_chapters_audio.tr()
          : LocaleKeys.v2book_chapters_ebook.tr(),
      total: metas.length,
      rows: rows,
      onSeeAll: openAll,
      onRowTap: (r) => openAt(r.number - 1),
    );
  }

  Widget? _about(CatalogBookModel book, String lang) {
    final text = book.description?.localize(lang).trim() ?? '';
    final tags = [
      for (final cat in book.categories)
        if (cat.name.localize(lang).trim().isNotEmpty) cat.name.localize(lang),
    ];
    if (text.isEmpty && tags.isEmpty) return null;
    return BookAboutSection(
      title: LocaleKeys.v2book_about.tr(),
      text: text,
      tags: tags,
    );
  }

  Widget _lockedCard(CatalogBookModel book, String lang, _Lock lock) {
    switch (lock) {
      case _Lock.gold:
        return BookLockedCard(
          title: LocaleKeys.v2book_locked_gold_title.tr(),
          body: LocaleKeys.v2book_locked_gold_body.tr(),
          actionLabel: LocaleKeys.v2book_go_gold.tr(),
          onAction: () => _handleBuyAction(book, lang),
        );
      case _Lock.purchase:
        return BookLockedCard(
          title: LocaleKeys.v2book_locked_buy_title.tr(),
          body: LocaleKeys.v2book_locked_buy_body.tr(),
          actionLabel: book.price == null
              ? LocaleKeys.book_details_buy.tr()
              : LocaleKeys.v2book_buy_price.tr(
                  args: [
                    LocaleKeys.v2book_price_sum.tr(args: [_price(book.price!)]),
                  ],
                ),
          onAction: () => _handleBuyAction(book, lang),
        );
      case _Lock.subscription:
      case _Lock.none:
      case _Lock.resolving:
        return BookLockedCard(
          title: LocaleKeys.v2book_locked_sub_title.tr(),
          body: LocaleKeys.v2book_locked_sub_body.tr(),
          actionLabel: LocaleKeys.v2book_go_sub.tr(),
          onAction: () => _handleBuyAction(book, lang),
        );
    }
  }

  Widget _bottomBar(
    CatalogBookModel book,
    String lang,
    _Lock lock,
    _Fmt fmt,
    bool canDownload,
  ) {
    final c = context.c;
    final ebook = _ebookOk(book);
    final audio = _audioOk(book);

    if (lock == _Lock.resolving) {
      return V2BottomBar(
        children: [
          Expanded(
            child: Container(
              height: 52,
              decoration: BoxDecoration(
                color: c.surfaceSunken,
                borderRadius: BorderRadius.circular(999),
              ),
            ),
          ),
        ],
      );
    }

    if (lock != _Lock.none) {
      final fromBook = book.previewFlags;
      if (fromBook == null && _previewCheckedFor != book.id) {
        WidgetsBinding.instance.addPostFrameCallback(
          (_) => _checkPreview(book.id),
        );
      }
      final pv = fromBook ?? _preview;
      if (pv == null) {
        // Namuna hali aniqlanmagan — joy egasi (tugma "sakramasin").
        return V2BottomBar(
          children: [
            Expanded(
              child: Container(
                height: 52,
                decoration: BoxDecoration(
                  color: c.surfaceSunken,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
          ],
        );
      }
      // Admin namuna yuklamagan kitob — pastki panel yo'q.
      if (!pv.ebook && !pv.audio) return const SizedBox.shrink();
      final listenOnly = pv.audio && !pv.ebook;
      return V2BottomBar(
        children: [
          Expanded(
            child: AppButton.soft(
              label: listenOnly
                  ? LocaleKeys.v2book_preview_listen.tr()
                  : LocaleKeys.v2book_preview_read.tr(),
              icon: listenOnly ? V2Icons.headphones : V2Icons.openBook,
              loading: _isPreviewLoading,
              onPressed: () => _handlePreviewAction(book, lang),
            ),
          ),
        ],
      );
    }

    final accessible = _accessible(book);
    if (ebook && audio) {
      Widget readBtn(bool primary) => _CtaButton(
        primary: primary,
        icon: V2Icons.openBook,
        iconSize: 18,
        label: LocaleKeys.v2book_read.tr(),
        subtitle: _ebookWhere(),
        loading: _isReadLoading,
        onPressed: () => _handleReadAction(book, lang),
      );
      Widget listenBtn(bool primary) => _CtaButton(
        primary: primary,
        icon: primary ? V2Icons.play : V2Icons.headphones,
        iconSize: primary ? 16 : 18,
        label: LocaleKeys.v2book_listen.tr(),
        subtitle: _audioWhere(book),
        loading: _isListenLoading,
        onPressed: () => _handleListenAction(book, lang, accessible),
      );
      return V2BottomBar(
        children: fmt == _Fmt.ebook
            ? [
                Expanded(child: listenBtn(false)),
                Expanded(child: readBtn(true)),
              ]
            : [
                Expanded(child: readBtn(false)),
                Expanded(child: listenBtn(true)),
              ],
      );
    }

    final started = audio && !ebook
        ? (_prog(ContentFormat.audio)?.percent ?? 0) > 0
        : (_prog(ContentFormat.ebook)?.percent ?? 0) > 0;
    // Progress hali kelmagan — "boshlash" deb yozib, keyin "davom ettirish"
    // ga sakramasin (kirish huquqi bor foydalanuvchida, qisqa yuklanish).
    final pending = _isAuthenticated && accessible && !_progressLoaded;
    final primary = audio && !ebook
        ? AppButton(
            label: started
                ? LocaleKeys.v2book_listen_continue.tr()
                : LocaleKeys.v2book_listen_start.tr(),
            icon: V2Icons.headphones,
            loading: _isListenLoading || pending,
            onPressed: () => _handleListenAction(book, lang, accessible),
          )
        : AppButton(
            label: started
                ? LocaleKeys.v2book_read_continue.tr()
                : LocaleKeys.v2book_read_start.tr(),
            icon: V2Icons.openBook,
            loading: _isReadLoading || pending,
            onPressed: () => _handleReadAction(book, lang),
          );
    return V2BottomBar(
      children: [
        if (canDownload) _downloadSquare(book, lang),
        Expanded(child: primary),
      ],
    );
  }

  /// `btnS` 52x52 — yuklab olish: strelka → halqa+% → belgi (bosilsa
  /// o'chirish tasdig'i).
  Widget _downloadSquare(CatalogBookModel book, String lang) {
    final c = context.c;
    final downloaded = sl<OfflineDownloadService>().isBookDownloaded(book.id);
    Widget child;
    if (_downloading) {
      child = SizedBox(
        width: 24,
        height: 24,
        child: ValueListenableBuilder<double>(
          valueListenable: _downloadProgress,
          builder: (context, p, _) => CircularProgressIndicator(
            strokeWidth: 2.4,
            value: p > 0 ? p : null,
            color: c.primary,
            backgroundColor: c.primaryMuted,
          ),
        ),
      );
    } else {
      child = AppIcon(
        downloaded ? V2Icons.check : V2Icons.download,
        size: 22,
        color: c.primary,
      );
    }
    return V2PillButton(
      onPressed: _downloading ? null : () => _onDownloadTap(book, lang),
      background: c.primarySoft,
      foreground: c.primary,
      width: 52,
      padding: EdgeInsets.zero,
      semanticLabel: downloaded
          ? LocaleKeys.v2book_downloaded.tr()
          : LocaleKeys.v2book_download.tr(),
      child: child,
    );
  }
}

/// Ikki formatli kitob CTA'si: `min-height:56; padding:6px 12px`, 2 qator.
class _CtaButton extends StatelessWidget {
  const _CtaButton({
    required this.primary,
    required this.icon,
    required this.iconSize,
    required this.label,
    required this.onPressed,
    this.subtitle,
    this.loading = false,
  });

  final bool primary;
  final AppIconData icon;
  final double iconSize;
  final String label;
  final String? subtitle;
  final bool loading;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return V2PillButton(
      onPressed: onPressed,
      loading: loading,
      background: primary ? c.primaryStrong : c.primarySoft,
      pressedBackground: primary ? c.primaryPressed : null,
      foreground: primary ? c.onPrimary : c.primary,
      icon: icon,
      iconSize: iconSize,
      label: label,
      subtitle: subtitle,
      minHeight: 56,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
    );
  }
}

class _PreviewOption extends StatelessWidget {
  const _PreviewOption({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final AppIconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Material(
      color: c.surfaceSunken,
      borderRadius: BorderRadius.circular(20),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: c.surface,
                  borderRadius: BorderRadius.circular(14),
                ),
                alignment: Alignment.center,
                child: AppIcon(icon, size: 24, color: c.primary),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  label,
                  style: TextStyle(
                    fontSize: 16,
                    height: 21 / 16,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
              ),
              AppIcon(V2Icons.chevronRight, size: 20, color: c.inkMuted),
            ],
          ),
        ),
      ),
    );
  }
}

/// Yuklanish / xato holati: sarlavha (orqaga) + markazda xabar.
class _BookMessageScaffold extends StatelessWidget {
  const _BookMessageScaffold({
    this.onBack,
    this.message,
    this.onRetry,
    this.loading = false,
  });

  final VoidCallback? onBack;

  /// Tayyor (tarjima qilingan) matn yoki backend xabari.
  final String? message;
  final VoidCallback? onRetry;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Scaffold(
      backgroundColor: c.bg,
      body: Column(
        children: [
          V2PageHeader(onLeading: onBack),
          Expanded(
            child: Center(
              child: loading
                  ? CircularProgressIndicator(color: c.primary)
                  : Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 32),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            message ?? LocaleKeys.v2book_load_error.tr(),
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 15,
                              height: 22 / 15,
                              color: c.inkSoft,
                            ),
                          ),
                          if (onRetry != null) ...[
                            const SizedBox(height: 16),
                            AppButton.soft(
                              label: LocaleKeys.v2book_retry.tr(),
                              expand: false,
                              onPressed: onRetry,
                            ),
                          ],
                        ],
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
