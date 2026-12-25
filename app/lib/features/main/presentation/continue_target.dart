import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../core/services/audio_player_service.dart';
import '../../../core/storage/auth_hive_service.dart';
import '../../activity/domain/audio_activity_tracker.dart';
import '../../../injection_container.dart';
import '../../catalog/data/models/book_model.dart';
import '../../catalog/domain/usecases/books_usecases.dart';
import '../../library/data/models/library_models.dart';
import '../../library/domain/repositories/library_repository.dart';
import '../../library/domain/usecases/library_usecases.dart';

enum ContinueFormat { audio, ebook }

/// Navigatsiyadagi markaziy "Davom et" tugmasi nimani ochishi.
@immutable
class ContinueTarget {
  const ContinueTarget({
    required this.bookId,
    required this.format,
    required this.title,
    required this.author,
    required this.coverUrl,
    required this.percent,
    required this.hasEbook,
    required this.hasAudio,
    this.page,
    this.chapter,
    this.pageCount,
    this.printPage,
    this.book,
    this.ebookProgress,
    this.audioProgress,
  });

  final String bookId;
  final ContinueFormat format;
  final String title;
  final String author;
  final String? coverUrl;

  /// 0..1
  final double percent;
  final bool hasEbook;
  final bool hasAudio;

  /// E-kitob: joriy sahifa. Audio: joriy bob (1 dan).
  final int? page;
  final int? chapter;

  /// E-kitob nashrining bosma betlari soni (`printPageTotal` yoki
  /// `editions[].pageCount`). v2 home: "51% · 259 / 507 bet".
  final int? pageCount;

  /// Server hisoblagan bosma bet (`ebookProgress.printPage`); `null` —
  /// foiz × [pageCount] dan taxmin qilinadi.
  final int? printPage;

  /// `GET /library/continue` dagi kitob (to'liq `editions[]` bilan) va
  /// ikkala format progressi — format tanlash oynasi (V2ContinueSheet)
  /// qo'shimcha `GET /books/:id` / `GET /progress` qilmasligi uchun.
  /// Serverdan kelmagan (masalan faol pleyerdan yasalgan) nishonda `null`.
  final CatalogBookModel? book;
  final ProgressModel? ebookProgress;
  final ProgressModel? audioProgress;

  /// Format progresslari serverdan (continue javobidan) ma'lummi.
  bool get hasServerDetail => book != null;

  bool get isDual => hasEbook && hasAudio;
}

/// Oxirgi kitob manbasi: audio faol bo'lsa — pleyer, aks holda
/// GET /library/continue. Bitta nusxa, shell va ekranlar tinglaydi.
class ContinueTargetService {
  ContinueTargetService._() {
    final a = AudioPlayerService.instance;
    a.isBookActiveNotifier.addListener(_rebuild);
    a.chapterIndexNotifier.addListener(_rebuild);
    a.durationNotifier.addListener(_rebuild);
  }

  static final ContinueTargetService instance = ContinueTargetService._();

  final ValueNotifier<ContinueTarget?> target = ValueNotifier(null);

  ContinueTarget? _remote;
  ContinueTarget? _reading;
  ContinueTarget? _listening;
  String _lang = 'uz';
  bool _loading = false;

  /// Yuklash paytida yana so'ralgan — tugagach bir marta qayta o'qiladi
  /// (aks holda reader/pleyerdan qaytgandagi yangilanish yo'qolardi).
  bool _again = false;

  /// Serverdagi oxirgi kitob (`GET /library/continue`) — faol audio bilan
  /// birlashtirilmagan holda. O'zgarishi [target] orqali e'lon qilinadi.
  ContinueTarget? get remote => _remote;

  /// "O'QILYAPTI" — e-kitob progressi eng yangi kitob
  /// (`GET /library/continue?format=EBOOK`).
  ContinueTarget? get reading => _reading;

  /// "TINGLANYAPTI" — audio progressi eng yangi kitob
  /// (`GET /library/continue?format=AUDIO`).
  ContinueTarget? get listening => _listening;

  /// Serverdan oxirgi kitobni qayta o'qiydi (shell ochilganda, reader/pleyerdan
  /// qaytganda, ilova fonga ketib qaytganda).
  Future<void> refresh({String? lang}) async {
    if (lang != null) _lang = lang;
    _listenLibraryChanges();
    if (_loading) {
      _again = true;
      return;
    }
    final loggedIn = sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    if (!loggedIn) {
      _remote = _reading = _listening = null;
      _rebuild();
      return;
    }
    _loading = true;
    try {
      // Ikki so'rov parallel (HTTP kesh 5 daq, progress PUT invalidatsiya
      // qiladi): har format bo'yicha eng yangi kitob. "Davom et" — ikkalasidan
      // oxirgi ochilgani (parametrsiz `/library/continue` bilan bir xil).
      final uc = sl<GetContinueReadingUseCase>();
      final ebookF = uc(format: 'EBOOK');
      final audioF = uc(format: 'AUDIO');
      final ebookRes = await ebookF;
      final audioRes = await audioF;
      final failed = ebookRes.isLeft() && audioRes.isLeft();
      if (!failed) {
        final e = ebookRes.fold((_) => null, (d) => d);
        final a = audioRes.fold((_) => null, (d) => d);
        if (ebookRes.isRight()) {
          _reading = e?.progressFor('EBOOK') == null
              ? null
              : _toTarget(e!, ContinueFormat.ebook);
        }
        if (audioRes.isRight()) {
          _listening = a?.progressFor('AUDIO') == null
              ? null
              : _toTarget(a!, ContinueFormat.audio);
        }
        _remote = _latest(_reading, _listening);
      }
    } finally {
      _loading = false;
      _rebuild();
    }
    if (_again) {
      _again = false;
      await refresh();
    }
  }

  StreamSubscription<void>? _changesSub;
  Timer? _changesDebounce;

  /// Progress PUT (yoki saqlash) muvaffaqiyatli tugadi → kartalar qayta
  /// o'qiladi. Reader/pleyer yopilganda oxirgi PUT fonda ketadi — qaytishdagi
  /// [refresh] undan oldin tugab, bosh sahifada eski foiz (masalan 86% o'rniga
  /// 71%) qolib ketardi.
  void _listenLibraryChanges() {
    if (_changesSub != null || !sl.isRegistered<LibraryRepository>()) return;
    _changesSub = sl<LibraryRepository>().libraryChanges.listen((_) {
      _changesDebounce?.cancel();
      _changesDebounce = Timer(
        const Duration(milliseconds: 500),
        () => unawaited(refresh()),
      );
    });
  }

  /// `/library/continue` javobidan nishon: [format] — shu so'rov formati.
  ContinueTarget _toTarget(ContinueReadingModel data, ContinueFormat format) {
    final book = data.book;
    final isAudio = format == ContinueFormat.audio;
    final p = data.progressFor(isAudio ? 'AUDIO' : 'EBOOK');
    final ebook = data.progressFor('EBOOK');
    final audio = data.progressFor('AUDIO');
    // `editions[]` endi to'liq keladi (BACKEND_API §3.18); bo'sh bo'lsa —
    // kamida progressi bor formatlar.
    final hasEbook = book.hasEbook || ebook != null;
    final hasAudio = book.hasAudio || audio != null;
    _ebookOf[book.id] = hasEbook;
    _audioOf[book.id] = hasAudio;
    return ContinueTarget(
      bookId: book.id,
      format: format,
      title: book.title.localize(_lang),
      author: book.authorNames(_lang),
      coverUrl: book.coverUrl,
      percent: ((p?.percent ?? 0) / 100).clamp(0.0, 1.0),
      hasEbook: hasEbook,
      hasAudio: hasAudio,
      page: isAudio ? null : (p?.printPage ?? p?.position),
      printPage: isAudio ? null : p?.printPage,
      // Bob — backend `order` (0 dan), ekranda 1 dan.
      chapter: isAudio && p?.chapterIndex != null ? p!.chapterIndex! + 1 : null,
      pageCount: ebook?.printPageTotal ?? book.ebookEdition?.pageCount,
      book: book,
      ebookProgress: ebook,
      audioProgress: audio,
    );
  }

  /// Ikkalasidan oxirgi ochilgani (format progressi `updatedAt` bo'yicha).
  static ContinueTarget? _latest(ContinueTarget? r, ContinueTarget? l) {
    if (r == null) return l;
    if (l == null) return r;
    final rt = r.ebookProgress?.updatedAt;
    final lt = l.audioProgress?.updatedAt;
    if (rt == null) return lt == null ? r : l;
    if (lt == null) return r;
    return lt.isAfter(rt) ? l : r;
  }

  /// Kitob formatlari: bookId → e-kitobi bormi. `/library/continue` kitobi
  /// uchun javobning o'zidan ([_toTarget]); faqat pleyerdagi BOSHQA kitob
  /// uchun `GET /books/:id` bilan tekshiriladi (pleyer uzatgan `hasEbook`
  /// ishonchsiz bo'lishi mumkin).
  final Map<String, bool> _ebookOf = {};
  final Map<String, bool> _audioOf = {};
  final Set<String> _verifying = {};

  Future<void> _verifyFormats(String bookId) async {
    if (_ebookOf.containsKey(bookId) || !_verifying.add(bookId)) return;
    try {
      final res = await sl<GetBookUseCase>()(bookId);
      res.fold((_) {}, (book) {
        _ebookOf[bookId] = book.hasEbook;
        _audioOf[bookId] = book.hasAudio;
        _rebuild();
      });
    } finally {
      _verifying.remove(bookId);
    }
  }

  void _rebuild() {
    final a = AudioPlayerService.instance;
    // Bepul parcha (preview) "Davom et" emas: u kutubxona progressi emas va
    // "Davom et" pleyerni `isPreview: false` bilan ochib, parcha pozitsiyasini
    // to'liq kitob progressi sifatida PUT qilardi.
    if (a.isBookActiveNotifier.value &&
        a.currentBookId != null &&
        !a.isPreview) {
      final dur = a.durationNotifier.value.inMilliseconds;
      final pos = a.positionNotifier.value.inMilliseconds;
      final inChapter = dur > 0 ? (pos / dur).clamp(0.0, 1.0) : 0.0;
      final count = a.chapterCount < 1 ? 1 : a.chapterCount;
      final id = a.currentBookId!;
      final same = [
        _listening,
        _remote,
        _reading,
      ].firstWhere((t) => t?.bookId == id, orElse: () => null);
      if (same == null) _verifyFormats(id);
      target.value = ContinueTarget(
        bookId: a.currentBookId!,
        format: ContinueFormat.audio,
        title: a.bookName,
        author: a.authorName,
        coverUrl: a.coverImagePath,
        // Serverga ketayotgan (bob davomiyligi bo'yicha) foiz; u hali yo'q
        // bo'lsa — boblar soni bo'yicha taxmin.
        percent:
            ((AudioActivityTracker.instance.percentFor(id) ??
                        (a.currentChapterIndex + inChapter) / count * 100) /
                    100)
                .clamp(0.0, 1.0),
        hasEbook: _ebookOf[a.currentBookId!] ?? same?.hasEbook ?? a.hasEbook,
        hasAudio: true,
        chapter: a.currentChapterIndex + 1,
        page: same?.page,
        pageCount: same?.pageCount,
        printPage: same?.printPage,
        book: same?.book,
        ebookProgress: same?.ebookProgress,
        audioProgress: same?.audioProgress,
      );
      return;
    }
    final r = _remote;
    if (r == null) {
      target.value = null;
      return;
    }
    target.value = r;
  }
}
