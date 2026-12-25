import 'dart:async';

import 'package:flutter/widgets.dart';

import '../../../core/router/app_router.dart';
import '../../activity/domain/activity_hooks.dart';
import '../data/gamification_repository.dart';
import '../domain/gamification_feed.dart';
import 'gamification_actions.dart';
import 'widgets/gam_ui.dart' show gamLang;

/// Server bayram hodisalarini (`GET /me/celebrations` + sessiya javobidagi
/// `celebrations[]`) ketma-ket ko'rsatadi va `POST /me/celebrations/ack`
/// qiladi (BACKEND_API §3.10).
///
/// - MODAL'lar `app-config.texts.modalOrder` tartibida (standart:
///   GOAL_REACHED → BADGE_UNLOCKED → LEVEL_UP → LEADERBOARD_WIN).
/// - `BOOK_FINISHED` — reader'ning o'z ekrani (V2RateBook); bu yerda
///   ko'rsatilmaydi va tasdiqlanmaydi (RateBook o'zi tasdiqlaydi va
///   [bookFinishedShown] ni chaqiradi).
/// - Ilovada ko'rinishi yo'q turlar (TOAST/BANNER: STREAK_MILESTONE,
///   GIFT_READY, REVIEW_APPROVED…) — ko'rsatilmasdan tasdiqlanadi, aks holda
///   `pendingCelebrations` abadiy qolardi (sovg'a soni va h.k. xulosada bor).
///
/// [install] bir marta chaqiriladi (ilova ochilganda); keyin
/// [GamificationRepository.summary] / navbat o'zgarishini o'zi kuzatadi.
class GamCelebrationPresenter {
  GamCelebrationPresenter._();

  static final GamCelebrationPresenter instance = GamCelebrationPresenter._();

  static const _modalTypes = {
    'GOAL_REACHED',
    'BADGE_UNLOCKED',
    'LEVEL_UP',
    'LEADERBOARD_WIN',
  };

  final _repo = GamificationRepository.instance;
  bool _installed = false;
  bool _busy = false;

  /// Ko'rsatilgan yoki reader'ga qoldirilgan id'lar (qayta chiqmasin).
  final Set<String> _seen = {};

  /// Tasdiqlanmay qoldirilganlar soni (BOOK_FINISHED) — xulosadagi
  /// `pendingCelebrations` shundan oshsagina qayta so'raladi.
  int _deferred = 0;
  final Set<String> _deferredIds = {};
  final Set<String> _readerHandled = {};

  /// V2RateBook `BOOK_FINISHED` ni ko'rsatib `ack` qildi — u endi serverdagi
  /// `pendingCelebrations` ga kirmaydi.
  void bookFinishedShown(String id) {
    if (_deferredIds.remove(id)) {
      if (_deferred > 0) _deferred--;
      _repo.setPendingCelebrations(_deferred);
    } else {
      _readerHandled.add(id);
    }
  }

  void install() {
    if (_installed) return;
    _installed = true;
    _repo.summaryListenable.addListener(_check);
    _repo.celebrationsSignal.addListener(_check);
    // Chiqish / boshqa akkaunt: oldingi foydalanuvchi holati (ayniqsa
    // [_deferred]) yangisining bayramlarini to'sib qo'ymasin.
    _repo.loaded.addListener(() {
      if (!_repo.loaded.value) _reset();
    });
    // Sessiya javoblaridagi `celebrations[]` (heartbeat/end/batch) — reader
    // qatlami shu oqimga chiqaradi; obunachi bor ekan, u o'zi ko'rsatmaydi.
    ActivityHooks.celebrations.listen(_repo.enqueueCelebrations);
    _check();
  }

  void _reset() {
    _seen.clear();
    _deferred = 0;
    _deferredIds.clear();
    _readerHandled.clear();
  }

  void _check() {
    if (_busy) return;
    final pending = _repo.currentSummary.pendingCelebrations;
    if (!_repo.hasQueuedCelebrations && pending <= _deferred) return;
    scheduleMicrotask(_run);
  }

  Future<void> _run() async {
    if (_busy) return;
    final ctx = AppRouter.rootNavigatorKey.currentContext;
    if (ctx == null || !ctx.mounted) return;
    _busy = true;
    // Shu yugurish davomida yangi xulosa (`GET /me/gamification`) kelsa, uning
    // `pendingCelebrations` i bosib ketilmaydi — `finally` dan keyin qayta
    // tekshiriladi.
    final startSummary = _repo.currentSummary;
    bool settle() {
      if (!identical(_repo.currentSummary, startSummary)) return false;
      _repo.setPendingCelebrations(_deferred);
      return true;
    }

    try {
      final items = <String, GamCelebration>{
        for (final c in _repo.takeQueuedCelebrations()) c.id: c,
      };
      if (_repo.currentSummary.pendingCelebrations > _deferred) {
        try {
          for (final c in await _repo.fetchCelebrations()) {
            items.putIfAbsent(c.id, () => c);
          }
        } catch (e) {
          debugPrint('[Gamification] celebrations xatosi: $e');
        }
      }
      final fresh = items.values.where((c) => !_seen.contains(c.id)).toList();
      if (fresh.isEmpty) {
        // Hammasi ko'rsatilgan (ack hali yetib bormagan) yoki so'rov xato —
        // har xulosa o'zgarishida `GET /me/celebrations` qayta ketmasin;
        // keyingi `GET /me/gamification` hisoblagichni serverdan tiklaydi.
        if (!settle()) scheduleMicrotask(_check);
        return;
      }

      final order = _repo.config.value.modalOrder;
      int rank(GamCelebration c) {
        final i = order.indexOf(c.type);
        return i < 0 ? order.length : i;
      }

      // Eski kunning "Kunlik maqsad bajarildi" bayrami (ack yetib bormagan,
      // masalan ilova o'sha kuni yopilgan) bugun "Bugun N daqiqa" deb
      // chiqmasin — jimgina tasdiqlanadi.
      final today = gamReadingDayKey(DateTime.now());
      bool stale(GamCelebration c) {
        if (c.type != 'GOAL_REACHED') return false;
        final key = c.payload['dayKey'];
        final day = key is String && DateTime.tryParse(key) != null
            ? key
            : (c.createdAt == null ? null : gamReadingDayKey(c.createdAt!));
        return day != null && day != today;
      }

      final modals =
          fresh.where((c) => _modalTypes.contains(c.type) && !stale(c)).toList()
            ..sort((a, b) {
              final r = rank(a).compareTo(rank(b));
              if (r != 0) return r;
              final p = a.priority.compareTo(b.priority);
              if (p != 0) return p;
              final at = a.createdAt, bt = b.createdAt;
              return at == null || bt == null ? 0 : at.compareTo(bt);
            });
      final deferred = fresh.where((c) => c.type == 'BOOK_FINISHED');
      final silent = fresh
          .where((c) => !_modalTypes.contains(c.type) || stale(c))
          .where((c) => c.type != 'BOOK_FINISHED')
          .map((c) => c.id)
          .toList();

      for (final c in deferred) {
        _seen.add(c.id);
        // Reader (V2RateBook) allaqachon ko'rsatib tasdiqlagan bo'lsa —
        // kutilayotganlar qatoriga qo'shilmaydi.
        if (_readerHandled.remove(c.id)) continue;
        _deferredIds.add(c.id);
        _deferred++;
      }
      _seen.addAll(silent);
      unawaited(_ack(silent));

      for (final c in modals) {
        final context = AppRouter.rootNavigatorKey.currentContext;
        if (context == null || !context.mounted) break;
        _seen.add(c.id);
        try {
          await _show(context, c);
        } catch (e) {
          debugPrint('[Gamification] celebration ko\'rsatilmadi: $e');
        }
        unawaited(_ack([c.id]));
      }
      settle();
    } finally {
      _busy = false;
    }
    // Ko'rsatish paytida yangisi kelgan bo'lishi mumkin (navbat yoki xulosa
    // hisoblagichi) — `_check` o'zi solishtiradi.
    _check();
  }

  Future<void> _ack(List<String> ids) async {
    if (ids.isEmpty) return;
    try {
      await _repo.ackCelebrations(ids);
    } catch (e) {
      debugPrint('[Gamification] ack xatosi: $e');
    }
  }

  Future<void> _show(BuildContext context, GamCelebration c) async {
    switch (c.type) {
      case 'GOAL_REACHED':
        await showGoalReachedCelebration(
          context,
          payload: c.goalPayload(_repo.currentSummary),
        );
      case 'LEVEL_UP':
        final e = c.levelUpEvent(_repo.config.value, lang: gamLang(context));
        await showLevelUp(
          context,
          e.level,
          acornsTotal: e.acornsTotal,
          giftId: e.giftId,
        );
      case 'BADGE_UNLOCKED':
        GamBadge badge = c.badgeFromPayload();
        final code = c.badgeCode;
        if (code != null) {
          try {
            // Xotira keshidagi ro'yxat eski bo'lishi mumkin (nishon hali
            // qulfli) — faqat ochilgan bo'lsa ishlatiladi.
            final full = (await _repo.fetchBadges()).byCode(code);
            if (full != null && full.unlocked) badge = full;
          } catch (_) {}
        }
        if (!context.mounted) return;
        await showBadgeUnlocked(context, badge);
      case 'LEADERBOARD_WIN':
        await showLeaderboardWin(
          context,
          award: GamLeaderboardAward.fromJson(c.payload),
        );
    }
  }
}

/// Ilova ochilganda bir marta chaqiriladi (masalan `MainPage.initState`):
/// server bayramlari avtomatik ko'rsatiladi.
void installGamificationCelebrations() =>
    GamCelebrationPresenter.instance.install();
