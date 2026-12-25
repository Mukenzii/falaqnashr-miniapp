import '../../../core/network/dio_client.dart';
import 'activity_models.dart';

/// `POST /activity/sessions*` (BACKEND_API §4.2) — hammasi Bearer talab
/// qiladi, HTTP keshga tushmaydi (faqat GET keshlanadi).
class ActivityRemoteDataSource {
  ActivityRemoteDataSource(this._dio);

  final DioClient _dio;

  static Map<String, dynamic> _data(dynamic body) {
    if (body is Map) {
      final d = body['data'];
      if (d is Map) return d.map((k, v) => MapEntry(k.toString(), v));
    }
    return const {};
  }

  /// Sessiya ochadi (`clientSessionId` bo'yicha idempotent) → server
  /// `sessionId` va `today`.
  Future<(String, ActivityToday?)> start({
    required String clientSessionId,
    required String bookId,
    required String format,
    required DateTime startedAt,
    String? deviceId,
    ActivityPosition? startPosition,
  }) async {
    final res = await _dio.post(
      url: '/api/v1/activity/sessions',
      data: startBody(
        clientSessionId: clientSessionId,
        bookId: bookId,
        format: format,
        startedAt: startedAt,
        deviceId: deviceId,
        startPosition: startPosition,
      ),
    );
    final d = _data(res.data);
    final id = (d['sessionId'] ?? d['id'])?.toString() ?? '';
    return (id, ActivityToday.tryParse(d['today']));
  }

  /// `CreateActivitySessionDto` / batch elementining bosh qismi.
  static Map<String, dynamic> startBody({
    required String clientSessionId,
    required String bookId,
    required String format,
    required DateTime startedAt,
    String? deviceId,
    ActivityPosition? startPosition,
  }) {
    final pos = startPosition?.toJson();
    return {
      'clientSessionId': clientSessionId,
      'bookId': bookId,
      'format': format,
      if (deviceId != null && deviceId.isNotEmpty) 'deviceId': deviceId,
      'startedAt': startedAt.toUtc().toIso8601String(),
      if (pos != null && pos.isNotEmpty) 'startPosition': pos,
    };
  }

  /// `EndActivitySessionDto`.
  static Map<String, dynamic> endBody({
    required DateTime endedAt,
    ActivityPosition? endPosition,
    List<int> chaptersCompleted = const [],
  }) {
    final pos = endPosition?.toJson();
    return {
      'endedAt': endedAt.toUtc().toIso8601String(),
      if (pos != null && pos.isNotEmpty) 'endPosition': pos,
      if (chaptersCompleted.isNotEmpty)
        'chaptersCompleted': chaptersCompleted.take(200).toList(),
    };
  }

  Future<ActivityResult> heartbeat(String sessionId, ActivityHeartbeat hb) async {
    final res = await _dio.post(
      url: '/api/v1/activity/sessions/$sessionId/heartbeat',
      data: hb.toJson(),
    );
    return ActivityResult.fromJson(_data(res.data));
  }

  Future<ActivityResult> end(
    String sessionId, {
    required DateTime endedAt,
    ActivityPosition? endPosition,
    List<int> chaptersCompleted = const [],
  }) async {
    final res = await _dio.post(
      url: '/api/v1/activity/sessions/$sessionId/end',
      data: endBody(
        endedAt: endedAt,
        endPosition: endPosition,
        chaptersCompleted: chaptersCompleted,
      ),
    );
    return ActivityResult.fromJson(_data(res.data));
  }

  /// Oflayn yig'ilgan sessiyalar (≤ 20 ta) → har biri bo'yicha natija va
  /// umumiy `celebrations`.
  Future<(List<BatchSessionResult>, List<Map<String, dynamic>>)> batch(
    List<Map<String, dynamic>> sessions,
  ) async {
    final res = await _dio.post(
      url: '/api/v1/activity/sessions/batch',
      data: {'sessions': sessions},
    );
    final d = _data(res.data);
    final raw = d['results'];
    final results = raw is List
        ? raw
              .map(BatchSessionResult.tryParse)
              .whereType<BatchSessionResult>()
              .toList()
        : const <BatchSessionResult>[];
    return (results, ActivityResult.fromJson(d).celebrations);
  }
}
