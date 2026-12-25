import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/network/dio_client.dart';
import '../../../core/storage/auth_hive_service.dart';
import '../../../core/storage/bloc_cache.dart';
import 'package:get_it/get_it.dart';
import '../domain/gamification_feed.dart';
import '../domain/gamification_models.dart';
import '../domain/streak_calendar.dart';
import '../../app_config/domain/app_config_service.dart';
import 'gamification_remote_data_source.dart';

/// Gamification ma'lumot manbai — backend (`/me/gamification`, `/me/*`,
/// `/leaderboards*`, `/app-config`). UI [summary]/[config] ni tinglaydi,
/// ro'yxat ekranlari `fetch*` larni chaqiradi va [revision] o'zgarganda
/// qayta yuklaydi.
///
/// - [summary] birinchi o'qilganda (token bo'lsa) avtomatik yuklanadi va
///   [_summaryTtl] dan eski bo'lsa qayta o'qiladi — alohida "init" kerak emas.
/// - `fetch*` javoblari xotirada saqlanadi ([_memoTtl] — shaxsiy ma'lumot,
///   [_staticTtl] — sovrinlar jadvali/qoidalari): qayta ochilgan ekran
///   keshdan **sinxron** chiziladi (miltillash yo'q, so'rov yo'q), parallel
///   bir xil so'rovlar birlashtiriladi. [refresh] va har mutatsiya shaxsiy
///   keshni tozalaydi; sovrinlar jadvali (foydalanuvchiga bog'liq emas) faqat
///   TTL tugaganda yoki chiqishda ([clear]) tashlanadi.
/// - Mehmon (token yo'q) uchun `fetch*` tarmoqqa chiqmaydi —
///   [GamAuthRequired] xatosi bilan tugaydi (ekranlar kirish taklifini
///   ko'rsatadi).
/// - Bayram hodisalari (`/me/celebrations`) — presentation qatlamidagi
///   `GamCelebrationPresenter` ko'rsatadi; reader sessiya javobidagi
///   `celebrations[]` ni [onActivityRecorded] ga beradi.
/// GetIt (`sl`) — injection_container'ni import qilmaslik uchun to'g'ridan-to'g'ri.
GetIt get _sl => GetIt.instance;

class GamificationRepository {
  GamificationRepository._();

  static final GamificationRepository instance = GamificationRepository._();

  static const Duration _summaryTtl = Duration(minutes: 2);
  static const Duration _summaryRetry = Duration(seconds: 30);
  static const Duration _configTtl = Duration(hours: 1);
  static const Duration _memoTtl = Duration(minutes: 2);
  static const Duration _staticTtl = Duration(minutes: 10);

  /// Foydalanuvchiga bog'liq bo'lmagan kesh kalitlari (sovrinlar jadvali va
  /// qoidalari) — mutatsiya/[refresh] da tozalanmaydi, [_staticTtl] yashaydi.
  static bool _isStaticKey(String key) => key.startsWith('prizes:');

  final ValueNotifier<GamSummary> _summary = ValueNotifier(GamSummary.empty);
  final ValueNotifier<GamConfig> _config = ValueNotifier(GamConfig.defaults);

  /// Joriy holat (`GET /me/gamification`). O'qish — kerak bo'lsa avtomatik
  /// yuklashni boshlaydi.
  ValueNotifier<GamSummary> get summary {
    _ensureSummary();
    return _summary;
  }

  /// Gamification sozlamalari (`GET /app-config`; yuklanguncha — server
  /// standartlari [GamConfig.defaults]).
  ValueNotifier<GamConfig> get config {
    _ensureConfig();
    return _config;
  }

  /// [summary] serverdan kamida bir marta yuklandimi (shu sessiyada).
  final ValueNotifier<bool> loaded = ValueNotifier(false);

  /// Kirgan foydalanuvchining haqiqiy xulosasi hali yo'q (disk keshi ham
  /// yo'q) va birinchi so'rov ketmoqda. Shu paytda [summary] —
  /// [GamSummary.empty] ("0 daq · maqsad 20 · 0 kun"), ya'ni soxta raqamlar:
  /// UI ularni ko'rsatmay, skelet chizadi. Xato bo'lsa — `false` (standart
  /// holat ko'rinadi, abadiy skelet qolmaydi).
  final ValueNotifier<bool> awaitingFirstSummary = ValueNotifier(false);

  /// Har qanday o'zgarishdan (sovg'a ochildi, maqsad o'zgardi…) keyin
  /// oshadi — ro'yxat ekranlari shu bilan qayta yuklanadi.
  final ValueNotifier<int> revision = ValueNotifier(0);

  /// Navbatdagi (hali ko'rsatilmagan) bayramlar o'zgarganda oshadi —
  /// `GamCelebrationPresenter` tinglaydi.
  final ValueNotifier<int> celebrationsSignal = ValueNotifier(0);

  // ── Ma'lumot manbai ──────────────────────────────────────────────────
  GamificationRemoteDataSource? _ds;
  bool? _debugAuthed;

  /// Testlar uchun: soxta manba va avtorizatsiya holati.
  @visibleForTesting
  void debugOverride({GamificationRemoteDataSource? dataSource, bool? authed}) {
    _ds = dataSource;
    _debugAuthed = authed;
  }

  GamificationRemoteDataSource get _source =>
      _ds ??= GamificationRemoteDataSourceImpl(_sl<DioClient>());

  bool get _canCallApi => _ds != null || (_sl.isRegistered<DioClient>());

  /// Foydalanuvchi tizimga kirganmi (access token bor). Mehmon uchun
  /// gamification ekranlari so'rov yubormaydi — kirish taklifi ko'rsatiladi.
  bool get isAuthed => _authed;

  bool get _authed {
    final d = _debugAuthed;
    if (d != null) return d;
    try {
      if (!_sl.isRegistered<AuthHiveService>()) return false;
      return _sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    } catch (_) {
      return false;
    }
  }

  String _lang = 'uz';

  /// Oxirgi qo'llangan `app-config` (xom) va u qaysi tilda lokalizatsiya
  /// qilingani — til almashsa daraja nomlari qayta lokalizatsiya qilinadi
  /// ([GamLevel.name] — tayyor satr).
  Map<String, dynamic>? _rawConfig;
  String? _configLang;
  DateTime? _langCheckedAt;

  Future<void> _readLang() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final lang = prefs.getString('locale') ?? 'uz';
      // Taklif `shareText` i server tomonidan joriy tilda beriladi — til
      // almashsa keyingi ulashishda qayta so'raladi.
      if (lang != _lang) _invite = null;
      _lang = lang;
    } catch (_) {}
    final raw = _rawConfig;
    if (raw != null && _configLang != _lang) applyAppConfig(raw);
  }

  // ── Holat ────────────────────────────────────────────────────────────
  DateTime? _summaryAt;
  Future<void>? _summaryLoading;
  DateTime? _configAt;
  Future<void>? _configLoading;
  bool _hasUserData = false;

  final Map<String, (DateTime, Object?)> _memo = {};
  final Map<String, Future<Object?>> _inflight = {};

  /// Xotira keshi avlodi: [_clearMemo] da oshadi. Tozalashdan oldin
  /// boshlangan so'rov natijasi keshga yozilmaydi va keyingi chaqiruvlarga
  /// ulashilmaydi (eski ma'lumot 45 s qolib ketmasin).
  int _memoGen = 0;

  /// [all] — statik kalitlar ([_isStaticKey]) ham (chiqishda).
  void _clearMemo({bool all = false}) {
    if (all) {
      _memo.clear();
      _inflight.clear();
    } else {
      _memo.removeWhere((k, _) => !_isStaticKey(k));
      _inflight.removeWhere((k, _) => !_isStaticKey(k));
    }
    _memoGen++;
  }

  /// Kalit avlodi: statik kalitlar shaxsiy kesh tozalanishidan ta'sirlanmaydi
  /// (aks holda tozalash paytida yo'lda bo'lgan sovrinlar javobi keshga
  /// yozilmay, keyingi ochilishda qayta so'ralardi).
  int _staticGen = 0;
  int _genFor(String key) => _isStaticKey(key) ? _staticGen : _memoGen;

  final List<GamCelebration> _queued = [];
  List<LocalizedTextValues> _rewardsRules = const [];
  GamInvite? _invite;

  /// Ilova fondan qaytganda (main_shell): xulosa TTL'dan eski bo'lsa qayta
  /// yuklanadi. Aks holda 03:00 kun almashuvidan keyin ham kechagi "maqsad
  /// bajarildi", seriya va hafta qatori ko'rinib turardi — getter faqat
  /// widget qayta qurilganda o'qiladi.
  void refreshIfStale() => _ensureSummary();

  void _ensureSummary() {
    _seedFromDisk();
    if (!_authed) {
      // Chiqish (yoki boshqa akkaunt) — oldingi foydalanuvchi ma'lumoti
      // ko'rinmasin.
      if (_hasUserData) scheduleMicrotask(clear);
      return;
    }
    if (_summaryLoading != null || !_canCallApi) return;
    final at = _summaryAt;
    if (at == null || DateTime.now().difference(at) > _summaryTtl) {
      scheduleMicrotask(loadSummary);
    }
  }

  void _ensureConfig() {
    // Til almashgan bo'lishi mumkin (Profil → Til) — ko'pi bilan 2 s da bir
    // marta tekshiriladi.
    final now = DateTime.now();
    final checked = _langCheckedAt;
    if (_rawConfig != null &&
        (checked == null ||
            now.difference(checked) > const Duration(seconds: 2))) {
      _langCheckedAt = now;
      scheduleMicrotask(() => unawaited(_readLang()));
    }
    if (_configLoading != null || !_canCallApi) return;
    final at = _configAt;
    if (at == null || DateTime.now().difference(at) > _configTtl) {
      scheduleMicrotask(_loadConfig);
    }
  }

  /// `GET /me/gamification` — [summary] ni yangilaydi. Ketayotgan so'rov
  /// bo'lsa — o'shani kutadi.
  Future<void> loadSummary() {
    if (!_authed || !_canCallApi) return Future.value();
    return _summaryLoading ??= () async {
      if (!_hasUserData) awaitingFirstSummary.value = true;
      try {
        await _readLang();
        final j = await _source.getSummary();
        _summary.value = GamSummary.fromJson(j);
        _summaryAt = DateTime.now();
        unawaited(_writeDisk(j));
        _hasUserData = true;
        loaded.value = true;
        if (_summary.value.pendingCelebrations > 0) celebrationsSignal.value++;
      } catch (e) {
        debugPrint('[Gamification] summary xatosi: $e');
        // Darhol qayta urinmaymiz — [_summaryRetry] dan keyin.
        _summaryAt = DateTime.now().subtract(_summaryTtl - _summaryRetry);
      } finally {
        _summaryLoading = null;
        awaitingFirstSummary.value = false;
      }
    }();
  }

  /// Gamification konfiguratsiyasi — `GET /app-config` dan. Umumiy
  /// `AppConfigService` (lib/features/app_config) tayyor bo'lganda shu
  /// metod uning javobini [GamConfig.fromAppConfig] ga berishga almashtiriladi.
  Future<void> _loadConfig() {
    // Umumiy AppConfigService (ETag + disk kesh) bor bo'lsa — alohida so'rov yo'q;
    // keyingi o'zgarishlarni injection'dagi listener [applyAppConfig] ga beradi.
    final shared = AppConfigService.current.raw;
    if (shared.isNotEmpty) {
      applyAppConfig(shared);
      // Ilk qo'llash standart 'uz' bilan bo'lgan bo'lishi mumkin — joriy
      // til o'qilgach daraja nomlari qayta lokalizatsiya qilinadi.
      return _readLang();
    }
    // Umumiy servis ro'yxatda, lekin hali yuklanmagan (yangi o'rnatish) —
    // u o'zi `GET /app-config` qiladi va listener orqali [applyAppConfig]
    // ga beradi; parallel ikkinchi so'rov yubormaymiz.
    if (_sl.isRegistered<AppConfigService>()) {
      _configAt = DateTime.now().subtract(_configTtl - _summaryRetry);
      return _readLang();
    }
    if (!_canCallApi) return Future.value();
    return _configLoading ??= () async {
      try {
        await _readLang();
        final j = await _source.getAppConfig();
        applyAppConfig(j);
      } catch (e) {
        debugPrint('[Gamification] app-config xatosi: $e');
        _configAt = DateTime.now().subtract(_configTtl - _summaryRetry);
      } finally {
        _configLoading = null;
      }
    }();
  }

  /// Tashqi `app-config` javobini qo'llash (AppConfigService uchun ochiq).
  void applyAppConfig(Map<String, dynamic> appConfig) {
    _rawConfig = appConfig;
    _configLang = _lang;
    _config.value = GamConfig.fromAppConfig(appConfig, lang: _lang);
    _configAt = DateTime.now();
  }

  // ── Xulosa diskda (sovuq start) ──────────────────────────────────────
  // Ilova o'ldirilib qayta ochilganda kunlik maqsad kartasi "0 daq" bo'lib
  // turib, keyin yangilanardi. Oxirgi xulosa diskdan darhol ko'rsatiladi
  // (faqat shu server kuniga tegishli bo'lsa — kechagi "bajarildi" chiqmasin),
  // so'ng serverdan jimgina yangilanadi.

  static const String _diskKey = 'gam_summary_v1';
  bool _diskSeeded = false;

  BlocCache? get _disk {
    final gi = GetIt.instance;
    return gi.isRegistered<BlocCache>() ? gi<BlocCache>() : null;
  }

  void _seedFromDisk() {
    if (_diskSeeded) return;
    _diskSeeded = true;
    if (_summaryAt != null || !_authed) return;
    try {
      final raw = _disk?.read(_diskKey, maxAge: const Duration(days: 2));
      final text = raw?['json'];
      if (text is! String) return;
      final j = (jsonDecode(text) as Map).cast<String, dynamic>();
      final today = j['today'];
      final day = today is Map ? today['dayKey']?.toString() : null;
      if (day != gamReadingDayKey(DateTime.now())) return;
      _summary.value = GamSummary.fromJson(j);
      _hasUserData = true;
    } catch (e) {
      debugPrint("[Gamification] disk xulosa o'qilmadi: $e");
    }
  }

  Future<void> _writeDisk(Map<String, dynamic> j) async {
    try {
      await _disk?.write(_diskKey, {'json': jsonEncode(j)});
    } catch (_) {}
  }

  /// Chiqishda — barcha foydalanuvchi ma'lumotlari tozalanadi.
  void clear() {
    _diskSeeded = false;
    unawaited(_disk?.delete(_diskKey));
    _summary.value = GamSummary.empty;
    _summaryAt = null;
    _hasUserData = false;
    loaded.value = false;
    awaitingFirstSummary.value = false;
    _clearMemo(all: true);
    _staticGen++;
    _queued.clear();
    _rewardsRules = const [];
    _invite = null;
    _bump();
  }

  /// Joriy daraja (server `level.number`, bo'lmasa yong'oqdan).
  GamLevel get level {
    final cfg = config.value;
    final n = summary.value.levelNumber;
    if (n != null) {
      for (final l in cfg.levels) {
        if (l.index == n) return l;
      }
    }
    return cfg.levelFor(summary.value.acorns);
  }

  /// Keyingi daraja (eng yuqorisida `null`).
  GamLevel? get nextLevel => config.value.nextLevel(level);

  /// Qayta yuklash (`GET /me/gamification` + ro'yxatlar): xotira keshi
  /// tozalanadi, [revision] oshadi — ekranlar o'z `fetch*` larini qayta
  /// chaqiradi.
  Future<void> refresh() async {
    _clearMemo();
    _summaryAt = null;
    // Yangilashdan oldin boshlangan so'rov (masalan, maqsad bajarilishidan
    // oldin) eski yong'oq/maqsadni qaytarishi mumkin — tugashini kutib,
    // qaytadan o'qiymiz.
    final running = _summaryLoading;
    if (running != null) await running;
    await Future.wait([loadSummary(), _loadConfig()]);
    _bump();
  }

  /// Faollik yozildi (reader/pleyer sessiyasi tugadi, `POST
  /// /activity/sessions/*` javobi). [celebrations] — javobdagi
  /// `celebrations[]` (xom JSON): darhol ko'rsatish navbatiga qo'yiladi.
  Future<void> onActivityRecorded({List<dynamic>? celebrations}) async {
    if (celebrations != null && celebrations.isNotEmpty) {
      enqueueCelebrations(celebrations);
    }
    await refresh();
  }

  // ── PUT /me/goal ──────────────────────────────────────────────────────
  /// Kunlik maqsad va eslatma. Server: yangi maqsad **ertangi o'qish
  /// kunidan** (`pendingMinutes`), joriy maqsad qayta tanlansa — kutilayotgan
  /// o'zgarish bekor. Uchala maydon har doim yuboriladi.
  Future<void> setGoal(
    int minutes, {
    bool? reminderEnabled,
    String? reminderTime,
  }) async {
    final s = _summary.value;
    final g = await _source.putGoal(
      minutes: minutes,
      reminderEnabled: reminderEnabled ?? s.reminderEnabled,
      reminderTime: reminderTime ?? s.reminderTime,
    );
    _summary.value = _summary.value.withGoalSettings(g);
    _memo.removeWhere((k, _) => k.startsWith('stats:'));
    _inflight.removeWhere((k, _) => k.startsWith('stats:'));
    _memoGen++;
    // Eslatma/maqsad — xulosada; boshqa ro'yxatlar o'zgarmadi. [_bump]
    // ekranlarni qayta yuklatadi: statistikadan boshqasi keshdan sinxron.
    _bump();
  }

  // ── Xotira keshi ─────────────────────────────────────────────────────
  Future<T> _cached<T>(String key, Future<T> Function() load) {
    // Mehmon — so'rov yo'q (server baribir 401 qaytaradi).
    if (!_authed) return Future<T>.error(const GamAuthRequired());
    final ttl = _isStaticKey(key) ? _staticTtl : _memoTtl;
    final hit = _memo[key];
    if (hit != null && DateTime.now().difference(hit.$1) < ttl) {
      return SynchronousFuture(hit.$2 as T);
    }
    final pending = _inflight[key];
    if (pending != null) return pending.then((v) => v as T);
    final gen = _genFor(key);
    final f = load()
        .then<Object?>((v) {
          // Kesh shu orada tozalangan bo'lsa — natija faqat chaqiruvchiga.
          if (gen == _genFor(key)) _memo[key] = (DateTime.now(), v);
          return v;
        })
        .catchError((Object e) {
          // Tarmoq yo'q / server xatosi — muddati o'tgan bo'lsa ham oxirgi
          // ma'lumot "Yuklab bo'lmadi" dan yaxshi (oflayn rejim).
          if (hit != null && gen == _genFor(key)) return hit.$2;
          throw e;
        });
    _inflight[key] = f;
    f.whenComplete(() {
      if (identical(_inflight[key], f)) _inflight.remove(key);
    }).ignore();
    return f.then((v) => v as T);
  }

  /// Mutatsiyadan keyin: kesh tozalanadi, xulosa qayta o'qiladi.
  void _afterMutation() {
    _clearMemo();
    _summaryAt = null;
    unawaited(loadSummary());
    _bump();
  }

  // ── GET /me/stats?period= ─────────────────────────────────────────────
  Future<GamStats> fetchStats(GamStatsPeriod period) => _cached(
    'stats:${period.name}',
    () async => GamStats.fromJson(await _source.getStats(period.name)),
  );

  // ── GET /me/challenges/yearly ─────────────────────────────────────────
  Future<GamYearlyChallenge> fetchYearlyChallenge() => _cached(
    'yearly',
    () async => GamYearlyChallenge.fromJson(await _source.getYearlyChallenge()),
  );

  // ── GET /me/badges ────────────────────────────────────────────────────
  Future<GamBadgeList> fetchBadges() => _cached(
    'badges',
    () async => GamBadgeList.fromJson(await _source.getBadges()),
  );

  // ── GET /leaderboards?scope=&period=&limit= ───────────────────────────
  Future<GamLeaderboard> fetchLeaderboard(
    LbScope scope,
    LbPeriod period, {
    int? limit,
  }) => _cached(
    'lb:${scope.name}:${period.name}:$limit',
    () async => GamLeaderboard.fromJson(
      await _source.getLeaderboard(
        scope: scope.name,
        period: period.name,
        limit: limit,
      ),
    ),
  );

  // ── GET /leaderboards/prizes?period=&scope= ───────────────────────────
  /// Sovrinlar sahifasi faqat "Oylik | Yillik" (global) ni ko'rsatadi.
  Future<GamPrizeTable> fetchPrizes(LbPeriod period) {
    final p = period == LbPeriod.year ? 'year' : 'month';
    return _cached(
      'prizes:$p',
      () async => GamPrizeTable.fromJson(
        await _source.getPrizes(period: p, scope: 'global'),
      ),
    );
  }

  /// Sovrinlar sahifasi uchun ikkala jadval bitta natija sifatida (oylik +
  /// [withYear] bo'lsa yillik): sahifa bir marta yuklanib, birdaniga
  /// chiziladi; tab almashganda so'rov yo'q.
  Future<({GamPrizeTable month, GamPrizeTable? year})> fetchPrizePair({
    required bool withYear,
  }) => _cached('prizes:pair:$withYear', () async {
    // Future.wait EMAS: keshdagi jadval [SynchronousFuture] bo'lib keladi,
    // Future.wait esa uning natijasini yo'qotadi (null) — sahifa "Yuklab
    // bo'lmadi" ko'rsatardi (reyting banneri oylik jadvalni oldindan
    // keshlaganda). Ikkala so'rov baribir parallel boshlanadi.
    final month = fetchPrizes(LbPeriod.month);
    final year = withYear ? fetchPrizes(LbPeriod.year) : null;
    return (month: await month, year: year == null ? null : await year);
  });

  // ── GET /me/leaderboard-awards?status=unclaimed ───────────────────────
  /// Olinmagan birinchi sovrin (yo'q bo'lsa `null`).
  Future<GamLeaderboardAward?> fetchPendingAward() =>
      _cached('awards:unclaimed', () async {
        final list = await _source.getLeaderboardAwards(status: 'unclaimed');
        for (final a in list) {
          if (a is Map) {
            return GamLeaderboardAward.fromJson(a.cast<String, dynamic>());
          }
        }
        return null;
      });

  // ── POST /me/leaderboard-awards/:id/claim ─────────────────────────────
  Future<void> claimAward(String awardId) async {
    await _source.claimLeaderboardAward(awardId);
    _afterMutation();
  }

  // ── GET /me/rewards ───────────────────────────────────────────────────
  Future<GamRewardsOverview> fetchRewards() => _cached('rewards', () async {
    final j = await _source.getRewards();
    final r = GamRewardsOverview.fromJson(j);
    _rewardsRules = [for (final t in r.rules) t.values];
    return r;
  });

  /// "Qoidalar" matni (`GET /me/rewards` → `rules[]`).
  List<Map<String, String>> get rewardsRules => _rewardsRules;

  /// Ochilmagan sovg'a qutisi (sovg'a sahifasi sarlavhasi uchun).
  /// [giftId] berilmasa — birinchi tayyori.
  ///
  /// [giftId] xotira keshidagi ro'yxatda bo'lmasa (masalan, quti hozirgina
  /// LEVEL_UP bilan berilgan) — ro'yxat serverdan qayta o'qiladi.
  Future<GamGift?> fetchGift(String? giftId) {
    GamGift? find(GamRewardsOverview overview) {
      for (final g in overview.readyGifts) {
        if (giftId == null || g.giftId == giftId) return g;
      }
      return null;
    }

    return fetchRewards().then<GamGift?>((overview) {
      final g = find(overview);
      if (g != null || giftId == null) return g;
      _memo.remove('rewards');
      return fetchRewards().then(find);
    });
  }

  // ── POST /me/gifts/:id/open ───────────────────────────────────────────
  Future<GamGiftResult> openGift(String giftId) async {
    final j = await _source.openGift(giftId);
    _afterMutation();
    return GamGiftResult.fromJson({'giftId': giftId, ...j});
  }

  // ── POST /me/rewards/:id/activate ─────────────────────────────────────
  Future<void> activateReward(String inventoryId) async {
    await _source.activateReward(inventoryId);
    _afterMutation();
  }

  // ── POST /me/rewards/:id/claim ────────────────────────────────────────
  /// Jismoniy sovg'a (`PENDING_FULFILLMENT`). [shipping] — ixtiyoriy
  /// `{fullName, phone, regionCode, address}`.
  Future<void> claimReward(
    String inventoryId, {
    Map<String, dynamic>? shipping,
  }) async {
    await _source.claimReward(inventoryId, shipping: shipping);
    _afterMutation();
  }

  // ── GET /me/wrapped?year= ─────────────────────────────────────────────
  Future<GamWrapped> fetchWrapped({int? year}) => _cached(
    'wrapped:$year',
    () async => GamWrapped.fromJson(await _source.getWrapped(year: year)),
  );

  // ── GET /me/streak/calendar?month=YYYY-MM ─────────────────────────────
  Future<GamStreakCalendar> fetchStreakCalendar(int year, int month) {
    final key = '$year-${month.toString().padLeft(2, '0')}';
    return _cached(
      'cal:$key',
      () async =>
          GamStreakCalendar.fromJson(await _source.getStreakCalendar(key)),
    );
  }

  // ── GET /me/streak/history ────────────────────────────────────────────
  /// Tugagan seriyalar — eng uzunidan boshlab ([limit] tagacha).
  Future<List<GamStreakRun>> fetchStreakHistory({int limit = 5}) => _cached(
    'history:$limit',
    () async => [
      for (final r in await _source.getStreakHistory(limit: limit))
        if (r is Map) GamStreakRun.fromJson(r.cast<String, dynamic>()),
    ],
  );

  // ── Do'stlar va taklif ────────────────────────────────────────────────
  /// `POST /me/invites` — shaxsiy taklif kodi (sessiya davomida saqlanadi).
  Future<GamInvite> createInvite() async {
    final cached = _invite;
    if (cached != null) return SynchronousFuture(cached);
    return _invite = GamInvite.fromJson(await _source.createInvite());
  }

  /// `GET /me/invites` — yuborilgan takliflar holati.
  Future<List<GamInviteRow>> fetchInvites() => _cached(
    'invites',
    () async => [
      for (final r in await _source.getInvites())
        if (r is Map) GamInviteRow.fromJson(r.cast<String, dynamic>()),
    ],
  );

  /// `GET /me/friends`.
  Future<List<GamFriend>> fetchFriends({int page = 1, int limit = 50}) =>
      _cached('friends:$page:$limit', () async {
        final j = await _source.getFriends(page: page, limit: limit);
        return [
          for (final f in (j['items'] as List? ?? const []))
            if (f is Map) GamFriend.fromJson(f.cast<String, dynamic>()),
        ];
      });

  /// `DELETE /me/friends/:userId`.
  Future<void> removeFriend(String userId) async {
    await _source.deleteFriend(userId);
    _afterMutation();
  }

  /// `POST /invites/redeem` — taklif kodini qabul qilish (signup'dan keyin,
  /// `falaqnashr.uz/i/<code>` deep link).
  Future<GamInviteRedeemResult> redeemInvite(String code) async {
    final j = await _source.redeemInvite(code.trim().toUpperCase());
    _afterMutation();
    return GamInviteRedeemResult.fromJson(j);
  }

  // ── Bayram hodisalari ─────────────────────────────────────────────────
  /// `GET /me/celebrations` — ko'rsatilmagan hodisalar.
  Future<List<GamCelebration>> fetchCelebrations() async => [
    for (final c in await _source.getCelebrations())
      if (c is Map) GamCelebration.fromJson(c.cast<String, dynamic>()),
  ];

  /// `POST /me/celebrations/ack`.
  Future<void> ackCelebrations(List<String> ids) =>
      _source.ackCelebrations(ids);

  /// Sessiya javobidagi `celebrations[]` ni ko'rsatish navbatiga qo'yadi.
  void enqueueCelebrations(List<dynamic> raw) {
    for (final c in raw) {
      if (c is Map) _queued.add(GamCelebration.fromJson(c.cast()));
    }
    celebrationsSignal.value++;
  }

  /// Navbatni olib, bo'shatadi (presenter uchun).
  List<GamCelebration> takeQueuedCelebrations() {
    final out = List<GamCelebration>.of(_queued);
    _queued.clear();
    return out;
  }

  bool get hasQueuedCelebrations => _queued.isNotEmpty;

  /// Ko'rsatilgan/tasdiqlangan hodisalardan keyin hisoblagichni yangilaydi.
  void setPendingCelebrations(int n) {
    final s = _summary.value;
    if (s.pendingCelebrations != n) {
      _summary.value = s.copyWith(pendingCelebrations: n);
    }
  }

  /// Hozirgi qiymat (avtomatik yuklashsiz).
  GamSummary get currentSummary => _summary.value;

  /// Presenter tinglashi uchun (getter avtomatik yuklashni boshlamaydi).
  ValueListenable<GamSummary> get summaryListenable {
    _seedFromDisk();
    return _summary;
  }

  void _bump() => revision.value++;
}

/// Mehmon (token yo'q) — gamification so'rovlari yuborilmaydi.
class GamAuthRequired implements Exception {
  const GamAuthRequired();

  @override
  String toString() => 'GamAuthRequired';
}

/// `LocalizedText.values` turi (qoidalar ro'yxati uchun).
typedef LocalizedTextValues = Map<String, String>;
