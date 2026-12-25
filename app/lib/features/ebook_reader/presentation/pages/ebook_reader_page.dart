import 'dart:async';
import 'dart:math' as math;

import 'package:dartz/dartz.dart' show Either, Left;
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show SelectedContent;
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:screen_protector/screen_protector.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/constants/share_links.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/network_info.dart';
import '../../../../core/router/app_router.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/guest_login_sheet.dart';
import '../../../../core/widgets/mouse_tap_detector.dart';
import '../../../../injection_container.dart';
import '../../../subscriptions/presentation/widgets/format_upsell_sheet.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../catalog/domain/usecases/books_usecases.dart';
import '../../../catalog/domain/usecases/catalog_params.dart';
import '../../../content/data/models/content_keys_model.dart';
import '../../../content/domain/content_service.dart';
import '../../../content/domain/offline_download_service.dart';
import '../../../activity/data/activity_models.dart';
import '../../../activity/domain/activity_session.dart';
import '../../../gamification/data/gamification_repository.dart';
import '../../../library/data/models/library_models.dart';
import '../../../library/domain/usecases/library_usecases.dart';
import '../../../library/presentation/progress_reporter.dart';
import '../../../profile/presentation/bloc/profile_bloc.dart';
import '../../data/epub_document.dart';
import '../../data/epub_text_extractor.dart';
import '../../data/highlight_service.dart';
import '../../domain/highlight_locator.dart';
import '../../domain/reader_block_style.dart';
import '../../domain/reader_copy_policy.dart';
import '../../domain/reader_paginator.dart';
import '../../../content/domain/perf_trace.dart';
import '../v2_icons.dart';
import '../widgets/highlight_actions_sheet.dart';
import '../widgets/pdf_reader_view.dart';
import '../widgets/reader_atoms.dart';
import '../widgets/reader_bars.dart';
import '../widgets/reader_cover_page.dart';
import '../widgets/reader_page_view.dart';
import '../widgets/reader_search_sheet.dart';
import '../widgets/reader_selection_toolbar.dart';
import '../widgets/reader_session_end_sheet.dart';
import '../widgets/reader_settings_panel.dart';
import '../widgets/reader_theme.dart';
import '../widgets/reader_toc_sheet.dart';
import '../widgets/share_quote_sheet.dart';
import 'rate_book_page.dart';
import 'reader_quotes_page.dart';

class EbookReaderPage extends StatefulWidget {
  final bool isPreview;
  final String? bookId;
  final String? bookTitle;
  final String? authorName;
  final String? coverUrl;
  final bool isSaved;
  final bool hasAudio;

  /// Book details oldindan ochib bergan EPUB (bloklar bilan).
  final EpubDocument? preLoadedEpubDocument;
  final Uint8List? preLoadedPdfBytes;
  final List<TocEntryModel>?
  preLoadedToc; // book details oldindan yuklaganда toc
  const EbookReaderPage({
    super.key,
    this.isPreview = false,
    this.bookId,
    this.bookTitle,
    this.authorName,
    this.coverUrl,
    this.isSaved = false,
    this.hasAudio = true,
    this.preLoadedEpubDocument,
    this.preLoadedPdfBytes,
    this.preLoadedToc,
  });

  @override
  State<EbookReaderPage> createState() => _EbookReaderPageState();
}

class _EbookReaderPageState extends State<EbookReaderPage>
    with WidgetsBindingObserver {
  bool _showControls = false;
  double _currentPage = 1.0;
  int _totalPages = 1;
  late PageController _pageController;

  // v2: "Ko'rinish" sozlamalari (mavzu, shrift, o'lcham, qator, varaqlash) —
  // qurilmada saqlanadi. Yuklanguncha sahifalash boshlanmaydi.
  ReaderSettings _settings = const ReaderSettings();
  bool _settingsLoaded = false;
  bool _showSettings = false;

  ReaderPalette get _palette => ReaderPalette.of(_settings.theme);

  // Shifrlangan kontent holati (bookId berilganda API'dan yuklanadi).
  // EPUB → matn (mavjud reader), PDF → baytlar (PdfReaderView).
  bool _isLoadingContent = false;
  // "Tinglash" bosilgan — listen page uchun bob metadata'si yuklanmoqda (spinner).
  bool _isListenLoading = false;
  String? _contentError;
  Uint8List? _pdfBytes;
  EpubDocument? _document; // EPUB — bloklar (sarlavha/paragraf/...)
  EpubDocument? _demoDocument; // bookId yo'q rejim (demo matn)
  bool _profileWarned = false;

  // Mundarija — backend `toc`dan keladi (klient EPUB'ni parse qilmaydi → tez, qotmaydi).
  List<TocEntryModel> _chapters = [];

  // Paginatsiya holati. Butun kitobni sinxron bo'lish (ayniqsa katta kitobda)
  // main thread'ni bloklab ANR berardi. Endi paginatsiya FON rejimida, freym
  // yield qilib bajariladi (har ~8ms da event loop'ga bo'shashadi) — UI hech
  // qachon qotmaydi. Natija keshlanadi: faqat matn/shrift/o'lcham o'zgarganda
  // qayta hisoblanadi.
  List<ReaderPage>? _pages; // tayyor sahifalar (null = hali bo'linmagan)
  // Muqova sahifasi bo'lsa 1: PageView'da matn sahifasi i → indeks i + 1.
  // Ilgari mundarija sakrashi buni hisobga olmay bir sahifa ORQAGA tushardi.
  int _coverOffset = 0;
  bool _isPaginating = false; // fon paginatsiyasi davom etyaptimi
  // [_pages] qaysi uslub bilan bo'lingan. Shrift o'zgarganda yangi paginatsiya
  // FONDA ketadi, shu paytda eski sahifalar ESKI uslubda ko'rinib turadi
  // (spinner ham, 1-sahifaga sakrash ham yo'q) — tayyor bo'lgach almashadi.
  TextStyle? _pagesStyle;
  int _pagesGeneration = 0; // PageView kaliti — controller almashganda
  String? _paginationKey; // joriy paginatsiya kaliti (matn+shrift+o'lcham)

  // Mundarija boblarining sahifalari (joriy sahifalash bo'yicha, keshlanadi).
  List<int>? _chapterPages;
  int _chapterPagesGeneration = -1;

  // O'qish progressi (faqat to'liq rejim — preview emas). Resume + 30s throttle.
  ProgressReporter? _progress;
  double? _savedPercent; // GET /progress'dan kelgan resume foizi
  bool _resumeApplied = false;
  // Resume sakrashi onPageChanged'ni ishga tushiradi — o'sha bitta hodisada
  // progress yubormaymiz (aks holda saqlangan foiz pasayib ketadi).
  bool _suppressNextProgressReport = false;

  // Iqtiboslar (faqat EPUB, to'liq rejim). Tanlash SelectionArea orqali.
  HighlightService? _highlightService;
  List<ReaderHighlight> _highlights = const [];
  final GlobalKey<SelectionAreaState> _selectionAreaKey =
      GlobalKey<SelectionAreaState>();
  String? _selectedText; // joriy tanlangan matn (SelectionArea'dan)
  bool _hasSelection = false; // tanlash faol — sahifalash/tap bloklanadi

  bool get _highlightsEnabled => !widget.isPreview && widget.bookId != null;

  // Xatcho'plar (server, EBOOK). null — yuklanmoqda. [_bookmarks] dagi
  // `position` — JORIY sahifalash bo'yicha sahifa (locator/percent'dan
  // hisoblanadi, shrift o'zgarsa qayta hisoblanadi); [_bookmarksRaw] — server.
  final ValueNotifier<List<BookmarkModel>?> _bookmarks = ValueNotifier(null);
  List<BookmarkModel>? _bookmarksRaw;

  // Faollik sessiyasi (BACKEND_API §4): varaqlash vaqtlari serverga —
  // yong'oq/maqsad/seriya serverda hisoblanadi. Ilova fonga ketganda yopiladi,
  // qaytganda yangisi ochiladi.
  ActivitySession? _activity;

  // Kitob ma'lumoti (nashr yili, muallif id — "keyingi kitob" uchun).
  CatalogBookModel? _book;

  // Sessiya (V2ReaderEnd): faol vaqt — oxirgi varaqlashdan keyingi 3 daqiqa
  // ichida va ilova oldinda bo'lgan vaqt (BACKEND_API §3.5 anti-farming).
  static const Duration _activeWindow = Duration(minutes: 3);
  DateTime _lastTurn = DateTime.now();
  DateTime _lastCredit = DateTime.now();
  Duration _active = Duration.zero;
  bool _appResumed = true;
  final Set<int> _readPages = {};
  int _sessionShownMinutes = 0;
  bool _finishOpen = false;

  // Excerpt from Chapter 1 of The Great Gatsby (faqat demo — bookId yo'q rejim)
  final String _bookText =
      "In my younger and more vulnerable years my father gave me some advice that I've been turning over in my mind ever since.\n\n"
      "\"Whenever you feel like criticizing any one,\" he told me, \"just remember that all the people in this world haven't had the advantages that you've had.\"\n\n"
      "He didn't say any more but we've always been unusually communicative in a reserved way, and I understood that he meant a great deal more than that. In consequence I'm inclined to reserve all judgments, a habit that has opened up many curious natures to me and also made me the victim of not a few veteran bores. The abnormal mind is quick to detect and attach itself to this quality when it appears in a normal person, and so it came about that in college I was unjustly accused of being a politician, because I was privy to the secret griefs of wild, unknown men.\n\n"
      "Reserving judgments is a matter of infinite hope. I am still a little afraid of missing something if I forget that, as my father snobbishly suggested, and I snobbishly repeat, a sense of the fundamental decencies is parcelled out unequally at birth.\n\n"
      "And, after boasting this way of my tolerance, I come to the admission that it has a limit. Conduct may be founded on the hard rock or the wet marshes, but after a certain point I don't care what it's founded on. When I came back from the East last autumn I felt that I wanted the world to be in uniform and at a sort of moral attention forever; I wanted no more riotous excursions with privileged glimpses into the human heart.";

  /// "Tinglash" tugmasi: uzatilgan `hasAudio` ishonchsiz (standart `true`,
  /// "Davom et"/oflayn/push) — kitobning haqiqiy formatlarini tekshiramiz.
  late bool _hasAudio;

  /// [perf] ochilish vaqtlari (faqat debug/profile): route push → kontent →
  /// parse → sahifalash → birinchi sahifa. `adb logcat | grep "\[perf\]"`.
  final PerfTrace _perf = PerfTrace('reader');

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _hasAudio = widget.hasAudio;
    _perf.mark(
      'open',
      detail: widget.preLoadedEpubDocument != null
          ? 'preloaded epub'
          : widget.preLoadedPdfBytes != null
          ? 'preloaded pdf'
          : widget.isPreview
          ? 'preview'
          : 'load',
    );
    _pageController = PageController(initialPage: 0);
    // Activate screenshot protection for DRM content
    if (!kIsWeb) ScreenProtector.preventScreenshotOn();
    if (_highlightsEnabled && sl.isRegistered<HighlightService>()) {
      _highlightService = sl<HighlightService>()
        ..revision.addListener(_onHighlightsChanged);
      _highlights = _highlightService!.forBook(widget.bookId!);
    }
    if (widget.bookId != null) {
      if (widget.preLoadedEpubDocument != null ||
          widget.preLoadedPdfBytes != null) {
        _document = widget.preLoadedEpubDocument;
        _pdfBytes = widget.preLoadedPdfBytes;
        _chapters =
            widget.preLoadedToc ?? const []; // mundarija (book details'dан)
      } else {
        _loadContent();
      }
      // Progress faqat to'liq rejimda (preview emas).
      if (!widget.isPreview) {
        _progress = ProgressReporter(bookId: widget.bookId!, format: 'EBOOK');
        _startActivity();
        _progress!.fetchSaved().then((saved) {
          if (!mounted || saved == null) return;
          _wasFinished = saved.finishedAt != null;
          setState(() => _savedPercent = saved.percent);
          // Paginatsiya allaqachon tugagan bo'lsa, resume'ni shu yerda qo'llaymiz
          // (aks holda _paginateAsync tugaganda o'zi qo'llaydi).
          _applySavedResume();
        });
      }
      _loadBookmarks();
      _loadBookMeta();
    } else {
      _bookmarks.value = const [];
    }
  }

  bool _settingsRequested = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_settingsRequested) return;
    _settingsRequested = true;
    // Saqlangan sozlama bo'lmasa — ilova rejimiga mos mavzu (Oq / Tun).
    final isDark = Theme.of(context).brightness == Brightness.dark;
    ReaderSettingsStore.load(
      isDark ? ReaderTheme.black : ReaderTheme.white,
    ).then((s) {
      if (!mounted) return;
      _perf.mark('settings loaded');
      setState(() {
        _settings = s;
        _settingsLoaded = true;
      });
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    // Deactivate screenshot protection when leaving the reader
    if (!kIsWeb) ScreenProtector.preventScreenshotOff();
    _highlightService?.revision.removeListener(_onHighlightsChanged);
    _progress?.dispose(); // yakuniy progressni yuboradi
    _endActivity();
    _pageController.dispose();
    _readerFocusNode.dispose();
    _bookmarks.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _lastCredit = DateTime.now();
      _appResumed = true;
      // Fonda yopilgan sessiya o'rniga yangisi.
      if (_activity?.isEnded ?? false) _startActivity();
      _activity?.setForeground(true);
    } else if (_appResumed) {
      _creditActive();
      _appResumed = false;
      _activity?.setForeground(false);
    }
    // Fonga ketdi — sessiya yopiladi (fonda ochiq qolgan kitob hisoblanmaydi)
    // va oxirgi joy darhol yuboriladi (ilova fonda o'ldirilsa 30 s'lik
    // throttle ichidagi varaqlash yo'qolmasin).
    if (state == AppLifecycleState.paused) {
      _endActivity();
      final progress = _progress;
      if (progress != null) unawaited(progress.flush());
    }
  }

  // ── Sessiya ──────────────────────────────────────────────────────────────

  void _creditActive() {
    final now = DateTime.now();
    if (_appResumed) {
      final until = _lastTurn.add(_activeWindow);
      final end = now.isBefore(until) ? now : until;
      if (end.isAfter(_lastCredit)) _active += end.difference(_lastCredit);
    }
    _lastCredit = now;
  }

  void _onPageTurn(int from, int to) {
    // Resume sakrashi — foydalanuvchi varaqlamagan.
    if (!_suppressNextProgressReport) _activity?.pageTurn();
    _creditActive();
    _lastTurn = DateTime.now();
    if (to > from && from > _coverOffset) _readPages.add(from);
  }

  int get _sessionMinutes {
    _creditActive();
    return _active.inMinutes;
  }

  bool get _isAuthed =>
      sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;

  /// Faollik sessiyasini ochadi (to'liq rejim, kirgan foydalanuvchi).
  void _startActivity() {
    if (widget.isPreview || widget.bookId == null || !_isAuthed) return;
    final s = ActivitySession(bookId: widget.bookId!, format: 'EBOOK');
    _activity = s;
    s.start(position: _activityPosition());
  }

  /// Sessiyani yopadi (reader yopildi / ilova fonga ketdi). Natija
  /// (yong'oq, maqsad, celebrations) `ActivityHooks` orqali tarqaladi va
  /// gamifikatsiya qayta yuklanadi — reader javobni kutmaydi.
  void _endActivity() {
    final s = _activity;
    if (s == null || s.isEnded) return;
    unawaited(s.end(position: _activityPosition()));
  }

  /// Joriy joy: kitob foizi, bob (`toc[]` indeksi) va bosma bet.
  ActivityPosition? _activityPosition() {
    if (_totalPages <= 0 || (_pages == null && _pdfBytes == null)) return null;
    final page = _currentPage.toInt();
    final percent = (_currentPage / _totalPages) * 100;
    final chapter = _pages != null ? _chapterIndexAt(page) : -1;
    return ActivityPosition(
      percent: percent,
      chapterIndex: chapter >= 0 ? chapter : null,
      printPage: _printPageFor(percent),
    );
  }

  /// Bosma bet: `floor(percent/100 × pageCount) + 1` (BACKEND_API §3.17);
  /// `pageCount` noma'lum — `null`.
  int? _printPageFor(double percent) {
    final count = _book?.ebookEdition?.pageCount;
    if (count == null || count <= 0) return null;
    return ((percent.clamp(0, 100) / 100 * count).floor() + 1).clamp(1, count);
  }

  /// Orqaga: panel/tanlovni yopadi; yetarli o'qilgan bo'lsa — sessiya
  /// yakuni (V2ReaderEnd), so'ng chiqish.
  Future<void> _handleBack() async {
    if (_showSettings) {
      setState(() => _showSettings = false);
      return;
    }
    if (_hasSelection) {
      _clearSelection();
      return;
    }
    final minutes = _sessionMinutes;
    final showSummary =
        !widget.isPreview &&
        widget.bookId != null &&
        _isAuthed &&
        minutes >= 1 &&
        minutes > _sessionShownMinutes;
    if (showSummary) {
      _sessionShownMinutes = minutes;
      // Navbatdan tashqari heartbeat — oyna server yig'indisidan (bugungi
      // daqiqa, sessiya yong'og'i/sahifasi, seriya) to'ldiriladi (§4.2).
      // Oflayn/xato — lokal hisob (avvalgidek).
      final r = await _activity?.flushNow(
        timeout: const Duration(milliseconds: 1500),
      );
      if (!mounted) return;
      final g = GamificationRepository.instance.summary.value;
      final close = await showReaderSessionEndSheet(
        context,
        palette: _palette,
        summary: ReaderSessionSummary(
          todayMinutes: r?.today?.minutes ?? (g.todayMinutes + minutes),
          goalMinutes: r?.today?.goalMinutes ?? g.goalMinutes,
          streakDays: r?.streak ?? g.streakDays,
          // Yong'oqni faqat server beradi — oflayn/xato bo'lsa taxminiy
          // "+N" ko'rsatilmaydi (ilgari `min(daqiqa, 60)` — hisoblanmagan
          // yong'oq va'da qilinardi).
          acorns: r?.sessionAcorns ?? 0,
          pagesRead: r?.sessionPages ?? math.max(_readPages.length, 1),
        ),
      );
      if (close != true || !mounted) return;
    }
    if (mounted) Navigator.of(context).pop();
  }

  // ── Ma'lumot yuklash ─────────────────────────────────────────────────────

  Future<void> _loadBookmarks() async {
    if (!_isAuthed || widget.bookId == null) {
      _bookmarks.value = const [];
      return;
    }
    final res = await sl<GetBookmarksUseCase>()(widget.bookId!);
    if (!mounted) return;
    res.fold((_) => _bookmarks.value = const [], (list) {
      _bookmarksRaw = list
          .where((b) => b.format.isEmpty || b.format == 'EBOOK')
          .toList();
      _resolveBookmarks();
    });
  }

  /// Server xatcho'plarini JORIY sahifalashdagi sahifaga bog'laydi:
  /// `locator` (blok + siljish) → aniq sahifa; bo'lmasa `percent`; eski
  /// yozuvlarda — saqlangan qurilma sahifasi (`position`). Sahifalash
  /// o'zgarganda (shrift/o'lcham) qayta chaqiriladi.
  void _resolveBookmarks() {
    final raw = _bookmarksRaw;
    if (raw == null) return;
    _bookmarks.value = [for (final b in raw) b.withPosition(_bookmarkPage(b))]
      ..sort((a, b) => a.position.compareTo(b.position));
  }

  int _bookmarkPage(BookmarkModel b) {
    final total = _totalPages;
    final loc = b.locator;
    if (loc != null && _pages != null) {
      final page = _pageOfBlockOffset(loc.blockStart, loc.offStart);
      if (page != null) return page;
    }
    final percent = b.percent;
    if (percent != null && total > 0 && _pages != null) {
      return _pageForPercent(percent, total);
    }
    return b.position;
  }

  /// Saqlangan kitob foizi → sahifa (1-based). Foiz `joriy sahifa / jami ×
  /// 100` sifatida yuboriladi ([_reportTextProgress], xatcho'p `percent`) —
  /// teskarisi `foiz × jami`. Ilgari `(jami − 1)` bilan hisoblanardi va kitob
  /// birinchi yarmida qayta ochilganda bir sahifa OLDINGA o'tib ketardi.
  static int _pageForPercent(double percent, int total) {
    if (total <= 1) return 1;
    return ((percent.clamp(0.0, 100.0) / 100) * total).round().clamp(1, total);
  }

  /// Joriy sahifaning boshidagi joy (xatcho'p `locator`i).
  BookmarkLocator? _currentLocator() {
    final pages = _pages;
    if (pages == null || pages.isEmpty) return null;
    final i = _currentPage.toInt() - 1 - _coverOffset;
    if (i < 0 || i >= pages.length) return null;
    final items = pages[i].items;
    if (items.isEmpty) return null;
    final first = items.first;
    return BookmarkLocator(
      blockStart: first.blockIndex,
      offStart: first.startOffset,
    );
  }

  /// Kitob ma'lumoti (nashr yili, muallif — "keyingi kitob") va "Tinglash"
  /// tugmasi uchun haqiqiy format: uzatilgan `hasAudio` ishonchsiz (standart
  /// `true`, "Davom et"/oflayn/push). Ilgari bu ikki narsa uchun bir xil
  /// `GET /books/:id` ikki marta chaqirilardi — endi bitta so'rov.
  Future<void> _loadBookMeta() async {
    final id = widget.bookId;
    if (id == null || id.isEmpty || !sl.isRegistered<GetBookUseCase>()) return;
    final res = await sl<GetBookUseCase>()(id);
    if (!mounted) return;
    res.fold(
      (_) {},
      (book) => setState(() {
        _book = book;
        _hasAudio = book.hasAudio;
      }),
    );
  }

  /// Matn reader sahifa o'zgarganda progress yuboradi (throttled).
  void _reportTextProgress() {
    if (_progress == null || _totalPages <= 0) return;
    final pos = _activityPosition();
    final percent = (_currentPage / _totalPages) * 100;
    _progress!.update(
      position: _currentPage.toInt(),
      percent: percent,
      chapterIndex: pos?.chapterIndex,
      printPage: pos?.printPage,
    );
    if (pos != null) _activity?.updatePosition(pos);
  }

  // Bundle qilingan reader shriftlari (assets/fonts) — runtime tarmoq yuklamasi
  // yo'q, offline ishlaydi, paginatsiya metrikasi darhol to'g'ri.
  // Tinos = Times New Roman, Arimo = Arial muqobillari. v2: o'lcham 1:1 px.
  TextStyle _getTextStyle(Color textColor) {
    return TextStyle(
      fontFamily: _settings.family.family,
      fontSize: _settings.fontSize.toDouble(),
      height: _settings.lineHeight,
      color: textColor,
      fontWeight: FontWeight.w400,
    );
  }

  /// Matn maydoni chegaralari (dizayn: matn tepasi 90px, sahifa raqami
  /// pastdan 30px + 16px satr, orada 14px).
  double _textTop(BuildContext context) => ReaderInsets.top(context, 90);
  double _counterBottom(BuildContext context) =>
      ReaderInsets.bottom(context, 30);
  double _textBottom(BuildContext context) => _counterBottom(context) + 30;

  /// Konstreyntlar ma'lum bo'lgach, kerak bo'lsa fon paginatsiyasini boshlaydi.
  /// Build ichidan chaqiriladi: agar kalit o'zgargan bo'lsa (birinchi marta,
  /// shrift/o'lcham/orientatsiya o'zgarishi) eski natijani tozalab, yangi
  /// paginatsiyani microtask'da ishga tushiradi. setState QILMAYDI (build
  /// ichida) — shunchaki maydonlarni o'rnatadi.
  ///
  /// MUHIM: paginatsiya ham, render ham AYNAN [columnWidth] dan foydalanadi,
  /// aks holda sahifadagi satrlar soni mos kelmay qoladi.
  void _ensurePagination(
    EpubDocument document,
    TextStyle style,
    double columnWidth,
    double maxHeight,
    int coverOffset,
    int? previewPageCap,
  ) {
    final key =
        '${identityHashCode(document)}|${document.blocks.length}|'
        '${document.plainText.length}|${_settings.fontSize}|'
        '${_settings.family.name}|${_settings.spacing.name}|'
        '${columnWidth.toStringAsFixed(1)}|'
        '${maxHeight.toStringAsFixed(1)}';
    if (_paginationKey == key) {
      return; // shu kalit uchun tayyor yoki bajarilyapti
    }

    _paginationKey = key;
    // Eski sahifalar (bo'lsa) yangi paginatsiya tugaguncha ko'rinib turadi.
    _isPaginating = true;
    scheduleMicrotask(
      () => _paginateAsync(
        document,
        style,
        columnWidth,
        maxHeight,
        key,
        coverOffset,
        previewPageCap,
      ),
    );
  }

  /// Matnni sahifalarga bo'ladi — har ~8ms da event loop'ga yield qilib,
  /// shunda UI thread bloklanmaydi (katta kitobda ham ANR yo'q). Kalit
  /// o'zgarsa (foydalanuvchi shriftni o'zgartirdi) joriy ish bekor qilinadi.
  Future<void> _paginateAsync(
    EpubDocument document,
    TextStyle style,
    double maxW,
    double maxH,
    String key,
    int coverOffset,
    int? previewPageCap,
  ) async {
    // Re-paginatsiyada (shrift/o'lcham o'zgarishi) o'sha o'qish joyida qolish
    // uchun joriy foizni saqlab qo'yamiz. (Serverdan kelgan resume tugagach,
    // quyida _savedPercent bo'yicha hisoblanadi — bu yerda emas, poyga bo'lmasin.)
    final double? preservePercent = _totalPages > 1
        ? ((_currentPage - 1) / (_totalPages - 1)).clamp(0.0, 1.0)
        : null;
    // Aniqroq: hozir ekrandagi sahifaning birinchi bloki va uning boshidagi
    // matn — yangi sahifalashda AYNAN shu joyni topamiz (foiz 1–2 sahifa adashadi).
    final (int, String)? preserveBlock = _currentReadingPoint();

    // Konstreyntlar hali o'rnatilmagan (h/w = 0) — butun kitobni bitta sahifaga
    // qo'yib Text() bilan render qilsak, ulkan layout main thread'ni bloklaydi
    // (ANR). Shuning uchun paginatsiyani o'tkazib yuboramiz; spinner qoladi va
    // keyingi build haqiqiy o'lcham bilan qayta paginatsiya qiladi.
    if (maxW <= 0 || maxH <= 0) {
      _paginationKey = null; // keyingi build qayta urinsin
      return;
    }

    // Bloklar bo'yicha sahifalash (sarlavha/paragraf/iqtibos/rasm/jadval —
    // har biri o'z uslubida; ReaderPaginator satr metrikalari bilan bo'ladi va
    // har ~8ms da yield qiladi — UI qotmaydi).
    final watch = Stopwatch()..start();
    // Shu hujjat shu o'lcham/shriftda sessiya ichida allaqachon bo'lingan
    // bo'lsa (kitob qayta ochildi) — tayyor natija, spinner deyarli yo'q.
    final cachedPages = ReaderPaginationCache.get(document, key);
    final pages =
        cachedPages ??
        await ReaderPaginator(
          document: document,
          theme: ReaderTextTheme(base: style, accent: _palette.primary),
          width: maxW,
          height: maxH,
          isCancelled: () => !mounted || _paginationKey != key,
        ).paginate();
    if (pages == null) return;
    if (cachedPages == null) ReaderPaginationCache.put(document, key, pages);
    if (!mounted || _paginationKey != key) return;
    _perf.mark(
      'paginated',
      detail:
          '${pages.length} pages in ${watch.elapsedMilliseconds}ms'
          '${cachedPages != null ? ', cache hit' : ''}',
    );
    final kinds = <EpubBlockType, int>{};
    for (final b in document.blocks) {
      kinds[b.type] = (kinds[b.type] ?? 0) + 1;
    }
    debugPrint(
      '[reader] paginatsiya: ${pages.length} sahifa, '
      '${document.blocks.length} blok, ${watch.elapsedMilliseconds}ms, '
      'profil=${document.profile}, turlar=${kinds.map((k, v) => MapEntry(k.name, v))}',
    );

    // Jami sahifa: muqova + matn (preview'da cheklov bo'lsa undan oshmaydi).
    int total = coverOffset + pages.length;
    if (previewPageCap != null && total > previewPageCap) {
      total = previewPageCap;
    }
    if (total < 1) total = 1;

    // Maqsadli joy: serverdan kelgan resume hali qo'llanmagan bo'lsa — o'sha;
    // aks holda shrift/o'lcham o'zgarishida joriy joyni saqlaymiz.
    final bool applySaved = !_resumeApplied && _savedPercent != null;

    int newPage = 1;
    final blockPage = (!applySaved && preserveBlock != null)
        ? _pageForReadingPoint(pages, preserveBlock)
        : null;
    if (blockPage != null) {
      newPage = (blockPage + 1 + coverOffset).clamp(1, total);
    } else if (applySaved) {
      newPage = _pageForPercent(_savedPercent!, total);
    } else if (preservePercent != null && total > 1) {
      newPage = ((preservePercent * (total - 1)).round() + 1).clamp(1, total);
    }

    // Yangi controller KERAKLI sahifadan boshlanadi — PageView hech qachon
    // 1-sahifani ko'rsatib, keyin sakramaydi.
    final oldController = _pageController;
    _pageController = PageController(initialPage: newPage - 1);
    setState(() {
      _pages = pages;
      _pagesStyle = style;
      _pagesGeneration++;
      _totalPages = total;
      _currentPage = newPage.toDouble();
      _isPaginating = false;
      if (applySaved) _resumeApplied = true;
      _suppressNextProgressReport = false;
    });
    _resolveBookmarks(); // sahifalash o'zgardi — xatcho'p sahifalari ham
    WidgetsBinding.instance.addPostFrameCallback((_) {
      oldController.dispose();
      _perf.mark(
        'first page shown',
        detail: 'page $newPage/$total',
        once: true,
      );
    });
  }

  /// Hozir o'qilayotgan joy: sahifaning birinchi bloki + shu qismning boshidagi
  /// matn (paragraf sahifalarga bo'lingan bo'lsa qaysi qismi ekanini topish uchun).
  (int, String)? _currentReadingPoint() {
    final pages = _pages;
    if (pages == null || pages.isEmpty) return null;
    final i = (_currentPage.toInt() - 1 - _coverOffset).clamp(
      0,
      pages.length - 1,
    );
    final items = pages[i].items;
    if (items.isEmpty) return null;
    final first = items.first;
    final text = first.text.trim();
    return (first.blockIndex, text.length > 24 ? text.substring(0, 24) : text);
  }

  /// Yangi sahifalarda o'qish nuqtasi turgan sahifa (matn indeksi) yoki null.
  int? _pageForReadingPoint(List<ReaderPage> pages, (int, String) point) {
    final (block, head) = point;
    int? firstWithBlock;
    for (var i = 0; i < pages.length; i++) {
      for (final item in pages[i].items) {
        if (item.blockIndex != block) continue;
        firstWithBlock ??= i;
        // Paragraf bo'lingan bo'lsa — o'sha qism boshlangan sahifa.
        if (head.isEmpty || item.text.contains(head)) return i;
      }
      if (firstWithBlock != null && i > firstWithBlock + 3) break;
    }
    return firstWithBlock;
  }

  /// Serverdan kelgan resume foizini qo'llaydi — paginatsiya allaqachon tugagan,
  /// lekin `_savedPercent` keyinroq kelgan holat uchun (poyga). Paginatsiya
  /// jarayonida bo'lsa, u tugaganda o'zi qo'llaydi.
  void _applySavedResume() {
    if (_resumeApplied || _savedPercent == null) return;
    if (_pages == null || _isPaginating) return; // tugagach qo'llanadi
    final total = _totalPages;
    if (total < 1) return;
    final int target = _pageForPercent(_savedPercent!, total);
    _resumeApplied = true;
    _suppressNextProgressReport = target > 1;
    setState(() => _currentPage = target.toDouble());
    if (target > 1) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _pageController.hasClients) {
          _pageController.jumpToPage((target - 1).clamp(0, total - 1));
        }
      });
    }
  }

  /// Shifrlangan kontentni yuklab deshifrlaydi (doc §8):
  /// preview — ochiq namuna; to'liq — Bearer + qurilma RSA kaliti.
  Future<void> _loadContent() async {
    setState(() {
      _isLoadingContent = true;
      _contentError = null;
      _document = null;
      _pdfBytes = null;
    });

    final offline = sl<OfflineDownloadService>();
    final service = sl<ContentService>();
    final Either<Failure, DecryptedContent> result;
    if (widget.isPreview) {
      result = await service.fetchPreview(
        widget.bookId!,
        format: ContentFormat.ebook,
      );
    } else if (offline.isDownloaded(widget.bookId!, ContentFormat.ebook)) {
      // Offline-first: yuklab olingan bo'lsa lokaldan ochiladi (internetsiz).
      final offRes = await offline.open(widget.bookId!, ContentFormat.ebook);
      if (offRes.isRight()) {
        result = offRes;
      } else if (await sl<NetworkInfo>().isConnected) {
        // Lokal kalit eskirgan/buzilgan (qurilma kaliti almashgan bo'lishi
        // mumkin) — online qayta yuklab "davolaymiz": yangi kalit + fayl.
        // Shundan keyin kelgusi offline ochishlar ham ishlaydi.
        result = await offline.repair(widget.bookId!, ContentFormat.ebook);
      } else {
        // Offline va lokal ochib bo'lmadi — kalitni offline yangilab bo'lmaydi.
        result = Left(
          ServerFailure(message: LocaleKeys.download_redownload_needed.tr()),
        );
      }
    } else {
      result = await service.fetchFullContent(
        widget.bookId!,
        format: ContentFormat.ebook,
      );
    }

    if (!mounted) return;
    _perf.mark(
      'content ready',
      detail: result.fold((f) => 'error: ${f.message}', (c) => c.mime),
    );
    result.fold(
      (failure) => setState(() {
        _isLoadingContent = false;
        _contentError = failure.message;
      }),
      (content) => _handleLoadedContent(content),
    );
  }

  /// Deshifrlangan kontentni MIME bo'yicha tarqatadi: EPUB → matn, PDF → baytlar.
  Future<void> _handleLoadedContent(DecryptedContent content) async {
    if (content.isPdf) {
      _perf.mark('pdf bytes ready');
      setState(() {
        _isLoadingContent = false;
        _pdfBytes = content.bytes;
      });
      return;
    }

    if (content.isEpub) {
      try {
        final doc = await EpubTextExtractor.extractDocument(content.bytes);
        if (!mounted) return;
        _perf.mark('epub parsed', detail: '${doc.blocks.length} blocks');
        setState(() {
          _isLoadingContent = false;
          _chapters = content.toc; // backend mundarijasi (parse yo'q)
          if (doc.isEmpty) {
            _contentError = LocaleKeys.errors_book_text_error.tr();
          } else {
            _document = doc;
          }
        });
      } catch (_) {
        if (!mounted) return;
        setState(() {
          _isLoadingContent = false;
          _contentError = LocaleKeys.errors_book_open_error.tr();
        });
      }
      return;
    }

    debugPrint('[reader] qo\'llab-quvvatlanmaydigan format: ${content.mime}');
    setState(() {
      _isLoadingContent = false;
      _contentError = LocaleKeys.errors_book_open_error.tr();
    });
  }

  String get _title => (widget.bookTitle ?? '').trim();

  String get _author {
    final a = (widget.authorName ?? '').trim();
    if (a.isNotEmpty) return a;
    final book = _book;
    return book == null
        ? ''
        : book.authorNames(apiLangFromLocale(context.locale));
  }

  String? get _coverUrl {
    final u = widget.coverUrl;
    if (u != null && u.isNotEmpty) return u;
    return _book?.coverUrl;
  }

  /// bookId rejimi: yuklanish / xato / EPUB(matn) / PDF.
  /// Yuklanish holati: spinner + orqaga tugmasi. Panellar faqat matn tayyor
  /// bo'lganda chiziladi — ilgari yuklanish paytida (sekin tarmoq, tarmoq
  /// timeout'igacha) iOS'da chiqish yo'li yo'q edi (PopScope swipe'ni yopadi).
  Widget _loadingBody(ReaderPalette p) => Stack(
    children: [
      Center(child: CircularProgressIndicator(color: p.primary)),
      Positioned(
        top: ReaderInsets.top(context, 50),
        left: 8 + ReaderInsets.left(context),
        child: ReaderIconButton(
          icon: ReaderIcons.back,
          color: p.ink,
          tooltip: LocaleKeys.v2reader_back.tr(),
          onTap: _handleBack,
        ),
      ),
    ],
  );

  Widget _buildContentBody(ReaderPalette p) {
    if (_isLoadingContent) return _loadingBody(p);

    if (_contentError != null) {
      return SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 32),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                AppIcon(AppIcons.book, size: 48, color: p.soft),
                const SizedBox(height: 16),
                Text(
                  _contentError!,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 15,
                    height: 21 / 15,
                    color: p.soft,
                  ),
                ),
                const SizedBox(height: 20),
                ReaderChromeTheme(
                  palette: p,
                  child: Column(
                    children: [
                      AppButton(
                        label: LocaleKeys.v2reader_retry.tr(),
                        onPressed: _loadContent,
                        expand: false,
                      ),
                      const SizedBox(height: 8),
                      AppButton.ghost(
                        label: LocaleKeys.profile_cancel.tr(),
                        onPressed: () => Navigator.of(context).pop(),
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

    // EPUB → mavjud reflowable text reader (shrift / tema / sahifalash ishlaydi)
    if (_document != null) {
      _warnIfNewerProfile(_document!);
      final year = _book?.publishedYear;
      return _buildTextReader(
        p: p,
        document: _document!,
        title: _title,
        author: _author,
        showCover: true,
        coverUrl: _coverUrl,
        publisherLine: year == null
            ? null
            : LocaleKeys.v2reader_publisher_line.tr(
                namedArgs: {'year': '$year'},
              ),
      );
    }

    // PDF (maxsus nashrlar) → faqat zoom
    if (_pdfBytes != null) {
      return PdfReaderView(
        pdfBytes: _pdfBytes!,
        palette: p,
        bookId: widget.bookId,
        isPreview: widget.isPreview,
        title: widget.bookTitle,
        author: widget.authorName,
        resumePercent: _savedPercent,
        onProgress: (page, total) {
          if (_progress == null || total <= 0) return;
          final percent = (page / total) * 100;
          _activity?.pageTurn();
          _activity?.updatePosition(
            ActivityPosition(
              percent: percent,
              printPage: _printPageFor(percent),
            ),
          );
          _progress!.update(
            position: page,
            percent: percent,
            printPage: _printPageFor(percent),
          );
        },
      );
    }

    return _loadingBody(p);
  }

  /// "Tinglash" — listen page'ga o'tishdan OLDIN audio bob metadata'sini oldindan
  /// yuklaymiz (tugmada qisqa spinner), shunda listen page ochilishi bilan bob nomi
  /// va mundarija tugmasi darhol ko'rinadi (kech "pop-in" bo'lmaydi).
  /// Preview rejimda bob metadata'si yo'q — to'g'ridan-to'g'ri o'tamiz.
  void _toggleListen() async {
    if (_isListenLoading) return;

    final extra = <String, dynamic>{
      'bookId': widget.bookId,
      'isPreview': widget.isPreview,
      'title': widget.bookTitle,
      'author': widget.authorName,
      'coverUrl': widget.coverUrl,
      'isSaved': widget.isSaved,
      'hasEbook': true,
    };

    final bookId = widget.bookId;
    if (widget.isPreview || bookId == null) {
      _pushListen(extra);
      return;
    }

    setState(() => _isListenLoading = true);
    final result = await sl<ContentService>().getFullContentResponse(
      bookId,
      format: ContentFormat.audio,
    );
    if (!mounted) return;
    setState(() => _isListenLoading = false);

    result.fold(
      // Metadata yuklab bo'lmadi — baribir o'tamiz, listen page o'zi qayta urinadi.
      (failure) {
        // Obuna audio'ni qamramaydi (Silver) — pleyer 403 bilan ochilmasin.
        if (isFormatNotCovered(failure)) {
          showFormatUpsellSheet(context, message: failure.message);
          return;
        }
        _pushListen(extra);
      },
      (content) {
        extra['preloadedContent'] = content;
        _pushListen(extra);
      },
    );
  }

  /// Pleyerni ochadi. Pleyer yopilganda o'z `dispose`ida himoyani o'chiradi —
  /// reader hali ochiq, shuning uchun qaytgach qayta yoqamiz.
  Future<void> _pushListen(Map<String, dynamic> extra) async {
    await context.push(AppRoutes.ebookListen, extra: extra);
    if (mounted && !kIsWeb) ScreenProtector.preventScreenshotOn();
  }

  // ── Xatcho'plar ──────────────────────────────────────────────────────────

  /// Toast — root overlay orqali (ustida sheet/sahifa bo'lsa ham ko'rinadi).
  BuildContext get _toastContext =>
      AppRouter.rootNavigatorKey.currentState?.overlay?.context ?? context;

  List<BookmarkModel> _bookmarksAt(int page) =>
      (_bookmarks.value ?? const []).where((b) => b.position == page).toList();

  /// Tepa paneldagi xatcho'p: joriy sahifa xatcho'pda bo'lsa — o'chiradi,
  /// aks holda saqlaydi.
  Future<void> _toggleBookmark() async {
    if (!_isAuthed) {
      showGuestLoginSheet(context);
      return;
    }
    if (_bookmarks.value == null) return; // hali yuklanmoqda
    // Tez ikki marta bosish serverda ikkita bir xil xatcho'p yaratardi
    // (server dublikatni rad etmaydi).
    if (_bookmarkBusy) return;
    _bookmarkBusy = true;
    try {
      await _toggleBookmarkAt(_currentPage.toInt());
    } finally {
      _bookmarkBusy = false;
    }
  }

  bool _bookmarkBusy = false;
  final Set<String> _deletingBookmarks = {};

  Future<void> _toggleBookmarkAt(int page) async {
    final existing = _bookmarksAt(page);
    if (existing.isEmpty) {
      final ok = await _addBookmark('');
      if (ok && mounted) {
        AppToast.showSuccess(
          _toastContext,
          message: LocaleKeys.v2reader_bookmark_saved.tr(),
        );
      }
      return;
    }
    var ok = true;
    for (final b in existing) {
      ok = await _deleteBookmark(b) && ok;
    }
    if (ok && mounted) {
      AppToast.showWarning(
        _toastContext,
        message: LocaleKeys.v2reader_bookmark_deleted.tr(),
      );
    }
  }

  Future<bool> _addBookmark(String note) async {
    if (!_isAuthed) {
      showGuestLoginSheet(context);
      return false;
    }
    // Qurilmadan mustaqil joy: kitob foizi + aniq blok (BACKEND_API §3.27);
    // `position` (qurilma sahifasi) eski ilovalar uchun.
    final pos = _activityPosition();
    final res = await sl<CreateBookmarkUseCase>()(
      widget.bookId!,
      format: 'EBOOK',
      position: _currentPage.toInt(),
      note: note,
      percent: pos?.percent,
      chapterIndex: pos?.chapterIndex,
      locator: _currentLocator(),
    );
    if (!mounted) return false;
    return res.fold(
      (f) {
        AppToast.showError(_toastContext, message: f.message);
        return false;
      },
      (bm) {
        _bookmarksRaw = [...?_bookmarksRaw, bm];
        _bookmarks.value = [
          ...?_bookmarks.value,
          bm.withPosition(_currentPage.toInt()),
        ]..sort((a, b) => a.position.compareTo(b.position));
        return true;
      },
    );
  }

  Future<bool> _deleteBookmark(BookmarkModel bm) async {
    // Takroriy bosish — ikkinchi DELETE 404 xato toast'ini chiqarardi.
    if (!_deletingBookmarks.add(bm.id)) return false;
    final Either<Failure, void> res;
    try {
      res = await sl<DeleteBookmarkUseCase>()(bm.id);
    } finally {
      _deletingBookmarks.remove(bm.id);
    }
    if (!mounted) return false;
    return res.fold(
      (f) {
        AppToast.showError(_toastContext, message: f.message);
        return false;
      },
      (_) {
        _bookmarksRaw = _bookmarksRaw?.where((e) => e.id != bm.id).toList();
        _bookmarks.value = (_bookmarks.value ?? const [])
            .where((e) => e.id != bm.id)
            .toList();
        return true;
      },
    );
  }

  /// Izoh raqami bosilganda — izoh matni pastki oynada.
  void _showFootnote(EpubDocument document, String id) {
    final text = document.footnotes[id];
    if (text == null || text.isEmpty) return;
    final p = _palette;
    showReaderSheet<void>(
      context,
      palette: p,
      builder: (ctx) => ReaderSheetFrame(
        child: SingleChildScrollView(
          child: Text(
            text,
            style: _getTextStyle(p.chrome.ink).copyWith(height: 1.5),
          ),
        ),
      ),
    );
  }

  /// EPUB profili reader qo'llaganidan yangi bo'lsa — bir marta ogohlantiramiz
  /// (kitob baribir ochiladi, notanish teglar oddiy matn bo'lib chiqadi).
  void _warnIfNewerProfile(EpubDocument document) {
    final profile = document.profile;
    if (_profileWarned ||
        profile == null ||
        profile <= EpubDocument.supportedProfile) {
      return;
    }
    _profileWarned = true;
    debugPrint(
      '[reader] EPUB profile $profile > ${EpubDocument.supportedProfile}',
    );
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        AppToast.showWarning(
          context,
          message: LocaleKeys.reader_update_for_book.tr(),
        );
      }
    });
  }

  /// Sahifaga (1-based) o'tadi.
  void _jumpToPage(int page) {
    if (!_pageController.hasClients || _totalPages <= 0) return;
    final target = page.clamp(1, _totalPages);
    _pageController.jumpToPage(target - 1);
    setState(() => _currentPage = target.toDouble());
  }

  // ── Iqtiboslar ────────────────────────────────────────────────────────────

  void _onHighlightsChanged() {
    final service = _highlightService;
    if (!mounted || service == null) return;
    // Faqat span'lar o'zgaradi — paginatsiya qayta hisoblanmaydi.
    setState(() => _highlights = service.forBook(widget.bookId!));
  }

  /// Matn reader'ni SelectionArea ga o'raydi (faqat to'liq rejim EPUB).
  ///
  /// PageView'dan TASHQARIDA turadi: SelectableRegion'ning gorizontal drag
  /// recognizer'i PageView'dan ichkarida bo'lsa sahifa surishni yutib qo'yardi.
  /// Tap'ni esa ichkaridagi GestureDetector (panellar) yutadi.
  Widget _wrapSelectionArea(Widget child) {
    if (!_highlightsEnabled || _highlightService == null) return child;
    final p = _palette;
    // Klaviatura (Ctrl/Cmd+C) nusxasi ham shu chegaraga bo'ysunsin (DRM).
    return Actions(
      actions: <Type, Action<Intent>>{
        CopySelectionTextIntent: CallbackAction<CopySelectionTextIntent>(
          onInvoke: (_) {
            final text = _selectedText;
            if (text != null && text.trim().isNotEmpty) _copyQuote(text);
            return null;
          },
        ),
      },
      child: Theme(
        data: Theme.of(context).copyWith(
          textSelectionTheme: TextSelectionThemeData(
            selectionColor: p.selection,
            selectionHandleColor: p.primary,
            cursorColor: p.primary,
          ),
        ),
        child: DefaultSelectionStyle(
          selectionColor: p.selection,
          cursorColor: p.primary,
          child: SelectionArea(
            key: _selectionAreaKey,
            onSelectionChanged: _onSelectionChanged,
            contextMenuBuilder: (context, state) => ReaderSelectionToolbar(
              anchors: state.contextMenuAnchors,
              palette: _palette,
              copyAllowed: ReaderCopyPolicy.allows(_selectedText ?? ''),
              onCategory: _saveSelection,
              onCopy: () {
                final text = _selectedText;
                _clearSelection();
                if (text != null) _copyQuote(text);
              },
              onShare: () {
                final text = _selectedText;
                _clearSelection();
                if (text != null) _openShareQuote(text);
              },
            ),
            child: child,
          ),
        ),
      ),
    );
  }

  void _onSelectionChanged(SelectedContent? content) {
    final text = content?.plainText;
    _selectedText = text;
    final active = text != null && text.trim().isNotEmpty;
    if (active == _hasSelection) return;
    void apply() {
      if (mounted && active != _hasSelection) {
        setState(() => _hasSelection = active);
      }
    }

    // Layout/build paytida chaqirilishi mumkin — setState'ni kechiktiramiz.
    if (SchedulerBinding.instance.schedulerPhase ==
        SchedulerPhase.persistentCallbacks) {
      WidgetsBinding.instance.addPostFrameCallback((_) => apply());
    } else {
      apply();
    }
  }

  void _clearSelection() {
    final region = _selectionAreaKey.currentState?.selectableRegion;
    region?.hideToolbar();
    region?.clearSelection();
    _selectedText = null;
    if (_hasSelection && mounted) setState(() => _hasSelection = false);
  }

  /// Tanlangan matnni joriy sahifada topib, iqtibos sifatida saqlaydi.
  Future<void> _saveSelection(int colorIndex) async {
    final text = _selectedText;
    final pages = _pages;
    final service = _highlightService;
    final document = _document;
    _clearSelection();
    if (text == null || pages == null || service == null || document == null) {
      return;
    }
    final pageIndex = (_currentPage.toInt() - 1 - _coverOffset);
    if (pageIndex < 0 || pageIndex >= pages.length) return;
    final pos = HighlightLocator.locate(
      pages[pageIndex],
      text,
      ReaderTextTheme(
        base: _pagesStyle ?? const TextStyle(),
        accent: _palette.primary,
      ),
    );
    if (pos == null) {
      AppToast.showWarning(
        context,
        message: LocaleKeys.errors_something_went_wrong.tr(),
      );
      return;
    }
    final quote = HighlightLocator.textFor(document, pos);
    await service.add(
      bookId: widget.bookId!,
      blockStart: pos.blockStart,
      offStart: pos.offStart,
      blockEnd: pos.blockEnd,
      offEnd: pos.offEnd,
      text: quote.isNotEmpty ? quote : text.trim(),
      colorIndex: colorIndex,
    );
    if (!mounted) return;
    AppToast.showSuccess(context, message: LocaleKeys.highlight_saved.tr());
  }

  /// Ulashish/nusxalash matni + kitob nomi. Chaqiruvchi avval
  /// [_ensureCopyAllowed] bilan chegarani tekshiradi.
  String _quoteText(String text, {bool withLink = false}) {
    final body = text.trim();
    final title = (widget.bookTitle ?? '').trim();
    final quote = title.isEmpty ? body : '$body\n— $title';
    final id = widget.bookId;
    // Ulashishda kitobga havola ham qo'shiladi (nusxalashda yo'q).
    return withLink && id != null
        ? '$quote\n\n${ShareLinks.book(id, slug: _book?.slug)}'
        : quote;
  }

  /// Uzun tanlov (butun sahifa) nusxalanmaydi — ogohlantirish ko'rsatiladi.
  bool _ensureCopyAllowed(String text) {
    if (ReaderCopyPolicy.allows(text)) return true;
    AppToast.showWarning(
      _toastContext,
      message: LocaleKeys.highlight_copy_limit.tr(
        namedArgs: {'max': '${ReaderCopyPolicy.maxChars}'},
      ),
    );
    return false;
  }

  Future<void> _copyQuote(String text) async {
    if (!_ensureCopyAllowed(text)) return;
    await Clipboard.setData(ClipboardData(text: _quoteText(text)));
    if (!mounted) return;
    AppToast.showSuccess(
      _toastContext,
      message: LocaleKeys.highlight_copied.tr(),
    );
  }

  /// V2ShareQuote — iqtibos kartasi (rasm) bilan ulashish.
  void _openShareQuote(String text, {BuildContext? from}) {
    if (!_ensureCopyAllowed(text)) return;
    showShareQuoteSheet(
      from ?? context,
      palette: _palette,
      quote: text.trim(),
      bookTitle: _title,
      author: _author,
      coverUrl: _coverUrl,
      caption: _quoteText(text, withLink: true),
      onCopy: () => _copyQuote(text),
    );
  }

  /// Mavjud iqtibos bosilganda — amallar oynasi.
  void _onHighlightTap(ReaderHighlight h) {
    if (_hasSelection) {
      _clearSelection();
      return;
    }
    _openHighlightActions(h);
  }

  void _openHighlightActions(ReaderHighlight h, {BuildContext? from}) {
    final service = _highlightService;
    if (service == null) return;
    final ctx = from ?? context;
    showHighlightActionsSheet(
      ctx,
      highlight: h,
      palette: _palette,
      copyAllowed: ReaderCopyPolicy.allows(h.text),
      onCategory: (i) => service.updateColor(h.id, i),
      onNote: (note) async {
        await service.updateNote(h.id, note);
        if (!mounted) return;
        AppToast.showSuccess(
          _toastContext,
          message: LocaleKeys.v2reader_note_saved.tr(),
        );
      },
      onCopy: () => _copyQuote(h.text),
      onShare: () => _openShareQuote(h.text, from: ctx),
      onDelete: () async {
        await service.remove(h.id);
        if (!mounted) return;
        AppToast.showSuccess(
          _toastContext,
          message: LocaleKeys.highlight_deleted.tr(),
        );
      },
    );
  }

  /// Iqtibos boshlanadigan sahifa (1-based; blok + offset bo'yicha — shrift
  /// o'zgargan bo'lsa ham to'g'ri sahifa) yoki null.
  int? _pageOfHighlight(ReaderHighlight h) =>
      _pageOfBlockOffset(h.blockStart, h.offStart);

  /// Blok + blok ichidagi siljish turgan sahifa (1-based) yoki null.
  int? _pageOfBlockOffset(int blockStart, int offStart) {
    final pages = _pages;
    if (pages == null) return null;
    int? target;
    outer:
    for (var i = 0; i < pages.length; i++) {
      for (final item in pages[i].items) {
        if (item.blockIndex > blockStart) break outer;
        if (item.blockIndex != blockStart) continue;
        target ??= i;
        if (item.startOffset <= offStart) target = i;
      }
    }
    return target == null ? null : target + 1 + _coverOffset;
  }

  void _jumpToHighlight(ReaderHighlight h) {
    final page = _pageOfHighlight(h);
    if (page != null) _jumpToPage(page);
  }

  /// V2Quotes — to'liq ekran iqtiboslar (+ xatcho'plar filtri).
  Future<void> _openQuotesPage() async {
    final service = _highlightService;
    final bookId = widget.bookId;
    if (service == null || bookId == null) return;
    setState(() => _showControls = false);
    final result = await Navigator.of(context).push<Object?>(
      MaterialPageRoute(
        builder: (_) => ReaderQuotesPage(
          palette: _palette,
          bookId: bookId,
          bookTitle: _title,
          service: service,
          pageOf: _pageOfHighlight,
          chapterOfPage: _chapterTitleAt,
          onShareHighlight: (ctx, h) => _openShareQuote(h.text, from: ctx),
          onHighlightMore: (ctx, h) => _openHighlightActions(h, from: ctx),
          onShareBook: _shareBook,
          bookmarks: _bookmarks,
          onDeleteBookmark: _deleteBookmark,
        ),
      ),
    );
    if (!mounted) return;
    if (result is ReaderHighlight) _jumpToHighlight(result);
    if (result is int) _jumpToPage(result);
  }

  void _shareBook(BuildContext from) {
    final box = from.findRenderObject() as RenderBox?;
    final id = widget.bookId;
    final shareText = id != null
        ? ShareLinks.book(id, slug: _book?.slug)
        : (_author.isNotEmpty
              ? '«$_title» — $_author. Falaq Nashr'
              : '«$_title». Falaq Nashr');
    SharePlus.instance.share(
      ShareParams(
        text: shareText,
        sharePositionOrigin: box != null
            ? box.localToGlobal(Offset.zero) & box.size
            : null,
      ),
    );
  }

  // ── Mundarija ─────────────────────────────────────────────────────────────

  /// Bob boshlanadigan sahifa (1-based): avval `anchor` (aniq matn parchasi)
  /// orqali, topilmasa `percent` zaxira.
  int _chapterStartPage(TocEntryModel chapter, {bool log = false}) {
    final pages = _pages;

    // 1. Anchor orqali aniq sakrash (eng ishonchli usul).
    if (pages != null && pages.isNotEmpty) {
      final anchor = chapter.anchor;
      final doc = _document;
      if (anchor != null && anchor.trim().isNotEmpty) {
        // 1a. Anchor → blok (bo'shliqlar normallashtirilgan qidiruv) → shu
        //     blok BOSHLANADIGAN sahifa. To'liq topilmasa — qisqaroq boshi.
        final full = anchor.trim();
        final needles = <String>[
          full,
          if (full.length > 30) full.substring(0, 30),
        ];
        if (doc != null) {
          for (final needle in needles) {
            final blockIndex = doc.blockIndexForAnchor(needle);
            if (blockIndex == null) continue;
            for (int i = 0; i < pages.length; i++) {
              if (pages[i].startingBlocks.contains(blockIndex)) {
                return i + 1 + _coverOffset;
              }
            }
            // Blok sahifa o'rtasida bo'linib boshlangan bo'lsa — uni o'z ichiga
            // olgan birinchi sahifa.
            for (int i = 0; i < pages.length; i++) {
              if (pages[i].items.any((it) => it.blockIndex == blockIndex)) {
                return i + 1 + _coverOffset;
              }
            }
          }
        }
        // 1b. Zaxira: sahifa matnida qidirish.
        for (final needle in needles) {
          for (int i = 0; i < pages.length; i++) {
            if (pages[i].text.contains(needle)) {
              return i + 1 + _coverOffset;
            }
          }
        }
      }
    }

    // 2. Percent zaxira (anchor topilmadi yoki yo'q).
    if (log) {
      debugPrint(
        '[reader] toc anchor topilmadi → percent ${chapter.percent}: '
        '"${(chapter.anchor ?? '').replaceAll(String.fromCharCode(10), ' / ')}"',
      );
    }
    final p = (chapter.percent / 100).clamp(0.0, 1.0);
    return ((p * (_totalPages - 1)).round() + 1).clamp(1, _totalPages);
  }

  /// Barcha boblarning sahifalari (joriy sahifalash uchun keshlanadi).
  List<int> get _chapterPagesList {
    if (_chapters.isEmpty || _pages == null) return const [];
    if (_chapterPagesGeneration != _pagesGeneration || _chapterPages == null) {
      _chapterPagesGeneration = _pagesGeneration;
      _chapterPages = [for (final c in _chapters) _chapterStartPage(c)];
    }
    return _chapterPages!;
  }

  /// [page] qaysi bobda (indeks) yoki -1.
  int _chapterIndexAt(int page) {
    final starts = _chapterPagesList;
    var index = -1;
    for (var i = 0; i < starts.length; i++) {
      if (starts[i] <= page) index = i;
    }
    return index;
  }

  String _chapterTitle(int i) {
    final t = _chapters[i].title?.localize(apiLangFromLocale(context.locale));
    return (t == null || t.trim().isEmpty)
        ? LocaleKeys.v2player_chapter_n.tr(args: ['${i + 1}'])
        : t.trim();
  }

  String? _chapterTitleAt(int page) {
    final i = _chapterIndexAt(page);
    return i < 0 ? null : _chapterTitle(i);
  }

  /// "Bob oxirigacha N bet" (mundarija bo'lmasa — null).
  String? _chapterLeftLabel(int page) {
    final starts = _chapterPagesList;
    final i = _chapterIndexAt(page);
    if (i < 0) return null;
    var end = _totalPages + 1;
    for (var j = i + 1; j < starts.length; j++) {
      if (starts[j] > page) {
        end = starts[j];
        break;
      }
    }
    final left = end - page - 1;
    return left <= 0
        ? LocaleKeys.v2reader_chapter_last_page.tr()
        : LocaleKeys.v2reader_chapter_pages_left.tr(namedArgs: {'n': '$left'});
  }

  // Serverga yuboriladigan foiz bilan bir xil formula (sahifa / jami) — ilgari
  // o'quvchida 86%, bosh sahifada boshqa raqam chiqardi.
  int get _readPercent => _totalPages > 0
      ? ((_currentPage / _totalPages) * 100).round().clamp(0, 100)
      : 0;

  ReaderSheetData _sheetData() {
    final page = _currentPage.toInt();
    final current = _chapterIndexAt(page);
    final starts = _chapterPagesList;
    return ReaderSheetData(
      palette: _palette,
      bookTitle: _title.isNotEmpty ? _title : 'Falaq',
      percent: _readPercent,
      currentPage: page,
      chapters: [
        for (var i = 0; i < _chapters.length; i++)
          ReaderTocChapter(
            title: _chapterTitle(i),
            page: i < starts.length ? starts[i] : 1,
            done: i < current,
            current: i == current,
          ),
      ],
      chapterOfPage: _chapterTitleAt,
      onJumpPage: _jumpToPage,
      highlights: _highlightService,
      bookId: widget.bookId,
      pageOfHighlight: _pageOfHighlight,
      onOpenHighlight: _jumpToHighlight,
      onShareHighlight: (h) => _openShareQuote(h.text),
      onHighlightMore: (h) => _openHighlightActions(h),
      bookmarks: widget.bookId != null ? _bookmarks : null,
      onAddBookmark: _addBookmark,
      onDeleteBookmark: _deleteBookmark,
    );
  }

  void _openSheet([ReaderSheetTab tab = ReaderSheetTab.contents]) {
    setState(() => _showControls = false);
    showReaderTocSheet(context, data: _sheetData(), initialTab: tab);
  }

  Future<void> _openSearch() async {
    final pages = _pages;
    if (pages == null) return;
    setState(() => _showControls = false);
    final page = await showReaderSearchSheet(
      context,
      palette: _palette,
      pages: [for (final p in pages) p.text],
      firstPage: 1 + _coverOffset,
    );
    if (page != null && mounted) _jumpToPage(page);
  }

  // ── Kitob tugadi (V2RateBook) ─────────────────────────────────────────────

  /// Ochilganda server progressida `finishedAt` bor edi (qayta o'qish).
  bool _wasFinished = false;

  /// Oxirgi sahifadan keyin surilganda (≥95% — backend sharh sharti).
  Future<void> _maybeFinish() async {
    if (_finishOpen ||
        widget.isPreview ||
        widget.bookId == null ||
        _pages == null ||
        !_isAuthed) {
      return;
    }
    if (_currentPage.toInt() < _totalPages) return;
    if ((_currentPage / _totalPages) * 100 < 95) return;
    _finishOpen = true;
    _reportTextProgress();
    // Kitob oxiri — navbatdan tashqari heartbeat: BOOK_FINISHED celebration
    // shu javobda keladi (§4.2) va ActivityHooks orqali tarqaladi.
    unawaited(_activity?.flushNow());
    final next = await _findNextBook();
    if (!mounted) return;
    final lang = apiLangFromLocale(context.locale);
    final edition = _book?.editions.where((e) => e.isEbook).firstOrNull;
    final result = await Navigator.of(context).push<String>(
      MaterialPageRoute(
        builder: (_) => RateBookPage(
          palette: _palette,
          bookId: widget.bookId!,
          title: _title,
          author: _author,
          coverUrl: _coverUrl,
          pages: edition?.pageCount ?? _totalPages,
          userName: context.read<ProfileBloc>().state.user?.fullName,
          alreadyFinished: _wasFinished,
          shareText:
              '${LocaleKeys.v2reader_finished_share.tr(namedArgs: {'title': _title})}\n'
              '${ShareLinks.book(widget.bookId!, slug: _book?.slug)}',
          next: next == null
              ? null
              : RateBookNext(
                  id: next.id,
                  title: next.title.localize(lang),
                  coverUrl: next.coverUrl,
                ),
        ),
      ),
    );
    _finishOpen = false;
    if (result != null && mounted) {
      context.pushReplacement(AppRoutes.bookDetails, extra: result);
    }
  }

  /// "Keyingi kitob" — shu muallifning boshqa e-kitobi (server tavsiyasi
  /// hali yo'q, BACKEND_API §3.28). Topilmasa — karta ko'rsatilmaydi.
  Future<CatalogBookModel?> _findNextBook() async {
    final author = _book?.primaryAuthor;
    if (author == null || !sl.isRegistered<GetBooksUseCase>()) return null;
    try {
      final res = await sl<GetBooksUseCase>()(
        BooksQueryParams(authorId: author.id, format: 'EBOOK', limit: 6),
      ).timeout(const Duration(seconds: 3));
      final CatalogBookModel? found = res.fold(
        (_) => null,
        (page) => page.items.where((b) => b.id != widget.bookId).firstOrNull,
      );
      return found;
    } catch (_) {
      return null;
    }
  }

  bool _onScrollNotification(ScrollNotification n) {
    if (n.depth != 0 || _currentPage.toInt() < _totalPages) return false;
    if (n is OverscrollNotification &&
        n.overscroll > 0 &&
        n.dragDetails != null) {
      _maybeFinish();
    } else if (n is ScrollUpdateNotification &&
        n.dragDetails != null &&
        n.metrics.pixels > n.metrics.maxScrollExtent + 48) {
      _maybeFinish();
    }
    return false;
  }

  // ── Sozlamalar ────────────────────────────────────────────────────────────

  void _applySettings(ReaderSettings s) {
    if (s == _settings) return;
    final flowChanged = s.flow != _settings.flow;
    setState(() {
      _settings = s;
      if (flowChanged) {
        // O'q almashadi — controller joriy sahifadan qayta yaratiladi.
        final old = _pageController;
        _pageController = PageController(initialPage: _currentPage.toInt() - 1);
        _pagesGeneration++;
        WidgetsBinding.instance.addPostFrameCallback((_) => old.dispose());
      }
    });
    ReaderSettingsStore.save(s);
  }

  @override
  Widget build(BuildContext context) {
    final p = _palette;

    final Widget child = widget.bookId != null
        ? _buildContentBody(p)
        : _buildTextReader(
            p: p,
            document: _demoDocument ??= EpubDocument.fromPlainText(_bookText),
            title: 'The Great Gatsby',
            author: 'F. Scott Fitzgerald',
            showCover: true,
            coverAsset: 'assets/images/books/the_great_gatsby.png',
            previewPageCap: 4,
          );

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: p.overlayStyle,
      child: PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) _handleBack();
        },
        child: Scaffold(
          backgroundColor: p.bg,
          // Klaviatura (xatcho'p izohi) sahifa maydonini qisqartirmasin —
          // aks holda kitob qayta sahifalanadi.
          resizeToAvoidBottomInset: false,
          body: child,
        ),
      ),
    );
  }

  // ── Sichqoncha / klaviatura (Mac'da ishlaydigan iOS ilova, iPad + Magic
  // Keyboard). Sichqoncha bosishi — [MouseTapDetector] (gesture arenasidan
  // mustaqil); barmoq bosishi avvalgidek GestureDetector orqali. Klaviatura —
  // bosish umuman ishlamasa ham panellar va sahifalashga yo'l.
  final FocusNode _readerFocusNode = FocusNode(debugLabel: 'ebook-reader');

  /// [_buildTextReader] matn maydonining keshi (kirishlari bilan).
  List<Object?>? _textAreaKey;
  Widget? _textArea;

  void _toggleControls() {
    // Tanlash faol bo'lsa tap faqat tanlashni bekor qiladi.
    if (_hasSelection) {
      _clearSelection();
      return;
    }
    if (_showSettings) {
      setState(() => _showSettings = false);
      return;
    }
    setState(() => _showControls = !_showControls);
  }

  /// Barmoq bosishi: chap/o'ng chekka (25%) — varaqlash ("Sahifa" rejimi),
  /// o'rtasi — panellar ("Menyu uchun ekran o'rtasiga bosing").
  void _onPageTap(double dx) {
    if (_hasSelection || _showSettings || _showControls) {
      _toggleControls();
      return;
    }
    final w = MediaQuery.sizeOf(context).width;
    if (_settings.flow == ReaderFlow.paged && _pages != null) {
      if (dx < w * 0.25) {
        _turnPage(-1);
        return;
      }
      if (dx > w * 0.75) {
        _turnPage(1);
        return;
      }
    }
    _toggleControls();
  }

  /// → / PageDown — keyingi sahifa, ← / PageUp — oldingi, Space / Enter —
  /// panellarni ko'rsatish/yashirish, Esc — panellarni yashirish.
  KeyEventResult _onReaderKey(FocusNode node, KeyEvent event) {
    if (event is! KeyDownEvent && event is! KeyRepeatEvent) {
      return KeyEventResult.ignored;
    }
    final key = event.logicalKey;
    if (key == LogicalKeyboardKey.arrowRight ||
        key == LogicalKeyboardKey.pageDown) {
      _turnPage(1);
      return KeyEventResult.handled;
    }
    if (key == LogicalKeyboardKey.arrowLeft ||
        key == LogicalKeyboardKey.pageUp) {
      _turnPage(-1);
      return KeyEventResult.handled;
    }
    if (event is KeyRepeatEvent) return KeyEventResult.ignored;
    if (key == LogicalKeyboardKey.space || key == LogicalKeyboardKey.enter) {
      _toggleControls();
      return KeyEventResult.handled;
    }
    if (key == LogicalKeyboardKey.escape && (_showControls || _showSettings)) {
      setState(() {
        _showControls = false;
        _showSettings = false;
      });
      return KeyEventResult.handled;
    }
    return KeyEventResult.ignored;
  }

  void _turnPage(int delta) {
    if (!_pageController.hasClients || _totalPages <= 0) return;
    final current = _pageController.page?.round() ?? 0;
    final target = (current + delta).clamp(0, _totalPages - 1);
    if (target == current) {
      if (delta > 0) _maybeFinish();
      return;
    }
    _pageController.animateToPage(
      target,
      duration: const Duration(milliseconds: 220),
      curve: Curves.easeOut,
    );
  }

  Widget _fadeSlide(Widget child, Animation<double> animation, double dy) =>
      FadeTransition(
        opacity: animation,
        child: SlideTransition(
          position: Tween<Offset>(
            begin: Offset(0, dy),
            end: Offset.zero,
          ).animate(animation),
          child: child,
        ),
      );

  /// Reflowable matn reader (V2ReaderFirst/Page/Bars) — demo va EPUB uchun
  /// bir xil. [showCover] — birinchi sahifa muqova. [previewPageCap] — demo
  /// preview'da sahifalar soni cheklovi.
  Widget _buildTextReader({
    required ReaderPalette p,
    required EpubDocument document,
    required String title,
    required String author,
    required bool showCover,
    String? coverUrl,
    String? coverAsset,
    String? publisherLine,
    int? previewPageCap,
  }) {
    final coverOffset = showCover ? 1 : 0;
    _coverOffset = coverOffset;
    final left = 24 + ReaderInsets.left(context);
    final right = 24 + ReaderInsets.right(context);
    final page = _currentPage.toInt();
    final onCover = showCover && page == 1;
    final paged = _settings.flow == ReaderFlow.paged;
    final pagesReady = _pages != null;
    final counterStyle = TextStyle(
      fontFamily: 'Inter',
      fontSize: 12,
      height: 16 / 12,
      color: p.soft,
    );
    final chapterLeft = onCover ? null : _chapterLeftLabel(page);
    final chapterNow = _chapterTitleAt(page);
    final textTop = _textTop(context);
    final textBottom = _textBottom(context);

    // Matn maydoni faqat o'z kirishlari o'zgarganda qayta quriladi. Varaqlash
    // (joriy sahifa), panellarni ochib-yopish, "Tinglash" spinneri va h.k.
    // faqat ustidagi qatlamlarni yangilaydi — SelectionArea/PageView'ga
    // tegmaydi (o'sha widget nusxasi qaytariladi → Flutter uni o'tkazib yuboradi).
    final areaKey = <Object?>[
      document,
      _settings,
      _settingsLoaded,
      Theme.of(context),
      left,
      right,
      textTop,
      textBottom,
      showCover,
      coverOffset,
      previewPageCap,
      title,
      author,
      coverUrl,
      coverAsset,
      publisherLine,
      _pages,
      _pagesStyle,
      _pagesGeneration,
      _pageController,
      _totalPages,
      _hasSelection,
      _highlights,
      _highlightService,
    ];
    final cachedArea = _textArea;
    final Widget textArea;
    if (cachedArea != null && listEquals(areaKey, _textAreaKey)) {
      textArea = cachedArea;
    } else {
      _textAreaKey = areaKey;
      textArea = _textArea =
          // ── Matn maydoni (gorizontal "Sahifa" yoki vertikal "Lenta") ──────
          Positioned.fill(
            child: Focus(
              focusNode: _readerFocusNode,
              autofocus: true,
              onKeyEvent: _onReaderKey,
              child: _wrapSelectionArea(
                MouseTapDetector(
                  onTap: _toggleControls,
                  // Klaviatura boshqaruvi ishlashi uchun fokusni o'zimizga olamiz.
                  onPointerDown: () {
                    if (!_readerFocusNode.hasFocus) {
                      _readerFocusNode.requestFocus();
                    }
                  },
                  child: GestureDetector(
                    onTapUp: (d) => _onPageTap(d.localPosition.dx),
                    // Sichqoncha bu yerda EMAS (Listener'da) — aks holda bitta
                    // bosish ikki marta almashtirib, panel "ochilib-yopilib" qolardi.
                    supportedDevices: const {
                      PointerDeviceKind.touch,
                      PointerDeviceKind.stylus,
                      PointerDeviceKind.invertedStylus,
                      PointerDeviceKind.unknown,
                    },
                    behavior: HitTestBehavior.opaque,
                    child: Column(
                      children: [
                        SizedBox(height: textTop),
                        Expanded(
                          child: LayoutBuilder(
                            builder: (context, constraints) {
                              if (!_settingsLoaded) {
                                return const SizedBox.shrink();
                              }
                              final colW = constraints.maxWidth - left - right;
                              final style = _getTextStyle(p.ink);
                              // Kerak bo'lsa fon paginatsiyasini boshlaydi.
                              _ensurePagination(
                                document,
                                style,
                                colW,
                                constraints.maxHeight,
                                coverOffset,
                                previewPageCap,
                              );

                              final pages = _pages;
                              // Spinner faqat birinchi ochilishda. Shrift o'zgarganda
                              // eski sahifalar eski uslubda ko'rinib turadi.
                              if (pages == null) {
                                return Center(
                                  child: CircularProgressIndicator(
                                    color: p.primary,
                                  ),
                                );
                              }
                              // Rang metrikaga ta'sir qilmaydi: tema almashganda
                              // qayta sahifalamasdan joriy matn rangini beramiz.
                              final pageStyle = (_pagesStyle ?? style).copyWith(
                                color: p.ink,
                              );

                              return NotificationListener<ScrollNotification>(
                                onNotification: _onScrollNotification,
                                child: PageView.builder(
                                  key: ValueKey(_pagesGeneration),
                                  controller: _pageController,
                                  itemCount: _totalPages,
                                  scrollDirection: paged
                                      ? Axis.horizontal
                                      : Axis.vertical,
                                  pageSnapping: paged,
                                  // Tanlash paytida sahifa surilmasin (tutqichlarni
                                  // sudrash sahifani almashtirib yubormasin).
                                  physics: _hasSelection
                                      ? const NeverScrollableScrollPhysics()
                                      : null,
                                  onPageChanged: (index) {
                                    final from = _currentPage.toInt();
                                    setState(
                                      () =>
                                          _currentPage = (index + 1).toDouble(),
                                    );
                                    _onPageTurn(from, index + 1);
                                    // Resume sakrashidagi birinchi hodisada progress yubormaymiz.
                                    if (_suppressNextProgressReport) {
                                      _suppressNextProgressReport = false;
                                    } else {
                                      _reportTextProgress();
                                    }
                                  },
                                  itemBuilder: (context, index) {
                                    // V2ReaderFirst — muqova sahifasi.
                                    if (showCover && index == 0) {
                                      return Padding(
                                        padding: EdgeInsets.only(
                                          left: left,
                                          right: right,
                                        ),
                                        child: ReaderCoverPage(
                                          palette: p,
                                          title: title.isNotEmpty
                                              ? title
                                              : 'Falaq',
                                          author: author,
                                          coverUrl: coverUrl,
                                          fallbackAsset: coverAsset,
                                          publisherLine: publisherLine,
                                          vertical: !paged,
                                        ),
                                      );
                                    }

                                    final textIndex = index - coverOffset;
                                    if (textIndex < 0 ||
                                        textIndex >= pages.length) {
                                      return const SizedBox.shrink();
                                    }
                                    return Padding(
                                      padding: EdgeInsets.only(
                                        left: left,
                                        right: right,
                                      ),
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.stretch,
                                        children: [
                                          Expanded(
                                            child: ReaderPageView(
                                              page: pages[textIndex],
                                              document: document,
                                              theme: ReaderTextTheme(
                                                base: pageStyle,
                                                accent: p.primary,
                                              ),
                                              width: colW,
                                              onFootnote: (id) =>
                                                  _showFootnote(document, id),
                                              highlights: _highlights,
                                              highlightColor: _highlightsEnabled
                                                  ? p.highlight
                                                  : null,
                                              onHighlightTap: _highlightsEnabled
                                                  ? _onHighlightTap
                                                  : null,
                                            ),
                                          ),
                                        ],
                                      ),
                                    );
                                  },
                                ),
                              );
                            },
                          ),
                        ),
                        SizedBox(height: textBottom),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          );
    }

    return Stack(
      children: [
        textArea,

        // ── Tepada kitob nomi (V2ReaderPage) ──────────────────────────────
        if (pagesReady && !onCover)
          Positioned(
            top: ReaderInsets.top(context, 58),
            left: left,
            right: right,
            child: IgnorePointer(
              child: Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: counterStyle.copyWith(height: 18 / 12),
              ),
            ),
          ),

        // ── Pastda "12 / 312 · Bob oxirigacha 4 bet" ──────────────────────
        if (pagesReady)
          Positioned(
            bottom: _counterBottom(context),
            left: left,
            right: right,
            child: IgnorePointer(
              child: Row(
                mainAxisAlignment: onCover || chapterLeft == null
                    ? MainAxisAlignment.center
                    : MainAxisAlignment.spaceBetween,
                children: [
                  Text('$page / $_totalPages', style: counterStyle),
                  if (chapterLeft != null) ...[
                    const SizedBox(width: 12),
                    Flexible(
                      child: Text(
                        chapterLeft,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: counterStyle,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),

        // ── Tepa panel (V2ReaderBars) ─────────────────────────────────────
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 200),
            transitionBuilder: (c, a) => _fadeSlide(c, a, -0.2),
            child: _showControls
                ? ReaderTopBar(
                    palette: p,
                    title: title.isNotEmpty ? title : 'Falaq',
                    subtitle:
                        (chapterNow == null ||
                            chapterNow.trim() == title.trim())
                        ? author
                        : chapterNow,
                    bookmarked: _bookmarksAt(page).isNotEmpty,
                    onBack: _handleBack,
                    onSearch: pagesReady ? _openSearch : null,
                    onBookmark: widget.bookId != null ? _toggleBookmark : null,
                  )
                : const SizedBox.shrink(key: ValueKey('no_top_bar')),
          ),
        ),

        // ── Pastki panel ──────────────────────────────────────────────────
        Positioned(
          bottom: 0,
          left: 0,
          right: 0,
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 200),
            transitionBuilder: (c, a) => _fadeSlide(c, a, 0.2),
            child: _showControls
                ? ReaderBottomBar(
                    palette: p,
                    currentPage: page,
                    totalPages: _totalPages,
                    onScrub: _jumpToPage,
                    actions: [
                      if (_chapters.isNotEmpty || widget.bookId != null)
                        ReaderBarAction(
                          icon: ReaderIcons.contents,
                          label: LocaleKeys.v2reader_contents.tr(),
                          onTap: () => _openSheet(),
                        ),
                      if (_highlightsEnabled && _highlightService != null)
                        ReaderBarAction(
                          icon: ReaderIcons.quotes,
                          label: LocaleKeys.v2reader_quotes.tr(),
                          onTap: _openQuotesPage,
                        ),
                      if (_hasAudio)
                        ReaderBarAction(
                          icon: ReaderIcons.listen,
                          label: LocaleKeys.v2reader_listen.tr(),
                          loading: _isListenLoading,
                          onTap: _toggleListen,
                        ),
                      ReaderBarAction(
                        icon: ReaderIcons.textSettings,
                        label: LocaleKeys.v2reader_text.tr(),
                        onTap: () => setState(() {
                          _showControls = false;
                          _showSettings = true;
                        }),
                      ),
                    ],
                  )
                : const SizedBox.shrink(key: ValueKey('no_bottom_bar')),
          ),
        ),

        // ── "Ko'rinish" paneli (scrim'siz — sahifa jonli o'zgaradi) ────────
        if (_showSettings)
          Positioned.fill(
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => setState(() => _showSettings = false),
            ),
          ),
        Positioned(
          left: 0,
          right: 0,
          bottom: 0,
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 250),
            transitionBuilder: (c, a) => SlideTransition(
              position: Tween<Offset>(
                begin: const Offset(0, 1),
                end: Offset.zero,
              ).animate(CurvedAnimation(parent: a, curve: Curves.easeOutCubic)),
              child: c,
            ),
            child: _showSettings
                ? ReaderSettingsPanel(
                    key: const ValueKey('reader_settings'),
                    settings: _settings,
                    onChanged: _applySettings,
                  )
                : const SizedBox.shrink(key: ValueKey('no_settings')),
          ),
        ),
      ],
    );
  }
}
