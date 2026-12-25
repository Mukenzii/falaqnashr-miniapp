import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:io';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:screen_protector/screen_protector.dart';

import '../localization/locale_keys.g.dart';
import '../router/app_router.dart';
import '../utils/toast_helper.dart';
import 'audio_player_service.dart';

/// iOS: ekran yozib olinayotganda (yoki ekran AirPlay bilan uzatilayotganda)
/// audiokitob chalinmaydi.
///
/// Apple ilova ovozini ekran yozuvidan chiqarib tashlash imkonini bermaydi —
/// shuning uchun yozish boshlansa pleyer pauzaga qo'yiladi, yozish davomida
/// "Play" bosilsa ham darhol to'xtatiladi. Android'da bu kerak emas:
/// `android:allowAudioPlaybackCapture="false"` (AndroidManifest) ovozni
/// yozuvdan butunlay chiqaradi.
class ScreenCaptureAudioGuard {
  ScreenCaptureAudioGuard._();

  static bool _started = false;
  static bool _recording = false;

  static void start() {
    if (_started || !platIsIOS) return;
    _started = true;
    ScreenProtector.addListener(null, (captured) {
      _recording = captured;
      if (captured) _block();
    });
    ScreenProtector.isRecording()
        .then((v) {
          _recording = v;
          if (v) _block();
        })
        .catchError((Object e) {
          debugPrint('ScreenCaptureAudioGuard.isRecording xatosi: $e');
        });
    AudioPlayerService.instance.isPlayingNotifier.addListener(() {
      if (_recording) _block();
    });
  }

  static void _block() {
    final audio = AudioPlayerService.instance;
    if (!audio.isPlayingNotifier.value) return;
    audio.pause();
    final ctx = AppRouter.rootNavigatorKey.currentContext;
    if (ctx != null && ctx.mounted) {
      AppToast.showWarning(
        ctx,
        message: LocaleKeys.v2player_capture_blocked.tr(),
      );
    }
  }
}
