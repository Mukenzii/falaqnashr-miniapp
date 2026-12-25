import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../core/router/app_router.dart';
import '../../gamification/data/gamification_repository.dart';
import '../../gamification/presentation/gamification_actions.dart';
import '../data/activity_models.dart';

/// Faollik sessiyalari ↔ gamifikatsiya qatlami orasidagi ulanish nuqtalari.
///
/// GAMIFICATION HOOK (2026-10-30): sessiya yopilgach (yoki oflayn navbat
/// yuborilgach) [refreshGamification] chaqiriladi — standart holatda
/// `GamificationRepository.instance.refresh()` (`GET /me/gamification`).
/// Gamifikatsiya qatlami boshqa funksiya bermoqchi bo'lsa shu maydonni
/// almashtiradi.
///
/// CELEBRATIONS HOOK: heartbeat/end/batch javobidagi `celebrations[]` (xom
/// `CelebrationDto`) [celebrations] oqimiga chiqariladi. Gamifikatsiya qatlami
/// shu oqimga obuna bo'lsa — ko'rsatish va `POST /me/celebrations/ack` uning
/// zimmasida. Obunachi bo'lmasa (hozircha) — eski xulq saqlanadi: faqat
/// `GOAL_REACHED` bayram oynasi ko'rsatiladi (ack qilinmaydi).
class ActivityHooks {
  ActivityHooks._();

  static Future<void> Function() refreshGamification = () =>
      GamificationRepository.instance.refresh();

  static final StreamController<List<Map<String, dynamic>>> _celebrations =
      StreamController<List<Map<String, dynamic>>>.broadcast();

  static Stream<List<Map<String, dynamic>>> get celebrations =>
      _celebrations.stream;

  /// Oxirgi heartbeat/end natijasi (V2ReaderEnd, "Bugun N daq" kabi joylar
  /// uchun) — kitobdan qat'i nazar.
  static final ValueNotifier<ActivityResult?> lastResult = ValueNotifier(null);

  /// Bir xil celebration ikki marta (heartbeat + end) chiqmasin.
  static final Set<String> _seen = {};

  static void publish(ActivityResult result) {
    lastResult.value = result;
    emitCelebrations(result.celebrations);
  }

  static void emitCelebrations(List<Map<String, dynamic>> list) {
    final fresh = <Map<String, dynamic>>[];
    for (final c in list) {
      final id = c['id']?.toString();
      if (id != null && !_seen.add(id)) continue;
      fresh.add(c);
    }
    if (fresh.isEmpty) return;
    if (_celebrations.hasListener) {
      _celebrations.add(fresh);
      return;
    }
    _fallbackShow(fresh);
  }

  /// Sessiya yopildi (yoki navbat yuborildi) — server yong'oq/maqsad/seriyani
  /// qayta hisobladi.
  static Future<void> afterSessionEnded() async {
    try {
      await refreshGamification();
    } catch (e) {
      debugPrint('[activity] gamification refresh failed: $e');
    }
  }

  static bool _showing = false;

  static void _fallbackShow(List<Map<String, dynamic>> list) {
    final goal = list.any((c) => c['type'] == 'GOAL_REACHED');
    if (!goal || _showing) return;
    _showing = true;
    // Reader/pleyer yopilayotgan bo'lishi mumkin — root navigator'da, keyingi
    // kadrda (dispose paytida daraxt qulflangan).
    Future<void>.delayed(const Duration(milliseconds: 300), () async {
      try {
        final ctx = AppRouter.rootNavigatorKey.currentContext;
        if (ctx != null && ctx.mounted) await showGoalReachedCelebration(ctx);
      } finally {
        _showing = false;
      }
    });
  }
}
