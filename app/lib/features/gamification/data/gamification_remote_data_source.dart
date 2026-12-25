import '../../../core/errors/api_exception.dart';
import '../../../core/network/dio_client.dart';

/// Gamification endpointlari (docs: BACKEND_API.md §3.2–3.16).
///
/// Har metod konvertdan (`{success, data, …}`) `data` ni xom JSON
/// ko'rinishida qaytaradi — domen modellariga `fromJson` orqali
/// [GamificationRepository] o'giradi.
///
/// Jonli staging bilan tekshirilgan farqlar (2026-10-30, hujjatdan farqli):
/// - `GET /me/celebrations`, `GET /me/invites`, `GET /me/leaderboard-awards`
///   — `data` **massiv** (hujjatda `{ items: [] }`).
/// - `POST /me/celebrations/ack` — `200` + `data: null` (hujjatda `204`).
/// - `GET /me/friends` — `{ items, meta }` (sahifalangan).
abstract class GamificationRemoteDataSource {
  Future<Map<String, dynamic>> getSummary();

  /// `PUT /me/goal` — uchala maydon majburiy (server `400` beradi).
  Future<Map<String, dynamic>> putGoal({
    required int minutes,
    required bool reminderEnabled,
    required String reminderTime,
  });

  Future<Map<String, dynamic>> getStreakCalendar(String month);
  Future<List<dynamic>> getStreakHistory({int limit = 5});
  Future<Map<String, dynamic>> getStats(String period);
  Future<Map<String, dynamic>> getBadges();
  Future<Map<String, dynamic>> getRewards();
  Future<Map<String, dynamic>> activateReward(String inventoryId);
  Future<Map<String, dynamic>> claimReward(
    String inventoryId, {
    Map<String, dynamic>? shipping,
  });
  Future<Map<String, dynamic>> openGift(String giftId);
  Future<Map<String, dynamic>> getLeaderboard({
    required String scope,
    required String period,
    int? limit,
  });
  Future<Map<String, dynamic>> getPrizes({
    required String period,
    required String scope,
  });
  Future<List<dynamic>> getLeaderboardAwards({String? status});
  Future<Map<String, dynamic>> claimLeaderboardAward(String awardId);
  Future<List<dynamic>> getCelebrations();
  Future<void> ackCelebrations(List<String> ids);
  Future<Map<String, dynamic>> getYearlyChallenge({int? year});
  Future<Map<String, dynamic>> getWrapped({int? year});
  Future<Map<String, dynamic>> createInvite();
  Future<List<dynamic>> getInvites();
  Future<Map<String, dynamic>> getFriends({int page = 1, int limit = 50});
  Future<void> deleteFriend(String userId);
  Future<Map<String, dynamic>> redeemInvite(String code);

  /// `GET /app-config` (ochiq). Gamification sozlamalari shu yerdan
  /// o'qiladi — umumiy `AppConfigService` paydo bo'lganda shu metod
  /// o'rniga u ishlatiladi (repository'dagi `_loadConfig`).
  Future<Map<String, dynamic>> getAppConfig();
}

class GamificationRemoteDataSourceImpl implements GamificationRemoteDataSource {
  GamificationRemoteDataSourceImpl(this.dio);

  final DioClient dio;

  static const _p = '/api/v1';

  dynamic _data(dynamic body) {
    if (body is Map && body.containsKey('data')) return body['data'];
    throw ApiException(message: "Response bo'sh");
  }

  Map<String, dynamic> _asMap(dynamic v) =>
      v is Map ? v.cast<String, dynamic>() : <String, dynamic>{};

  List<dynamic> _asList(dynamic v) {
    if (v is List) return v;
    // Hujjatdagi `{ items: [] }` shakliga ham chidamli.
    if (v is Map && v['items'] is List) return v['items'] as List;
    return const [];
  }

  Future<dynamic> _get(String path, [Map<String, dynamic>? query]) async {
    final r = await dio.get(url: '$_p$path', queryParams: query);
    return _data(r.data);
  }

  Future<dynamic> _post(String path, [Object? body]) async {
    final r = await dio.post(url: '$_p$path', data: body);
    return _data(r.data);
  }

  @override
  Future<Map<String, dynamic>> getSummary() async =>
      _asMap(await _get('/me/gamification'));

  @override
  Future<Map<String, dynamic>> putGoal({
    required int minutes,
    required bool reminderEnabled,
    required String reminderTime,
  }) async {
    final r = await dio.put(
      url: '$_p/me/goal',
      data: {
        'minutes': minutes,
        'reminderEnabled': reminderEnabled,
        'reminderTime': reminderTime,
      },
    );
    return _asMap(_data(r.data));
  }

  @override
  Future<Map<String, dynamic>> getStreakCalendar(String month) async =>
      _asMap(await _get('/me/streak/calendar', {'month': month}));

  @override
  Future<List<dynamic>> getStreakHistory({int limit = 5}) async =>
      _asList(await _get('/me/streak/history', {'limit': limit}));

  @override
  Future<Map<String, dynamic>> getStats(String period) async =>
      _asMap(await _get('/me/stats', {'period': period}));

  @override
  Future<Map<String, dynamic>> getBadges() async =>
      _asMap(await _get('/me/badges'));

  @override
  Future<Map<String, dynamic>> getRewards() async =>
      _asMap(await _get('/me/rewards'));

  @override
  Future<Map<String, dynamic>> activateReward(String inventoryId) async =>
      _asMap(await _post('/me/rewards/$inventoryId/activate'));

  @override
  Future<Map<String, dynamic>> claimReward(
    String inventoryId, {
    Map<String, dynamic>? shipping,
  }) async => _asMap(await _post('/me/rewards/$inventoryId/claim', shipping));

  @override
  Future<Map<String, dynamic>> openGift(String giftId) async =>
      _asMap(await _post('/me/gifts/$giftId/open'));

  @override
  Future<Map<String, dynamic>> getLeaderboard({
    required String scope,
    required String period,
    int? limit,
  }) async => _asMap(
    await _get('/leaderboards', {
      'scope': scope,
      'period': period,
      'limit': ?limit,
    }),
  );

  @override
  Future<Map<String, dynamic>> getPrizes({
    required String period,
    required String scope,
  }) async => _asMap(
    await _get('/leaderboards/prizes', {'period': period, 'scope': scope}),
  );

  @override
  Future<List<dynamic>> getLeaderboardAwards({String? status}) async =>
      _asList(await _get('/me/leaderboard-awards', {'status': ?status}));

  @override
  Future<Map<String, dynamic>> claimLeaderboardAward(String awardId) async =>
      _asMap(await _post('/me/leaderboard-awards/$awardId/claim'));

  @override
  Future<List<dynamic>> getCelebrations() async =>
      _asList(await _get('/me/celebrations'));

  @override
  Future<void> ackCelebrations(List<String> ids) async {
    if (ids.isEmpty) return;
    await dio.post(url: '$_p/me/celebrations/ack', data: {'ids': ids});
  }

  @override
  Future<Map<String, dynamic>> getYearlyChallenge({int? year}) async =>
      _asMap(await _get('/me/challenges/yearly', {'year': ?year}));

  @override
  Future<Map<String, dynamic>> getWrapped({int? year}) async =>
      _asMap(await _get('/me/wrapped', {'year': ?year}));

  @override
  Future<Map<String, dynamic>> createInvite() async =>
      _asMap(await _post('/me/invites'));

  @override
  Future<List<dynamic>> getInvites() async =>
      _asList(await _get('/me/invites'));

  @override
  Future<Map<String, dynamic>> getFriends({
    int page = 1,
    int limit = 50,
  }) async => _asMap(await _get('/me/friends', {'page': page, 'limit': limit}));

  @override
  Future<void> deleteFriend(String userId) async {
    await dio.delete(url: '$_p/me/friends/$userId');
  }

  @override
  Future<Map<String, dynamic>> redeemInvite(String code) async =>
      _asMap(await _post('/invites/redeem', {'code': code}));

  @override
  Future<Map<String, dynamic>> getAppConfig() async =>
      _asMap(await _get('/app-config'));
}
