import 'encrypted_stream_audio_source.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'dart:io';

import 'package:audio_service/audio_service.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:just_audio/just_audio.dart';

/// audio_service handler — `just_audio`'ni o'rab, media notification / lock-screen /
/// quick-settings boshqaruvini ta'minlaydi. just_audio holatini audio_service'ning
/// `playbackState`/`mediaItem` stream'lariga uzatadi; notification tugmalari
/// bosilganda player'ni boshqaradi.
class BookAudioHandler extends BaseAudioHandler with SeekHandler {
  /// Buferlash sozlamalari — audio R2'dan HTTP Range bilan stream qilinadi,
  /// shuning uchun user kutib qolmasligi buferga bog'liq:
  /// - o'ynatish 0.5s bufer bilan boshlanadi (standart 2.5s; uzilishdan keyin
  ///   5s o'rniga 1.5s) — play/surish/bob almashish tez javob beradi;
  /// - oldinga 10 daqiqagacha yuklab boradi (standart 50s) — tarmoq sekinlashsa
  ///   ham uzilmaydi, shu oraliqda oldinga surish kutishsiz ishlaydi;
  /// - orqada 2 daqiqa saqlanadi — "15s orqaga" qayta yuklamaydi.
  /// Xotira [targetBufferBytes] bilan cheklangan (~256 kbps'da 10 daq ≈ 19 MB).
  final AudioPlayer player = AudioPlayer(
    audioLoadConfiguration: const AudioLoadConfiguration(
      androidLoadControl: AndroidLoadControl(
        minBufferDuration: Duration(minutes: 10),
        maxBufferDuration: Duration(minutes: 10),
        bufferForPlaybackDuration: Duration(milliseconds: 500),
        bufferForPlaybackAfterRebufferDuration: Duration(milliseconds: 1500),
        targetBufferBytes: 40 * 1024 * 1024,
        backBufferDuration: Duration(minutes: 2),
      ),
      // iOS: AVPlayer'ning standart buferi qoladi. 10 daqiqalik
      // preferredForwardBufferDuration iOS'da sinalmagan edi va TestFlight'da
      // noma'lum o'zgaruvchi bo'lmasligi uchun olib tashlandi (2026-09-23).
      darwinLoadControl: DarwinLoadControl(),
    ),
  );

  /// Kitobda bir nechta bob bo'lsa — notification'da rewind/fast-forward o'rniga
  /// "oldingi bob / keyingi bob" tugmalari ko'rsatiladi.
  bool chapterMode = false;

  /// Bob almashtirish (AudioPlayerService ulaydi).
  Future<void> Function()? onSkipToNext;
  Future<void> Function()? onSkipToPrevious;

  /// O'ynatish paytidagi xato (tarmoq uzildi, manba ochilmadi) — UI'ga
  /// yetkazish uchun (AudioPlayerService ulaydi).
  void Function(Object error)? onPlaybackError;

  /// Ilova o'ldirilganidan keyin tizim (Android media resumption) so'ragan
  /// oxirgi o'ynatilgan yozuvni qaytaradi / qayta yuklaydi.
  List<MediaItem> Function()? recentItemsProvider;
  Future<void> Function(String mediaId)? onResumeMediaId;

  BookAudioHandler() {
    // just_audio holatini audio_service playbackState'iga uzatamiz.
    // onError: stream rejimida tarmoq uzilishi shu yerga tushadi — ushlamasak
    // "unhandled exception" bo'lib ketadi.
    player.playbackEventStream.listen(
      (_) => _broadcastState(),
      onError: (Object e, StackTrace st) {
        // Bob almashganda yangi yuklash eskisini uzadi — platforma buni ham
        // xato sifatida ("abort" / "Connection aborted") shu oqimga yuboradi.
        // Bu foydalanuvchi uchun xato emas: toast chiqarmaymiz.
        if (e is PlayerInterruptedException ||
            (e is PlatformException && e.code == 'abort')) {
          debugPrint('[audio] yuklash uzildi (yangi bob) — e\'tiborsiz');
          return;
        }
        debugPrint('[audio] playback xatosi: $e');
        onPlaybackError?.call(e);
      },
    );

    // Davomiylik ma'lum bo'lganda mediaItem'ni yangilaymiz (notification seek bar).
    player.durationStream.listen((d) {
      final item = mediaItem.value;
      if (item != null && d != null && item.duration != d) {
        mediaItem.add(item.copyWith(duration: d));
      }
    });
  }

  void _broadcastState() {
    final playing = player.playing;
    playbackState.add(
      playbackState.value.copyWith(
        controls: [
          if (chapterMode) MediaControl.skipToPrevious else MediaControl.rewind,
          if (playing) MediaControl.pause else MediaControl.play,
          if (chapterMode)
            MediaControl.skipToNext
          else
            MediaControl.fastForward,
        ],
        systemActions: {
          MediaAction.seek,
          if (chapterMode) ...{
            MediaAction.skipToNext,
            MediaAction.skipToPrevious,
          } else ...{
            MediaAction.rewind,
            MediaAction.fastForward,
          },
        },
        androidCompactActionIndices: const [0, 1, 2],
        processingState: const {
          ProcessingState.idle: AudioProcessingState.idle,
          ProcessingState.loading: AudioProcessingState.loading,
          ProcessingState.buffering: AudioProcessingState.buffering,
          ProcessingState.ready: AudioProcessingState.ready,
          ProcessingState.completed: AudioProcessingState.completed,
        }[player.processingState]!,
        playing: playing,
        updatePosition: player.position,
        bufferedPosition: player.bufferedPosition,
        speed: player.speed,
      ),
    );
  }

  /// Bob tugmalari rejimini yangilaydi (bir bobli kitobda 15s/30s qoladi).
  void setChapterMode(bool enabled) {
    if (chapterMode == enabled) return;
    chapterMode = enabled;
    _broadcastState();
  }

  /// Yangi kitob/bobni yuklaydi: metadata (notification uchun) + audio manbai
  /// (offline — [BytesAudioSource], online — `EncryptedStreamAudioSource`).
  Future<void> setBook({
    required AudioSource source,
    required String title,
    required String artist,
    Uri? artUri,
    String? mediaId,
    Duration? initialPosition,
  }) async {
    mediaItem.add(
      MediaItem(
        id: mediaId ?? (title.isEmpty ? 'book' : title),
        title: title,
        artist: artist,
        artUri: artUri,
        playable: true,
      ),
    );
    // initialPosition: player to'g'ridan-to'g'ri saqlangan joydan tayyorlanadi —
    // "0 dan ochib, keyin surish" (ikki marta buferlash) bo'lmaydi.
    final playable = kIsWeb && source is EncryptedStreamAudioSource
        ? await source.toWebSource()
        : source;
    await player.setAudioSource(playable, initialPosition: initialPosition);
  }

  @override
  Future<void> play() async {
    // Audio oxiriga yetgan bo'lsa, play bosilganda boshidan boshlaymiz.
    if (player.processingState == ProcessingState.completed) {
      await player.seek(Duration.zero);
    }
    await player.play();
  }

  @override
  Future<void> pause() => player.pause();

  @override
  Future<void> seek(Duration position) => player.seek(position);

  @override
  Future<void> skipToNext() async => onSkipToNext?.call();

  @override
  Future<void> skipToPrevious() async => onSkipToPrevious?.call();

  @override
  Future<void> stop() async {
    await player.stop();
    mediaItem.add(null);
    await super.stop();
  }

  @override
  Future<void> onTaskRemoved() async {
    // Ilova recents'dan surib o'chirilganda audioni to'xtatib, media session'ni
    // deaktivatsiya qilamiz.
    await stop();
    await super.onTaskRemoved();

    // MUHIM: audio_service ilova o'ldirilgandan keyin ham notification'ni
    // ataylab tirik ushlaydi — u warm FlutterEngine'ni foreground service'ga
    // bog'lab qo'yadi, shuning uchun stopSelf() ishlab service destroy bo'lmaydi
    // va notification panelda qolib ketadi. Jarayonni yopamiz: foreground
    // service jarayoni o'lgach tizim notification'ni butunlay olib tashlaydi.
    // (Audio allaqachon to'xtagan, user ilovani surib tashlagan — xavfsiz.)
    // Quick-settings media resumption bundan mustaqil: keyin SystemUI
    // MediaBrowserService'ni qayta bind qilib recentItemsProvider'dan tiklaydi.
    await player.dispose();
    exit(0);
  }

  @override
  Future<void> setSpeed(double speed) => player.setSpeed(speed);

  // ── Android media resumption (ilova o'ldirilgach ham "davom ettirish") ──────
  // SystemUI ilova o'ldirilgandan keyin MediaBrowserService'dan oxirgi yozuvni
  // so'raydi; root + kamida bitta playable child qaytmasa, quick-settings'dagi
  // media plashka boshqa ilovaga almashib ketadi.

  @override
  Future<MediaItem?> getMediaItem(String mediaId) async {
    final items = recentItemsProvider?.call() ?? const [];
    for (final item in items) {
      if (item.id == mediaId) return item;
    }
    return mediaItem.value;
  }

  @override
  Future<List<MediaItem>> getChildren(
    String parentMediaId, [
    Map<String, dynamic>? options,
  ]) async {
    if (parentMediaId == AudioService.recentRootId ||
        parentMediaId == AudioService.browsableRootId) {
      final current = mediaItem.value;
      if (current != null) return [current];
      return recentItemsProvider?.call() ?? const [];
    }
    return const [];
  }

  @override
  Future<void> playFromMediaId(
    String mediaId, [
    Map<String, dynamic>? extras,
  ]) async {
    // Shu yozuv allaqachon yuklangan bo'lsa — shunchaki davom ettiramiz.
    if (mediaItem.value?.id == mediaId &&
        player.processingState != ProcessingState.idle) {
      await play();
      return;
    }
    await onResumeMediaId?.call(mediaId);
  }
}

// ignore_for_file: experimental_member_use

/// Deshifrlangan audio baytlarni diskka yozmasdan o'ynatish uchun manba (DRM §8).
/// just_audio baytlarni ichki proksi orqali ExoPlayer/AVPlayer'ga uzatadi — fayl
/// diskka tushmaydi.
class BytesAudioSource extends StreamAudioSource {
  final Uint8List _bytes;
  BytesAudioSource(this._bytes);

  @override
  Future<StreamAudioResponse> request([int? start, int? end]) async {
    start ??= 0;
    end ??= _bytes.length;
    return StreamAudioResponse(
      sourceLength: _bytes.length,
      contentLength: end - start,
      offset: start,
      stream: Stream.value(_bytes.sublist(start, end)),
      contentType: 'audio/mpeg',
    );
  }
}
