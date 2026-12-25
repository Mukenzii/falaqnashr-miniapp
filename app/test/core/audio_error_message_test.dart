import 'dart:async';
import 'dart:io';

import 'package:falaq_nashr/core/errors/failures.dart';
import 'package:falaq_nashr/core/services/audio_error_message.dart';
import 'package:falaq_nashr/core/services/encrypted_stream_audio_source.dart';
import 'package:falaq_nashr/features/content/domain/content_service.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:just_audio/just_audio.dart';

// easy_localization ishga tushirilmagan — `.tr()` kalitning o'zini qaytaradi,
// shuning uchun kalit bo'yicha tekshiramiz.
AudioErrorInfo info(Object e, {bool online = true, Object? source}) =>
    audioErrorInfo(e, online: online, sourceError: source);

void main() {
  setUp(() {
    // Har test toza holatdan: proksi ishlagan (oddiy holat), manba xatosi yo'q.
    AudioProxyStats.sourceCreated();
    AudioProxyStats.proxyRequests++;
    EncryptedStreamAudioSource.lastRequestError = null;
    EncryptedStreamAudioSource.lastRequestErrorAt = null;
  });

  test('A1: internet yo\'q — xato turidan qat\'i nazar', () {
    final i = info(Exception('x'), online: false);
    expect(i.problem, AudioProblem.noInternet);
    expect(i.message, 'errors.no_internet (A1)');
  });

  test('A2: tarmoq/timeout/HTTP xatolari, turi bilan', () {
    expect(info(const SocketException('Failed host lookup: x')).code, 'A2/dns');
    expect(info(TimeoutException('t')).code, 'A2/timeout');
    expect(info(const HttpException('Audio stream: HTTP 502')).code, 'A2/502');
    expect(
      info(const SocketException('Connection reset by peer')).code,
      'A2/reset',
    );
  });

  test('A5: kalit muammosi', () {
    expect(
      info(DeviceKeyMismatchException(Exception('pad'))).problem,
      AudioProblem.deviceKey,
    );
    expect(
      info(StateError('Qurilma kaliti topilmadi')).problem,
      AudioProblem.deviceKey,
    );
  });

  test('A6: signed URL rad etildi (401/403)', () {
    expect(info(const HttpException('Audio stream: HTTP 403')).code, 'A6/403');
  });

  test('A7: yuklab olingan fayl yo\'q', () {
    expect(
      info(const FileSystemException('Cannot open file')).problem,
      AudioProblem.fileMissing,
    );
  });

  test('A9: noma\'lum xato — kod bilan', () {
    expect(info(Exception('codec')).message, 'errors.audio_play_error (A9)');
    expect(
      info(
        PlayerException(-11800, 'The operation could not be completed'),
      ).code,
      'A9/-11800',
    );
  });

  test('player xatosi + yaqinda manba xatosi → asl sabab (A2/A6)', () {
    // iOS: proksi manba xatosini yutib 500 beradi, AVPlayer -11800 qaytaradi.
    final player = PlayerException(-11800, 'x');
    expect(
      info(player, source: const HttpException('Audio stream: HTTP 403')).code,
      'A6/403',
    );
    expect(
      info(player, source: const SocketException('Failed host lookup')).code,
      'A2/dns',
    );
    // Statik "oxirgi manba xatosi" ham qaraladi.
    EncryptedStreamAudioSource.lastRequestError = const SocketException(
      'Connection reset',
    );
    EncryptedStreamAudioSource.lastRequestErrorAt = DateTime.now();
    expect(info(player).code, 'A2/reset');
    EncryptedStreamAudioSource.lastRequestErrorAt = DateTime.now().subtract(
      const Duration(minutes: 5),
    );
    expect(
      info(player).code,
      'A9/-11800',
      reason: 'eskirgani hisobga olinmaydi',
    );
  });

  test('A4: player xatosi, proksiga so\'rov kelmagan → lokal blok', () {
    AudioProxyStats.sourceCreated(); // player bitta ham so'rov yubormadi
    final player = PlayerException(-1022, 'blocked');
    expect(info(player).message, 'errors.audio_local_blocked (A4/-1022)');
    // R2 ham yetib bo'lmagan (prewarm DNS xatosi) → tarmoq (A2).
    AudioProxyStats.prewarmError = const SocketException('Failed host lookup');
    expect(info(player).code, 'A2/dns');
    // Proksiga so'rov kelgan bo'lsa — oddiy player xatosi.
    AudioProxyStats.sourceCreated();
    AudioProxyStats.proxyRequests++;
    expect(info(player).code, 'A9/-1022');
    expect(
      info(PlatformException(code: 'abort', message: 'x')).code,
      'A9/abort',
    );
  });

  test('Failure → A5 / A8 (backend xabari saqlanadi)', () {
    expect(
      audioFailureMessage(
        const ServerFailure(
          message: 'x',
          code: ContentService.deviceKeyErrorCode,
        ),
      ),
      'errors.content_key_failed (A5)',
    );
    expect(
      audioFailureMessage(
        const ServerFailure(message: 'Bob topilmadi', statusCode: 404),
      ),
      'Bob topilmadi (A8/404)',
    );
  });
}
