import 'package:hive_flutter/hive_flutter.dart';

class BlocCache {
  static const String _boxName = 'bloc_cache_v1';

  late final Box _box;

  Future<void> init() async {
    _box = await Hive.openBox(_boxName);
  }

  Map<String, dynamic>? read(
    String key, {
    Duration maxAge = const Duration(days: 7),
  }) {
    final raw = _box.get(key);
    if (raw is! Map) return null;
    final entry = raw.cast<String, dynamic>();
    final savedAtStr = entry['__savedAt'] as String?;
    final savedAt = savedAtStr == null ? null : DateTime.tryParse(savedAtStr);
    if (savedAt == null) return null;
    if (DateTime.now().difference(savedAt) > maxAge) {
      _box.delete(key);
      return null;
    }
    final payload = entry['payload'];
    if (payload is! Map) return null;
    return payload.cast<String, dynamic>();
  }

  Future<void> write(String key, Map<String, dynamic> payload) async {
    try {
      await _box.put(key, {
        '__savedAt': DateTime.now().toIso8601String(),
        'payload': payload,
      });
    } catch (_) {
      // disk full / encoding error — cache is best-effort.
    }
  }

  Future<void> delete(String key) async {
    await _box.delete(key);
  }

  Future<void> clear() async {
    await _box.clear();
  }
}
