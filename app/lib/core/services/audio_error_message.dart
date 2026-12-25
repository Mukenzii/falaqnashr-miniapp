import 'dart:async';
import 'dart:io';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/services.dart';
import 'package:just_audio/just_audio.dart';

import '../../features/content/domain/content_service.dart';
import '../errors/failures.dart';
import '../localization/locale_keys.g.dart';
import 'encrypted_stream_audio_source.dart';

/// Audio muammolari katalogi — har biriga qisqa KOD (A1…A9) va foydalanuvchiga
/// tushunarli xabar. Kod toast'da ko'rinadi ("… (A2)"), foydalanuvchi shuni
/// aytadi, support esa `docs/AUDIO_XATOLAR.md` ro'yxatidan sabab va yechimni
/// topadi. Ilgari hamma xato bitta "Audioni o'ynatishda xatolik" edi.
enum AudioProblem {
  /// Qurilmada internet yo'q (connectivity none).
  noInternet('A1', LocaleKeys.errors_no_internet),

  /// Internet bor, lekin audio serveriga (R2) yetib bo'lmadi — DNS, VPN,
  /// timeout, ulanish uzildi.
  serverUnreachable('A2', LocaleKeys.errors_audio_server_unreachable),

  /// Ulanish bor, lekin tezlik past — player uzoq buferlaydi.
  slowInternet('A3', LocaleKeys.errors_audio_slow_internet),

  /// Player lokal proksiga (127.0.0.1) ulanolmadi — iOS Screen Time kontent
  /// filtri, VPN, ATS.
  localBlocked('A4', LocaleKeys.errors_audio_local_blocked),

  /// Qurilma kaliti serverdagi bilan mos emas — DEK ochilmadi.
  deviceKey('A5', LocaleKeys.errors_content_key_failed),

  /// Audio havolasi (signed URL) rad etildi — 401/403, yangilash ham yordam
  /// bermadi.
  linkRejected('A6', LocaleKeys.errors_audio_link_rejected),

  /// Yuklab olingan fayl yo'q yoki o'qib bo'lmadi.
  fileMissing('A7', LocaleKeys.errors_audio_file_missing),

  /// Backend kontentni bermadi (bob/kalit topilmadi, server xatosi).
  contentUnavailable('A8', LocaleKeys.errors_audio_content_unavailable),

  /// Player/dekoder xatosi — yuqoridagilarning hech biriga tushmadi.
  playerFailed('A9', LocaleKeys.errors_audio_play_error);

  const AudioProblem(this.code, this.messageKey);
  final String code;
  final String messageKey;
}

/// Aniqlangan muammo + (bo'lsa) platforma kodi (`-11800`, `abort`…).
class AudioErrorInfo {
  const AudioErrorInfo(this.problem, {this.detail});
  final AudioProblem problem;
  final String? detail;

  /// Support uchun kod: `A9/-11800`, `A2`.
  String get code => detail == null || detail!.isEmpty
      ? problem.code
      : '${problem.code}/$detail';

  /// Toast matni: xabar + qavsda kod.
  String get message => '${problem.messageKey.tr()} ($code)';
}

/// Xato → foydalanuvchi xabari (kodi bilan). [online] — chaqiruv paytida tarmoq
/// bor-yo'qligi (NetworkInfo).
String audioErrorMessage(
  Object error, {
  required bool online,
  Object? sourceError,
}) => audioErrorInfo(error, online: online, sourceError: sourceError).message;

/// Kontent olishdagi `Failure` (backend/kalit) → xabar kodi bilan.
String audioFailureMessage(Failure failure) {
  if (failure is ServerFailure &&
      failure.code == ContentService.deviceKeyErrorCode) {
    return const AudioErrorInfo(AudioProblem.deviceKey).message;
  }
  final status = failure is ServerFailure ? failure.statusCode : null;
  // Backend xabari (masalan "Bob topilmadi") saqlanadi — kod qo'shiladi.
  final info = AudioErrorInfo(
    AudioProblem.contentUnavailable,
    detail: status?.toString(),
  );
  return '${failure.message} (${info.code})';
}

AudioErrorInfo audioErrorInfo(
  Object error, {
  required bool online,
  Object? sourceError,
}) {
  if (!online) return const AudioErrorInfo(AudioProblem.noInternet);

  // Player xatosi (PlayerException) ko'pincha manba so'rovi yiqilganining
  // OQIBATI — proksi asl xatoni yutib, player'ga 500 beradi. Yaqinda manba
  // xatosi bo'lgan bo'lsa, xabarni o'sha asl sabab bo'yicha tuzamiz.
  final Object? cause = sourceError ?? _recentSourceError();
  if (cause != null && error is! DeviceKeyMismatchException) {
    return _classify(cause) ??
        AudioErrorInfo(AudioProblem.playerFailed, detail: errorCodeOf(error));
  }
  final direct = _classify(error);
  if (direct != null) return direct;

  // Player xatosi, manba xatosi yo'q. Proksiga so'rov umuman kelmagan bo'lsa —
  // player lokal ulanishni ocholmagan (iOS: Screen Time kontent filtri, VPN,
  // ATS). Bunda R2 ham yetib bo'lmagan bo'lsa (prewarm xatosi) — tarmoq.
  if (_isPlayerError(error) && !AudioProxyStats.proxyReachedSinceLastSource) {
    final pre = AudioProxyStats.prewarmError;
    if (pre != null) {
      final viaNetwork = _classify(pre);
      if (viaNetwork != null) return viaNetwork;
    }
    return AudioErrorInfo(
      AudioProblem.localBlocked,
      detail: errorCodeOf(error),
    );
  }
  return AudioErrorInfo(AudioProblem.playerFailed, detail: errorCodeOf(error));
}

bool _isPlayerError(Object e) => e is PlayerException || e is PlatformException;

/// Oxirgi 90 soniyada manba so'rovida yuz bergan xato (bo'lsa).
Object? _recentSourceError() {
  final at = EncryptedStreamAudioSource.lastRequestErrorAt;
  if (at == null) return null;
  if (DateTime.now().difference(at) > const Duration(seconds: 90)) return null;
  return EncryptedStreamAudioSource.lastRequestError;
}

/// Xatoning qisqa kodi: PlayerException → raqamli kod, PlatformException →
/// code, boshqalar → turi nomi.
String? errorCodeOf(Object error) {
  if (error is PlayerException) return '${error.code}';
  if (error is PlatformException) return error.code;
  final type = error.runtimeType.toString();
  return type == 'Exception' || type == '_Exception' ? null : type;
}

AudioErrorInfo? _classify(Object error) {
  if (error is DeviceKeyMismatchException ||
      (error is StateError && error.message.contains('Qurilma kaliti'))) {
    return const AudioErrorInfo(AudioProblem.deviceKey);
  }

  final text = error.toString();

  // Signed URL rad etildi (yangilashdan keyin ham).
  final http = RegExp(r'Audio stream: HTTP (\d+)').firstMatch(text);
  if (http != null) {
    final status = http.group(1)!;
    if (status == '401' || status == '403') {
      return AudioErrorInfo(AudioProblem.linkRejected, detail: status);
    }
    return AudioErrorInfo(AudioProblem.serverUnreachable, detail: status);
  }

  // Yuklab olingan fayl yo'q/o'qilmadi.
  if (error is FileSystemException || error is PathNotFoundException) {
    return const AudioErrorInfo(AudioProblem.fileMissing);
  }

  if (error is TimeoutException ||
      error is SocketException ||
      error is HttpException ||
      error is HandshakeException ||
      text.contains('SocketException') ||
      text.contains('Connection') ||
      text.contains('timed out')) {
    return AudioErrorInfo(
      AudioProblem.serverUnreachable,
      detail: _networkDetail(error, text),
    );
  }
  return null;
}

/// Tarmoq xatosining turi (support uchun): DNS / TLS / timeout / reset.
String? _networkDetail(Object error, String text) {
  if (error is TimeoutException || text.contains('timed out')) return 'timeout';
  if (error is HandshakeException) return 'tls';
  if (text.contains('Failed host lookup') || text.contains('errno = 7')) {
    return 'dns';
  }
  if (text.contains('reset') || text.contains('closed')) return 'reset';
  return null;
}
