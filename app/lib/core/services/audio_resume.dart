import 'package:dartz/dartz.dart';
import 'package:flutter/foundation.dart';
import 'package:just_audio/just_audio.dart';

import '../../features/content/domain/content_service.dart';
import '../../features/content/domain/offline_download_service.dart';
import '../../injection_container.dart';
import '../errors/failures.dart';
import 'audio_player_service.dart';
import 'encrypted_stream_audio_source.dart';

/// Stream ma'lumotidan (URL + DEK + IV) player manbasini yasaydi.
AudioSource streamAudioSource(EncryptedAudioStream stream) =>
    EncryptedStreamAudioSource(
      url: stream.url,
      key: stream.key,
      ivHex: stream.iv,
      contentType: stream.mime,
      refreshUrl: stream.refreshUrl,
    );

/// Yuklab olingan (diskda shifrlangan) bobdan player manbasini yasaydi — fayl
/// to'liq o'qilmaydi/ochilmaydi, shuning uchun bob darhol boshlanadi.
AudioSource fileAudioSource(OfflineAudioFile offline) =>
    EncryptedFileAudioSource(
      file: offline.file,
      key: offline.key,
      ivHex: offline.iv,
      contentType: offline.mime,
    );

/// Android media resumption: ilova o'ldirilgandan keyin quick-settings'dagi
/// media plashkada "play" bosilganda tizim shu yerga tushadi — oxirgi kitobning
/// bobini qaytadan (offline — lokal fayldan, online — R2'dan stream) o'ynatamiz.
Future<void> resumeLastAudio(
  String bookId,
  int chapterIndex,
  int? chapterOrder,
) async {
  final service = AudioPlayerService.instance;
  final offline = sl<OfflineDownloadService>();
  final content = sl<ContentService>();

  // Offline fayl faqat bob `order`i bilan topiladi (indeks emas).
  final downloaded =
      chapterOrder != null &&
      offline.isChapterDownloaded(bookId, ContentFormat.audio, chapterOrder);
  final Either<Failure, AudioSource> result = downloaded
      ? (await offline.openAudioFile(
          bookId,
          chapterOrder: chapterOrder,
        )).map(fileAudioSource)
      : (await content.fetchFullAudioStream(
          bookId,
          chapterIndex: chapterIndex,
        )).map(streamAudioSource);

  await result.fold(
    (failure) async {
      debugPrint('[audio resume] xato: ${failure.message}');
    },
    (source) async {
      await service.playFromSource(
        source,
        bookId: bookId,
        title: service.bookTitle,
        author: service.authorName,
        cover: service.coverImagePath,
        chapterIndex: chapterIndex,
        chapterOrder: chapterOrder,
        hasEbook: service.hasEbook,
        isPreview: service.isPreview,
      );
    },
  );
}
