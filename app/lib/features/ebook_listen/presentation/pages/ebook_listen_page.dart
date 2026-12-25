import 'package:flutter/foundation.dart' show kIsWeb;
import 'dart:async';

import 'package:dartz/dartz.dart' show Either, Left, Right;
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:just_audio/just_audio.dart' show AudioSource;
import 'package:screen_protector/screen_protector.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/errors/failures.dart';
import '../../../../core/constants/share_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/network_info.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/services/audio_error_message.dart';
import '../../../subscriptions/presentation/widgets/format_upsell_sheet.dart';
import '../../../../core/services/audio_handler.dart' show BytesAudioSource;
import '../../../../core/services/audio_player_service.dart';
import '../../../../core/services/encrypted_stream_audio_source.dart';
import '../../../../core/services/audio_resume.dart'
    show fileAudioSource, streamAudioSource;
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/confirm_delete_download_dialog.dart';
import '../../../../core/widgets/guest_login_sheet.dart';
import '../../../../injection_container.dart';
import '../../../content/data/models/content_keys_model.dart';
import '../../../content/domain/content_service.dart';
import '../../../content/domain/offline_download_service.dart';
import '../../../content/domain/perf_trace.dart';
import '../../../activity/domain/audio_activity_tracker.dart';
import '../../../library/data/models/library_models.dart';
import '../../../library/presentation/bookmarks_sheet.dart';
import '../../../library/presentation/progress_reporter.dart';
import '../widgets/audio_chapters_sheet.dart';
import '../widgets/listen_book_cover.dart';
import '../widgets/listen_bottom_bar.dart';
import '../widgets/listen_format.dart';
import '../widgets/listen_player_controls.dart';
import '../widgets/listen_progress_bar.dart';
import '../widgets/listen_responsive_layout.dart';
import '../widgets/listen_sleep_timer_sheet.dart';
import '../widgets/listen_speed_sheet.dart';
import '../widgets/listen_top_bar.dart';
import '../../../catalog/domain/usecases/books_usecases.dart';

class EbookListenPage extends StatefulWidget {
  final String? bookId;
  final bool isPreview;
  final String? title;
  final String? author;
  final String? coverUrl;
  final bool isSaved;
  final bool hasEbook;

  // Book detail'da oldindan yuklangan bob metadata'si (mavjud bo'lsa). Shuning
  // hisobiga sahifa ochilishida bob nomi va mundarija tugmasi darhol ko'rinadi —
  // 1-2 soniyalik "kech chiqish" (pop-in) bo'lmaydi.
  final ContentResponseModel? preloadedContent;
  final Uint8List? preloadedAudioBytes;

  /// Kitob sahifasidagi boblar ro'yxatida aniq bob bosilgan — saqlangan joy
  /// emas, shu bob boshidan boshlanadi (indeks, 0 dan).
  final int? startChapterIndex;

  const EbookListenPage({
    super.key,
    this.bookId,
    this.isPreview = false,
    this.title,
    this.author,
    this.coverUrl,
    this.isSaved = false,
    this.hasEbook = true,
    this.preloadedContent,
    this.preloadedAudioBytes,
    this.startChapterIndex,
  });

  @override
  State<EbookListenPage> createState() => _EbookListenPageState();
}

class _EbookListenPageState extends State<EbookListenPage> {
  late bool _isBookmarked;
  bool _isLoadingAudio = false;

  // O'ynash/tezlik/uyqu taymeri (har soniya) va ijro chizig'i service
  // notifier'laridan to'g'ridan-to'g'ri o'qiladi — faqat boshqaruv qatori /
  // chiziq qayta quriladi, butun sahifa (muqova foni va h.k.) emas.
  final Listenable _controlsListenable = Listenable.merge([
    AudioPlayerService.instance.isPlayingNotifier,
    AudioPlayerService.instance.speedNotifier,
    AudioPlayerService.instance.sleepRemainingNotifier,
  ]);
  final Listenable _progressListenable = Listenable.merge([
    AudioPlayerService.instance.positionNotifier,
    AudioPlayerService.instance.durationNotifier,
    AudioPlayerService.instance.bufferedNotifier,
  ]);

  // Audio manbasi tayyor (o'ynatishga tayyor)mi. Sahifa ochilganda auto-play
  // qilmaymiz — fonda tayyorlaymiz; user play bosганda darhol boshlanadi.
  bool _audioReady = false;

  // User audio tayyor bo'lishidan oldin play bosdi — tayyor bo'lgach avtomatik
  // boshlaymiz (kutib qolmasligi uchun). Faqat shu holatda play tugmasi spinner
  // ko'rsatadi (sahifa ochilishida emas).
  bool _playWhenReady = false;

  ContentResponseModel? _contentResponse;
  int _currentChapterIndex = 0;

  /// Joriy til — sahifa yopilganda ham bob nomini tuza olishimiz uchun keshlanadi
  /// (context'ga kirib bo'lmaydi).
  String _lang = 'uz';

  // O'qish progressi (faqat to'liq rejim). Resume + 30s throttle.
  ProgressReporter? _progress;
  int? _resumeSeconds; // GET /progress'dan kelgan resume pozitsiyasi (sekund)
  // Serverdagi resume bobi (backend `order`). `null` — eski yozuv (bobsiz):
  // qurilmadagi oxirgi bob ishlatiladi.
  int? _resumeChapterOrder;
  bool _resumeChecked = true; // fresh load + tracking'da false bo'ladi
  bool _resumeSeeked = false;
  // Resume tekshiruvi (GET /progress) — avto-play undan OLDIN boshlanmasin:
  // aks holda bob boshidan bir soniya eshitilib, keyin saqlangan joyga sakraydi.
  Future<void>? _resumeFuture;

  // Offline yuklab olish (AUDIO)
  bool _downloading = false;
  // Foiz har 1% da o'zgaradi — faqat tepa panel (pill) qayta quriladi.
  final ValueNotifier<double> _downloadProgress = ValueNotifier<double>(0);

  /// Audioni offline yuklab oladi (top bar pill).
  Future<void> _handleAudioDownload() async {
    final bool isAuthenticated =
        sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    if (!isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }
    if (widget.isPreview) return;

    final bookId = widget.bookId;
    if (bookId == null || _downloading) return;
    final offline = sl<OfflineDownloadService>();
    // `isDownloaded` bitta bob yuklangan bo'lsa ham true — u bilan tekshirsak
    // qisman yuklangan kitobda pill bosilganda hech narsa bo'lmasdi.
    if (_allChaptersDownloaded()) return;

    _downloadProgress.value = 0;
    setState(() => _downloading = true);
    final res = await offline.download(
      bookId: bookId,
      format: ContentFormat.audio,
      title: widget.title ?? AudioPlayerService.instance.bookName,
      author: widget.author ?? AudioPlayerService.instance.authorName,
      coverUrl: widget.coverUrl,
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
    if (!mounted) return;
    setState(() => _downloading = false);
    res.fold(
      (f) {
        if (OfflineDownloadService.isStopped(f)) return;
        AppToast.showError(context, message: f.message);
      },
      (entry) {
        if (!entry.isFullyDownloaded) return; // ba'zi boblar to'xtatildi
        AppToast.showSuccess(
          context,
          message: LocaleKeys.download_success.tr(),
        );
      },
    );
  }

  /// Kitobning BARCHA audio boblari qurilmada bormi (pill "yuklangan" holati).
  bool _allChaptersDownloaded() {
    final bookId = widget.bookId;
    if (bookId == null) return false;
    final offline = sl<OfflineDownloadService>();
    final chapters = _contentResponse?.chapters;
    if (chapters == null || chapters.isEmpty) {
      return offline.isDownloaded(bookId, ContentFormat.audio);
    }
    return chapters.every(
      (ch) =>
          offline.isChapterDownloaded(bookId, ContentFormat.audio, ch.order),
    );
  }

  // Sleep timer AudioPlayerService'da yashaydi (sahifa yopilsa yoki ilova
  // fonda bo'lsa ham ishlashi uchun). Bu yerda faqat ko'rsatish (boshqaruv
  // qatori [_controlsListenable] orqali); tanlash — V2Timer sheet'ida.

  late final VoidCallback _positionListener;
  late final VoidCallback _stalledListener;
  late final VoidCallback _playbackErrorListener;
  late final VoidCallback _chapterIndexListener;

  /// "O'qish" tugmasi: uzatilgan `hasEbook` ishonchsiz bo'lishi mumkin
  /// ("Davom et", oflayn, push) — kitobning haqiqiy formatlarini tekshiramiz.
  late bool _hasEbook;

  /// [perf] ochilish vaqtlari (faqat debug/profile): route push → bob
  /// ma'lumoti → manba → player tayyor → birinchi ovoz.
  /// `adb logcat | grep "\[perf\]"`.
  final PerfTrace _perf = PerfTrace('listen');

  Future<void> _checkEbook() async {
    final id = widget.bookId;
    if (id == null || id.isEmpty) return;
    final res = await sl<GetBookUseCase>()(id);
    if (!mounted) return;
    res.fold((_) {}, (book) {
      final a = AudioPlayerService.instance;
      // Pleyer shu kitobda bo'lsa — "Davom et" ham to'g'ri formatni bilsin.
      if (a.currentBookId == id) a.hasEbook = book.hasEbook;
      if (book.hasEbook != _hasEbook) setState(() => _hasEbook = book.hasEbook);
    });
  }

  @override
  void initState() {
    super.initState();
    _isBookmarked = false;
    _hasEbook = widget.hasEbook;
    _checkEbook();
    // Eslatma: isBookActiveNotifier ni bu yerda o'zgartirmaymiz — build paytida
    // NowReadingBanner'ni qayta qurishga majbur qilib "setState during build"
    // xatosini beradi. prepareFromBytes (audio yuklanganda) uni o'zi true qiladi.
    // Activate screenshot protection for DRM audio content
    if (!kIsWeb) ScreenProtector.preventScreenshotOn();

    // Shu kitob allaqachon yuklangan bo'lsa (mini-player'dan qaytish) audio
    // tayyor — aks holda _loadAudio uni fonda tayyorlaydi va tugagach true qiladi.
    _audioReady =
        widget.bookId != null &&
        AudioPlayerService.instance.currentBookId == widget.bookId;

    // Set up state listeners
    _positionListener = () {
      if (!mounted) return;
      final pos = AudioPlayerService.instance.positionNotifier.value;
      final dur = AudioPlayerService.instance.durationNotifier.value;
      // [perf] birinchi eshitilgan pozitsiya (release'da mark hech narsa qilmaydi).
      if (_ownsPlayer && AudioPlayerService.instance.isPlayingNotifier.value) {
        _perf.mark(
          'audio playing',
          detail: 'pos ${pos.inSeconds}s',
          once: true,
        );
      }
      // setState YO'Q: pozitsiya har ~200ms keladi, sahifani butunlay qayta
      // qurmaymiz — chiziqni LiveListenProgressBar o'zi yangilaydi.

      // Resume tekshiruvi (GET /progress) tugaguncha progress yubormaymiz —
      // aks holda seek tushmasdan oldin 0% yuborilib, saqlangan joy o'chadi.
      // ESLATMA: saqlangan joyga surish shu yerda EMAS, [_resumePointForLoad]
      // orqali — player HALI OCHILMASDAN OLDIN, `initialPosition` sifatida
      // qo'llanadi. Shu tufayl ekranda avval "0 dan" ko'rinib, keyin saqlangan
      // joyga "sakrab" qolish yo'q — sahifa ochilganda darhol to'g'ri joydan
      // ko'rinadi/eshitiladi.
      if (!_resumeChecked) return;
      // Yangi kitob hali tayyorlanayotganda service'da OLDINGI kitob o'ynab
      // turgan bo'ladi — uning pozitsiyasini bu kitob progressiga yozmaymiz.
      if (!_ownsPlayer) return;

      // Progress yuborish (throttled — har 30s): bob `order`i + bob ichidagi
      // soniya + BUTUN kitob foizi (BACKEND_API §3.18; ilgari bob foizi
      // yuborilardi va progress bob bo'yicha "tugab" qolardi).
      if (_progress != null && dur.inMilliseconds > 0) {
        final at = AudioPlayerService.instance.isCompleted ? dur : pos;
        final percent = _bookPercent(at, dur);
        _progress!.update(
          position: at.inSeconds,
          percent: percent,
          chapterIndex: AudioPlayerService.instance.currentChapterOrder,
        );
        AudioActivityTracker.instance.reportPercent(widget.bookId!, percent);
      }
    };

    // O'ynatish paytidagi xato (masalan stream o'rtasida internet uzildi) —
    // sababiga qarab aniq xabar; spinner qolib ketmasin.
    _playbackErrorListener = () {
      final e = AudioPlayerService.instance.playbackErrorNotifier.value;
      if (e == null || !mounted) return;
      _showAudioError(e);
    };

    // Sekin internet (A3): uzoq buferlash — foydalanuvchiga sabab ko'rsatamiz.
    _stalledListener = () {
      if (!mounted) return;
      if (AudioPlayerService.instance.stalledNotifier.value) {
        AppToast.showWarning(
          context,
          message: const AudioErrorInfo(AudioProblem.slowInternet).message,
        );
      }
    };
    AudioPlayerService.instance.stalledNotifier.addListener(_stalledListener);

    // Notification'dan bob almashtirilsa — sahifadagi bob nomi/tugmalari ham
    // yangilansin.
    _chapterIndexListener = () {
      final index = AudioPlayerService.instance.chapterIndexNotifier.value;
      if (mounted && index != _currentChapterIndex) {
        setState(() => _currentChapterIndex = index);
      }
    };
    AudioPlayerService.instance.chapterIndexNotifier.addListener(
      _chapterIndexListener,
    );
    AudioPlayerService.instance.bookCompletedNotifier.addListener(
      _onBookCompleted,
    );

    AudioPlayerService.instance.positionNotifier.addListener(_positionListener);
    AudioPlayerService.instance.playbackErrorNotifier.addListener(
      _playbackErrorListener,
    );

    // Progress kuzatuvchisi (faqat to'liq rejim — preview emas).
    if (widget.bookId != null && !widget.isPreview) {
      _progress = ProgressReporter(bookId: widget.bookId!, format: 'AUDIO');
      // Faollik sessiyasi pleyerga bog'liq (sahifa yopilsa ham ijro davom
      // etsa — hisoblanadi). Bir marta ulanadi.
      AudioActivityTracker.instance.ensureAttached();
      // Progressni yana sahifa yuboradi (mini-pleyer rejimidagi fon
      // yuboruvchisi to'xtaydi — yakuniy qiymatini yuborib).
      AudioActivityTracker.instance.reclaimProgress(widget.bookId!);
    }

    // Backenddan shifrlangan audioni yuklash (shu kitob allaqachon o'ynayotgan
    // bo'lsa qayta yuklamaymiz — mini-player'dan qaytishda davom etadi).
    final freshLoad =
        widget.bookId != null &&
        AudioPlayerService.instance.currentBookId != widget.bookId;
    _perf.mark(
      'open',
      detail: widget.preloadedContent != null
          ? 'preloaded content'
          : freshLoad
          ? 'fresh load'
          : 'player already on this book',
    );
    if (freshLoad && !widget.isPreview) _prewarmStreamServer();
    final start = widget.isPreview ? null : widget.startChapterIndex;
    if (widget.bookId != null) {
      if (AudioPlayerService.instance.currentBookId == widget.bookId) {
        _currentChapterIndex = AudioPlayerService.instance.currentChapterIndex;
        _loadContentAndAudio(freshLoad: freshLoad);
        // Shu kitob o'ynab turibdi — tanlangan bobga o'tamiz.
        if (start != null) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) _jumpToChapter(start);
          });
        }
      } else if (freshLoad && start != null) {
        // Aniq bob tanlangan — saqlangan joy qo'llanmaydi (resume yo'q).
        _currentChapterIndex = start;
        _loadContentAndAudio(freshLoad: freshLoad);
        return;
      } else if (freshLoad && !widget.isPreview) {
        // Kitob shu qurilmada oldin ochilgan bo'lsa — saqlangan bobdan
        // boshlaymiz (backend `/progress` bobni bilmaydi, faqat sekund/foiz).
        AudioPlayerService.instance.lastChapterIndexFor(widget.bookId!).then((
          savedIndex,
        ) {
          if (!mounted) return;
          if (savedIndex != null && savedIndex > 0) {
            _currentChapterIndex = savedIndex;
          }
          _loadContentAndAudio(freshLoad: freshLoad);
        });
      } else {
        _loadContentAndAudio(freshLoad: freshLoad);
      }

      // Resume faqat yangi yuklashda (o'ynayotgan kitobni orqaga sakratmaymiz).
      if (freshLoad && _progress != null) {
        _resumeChecked = false; // tekshiruv tugaguncha progress yubormaymiz
        _resumeFuture = _progress!.fetchSaved().then((saved) {
          _resumeSeconds = (saved != null && saved.position > 0)
              ? saved.position
              : null;
          _resumeChapterOrder = saved?.chapterIndex;
          _resumeChecked = true;
        });
      }
    }
  }

  /// `/content` javobini KUTMASDAN audio serveriga (R2) TLS ulanishni
  /// tayyorlaydi — oxirgi stream manzili ma'lum bo'lsa. Imzolangan URL kelganda
  /// ulanish pool'dan olinadi (`/content` ~1s bilan parallel). Kitob to'liq
  /// yuklab olingan bo'lsa (offline) — keraksiz, o'tkazib yuboriladi.
  void _prewarmStreamServer() {
    final bookId = widget.bookId;
    if (bookId == null || widget.preloadedContent != null) return;
    if (sl<OfflineDownloadService>().isDownloaded(
      bookId,
      ContentFormat.audio,
    )) {
      return;
    }
    unawaited(() async {
      final origin = await AudioPlayerService.instance.streamOrigin();
      if (origin == null || !mounted) return;
      await EncryptedStreamAudioSource.prewarm('$origin/', connections: 1);
    }());
  }

  /// Bob metadata'sini (kerak bo'lsa) yuklab, audioni tayyorlaydi. Bob indeksi
  /// (`_currentChapterIndex`) chaqirilishidan OLDIN to'g'ri o'rnatilgan bo'lishi
  /// kerak — saqlangan bobni tiklash shu funksiya chaqirilishidan oldin bo'ladi.
  void _loadContentAndAudio({required bool freshLoad}) {
    // Bob metadata'si book detail'da oldindan yuklangan bo'lsa — darhol
    // ishlatamiz (bob nomi va mundarija tugmasi kech chiqmaydi). Aks holda
    // o'zimiz yuklaymiz, so'ng audioni fonda tayyorlaymiz.
    if (widget.preloadedContent != null) {
      _contentResponse = widget.preloadedContent;
      _publishChapterInfo();
      if (freshLoad) {
        _applyServerResumeChapter().then((changed) {
          if (!mounted) return;
          if (changed) _publishChapterInfo();
          _loadAudio(autoPlay: true, resume: true);
        });
      }
    } else {
      _loadChapterMetadata().then((_) async {
        if (!mounted) return;
        _perf.mark('chapter metadata ready');
        _publishChapterInfo();
        if (freshLoad) {
          if (await _applyServerResumeChapter() && mounted) {
            _publishChapterInfo();
          }
          if (!mounted) return;
          _loadAudio(autoPlay: true, resume: true);
        }
      });
    }
  }

  /// Serverdagi progress bobini (`chapterIndex` = backend `order`) joriy bob
  /// qiladi — saqlangan soniya AYNAN shu bobga tegishli. Server bobni bilmasa
  /// (eski yozuv) — qurilmadagi oxirgi bob qoladi (avvalgi xulq).
  /// Bob o'zgargan bo'lsa `true`.
  Future<bool> _applyServerResumeChapter() async {
    final pending = _resumeFuture;
    if (pending == null) return false;
    try {
      await pending;
    } catch (_) {
      return false;
    }
    final order = _resumeChapterOrder;
    final chapters = _contentResponse?.chapters;
    if (order == null || chapters == null || chapters.isEmpty) return false;
    final index = chapters.indexWhere((c) => c.order == order);
    if (index < 0) {
      // Bob topilmadi (o'chirilgan/qayta tartiblangan) — soniya boshqa bobga
      // tushmasin.
      _resumeSeconds = null;
      return false;
    }
    if (index == _currentChapterIndex) return false;
    _safeSet(() => _currentChapterIndex = index);
    return true;
  }

  /// Butun kitob foizi (0–100): (oldingi boblar + joriy pozitsiya) / jami —
  /// boblar davomiyligidan; davomiylik noma'lum bo'lsa bob soni bo'yicha.
  /// Kitob oxirigacha tinglandi — oxirgi progress (≈100%) 30 s throttle'ni
  /// kutmasdan yuboriladi (ilova shu orada yopilsa ham "tugatildi" saqlansin).
  void _onBookCompleted() {
    final a = AudioPlayerService.instance;
    if (!_ownsPlayer || a.currentBookId != widget.bookId) return;
    final dur = a.durationNotifier.value;
    if (_progress != null && dur.inMilliseconds > 0) {
      final percent = _bookPercent(dur, dur);
      _progress!.update(
        position: dur.inSeconds,
        percent: percent,
        chapterIndex: a.currentChapterOrder,
      );
      AudioActivityTracker.instance.reportPercent(widget.bookId!, percent);
    }
    unawaited(_progress?.flush());
  }

  double _bookPercent(Duration pos, Duration dur) {
    final chapters = _contentResponse?.chapters;
    final i = AudioPlayerService.instance.currentChapterIndex;
    final inChapter = dur.inMilliseconds > 0
        ? (pos.inMilliseconds / dur.inMilliseconds).clamp(0.0, 1.0)
        : 0.0;
    if (chapters == null || chapters.isEmpty || i < 0 || i >= chapters.length) {
      return inChapter * 100;
    }
    final durations = [for (final c in chapters) c.durationSeconds ?? 0];
    if (durations.every((d) => d > 0)) {
      final total = durations.fold<int>(0, (a, b) => a + b);
      final before = durations.take(i).fold<int>(0, (a, b) => a + b);
      final current = inChapter * durations[i];
      return ((before + current) / total * 100).clamp(0.0, 100.0);
    }
    return ((i + inChapter) / chapters.length * 100).clamp(0.0, 100.0);
  }

  Future<void> _loadChapterMetadata() async {
    if (widget.bookId == null) return;
    if (widget.isPreview) return;

    final service = sl<ContentService>();
    final result = await service.getFullContentResponse(
      widget.bookId!,
      format: ContentFormat.audio,
    );

    if (!mounted) return;

    result.fold(
      (failure) {
        final offline = sl<OfflineDownloadService>();
        final entry = offline.entry(widget.bookId!, ContentFormat.audio);
        if (entry != null && !entry.isExpired) {
          setState(() {
            if (entry.chapters.isNotEmpty) {
              _contentResponse = ContentResponseModel(
                chapters: entry.chapters
                    .map(
                      (ch) => ChapterModel(
                        order: ch.order,
                        title: ch.titleValues != null
                            ? LocalizedText(ch.titleValues!)
                            : null,
                        url: '',
                        wrappedKey: ch.wrappedKey,
                        iv: ch.iv,
                        mime: ch.mime,
                        durationSeconds: ch.durationSeconds,
                      ),
                    )
                    .toList(),
                toc: entry.toc,
              );
            } else {
              // Legacy fallback
              _contentResponse = ContentResponseModel(
                chapters: [
                  ChapterModel(
                    order: 1,
                    title: widget.title != null
                        ? LocalizedText({'uz': widget.title!})
                        : null,
                    url: '',
                    wrappedKey: entry.wrappedKey,
                    iv: entry.iv,
                    mime: entry.mime,
                  ),
                ],
              );
            }
          });
        }
      },
      (response) {
        setState(() {
          _contentResponse = response;
          if (AudioPlayerService.instance.currentBookId == widget.bookId) {
            _currentChapterIndex =
                AudioPlayerService.instance.currentChapterIndex;
          }
        });
      },
    );
  }

  /// Preview yoki to'liq audio baytlarni olib, deshifrlangan holda TAYYORLAYDI.
  /// [autoPlay] true bo'lsa (masalan bob almashganda) tayyor bo'lgach darhol
  /// o'ynatadi; sahifa ochilishida false — user play bosgunча kutadi.
  /// Sahifa yopilgan bo'lsa ham ishlashi uchun (notification'dan bob almashish)
  /// — setState faqat mounted holatda chaqiriladi.
  void _safeSet(VoidCallback fn) {
    if (mounted) {
      setState(fn);
    } else {
      fn();
    }
  }

  /// Yuklash "avlodi": bob tez-tez almashtirilsa (next/next) faqat OXIRGI
  /// chaqiruv natijasi hisobga olinadi. Ilgari eskisi ham holatni o'zgartirar
  /// edi: yangi `setAudioSource` eskisini uzadi → eskisi catch'da
  /// `_playWhenReady = false` qilib, "Audioni o'ynatishda xatolik" ko'rsatardi
  /// → yangi bob tayyor bo'lgach o'ynamay turaverardi ("kutib qoladi").
  int _loadGeneration = 0;

  Future<void> _loadAudio({bool autoPlay = false, bool resume = false}) async {
    final gen = ++_loadGeneration;
    bool stale() => gen != _loadGeneration;
    // Bobning backend `order`i — offline fayl shu bilan topiladi (indeks emas).
    final chapters = _contentResponse?.chapters;
    final int? chapterOrder =
        (chapters != null && _currentChapterIndex < chapters.length)
        ? chapters[_currentChapterIndex].order
        : null;
    debugPrint(
      '[audio] load#$gen bob=${_currentChapterIndex + 1} order=$chapterOrder '
      'autoPlay=$autoPlay',
    );
    // Bob almashtirilganda hozirgi bobni DARHOL to'xtatamiz — aks holda yangi
    // bob tayyor bo'lguncha eski bob eshitilib turadi, ekranda esa yangi bob va
    // aylanayotgan play tugmasi ko'rinadi (foydalanuvchi chalg'iydi).
    if (!resume &&
        AudioPlayerService.instance.currentBookId == widget.bookId &&
        AudioPlayerService.instance.isPlayingNotifier.value) {
      AudioPlayerService.instance.pause();
    }
    // Saqlangan joy faqat sahifa ochilgandagi bobga tegishli — user boshqa bobga
    // o'tsa, eski pozitsiyani yangi bobga qo'llamaymiz.
    if (!resume) _resumeSeeked = true;
    _safeSet(() {
      _isLoadingAudio = true;
      _audioReady = false;
      if (autoPlay) _playWhenReady = true;
    });

    final watch = Stopwatch()
      ..start(); // ochilish tezligini logda ko'rish uchun
    final offline = sl<OfflineDownloadService>();
    final service = sl<ContentService>();
    // Offline — deshifrlangan baytlar; online — R2'dan progressiv stream (fayl
    // to'liq yuklanishi kutilmaydi, birinchi soniyalar kelishi bilan tayyor).
    final Either<Failure, AudioSource> result;
    if (widget.isPreview) {
      if (widget.preloadedAudioBytes != null &&
          widget.preloadedAudioBytes!.isNotEmpty) {
        result = Right(BytesAudioSource(widget.preloadedAudioBytes!));
      } else {
        result = (await service.fetchPreviewAudioStream(
          widget.bookId!,
        )).map(streamAudioSource);
      }
    } else if (chapterOrder != null &&
        offline.isChapterDownloaded(
          widget.bookId!,
          ContentFormat.audio,
          chapterOrder,
        )) {
      // Offline-first: yuklab olingan bo'lsa lokal (shifrlangan) fayldan —
      // to'liq ochmasdan, bo'lak-bo'lak stream qilinadi (bob darhol boshlanadi).
      final offRes = (await offline.openAudioFile(
        widget.bookId!,
        chapterOrder: chapterOrder,
      )).map(fileAudioSource);
      if (offRes.isRight()) {
        result = offRes;
      } else if (await sl<NetworkInfo>().isConnected) {
        // Lokal fayl/kalit bilan muammo — shu bobni ONLINE stream qilamiz.
        // Ilgari bu yerda `repair` chaqirilardi: u BARCHA yuklab olingan
        // boblarni o'chirib, kitobning hamma boblarini (yuzlab MB) hech qanday
        // ko'rsatkichsiz qayta yuklardi — foydalanuvchi "aylanayotgan play"
        // bilan daqiqalab kutib, eski bobni eshitib o'tirardi.
        debugPrint(
          '[audio] load#$gen offline ochilmadi: '
          '${offRes.fold((f) => f.message, (_) => '')} → online stream',
        );
        result = (await service.fetchFullAudioStream(
          widget.bookId!,
          chapterIndex: _currentChapterIndex,
        )).map(streamAudioSource);
      } else {
        // Offline va lokal ochib bo'lmadi — kalitni offline yangilab bo'lmaydi.
        result = Left(
          ServerFailure(message: LocaleKeys.download_redownload_needed.tr()),
        );
      }
    } else {
      // Bob ma'lumoti (signed URL + o'ralgan kalit) allaqachon qo'limizda bo'lsa
      // (book detail'da yoki mundarija uchun olingan) — `/content`ni QAYTA
      // chaqirmaymiz: ochilish bitta tarmoq so'roviga tezlashadi. URL eskirgan
      // bo'lsa manbaning o'zi yangilab oladi (403 → refreshUrl).
      final chapters = _contentResponse?.chapters;
      final known = (chapters != null && _currentChapterIndex < chapters.length)
          ? chapters[_currentChapterIndex]
          : null;
      // R2 ulanishlarini kalit ochilishi bilan PARALLEL isitamiz (TLS ~1s).
      if (known != null && known.url.isNotEmpty) {
        unawaited(EncryptedStreamAudioSource.prewarm(known.url));
        AudioPlayerService.instance.rememberStreamUrl(known.url);
      }
      var streamRes = (known != null && known.url.isNotEmpty)
          ? await service.audioStreamForChapter(
              widget.bookId!,
              known,
              chapterIndex: _currentChapterIndex,
            )
          : null;
      // Kalit ochilmadi va h.k. — to'liq yo'l (qurilma kalitini tiklash bilan).
      if (streamRes == null || streamRes.isLeft()) {
        streamRes = await service.fetchFullAudioStream(
          widget.bookId!,
          chapterIndex: _currentChapterIndex,
        );
      }
      result = streamRes.map(streamAudioSource);
    }

    if (stale()) {
      debugPrint('[audio] load#$gen eskirdi (manba bosqichida)');
      return; // bu orada boshqa bob tanlandi
    }

    await result.fold(
      (failure) async {
        _safeSet(() {
          _isLoadingAudio = false;
          _playWhenReady = false; // yuklab bo'lmadi — kutilayotgan play bekor
        });
        if (mounted) {
          if (isFormatNotCovered(failure)) {
            showFormatUpsellSheet(context, message: failure.message);
          } else {
            AppToast.showError(context, message: audioFailureMessage(failure));
          }
        }
      },
      (source) async {
        final lang = _lang;
        final chapterTitle =
            (_contentResponse != null && _contentResponse!.chapters.length > 1)
            ? '${widget.title ?? AudioPlayerService.instance.bookName} - ${_contentResponse!.chapters[_currentChapterIndex].title?.localize(lang) ?? LocaleKeys.v2player_chapter_n.tr(args: ['${_currentChapterIndex + 1}'])}'
            : (widget.title ?? AudioPlayerService.instance.bookName);
        try {
          final sourceMs = watch.elapsedMilliseconds;
          // Saqlangan joy ma'lum bo'lsa player'ni to'g'ridan-to'g'ri o'sha yerdan
          // tayyorlaymiz (0 dan ochib keyin surish — ikki marta buferlash).
          final initialPosition = await _resumePointForLoad();
          if (stale()) return;
          // Auto-play qilmaymiz — faqat tayyorlaymiz. O'ynatishни quyida
          // (_playWhenReady bo'lsa) o'zimiz boshqaramiz.
          await AudioPlayerService.instance.prepareFromSource(
            source,
            initialPosition: initialPosition,
            bookId: widget.bookId,
            chapterOrder: chapterOrder,
            title: chapterTitle,
            author: widget.author,
            cover: widget.coverUrl,
            chapterIndex: _currentChapterIndex,
            hasEbook: _hasEbook,
            isPreview: widget.isPreview,
          );
          if (stale()) return; // yangi bob allaqachon yuklanmoqda
          debugPrint(
            '[audio] tayyor: manba=${sourceMs}ms jami=${watch.elapsedMilliseconds}ms '
            'boshlanish=${initialPosition?.inSeconds ?? 0}s',
          );
          _perf.mark(
            'audio prepared',
            detail:
                'load#$gen source ${sourceMs}ms, '
                'prepare ${watch.elapsedMilliseconds - sourceMs}ms',
          );
          _safeSet(() {
            _isLoadingAudio = false;
            _audioReady = true;
          });
          // User (yoki bob almashish) play kutib turgan bo'lsa — endi boshlaymiz.
          // Sahifa yopiq bo'lsa ham (notification'dan bob almashish) o'ynatamiz.
          // Saqlangan joy allaqachon yuqorida `initialPosition` sifatida
          // qo'llangan — bu yerda qayta surish shart emas.
          if (_playWhenReady) {
            _playWhenReady = false;
            AudioPlayerService.instance.play();
          }
        } catch (e) {
          // Eski yuklash yangisi tomonidan uzilgan (PlayerInterrupted) — bu
          // xato emas, yangi bob o'z holatini o'zi boshqaradi.
          if (stale()) return;
          debugPrint('[audio] manbani tayyorlashda xato: $e');
          _safeSet(() => _isLoadingAudio = false);
          await _showAudioError(e);
        }
      },
    );
  }

  /// Xato sababiga qarab (internet yo'q / serverga ulanmadi / kalit / boshqa)
  /// aniq xabar ko'rsatadi va kutilayotgan play'ni bekor qiladi.
  Future<void> _showAudioError(Object error) async {
    final online = await sl<NetworkInfo>().isConnected;
    _safeSet(() => _playWhenReady = false);
    if (!mounted) return;
    AppToast.showError(
      context,
      message: audioErrorMessage(error, online: online),
    );
  }

  /// Sahifaga kirib-kirmasdan OLDIN (player hali ochilmasdan) saqlangan joyni
  /// ANIQLAB qaytaradi — shu qiymat pastda `initialPosition` sifatida
  /// to'g'ridan-to'g'ri `setAudioSource`ga beriladi. Shu tufayl ekranda/ovozda
  /// avval "0 dan" ko'rinib, keyin saqlangan joyga sakrab qolish YO'Q: qaysi
  /// joydan boshlashi sahifa ochilishidan oldin hal qilinadi, keyin faqat
  /// o'sha joydan ochiladi. `GET /progress` javobini oxirigacha kutamiz (dio
  /// so'zining o'zi bog'langan) — vaqt chegarasi bilan kesib, keyinroq
  /// reaktiv surish qilmaymiz, aks holda aynan shu "sakrash" qaytadi.
  Future<Duration?> _resumePointForLoad() async {
    final pending = _resumeFuture;
    if (pending == null || _resumeSeeked) return null;
    try {
      await pending;
    } catch (_) {
      return null;
    }
    final seconds = _resumeSeconds;
    if (seconds == null || seconds <= 0 || _resumeSeeked) return null;
    _resumeSeeked = true;
    // Bob oxiriga yetib qolgan bo'lsa (oxirgi 5s) — boshidan boshlaymiz.
    final chapters = _contentResponse?.chapters;
    final total = (chapters != null && _currentChapterIndex < chapters.length)
        ? chapters[_currentChapterIndex].durationSeconds
        : null;
    if (total != null && total > 0 && seconds >= total - 5) return null;
    return Duration(seconds: seconds);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _lang = apiLangFromLocale(context.locale);
  }

  @override
  void dispose() {
    // Deactivate screenshot protection when leaving the player
    if (!kIsWeb) ScreenProtector.preventScreenshotOff();
    // Sleep timerni BEKOR QILMAYMIZ — u service'da, sahifadan chiqsa ham ishlaydi.
    _progress?.dispose(); // yakuniy progressni yuboradi
    // Pleyer yig'ildi (mini-pleyer), ijro davom etadi — progressni endi
    // tracker yuboradi. Ilgari sahifa yopilgach `PUT /progress` to'xtardi:
    // fonda soatlab tinglangan joy serverga yetmas, "Davom et" va boshqa
    // qurilma eski joydan ochardi.
    if (_progress != null && _ownsPlayer) {
      AudioActivityTracker.instance.handOffProgress(
        widget.bookId!,
        percentOf: _bookPercent,
      );
    }
    AudioPlayerService.instance.positionNotifier.removeListener(
      _positionListener,
    );
    AudioPlayerService.instance.stalledNotifier.removeListener(
      _stalledListener,
    );
    AudioPlayerService.instance.playbackErrorNotifier.removeListener(
      _playbackErrorListener,
    );
    AudioPlayerService.instance.chapterIndexNotifier.removeListener(
      _chapterIndexListener,
    );
    AudioPlayerService.instance.bookCompletedNotifier.removeListener(
      _onBookCompleted,
    );
    _downloadProgress.dispose();
    // chapterLoader'ni TOZALAMAYMIZ — sahifa yopilsa ham notification'dagi
    // "keyingi/oldingi bob" ishlashi kerak (mini-player rejimi).
    super.dispose();
  }

  void _togglePlayPause() {
    // Audio allaqachon tayyor — oddiy play/pause.
    if (_audioReady) {
      AudioPlayerService.instance.togglePlayPause();
      return;
    }
    // Hali tayyor emas (fonda yuklanmoqda) — "tayyor bo'lgach o'ynat" deb
    // belgilaymiz. _loadAudio tugagach avtomatik boshlaydi; shu paytгача play
    // tugmasi spinner ko'rsatadi (kutayotganini bildiradi).
    // Oldingi yuklash xato bilan tugagan bo'lsa (internet uzilgan va h.k.)
    // hech narsa yuklanmayapti — faqat bayroq qo'ysak spinner abadiy aylanardi.
    // Qayta urinib ko'ramiz.
    if (!_isLoadingAudio && widget.bookId != null) {
      _loadAudio(autoPlay: true, resume: true);
      return;
    }
    setState(() => _playWhenReady = true);
  }

  void _toggleBookmark() {
    final bool isAuthenticated =
        sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    if (!isAuthenticated) {
      showGuestLoginSheet(context);
      return;
    }

    // Real kitob (bookId) — xatcho'plar oynasini ochamiz; aks holda lokal toggle.
    if (widget.bookId != null) {
      showBookmarksSheet(
        context,
        bookId: widget.bookId!,
        format: 'AUDIO',
        currentPosition:
            AudioPlayerService.instance.positionNotifier.value.inSeconds,
        currentChapterIndex: _ownsPlayer
            ? AudioPlayerService.instance.currentChapterOrder
            : null,
        // Pleyer hali shu kitobni yuklamagan — pozitsiya oldingi kitobniki,
        // bobsiz xatcho'p noto'g'ri joyga yozilardi.
        canAdd: _ownsPlayer,
        onJump: _jumpToBookmark,
      );
      return;
    }

    setState(() {
      _isBookmarked = !_isBookmarked;
    });

    if (_isBookmarked) {
      AppToast.showSuccess(
        context,
        message: LocaleKeys.listen_bookmark_added.tr(),
      );
    } else {
      AppToast.showWarning(
        context,
        message: LocaleKeys.listen_bookmark_removed.tr(),
      );
    }
  }

  /// Xatcho'pga sakrash: boshqa bobda bo'lsa — avval o'sha bob (`order`
  /// bo'yicha), so'ng bob ichidagi soniya. Eski yozuvlarda bob yo'q — joriy
  /// bobda (avvalgi xulq).
  Future<void> _jumpToBookmark(BookmarkModel bm) async {
    if (!_ownsPlayer) return;
    final seconds = Duration(seconds: bm.position);
    final order = bm.chapterIndex;
    final chapters = _contentResponse?.chapters;
    if (order != null &&
        chapters != null &&
        order != AudioPlayerService.instance.currentChapterOrder) {
      final index = chapters.indexWhere((c) => c.order == order);
      if (index >= 0 && index != _currentChapterIndex) {
        // Yangi bob xatcho'p soniyasidan ochiladi (`initialPosition`).
        _resumeSeconds = bm.position;
        _resumeSeeked = false;
        _resumeFuture = Future.value();
        setState(() => _currentChapterIndex = index);
        _publishChapterInfo();
        unawaited(_loadAudio(autoPlay: true, resume: true));
        return;
      }
    }
    await AudioPlayerService.instance.seek(seconds);
  }

  /// Service hozir aynan shu kitobni ushlab turibdimi (yuklash tugaganmi).
  /// Aks holda seek/±15/30 OLDINGI kitobni surib yuborardi.
  bool get _ownsPlayer =>
      _audioReady && AudioPlayerService.instance.currentBookId == widget.bookId;

  void _rewind15() {
    if (!_ownsPlayer) return;
    AudioPlayerService.instance.rewind15();
  }

  void _forward30() {
    if (!_ownsPlayer) return;
    AudioPlayerService.instance.forward30();
  }

  /// V2Speed sheet — tezlik darhol service'ga qo'llanadi.
  void _openSpeedSheet() => showListenSpeedSheet(context);

  /// V2Timer sheet — taymer service'da (sahifa yopilsa/fonda ham ishlaydi).
  void _openSleepTimerSheet() => showListenSleepTimerSheet(context);

  /// Sleep timer ko'rsatkichi uchun "mm:ss" yorlig'i (timer faol bo'lsa).
  String? get _sleepLabel {
    final r = AudioPlayerService.instance.sleepRemainingNotifier.value;
    if (r == null) return null;
    return ListenFormat.clock(r);
  }

  void _onSeek(Duration position) {
    if (!_ownsPlayer) return;
    AudioPlayerService.instance.seek(position);
  }

  /// Yuklab olingan audio hajmi (pill uchun) yoki null.
  String? _audioSizeLabel() {
    final bookId = widget.bookId;
    if (bookId == null) return null;
    final e = sl<OfflineDownloadService>().entry(bookId, ContentFormat.audio);
    if (e == null || e.sizeBytes <= 0) return null;
    final mb = e.sizeBytes / (1024 * 1024);
    if (mb >= 1) return '${mb.toStringAsFixed(mb >= 10 ? 0 : 1)} Mb';
    return '${(e.sizeBytes / 1024).toStringAsFixed(0)} Kb';
  }

  void _onShare() {
    final title = widget.title ?? AudioPlayerService.instance.bookName;
    final author = widget.author ?? AudioPlayerService.instance.authorName;
    // Faqat havola — sarlavha va muqova karta o'zida chiqadi.
    // bookId bo'lmasa (mahalliy fayl) matn bilan ulashamiz.
    final id = widget.bookId ?? AudioPlayerService.instance.activeOrLastBookId;
    final shareText = id != null
        ? ShareLinks.book(id)
        : (author.isNotEmpty
              ? '«$title» — $author. Falaq Nashr'
              : '«$title». Falaq Nashr');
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

  /// "O'qish" — shu kitobni reader'da ochadi (bookId/title/author bilan).
  Future<void> _onRead() async {
    // Pleyer reader'dan ("Tinglash") ochilgan bo'lsa — yangi reader push
    // qilmaymiz (reader↔pleyer cheksiz stek), o'sha reader'ga qaytamiz.
    final matches = GoRouter.of(
      context,
    ).routerDelegate.currentConfiguration.matches;
    if (matches.length >= 2 &&
        matches[matches.length - 2].matchedLocation == AppRoutes.ebookReader &&
        context.canPop()) {
      context.pop();
      return;
    }
    await context.push(
      AppRoutes.ebookReader,
      extra: {
        'bookId': widget.bookId,
        'isPreview': widget.isPreview,
        'title': widget.title ?? AudioPlayerService.instance.bookName,
        'author': widget.author ?? AudioPlayerService.instance.authorName,
        'coverUrl':
            widget.coverUrl ?? AudioPlayerService.instance.coverImagePath,
        'isSaved': widget.isSaved,
        'hasAudio': true,
      },
    );
    // Reader yopilganda u ScreenProtector'ni o'chiradi — pleyer hali ochiq,
    // himoyani qayta yoqamiz.
    if (mounted && !kIsWeb) ScreenProtector.preventScreenshotOn();
  }

  /// Boblar sonini va bob yuklovchini service'ga beradi — shundan keyin media
  /// notification'dagi tugmalar 15s/30s emas, "oldingi/keyingi bob" bo'ladi va
  /// sahifa yopiq bo'lsa ham ishlaydi.
  void _publishChapterInfo() {
    AudioPlayerService.instance.setChapterInfo(
      count: _contentResponse?.chapters.length ?? 1,
      index: _currentChapterIndex,
      loader: (index) async {
        _safeSet(() => _currentChapterIndex = index);
        await _loadAudio(autoPlay: true);
      },
    );
    AudioPlayerService.instance.canAutoPlayChapter = (index) async {
      final chapters = _contentResponse?.chapters;
      final bookId = widget.bookId;
      if (chapters == null || bookId == null || index >= chapters.length) {
        return false;
      }
      return sl<OfflineDownloadService>().isChapterDownloaded(
            bookId,
            ContentFormat.audio,
            chapters[index].order,
          ) ||
          await sl<NetworkInfo>().isConnected;
    };
  }

  void _onNextChapter() {
    if (_contentResponse == null) return;
    if (_currentChapterIndex < _contentResponse!.chapters.length - 1) {
      _goToChapter(_currentChapterIndex + 1);
    }
  }

  void _onPrevChapter() {
    if (_contentResponse == null) return;
    if (_currentChapterIndex > 0) {
      _goToChapter(_currentChapterIndex - 1);
    }
  }

  /// Mundarijadan bob tanlanganda — o'sha bobni yuklab o'ynaydi.
  void _jumpToChapter(int index) {
    final resp = _contentResponse;
    if (resp == null) return;
    if (index < 0 || index >= resp.chapters.length) return;
    if (index == _currentChapterIndex) return;
    _goToChapter(index);
  }

  void _goToChapter(int index) {
    setState(() => _currentChapterIndex = index);
    _publishChapterInfo(); // service ham yangi bobni bilsin (notification)
    _loadAudio(autoPlay: true); // bob almashtirish — tayyor bo'lgach o'ynaydi
  }

  Future<void> _downloadChapter(int index) async {
    final bookId = widget.bookId;
    if (bookId == null || _contentResponse == null) return;

    final chapter = _contentResponse!.chapters[index];
    final offline = sl<OfflineDownloadService>();

    final res = await offline.downloadSingleChapter(
      bookId: bookId,
      format: ContentFormat.audio,
      chapter: chapter,
      title: widget.title ?? AudioPlayerService.instance.bookName,
      author: widget.author ?? AudioPlayerService.instance.authorName,
      coverUrl: widget.coverUrl,
      totalChapters: _contentResponse!.chapters.length,
    );
    if (!mounted) return;

    res.fold(
      (failure) {
        // Foydalanuvchi o'zi to'xtatdi/bekor qildi — xato emas.
        if (OfflineDownloadService.isStopped(failure)) return;
        AppToast.showError(context, message: failure.message);
      },
      (entry) {
        AppToast.showSuccess(
          context,
          message: LocaleKeys.download_success.tr(),
        );
        setState(() {});
      },
    );
  }

  Future<void> _downloadAllChapters() async {
    final bookId = widget.bookId;
    if (bookId == null || _downloading) return;
    final offline = sl<OfflineDownloadService>();

    _downloadProgress.value = 0;
    setState(() => _downloading = true);

    final res = await offline.download(
      bookId: bookId,
      format: ContentFormat.audio,
      title: widget.title ?? AudioPlayerService.instance.bookName,
      author: widget.author ?? AudioPlayerService.instance.authorName,
      coverUrl: widget.coverUrl,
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

    // Yuklash davomida pleyer yopilgan bo'lishi mumkin (yuklash fonda davom
    // etadi — holati OfflineDownloadService'da).
    if (!mounted) return;
    setState(() => _downloading = false);

    res.fold(
      (failure) {
        if (OfflineDownloadService.isStopped(failure)) return;
        AppToast.showError(context, message: failure.message);
      },
      (entry) {
        // Ba'zi boblar to'xtatilgan/bekor qilingan bo'lsa — "yuklandi" emas.
        if (entry.isFullyDownloaded) {
          AppToast.showSuccess(
            context,
            message: LocaleKeys.download_success.tr(),
          );
        }
        setState(() {});
      },
    );
  }

  Future<void> _removeAllChapters() async {
    final bookId = widget.bookId;
    if (bookId == null) return;
    final offline = sl<OfflineDownloadService>();

    final confirm = await confirmDeleteDownload(
      context,
      message: LocaleKeys.download_delete_confirm_chapters.tr(),
    );
    if (!confirm) return;

    await offline.remove(bookId, ContentFormat.audio);
    if (!mounted) return;
    AppToast.showInfo(context, message: LocaleKeys.download_removed.tr());
    setState(() {});
  }

  /// Audiokitob boblari (V2Chapters). Yuklab olish boshqaruvlari faqat
  /// tizimga kirgan, to'liq rejimdagi foydalanuvchiga.
  void _openChapters() {
    final resp = _contentResponse;
    if (resp == null || resp.chapters.isEmpty || widget.isPreview) return;
    final canDownload =
        widget.bookId != null &&
        sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    showAudioChaptersSheet(
      context,
      bookId: widget.bookId,
      chapters: resp.chapters,
      currentIndex: _currentChapterIndex,
      lang: apiLangFromLocale(context.locale),
      onSelect: _jumpToChapter,
      onDownloadChapter: canDownload ? _downloadChapter : null,
      onDownloadAll: canDownload ? _downloadAllChapters : null,
      onRemoveAll: canDownload ? _removeAllChapters : null,
    );
  }

  /// "1-bob · 9 tadan" (ko'p bobli kitobda), aks holda null.
  String? _chapterLabel() {
    final count = _contentResponse?.chapters.length ?? 0;
    if (count <= 1) return null;
    return LocaleKeys.v2player_chapter_of.tr(
      args: ['${_currentChapterIndex + 1}', '$count'],
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final bool isAuthenticated =
        sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;

    // v2 player (V2Player → Player.dc.html). Status bar band ustida — ikonkalar
    // rejimga mos.
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: c.isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: c.bg,
        // SafeArea yo'q: tint band status bar ostigacha cho'ziladi — xavfsiz
        // chegaralarni ListenResponsiveLayout o'zi hisoblaydi.
        body: ListenResponsiveLayout(
          topBar: ValueListenableBuilder<double>(
            valueListenable: _downloadProgress,
            builder: (context, downloadProgress, _) => ListenTopBar(
              isBookmarked: _isBookmarked,
              onBookmarkTap: _toggleBookmark,
              onShareTap: _onShare,
              // Yuklab olish pill — faqat tizimga kirgan va to'liq (sotib olingan/obuna) rejimdagi foydalanuvchilar uchun.
              showDownload:
                  widget.bookId != null && !widget.isPreview && isAuthenticated,
              isDownloaded: _allChaptersDownloaded(),
              isDownloading: _downloading,
              downloadProgress: downloadProgress,
              sizeLabel: _audioSizeLabel(),
              onDownloadTap: _handleAudioDownload,
              // Minimize: slide the player down and reveal the mini-player
              // above the bottom nav (audio keeps playing).
              onBackPressed: () {
                if (context.canPop()) {
                  context.pop();
                } else {
                  context.go(AppRoutes.main);
                }
              },
            ),
          ),
          coverImagePath:
              widget.coverUrl ?? AudioPlayerService.instance.coverImagePath,
          info: ListenBookInfo(
            bookTitle: widget.title ?? AudioPlayerService.instance.bookName,
            authorName: widget.author ?? AudioPlayerService.instance.authorName,
            chapterLabel: _chapterLabel(),
          ),
          // Player controls — spinner faqat user play kutayotganda
          // (_playWhenReady), sahifa ochilishida emas.
          controls: ListenableBuilder(
            listenable: _controlsListenable,
            builder: (context, _) => ListenPlayerControls(
              isPlaying: AudioPlayerService.instance.isPlayingNotifier.value,
              isLoading: _playWhenReady,
              playbackSpeed: AudioPlayerService.instance.speedNotifier.value,
              sleepLabel: _sleepLabel,
              onPlayPauseTap: _togglePlayPause,
              onRewind15: _rewind15,
              onForward30: _forward30,
              onSleepTimerTap: _openSleepTimerSheet,
              onSpeedTap: _openSpeedSheet,
            ),
          ),
          progressBar: LiveListenProgressBar(
            listenable: _progressListenable,
            position: () => AudioPlayerService.instance.positionNotifier.value,
            duration: () => AudioPlayerService.instance.durationNotifier.value,
            buffered: () => AudioPlayerService.instance.bufferedNotifier.value,
            onSeek: _onSeek,
          ),
          bottomBar: ListenBottomBar(
            onReadTap: _onRead,
            onChaptersTap: _openChapters,
            onNextChapterTap: _onNextChapter,
            onPrevChapterTap: _onPrevChapter,
            hasEbook: _hasEbook,
            // Boblar ro'yxati — metadata kelgach (preview'da yo'q).
            chaptersEnabled:
                !widget.isPreview &&
                (_contentResponse?.chapters.isNotEmpty ?? false),
            isPrevEnabled:
                !widget.isPreview &&
                !_isLoadingAudio &&
                _contentResponse != null &&
                _currentChapterIndex > 0,
            isNextEnabled:
                !widget.isPreview &&
                !_isLoadingAudio &&
                _contentResponse != null &&
                _currentChapterIndex < _contentResponse!.chapters.length - 1,
          ),
        ),
      ),
    );
  }
}
