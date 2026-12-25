import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:audio_service/audio_service.dart';
import 'package:flutter/material.dart';
import 'package:just_audio/just_audio.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../features/activity/domain/audio_activity_tracker.dart';
import 'audio_handler.dart';

/// Global audio o'ynatish xizmati. Ichki tomondan `audio_service` + `just_audio`
/// ishlatadi — shu sabab audio lock-screen / bildirishnomalar paneli /
/// quick-settings'da boshqaruv bilan chiqadi va fon rejimida uzluksiz o'ynaydi.
/// UI faqat shu yerdagi ValueNotifier'lar va metodlarga bog'liq (o'zgarmaydi).
class AudioPlayerService {
  static final AudioPlayerService instance = AudioPlayerService._internal();
  AudioPlayerService._internal();

  BookAudioHandler? _handler;
  bool _initialized = false;

  // Global player state Notifiers (UI shularni tinglaydi).
  final ValueNotifier<bool> isPlayingNotifier = ValueNotifier<bool>(false);
  final ValueNotifier<Duration> positionNotifier = ValueNotifier<Duration>(
    Duration.zero,
  );
  final ValueNotifier<Duration> durationNotifier = ValueNotifier<Duration>(
    Duration.zero,
  );
  // Qayergacha yuklab (buferlab) bo'lingani — progress chizig'ida ko'rsatiladi.
  final ValueNotifier<Duration> bufferedNotifier = ValueNotifier<Duration>(
    Duration.zero,
  );

  /// Sekin internet (A3): player o'ynash rejimida [_stallThreshold]dan uzoq
  /// buferlab qolsa `true` bo'ladi, oqim davom etgach `false`.
  final ValueNotifier<bool> stalledNotifier = ValueNotifier<bool>(false);
  static const Duration _stallThreshold = Duration(seconds: 8);
  Timer? _stallTimer;
  final ValueNotifier<double> speedNotifier = ValueNotifier<double>(1.1);
  final ValueNotifier<bool> isBookActiveNotifier = ValueNotifier<bool>(false);
  // Sleep timer qolgan vaqti (null = timer yo'q). Service'da — sahifa yopilsa
  // yoki ilova fonda bo'lsa ham ishlaydi.
  final ValueNotifier<Duration?> sleepRemainingNotifier =
      ValueNotifier<Duration?>(null);

  /// O'ynatish paytida chiqqan oxirgi xato (UI toast ko'rsatadi). Har xatoda
  /// yangi obyekt keladi — bir xil xato ketma-ket bo'lsa ham listener uyg'onadi.
  final ValueNotifier<Object?> playbackErrorNotifier = ValueNotifier<Object?>(
    null,
  );

  // Joriy o'ynayotgan audio metadata.
  String bookTitle = "";

  /// [bookTitle] bildirishnoma uchun "Kitob - 6-bob" bo'lishi mumkin —
  /// UI (pleyer sarlavhasi, "Davom et") uchun faqat kitob nomi.
  String get bookName {
    final i = bookTitle.lastIndexOf(' - ');
    return i > 0 ? bookTitle.substring(0, i) : bookTitle;
  }

  String authorName = "";
  String coverImagePath = "assets/images/svetok_pustiny.png";
  String? currentBookId;
  int currentChapterIndex = 0;

  /// Joriy bobning backend `order`i (0 dan; `/content` `chapters[].order`).
  /// Progress, xatcho'p va faollik sessiyasidagi `chapterIndex` aynan shu
  /// (BACKEND_API §3.18) — massiv indeksi emas.
  int? currentChapterOrder;

  /// Joriy kitobda EPUB (yoki PDF) format bormi. NowReadingBanner va boshqa
  /// UI komponentlar shu field orqali "Read" tugmasini ko'rsatish/yashirishni hal qiladi.
  bool hasEbook = true;

  /// Joriy o'ynayotgan audio tanishuv (preview) rejimimi.
  bool isPreview = false;

  bool _completed = false; // audio oxirigacha eshitildimi (play → boshidan)

  /// Joriy bob oxirigacha eshitildi (pleyer `completed`). Pozitsiya oqimi
  /// oxirida davomiylikdan sal kam qiymat beradi — progress 100% ni bosib
  /// ketmasligi uchun shunda pozitsiya = davomiylik deb olinadi.
  bool get isCompleted => _completed;
  bool _advanceArmed = false; // joriy manba tayyor bo'ldi — tugasa keyingi bob

  // ── Bob navigatsiyasi (notification'dagi prev/next tugmalari) ──────────────
  /// Joriy kitobdagi boblar soni. >1 bo'lsa notification'da 15s/30s o'rniga
  /// "oldingi/keyingi bob" tugmalari chiqadi.
  int chapterCount = 1;

  /// Bobni yuklab o'ynatuvchi funksiya — listen page ro'yxatdan o'tkazadi.
  /// Sahifa yopilgan bo'lsa ham ishlaydi (mini-player / notification).
  Future<void> Function(int index)? chapterLoader;

  /// Bob tugaganda keyingisini avtomatik boshlash mumkinmi (listen page:
  /// internet bor yoki bob yuklab olingan). null — har doim mumkin.
  Future<bool> Function(int index)? canAutoPlayChapter;

  /// Kitobning oxirgi bobi oxirigacha tinglandi (namuna emas) — har safar
  /// oshadi. Tinglash sahifasi va faollik kuzatuvchisi progress/sessiyani
  /// darhol serverga yuboradi (BACKEND_API §4.2: BOOK_FINISHED shu javobda).
  final ValueNotifier<int> bookCompletedNotifier = ValueNotifier<int>(0);

  /// Notification'dan bob almashtirilganda UI (listen page) sinxron qolishi uchun.
  final ValueNotifier<int> chapterIndexNotifier = ValueNotifier<int>(0);

  /// Ilova o'ldirilgandan keyin tizim "davom ettir" bosganda chaqiriladi
  /// (main.dart ulaydi — kontentni qayta yuklab o'ynatadi).
  Future<void> Function(String bookId, int chapterIndex, int? chapterOrder)?
  resumeLoader;

  /// Oxirgi o'ynatilgan kitob (media resumption uchun diskda saqlanadi).
  _LastPlayed? _lastPlayed;

  AudioPlayer? get _player => _handler?.player;

  /// Notification bosilganda qaysi kitobga o'tish kerak. Ilova o'ldirilib
  /// qaytadan ko'tarilgan bo'lsa `currentBookId` hali null — shunda diskda
  /// saqlangan oxirgi kitobga tayanamiz.
  String? get activeOrLastBookId => currentBookId ?? _lastPlayed?.bookId;

  bool get hasPreviousChapter => currentChapterIndex > 0;
  bool get hasNextChapter => currentChapterIndex < chapterCount - 1;

  /// Joriy kitobning bob ma'lumotini e'lon qiladi va notification tugmalarini
  /// shunga moslaydi.
  void setChapterInfo({
    required int count,
    required int index,
    Future<void> Function(int index)? loader,
  }) {
    chapterCount = count < 1 ? 1 : count;
    currentChapterIndex = index;
    chapterIndexNotifier.value = index;
    if (loader != null) chapterLoader = loader;
    _handler?.setChapterMode(chapterCount > 1);
  }

  Future<void> skipToNextChapter() async {
    if (!hasNextChapter) return;
    await _goToChapter(currentChapterIndex + 1);
  }

  /// Bob oxirigacha eshitildi — keyingi bob o'zi boshlanadi (sahifa yopiq,
  /// mini-player yoki fonda ham). To'xtaydi: namunada, oxirgi bobda va
  /// "Bob oxirigacha" uyqu taymeri qo'yilganda.
  void _onChapterCompleted() {
    if (isPreview) return;
    final book = currentBookId;
    final order = currentChapterOrder;
    if (book != null && order != null) unawaited(_markListened(book, order));
    if (!hasNextChapter) {
      // Oxirgi bob ham tugadi — kitob oxirigacha tinglandi.
      if (currentBookId != null) bookCompletedNotifier.value++;
      return;
    }
    if (chapterLoader == null) return;
    if (sleepPreset == sleepChapterEnd) {
      cancelSleepTimer();
      return;
    }
    final next = currentChapterIndex + 1;
    final check = canAutoPlayChapter;
    if (check == null) {
      unawaited(skipToNextChapter());
      return;
    }
    // Masalan internetsiz va keyingi bob yuklab olinmagan — bob raqami
    // o'zgarib, ijro esa eski bobda qolib ketmasin: shu yerda to'xtaymiz.
    unawaited(
      check(next).then((ok) {
        if (ok && currentChapterIndex == next - 1) {
          return skipToNextChapter();
        }
      }),
    );
  }

  Future<void> skipToPreviousChapter() async {
    // Kitob (qo'shiq emas) — "oldingi" doim oldingi BOBGA o'tadi. Birinchi bobda
    // esa shu bobni boshiga qaytaramiz.
    if (!hasPreviousChapter) {
      await seek(Duration.zero);
      return;
    }
    await _goToChapter(currentChapterIndex - 1);
  }

  Future<void> _goToChapter(int index) async {
    final loader = chapterLoader;
    if (loader == null) return;
    currentChapterIndex = index;
    chapterIndexNotifier.value = index;
    await loader(index);
  }

  /// main() da bir marta chaqiriladi — audio_service'ni ishga tushiradi va
  /// just_audio holatini ValueNotifier'larga ulaydi.
  Future<void> ensureInitialized() async {
    if (_initialized) return;
    _initialized = true;
    _handler = await AudioService.init(
      builder: () => BookAudioHandler(),
      config: const AudioServiceConfig(
        androidNotificationChannelId: 'com.devline.falaq_nashr.audio',
        androidNotificationChannelName: 'Audio',
        // Pauzada ham notification/media-session saqlanadi. Aks holda pauza →
        // foreground to'xtaydi → tizim ilovani o'ldirsa quick-settings'dagi
        // plashka boshqa ilovaga (oxirgi tirik sessiyaga) o'tib ketadi.
        androidNotificationOngoing: false,
        androidStopForegroundOnPause: false,
        // Ilova o'ldirilganda notification'ni BookAudioHandler.onTaskRemoved'dagi
        // exit(0) o'chiradi (audio_service warm engine service'ni bog'lab tutgani
        // uchun stopSelf yetarli emas). resumeOnClick default (true) qoladi —
        // o'ynash paytida notification bosilsa ilova ochiladi va naushnik/
        // bluetooth media tugmalari ishlaydi.
      ),
    );

    // Notification/lock-screen tugmalari → bob almashtirish.
    _handler!.onSkipToNext = skipToNextChapter;
    _handler!.onSkipToPrevious = skipToPreviousChapter;
    _handler!.onPlaybackError = (e) => playbackErrorNotifier.value = e;

    // Android media resumption: ilova o'ldirilganidan keyin ham quick-settings'da
    // oxirgi kitobimiz turishi uchun tizimga oxirgi yozuvni beramiz.
    await _restoreLastPlayed();
    _handler!.recentItemsProvider = () {
      final last = _lastPlayed;
      if (last == null) return const [];
      return [last.toMediaItem()];
    };
    _handler!.onResumeMediaId = (mediaId) async {
      final last = _lastPlayed;
      if (last == null || last.mediaId != mediaId) return;
      bookTitle = last.title;
      authorName = last.author;
      if (last.cover != null) coverImagePath = last.cover!;
      hasEbook = last.hasEbook;
      isPreview = last.isPreview;
      await resumeLoader?.call(
        last.bookId,
        last.chapterIndex,
        last.chapterOrder,
      );
    };

    final p = _handler!.player;
    p.playingStream.listen((playing) {
      isPlayingNotifier.value =
          playing && p.processingState != ProcessingState.completed;
    });
    p.positionStream.listen((pos) => positionNotifier.value = pos);
    p.bufferedPositionStream.listen((b) => bufferedNotifier.value = b);
    p.durationStream.listen((dur) {
      if (dur != null) durationNotifier.value = dur;
    });
    p.speedStream.listen((s) => speedNotifier.value = s);
    p.processingStateStream.listen((state) {
      _completed = state == ProcessingState.completed;
      isPlayingNotifier.value = p.playing && state != ProcessingState.completed;
      _watchStall(p, state);
      // Avtomatik o'tish faqat shu manba tayyor bo'lgandan keyingi "tugadi"
      // da: yangi bob yuklanayotganda eski manbaning takroriy `completed`
      // signali bobni o'tkazib yubormasin.
      if (state == ProcessingState.ready) {
        _advanceArmed = true;
      } else if (_completed && _advanceArmed) {
        _advanceArmed = false;
        _onChapterCompleted();
      }
    });
    p.playingStream.listen((_) => _watchStall(p, p.processingState));
    await p.setSpeed(speedNotifier.value);
  }

  /// O'ynash paytida uzoq buferlash — sekin internet belgisi.
  void _watchStall(AudioPlayer p, ProcessingState state) {
    final stalling =
        p.playing &&
        (state == ProcessingState.buffering ||
            state == ProcessingState.loading);
    if (!stalling) {
      _stallTimer?.cancel();
      _stallTimer = null;
      stalledNotifier.value = false;
      return;
    }
    _stallTimer ??= Timer(_stallThreshold, () {
      _stallTimer = null;
      if (p.playing &&
          (p.processingState == ProcessingState.buffering ||
              p.processingState == ProcessingState.loading)) {
        stalledNotifier.value = true;
      }
    });
  }

  /// Deshifrlangan audio baytlarni TAYYORLAYDI (manba + metadata), lekin
  /// o'ynatishni boshlamaydi (doc §8 — diskka yozilmaydi). Sahifa auto-play
  /// qilmasdan ochilishi va user play bosgandagina (yoki bob almashganda)
  /// o'ynatilishi uchun — shunda user "uzoq kutdim" deb his qilmaydi.
  Future<void> prepareFromBytes(
    Uint8List bytes, {
    String? bookId,
    String? title,
    String? author,
    String? cover,
    int chapterIndex = 0,
    bool hasEbook = true,
    bool isPreview = false,
  }) {
    return prepareFromSource(
      BytesAudioSource(bytes),
      bookId: bookId,
      title: title,
      author: author,
      cover: cover,
      chapterIndex: chapterIndex,
      hasEbook: hasEbook,
      isPreview: isPreview,
    );
  }

  /// Audio manbani TAYYORLAYDI (o'ynatishni boshlamaydi). Offline'da manba —
  /// deshifrlangan baytlar, online'da — `EncryptedStreamAudioSource` (R2'dan
  /// HTTP Range bilan progressiv stream; fayl to'liq yuklanishi kutilmaydi).
  Future<void> prepareFromSource(
    AudioSource source, {
    Duration? initialPosition,
    String? bookId,
    int? chapterOrder,
    String? title,
    String? author,
    String? cover,
    int chapterIndex = 0,
    bool hasEbook = true,
    bool isPreview = false,
  }) async {
    await ensureInitialized();
    if (title != null) bookTitle = title;
    if (author != null) authorName = author;
    if (cover != null) coverImagePath = cover;
    currentBookId = bookId;
    currentChapterIndex = chapterIndex;
    currentChapterOrder = chapterOrder;
    this.hasEbook = hasEbook;
    this.isPreview = isPreview;
    isBookActiveNotifier.value = true;
    _completed = false;
    _advanceArmed = false;
    positionNotifier.value = initialPosition ?? Duration.zero;
    bufferedNotifier.value = Duration.zero;

    chapterIndexNotifier.value = chapterIndex;
    _handler!.setChapterMode(chapterCount > 1);

    // Faollik sessiyasi pleyerga bog'liq (BACKEND_API §4.2) — tinglash
    // sahifasisiz ijro (media resumption, mini-pleyer) ham hisoblansin.
    if (bookId != null && !isPreview) {
      AudioActivityTracker.instance.ensureAttached();
    }

    // Kitobni keyinroq qayta ochganda TO'G'RI bobdan boshlash uchun (bobga
    // bog'liq, backend `/progress` esa faqat xom sekund/foiz saqlaydi — bob
    // haqida bilmaydi). Preview'da saqlamaymiz (bob tushunchasi yo'q).
    if (bookId != null && !isPreview) {
      unawaited(_saveLastChapterIndex(bookId, chapterIndex));
    }

    // Notification muqovasi uchun network rasm URL'i (asset bo'lsa null).
    final Uri? artUri = (cover != null && cover.startsWith('http'))
        ? Uri.tryParse(cover)
        : null;
    // Media resumption: tizim ilova o'ldirilgach shu id bilan "davom ettir"ni
    // so'raydi — shuning uchun id kitob + bob bo'yicha barqaror bo'lishi kerak.
    final _LastPlayed? last = bookId == null
        ? null
        : _LastPlayed(
            bookId: bookId,
            chapterIndex: chapterIndex,
            chapterOrder: chapterOrder,
            title: bookTitle,
            author: authorName,
            cover: coverImagePath,
            hasEbook: this.hasEbook,
            isPreview: this.isPreview,
          );
    await _handler!.setBook(
      source: source,
      title: bookTitle,
      artist: authorName,
      artUri: artUri,
      mediaId: last?.mediaId,
      initialPosition: initialPosition,
    );
    if (last != null) unawaited(_saveLastPlayed(last));
    await _handler!.player.setSpeed(speedNotifier.value);
  }

  /// Audio manbani tayyorlab, DARHOL o'ynatadi.
  Future<void> playFromSource(
    AudioSource source, {
    String? bookId,
    int? chapterOrder,
    String? title,
    String? author,
    String? cover,
    int chapterIndex = 0,
    bool hasEbook = true,
    bool isPreview = false,
  }) async {
    await prepareFromSource(
      source,
      bookId: bookId,
      chapterOrder: chapterOrder,
      title: title,
      author: author,
      cover: cover,
      chapterIndex: chapterIndex,
      hasEbook: hasEbook,
      isPreview: isPreview,
    );
    // just_audio: play()'ning Future'i playback boshlanganda emas, pauza/
    // tugaganda resolve bo'ladi (paketning hujjatlangan xatti-harakati) —
    // shuni await qilib bo'lmaydi, aks holda chaqiruvchi shu yerda "osilib" qoladi.
    unawaited(_handler!.play());
  }

  void togglePlayPause() {
    isBookActiveNotifier.value = true;
    if (isPlayingNotifier.value) {
      _handler?.pause();
    } else if (_completed) {
      unawaited(_playAfterCompleted());
    } else {
      unawaited(_handler?.play());
    }
  }

  void play() {
    isBookActiveNotifier.value = true;
    if (_completed) {
      unawaited(_playAfterCompleted());
      return;
    }
    unawaited(_handler?.play());
  }

  /// Bob oxirida turganda ▶: keyingi bob bor bo'lsa (masalan "Bob oxirigacha"
  /// taymeri to'xtatgan) — o'sha boshlanadi. Kitob tugagan (oxirgi bob) yoki
  /// bitta faylli audio — 1-bobga o'tilmaydi (egasi qarori), shu bob boshidan
  /// qayta eshittiriladi. Ilgari tugmani bosish hech narsa qilmasdi (pleyer
  /// `playing` holatida tugagan bo'lib qolardi).
  Future<void> _playAfterCompleted() async {
    if (!isPreview && chapterLoader != null && hasNextChapter) {
      await _goToChapter(currentChapterIndex + 1);
      return;
    }
    final p = _player;
    if (p == null) return;
    _completed = false;
    await p.pause();
    await p.seek(Duration.zero);
    await p.play();
  }

  void pause() => _handler?.pause();

  /// To'liq to'xtatadi va media notification'ni yopadi (mini-player "yopish").
  Future<void> stop() async {
    cancelSleepTimer();
    isBookActiveNotifier.value = false;
    currentBookId = null;
    currentChapterOrder = null;
    chapterLoader = null;
    canAutoPlayChapter = null;
    positionNotifier.value = Duration.zero;
    bufferedNotifier.value = Duration.zero;
    durationNotifier.value = Duration.zero;
    isPlayingNotifier.value = false;
    isPreview = false;
    await _handler?.stop();
  }

  Future<void> seek(Duration position) async {
    final handler = _handler;
    if (handler == null) return;
    final wasCompleted = _completed;
    _completed = false;
    positionNotifier.value = position; // UI darhol yangilanadi
    await handler.seek(position);
    if (wasCompleted) {
      // Oxiridan keyin orqaga qaytarilsa — o'sha joydan davom ettiramiz.
      await handler.player.play();
    }
  }

  void setSpeed(double speed) {
    speedNotifier.value = speed;
    _player?.setSpeed(speed);
  }

  void rewind15() {
    final newPos = positionNotifier.value - const Duration(seconds: 15);
    seek(newPos < Duration.zero ? Duration.zero : newPos);
  }

  void forward30() {
    final cur = positionNotifier.value;
    final dur = durationNotifier.value;
    final newPos = cur + const Duration(seconds: 30);
    if (dur == Duration.zero) {
      seek(newPos);
    } else {
      seek(newPos > dur ? dur : newPos);
    }
  }

  // ── Sleep timer (service'da — sahifa yopilsa/fonda ham ishlaydi) ───────────
  Timer? _sleepTimer; // bir martalik — aniq vaqtda pauza qiladi
  Timer? _sleepTicker; // har soniya — qolgan vaqtni yangilaydi
  DateTime? _sleepTarget;

  /// [sleepPreset] qiymati: "Bob oxirigacha" (V2Timer).
  static const int sleepChapterEnd = -1;

  /// Oxirgi shuncha vaqt ichida ovoz asta pasayadi (V2Timer: "Tanlangan
  /// vaqtda ovoz asta pasayadi").
  static const Duration _sleepFade = Duration(seconds: 30);

  /// Tanlangan taymer varianti (faqat UI belgilashi uchun): daqiqalar yoki
  /// [sleepChapterEnd]. null — taymer o'chiq.
  int? get sleepPreset => sleepPresetNotifier.value;
  set sleepPreset(int? v) => sleepPresetNotifier.value = v;

  /// Tanlangan variant o'zgarganda taymer oynasi qayta chiziladi (bob oxirida
  /// turganda qolgan vaqt o'zgarmaydi — faqat shu orqali bilinadi).
  final ValueNotifier<int?> sleepPresetNotifier = ValueNotifier<int?>(null);

  /// Har sozlash/bekor qilishda oshadi — pauza kutilayotganda yangi taymer
  /// qo'yilsa, eskisining yakuni uni o'chirib yubormasin.
  int _sleepGen = 0;
  double _sleepVolume = 1.0;

  /// [minutes] daqiqadan keyin audioni pauza qiladi. 0/manfiy — bekor qiladi.
  void setSleepTimer(int minutes) {
    cancelSleepTimer();
    if (minutes <= 0) return;
    sleepPreset = minutes;
    final duration = Duration(minutes: minutes);
    _sleepTarget = DateTime.now().add(duration);
    sleepRemainingNotifier.value = duration;
    _sleepTimer = Timer(duration, () => unawaited(_onSleepTimerFired()));
    _sleepTicker = Timer.periodic(const Duration(seconds: 1), (_) {
      final target = _sleepTarget;
      if (target == null) return;
      final remaining = target.difference(DateTime.now());
      final left = remaining > Duration.zero ? remaining : Duration.zero;
      sleepRemainingNotifier.value = left;
      _applySleepFade(left);
    });
  }

  /// Joriy bob oxirida to'xtatadi. Qolgan vaqt har soniya pozitsiya,
  /// davomiylik va tezlikdan qayta hisoblanadi — surish, tezlikni o'zgartirish
  /// va pauza o'z-o'zidan hisobga olinadi.
  void setSleepTimerToChapterEnd() {
    cancelSleepTimer();
    sleepPreset = sleepChapterEnd;
    _sleepTicker = Timer.periodic(
      const Duration(seconds: 1),
      (_) => _tickChapterEnd(),
    );
    _tickChapterEnd();
  }

  /// Joriy bob oxirigacha qolgan real vaqt (tezlik hisobga olingan).
  /// Davomiylik hali noma'lum bo'lsa — null.
  Duration? get chapterTimeLeft {
    final dur = durationNotifier.value;
    if (dur <= Duration.zero) return null;
    final left = dur - positionNotifier.value;
    if (left <= Duration.zero) return Duration.zero;
    final speed = speedNotifier.value > 0 ? speedNotifier.value : 1.0;
    return Duration(milliseconds: (left.inMilliseconds / speed).round());
  }

  void _tickChapterEnd() {
    if (sleepPreset != sleepChapterEnd) return;
    // Bob oxirida turibdi (pauzada yoki tugagan) — taymer o'chirilmaydi:
    // ▶ bosilganda keyingi bob boshlanadi va taymer o'sha bob uchun sanaydi.
    if (_completed) {
      sleepRemainingNotifier.value = null;
      return;
    }
    final left = chapterTimeLeft;
    sleepRemainingNotifier.value = left ?? Duration.zero;
    if (left == null) return;
    _applySleepFade(left);
    // Faqat ijro paytida: pauzada (yoki bob oxirida pauza qilinganda)
    // tanlangan taymer darhol "otilib" o'chib qolmasin.
    if (left <= Duration.zero && isPlayingNotifier.value) {
      unawaited(_onSleepTimerFired());
    }
  }

  Future<void> _onSleepTimerFired() async {
    _sleepTimer?.cancel();
    _sleepTicker?.cancel();
    _sleepTimer = null;
    _sleepTicker = null;
    final gen = _sleepGen;
    await _handler?.pause();
    // Ovoz balandligi pauzadan KEYIN tiklanadi (aks holda oxirida bir lahza
    // to'liq ovoz eshitilib qoladi).
    if (gen == _sleepGen) cancelSleepTimer();
  }

  /// Oxirgi [_sleepFade] davomida ovozni chiziqli pasaytiradi.
  void _applySleepFade(Duration left) {
    if (!isPlayingNotifier.value) return;
    final fadeMs = _sleepFade.inMilliseconds;
    final volume = left.inMilliseconds >= fadeMs
        ? 1.0
        : (left.inMilliseconds / fadeMs).clamp(0.0, 1.0);
    if (volume == _sleepVolume) return;
    _sleepVolume = volume;
    _player?.setVolume(volume);
  }

  void cancelSleepTimer() {
    _sleepGen++;
    _sleepTimer?.cancel();
    _sleepTicker?.cancel();
    _sleepTimer = null;
    _sleepTicker = null;
    _sleepTarget = null;
    sleepPreset = null;
    sleepRemainingNotifier.value = null;
    if (_sleepVolume != 1.0) {
      _sleepVolume = 1.0;
      _player?.setVolume(1.0);
    }
  }

  // ── Oxirgi o'ynatilgan kitob (Android media resumption) ────────────────────
  static const String _lastPlayedKey = 'audio_last_played';

  Future<void> _restoreLastPlayed() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_lastPlayedKey);
      if (raw == null) return;
      _lastPlayed = _LastPlayed.fromJson(
        jsonDecode(raw) as Map<String, dynamic>,
      );
    } catch (_) {
      // Buzilgan yozuv — e'tiborsiz qoldiramiz.
    }
  }

  Future<void> _saveLastPlayed(_LastPlayed item) async {
    _lastPlayed = item;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_lastPlayedKey, jsonEncode(item.toJson()));
    } catch (_) {}
  }

  // ── Audio stream serveri (R2) manzili — ulanishni oldindan isitish uchun ────
  static const String _streamOriginKey = 'audio_stream_origin';
  String? _streamOrigin;
  bool _streamOriginLoaded = false;

  /// Oxirgi marta stream qilingan audio serverining manzili (`https://host`).
  /// Tinglash sahifasi `/content` javobini KUTMASDAN shu serverga TLS ulanishni
  /// tayyorlab qo'yadi (imzolangan URL keyin keladi, ulanish pool'dan olinadi).
  Future<String?> streamOrigin() async {
    if (_streamOriginLoaded) return _streamOrigin;
    _streamOriginLoaded = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      _streamOrigin ??= prefs.getString(_streamOriginKey);
    } catch (_) {}
    return _streamOrigin;
  }

  /// Stream URL'idan server manzilini eslab qoladi (faqat o'zgarganda yozadi).
  void rememberStreamUrl(String url) {
    final uri = Uri.tryParse(url);
    if (uri == null || !uri.hasScheme || uri.host.isEmpty) return;
    final origin = uri.origin;
    if (origin == _streamOrigin) return;
    _streamOrigin = origin;
    _streamOriginLoaded = true;
    unawaited(() async {
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(_streamOriginKey, origin);
      } catch (_) {}
    }());
  }

  // ── Kitob bo'yicha oxirgi bob (backend bilmaydigan, faqat qurilmada) ────────
  static const String _lastChapterKeyPrefix = 'audio_last_chapter_';

  // ── Oxirigacha tinglangan boblar (qurilmada) ─────────────────────────────
  // Server bob bo'yicha progress saqlamaydi (faqat joy/foiz). Kitob sahifasi
  // "Tinglangan ✓" ni joriy bobdan oldingi HAMMA boblarga emas, faqat
  // haqiqatan oxirigacha eshitilganlarga qo'yishi uchun — mundarijadan
  // 1-bobdan 10-bobga sakralsa 2–9 "tinglangan" bo'lib qolmaydi.

  static const _listenedKeyPrefix = 'audio_listened_';
  final Map<String, Set<int>> _listened = {};

  /// Keshdagi qiymat (sinxron; [listenedChaptersFor] yuklaganidan keyin).
  Set<int> listenedChapters(String bookId) => _listened[bookId] ?? const {};

  /// Shu kitobning oxirigacha tinglangan boblari (backend `order`lari).
  Future<Set<int>> listenedChaptersFor(String bookId) async {
    final cached = _listened[bookId];
    if (cached != null) return cached;
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getStringList('$_listenedKeyPrefix$bookId') ?? const [];
      return _listened[bookId] = {
        for (final v in raw)
          if (int.tryParse(v) case final int o) o,
      };
    } catch (_) {
      return const {};
    }
  }

  Future<void> _markListened(String bookId, int order) async {
    final set = {...await listenedChaptersFor(bookId), order};
    _listened[bookId] = set;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList('$_listenedKeyPrefix$bookId', [
        for (final o in set) '$o',
      ]);
    } catch (_) {}
  }

  Future<void> _saveLastChapterIndex(String bookId, int index) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setInt('$_lastChapterKeyPrefix$bookId', index);
    } catch (_) {}
  }

  /// Shu kitobda oxirgi marta qaysi bobda to'xtalgani (qurilmada saqlangan).
  /// Kitob sahifasi qayta ochilganda 1-bobdan emas, shu bobdan boshlash uchun —
  /// `GET /progress` faqat sekund/foiz beradi, qaysi bobga tegishli ekanini
  /// aytmaydi.
  Future<int?> lastChapterIndexFor(String bookId) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return prefs.getInt('$_lastChapterKeyPrefix$bookId');
    } catch (_) {
      return null;
    }
  }
}

/// Media resumption uchun saqlanadigan minimal metadata.
class _LastPlayed {
  final String bookId;
  final int chapterIndex;
  final int? chapterOrder; // backend `order` — offline faylni shu bilan topamiz
  final String title;
  final String author;
  final String? cover;
  final bool hasEbook;
  final bool isPreview;

  const _LastPlayed({
    required this.bookId,
    required this.chapterIndex,
    this.chapterOrder,
    required this.title,
    required this.author,
    this.cover,
    this.hasEbook = true,
    this.isPreview = false,
  });

  String get mediaId => 'book:$bookId:$chapterIndex';

  MediaItem toMediaItem() => MediaItem(
    id: mediaId,
    title: title,
    artist: author,
    artUri: (cover != null && cover!.startsWith('http'))
        ? Uri.tryParse(cover!)
        : null,
    playable: true,
  );

  Map<String, dynamic> toJson() => {
    'bookId': bookId,
    'chapterIndex': chapterIndex,
    'chapterOrder': chapterOrder,
    'title': title,
    'author': author,
    'cover': cover,
    'hasEbook': hasEbook,
    'isPreview': isPreview,
  };

  factory _LastPlayed.fromJson(Map<String, dynamic> json) => _LastPlayed(
    bookId: json['bookId'] as String,
    chapterIndex: (json['chapterIndex'] as num?)?.toInt() ?? 0,
    chapterOrder: (json['chapterOrder'] as num?)?.toInt(),
    title: json['title'] as String? ?? '',
    author: json['author'] as String? ?? '',
    cover: json['cover'] as String?,
    hasEbook: json['hasEbook'] as bool? ?? true,
    isPreview: json['isPreview'] as bool? ?? false,
  );
}
