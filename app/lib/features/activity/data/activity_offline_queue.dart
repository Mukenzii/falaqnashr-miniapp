import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:hive/hive.dart';

import '../../../core/errors/api_exception.dart';
import 'activity_models.dart';
import 'activity_remote_datasource.dart';

/// Oflayn faollik navbati (BACKEND_API §4.6): yetkazilmagan sessiyalar
/// `BatchSessionDto` ko'rinishida Hive'da saqlanadi va ulanishda
/// `POST /activity/sessions/batch` bilan yuboriladi (≤ 20 tadan).
///
/// Ilova o'ldirilsa ham yo'qolmaydi — sessiya har heartbeat'da shu yerga
/// yozib boriladi ([put]), yopilganda `end` qo'shiladi. Server
/// `clientSessionId` bo'yicha idempotent: qayta yuborish ikki marta
/// hisoblanmaydi.
class ActivityOfflineQueue {
  ActivityOfflineQueue(this._remote);

  final ActivityRemoteDataSource _remote;

  static const String boxName = 'activity_queue_v1';

  /// Chiqishda — boshqa foydalanuvchi oldingisining sessiyalarini yubormasin.
  static Future<void> wipe() async {
    try {
      if (Hive.isBoxOpen(boxName)) {
        await Hive.box<String>(boxName).clear();
      } else {
        await Hive.deleteBoxFromDisk(boxName);
      }
    } catch (_) {}
  }
  static const int _batchLimit = 20;

  Box<String>? _box;
  Future<Box<String>?>? _opening;
  bool _flushing = false;

  Future<Box<String>?> _open() {
    final b = _box;
    if (b != null && b.isOpen) return Future.value(b);
    return _opening ??= () async {
      try {
        _box = await Hive.openBox<String>(boxName);
        return _box;
      } catch (e) {
        debugPrint('[activity] queue open failed: $e');
        return null;
      } finally {
        _opening = null;
      }
    }();
  }

  /// Sessiyani (to'liq `BatchSessionDto`) yozadi/yangilaydi.
  Future<void> put(String clientSessionId, Map<String, dynamic> item) async {
    final box = await _open();
    await box?.put(clientSessionId, jsonEncode(item));
  }

  Future<void> remove(String clientSessionId) async {
    final box = await _open();
    await box?.delete(clientSessionId);
  }

  Future<int> get length async => (await _open())?.length ?? 0;

  /// Navbatni yuboradi. [skip] — hozir xotirada davom etayotgan sessiyalar
  /// (ular hali yopilmagan, oxirgi holati keyin yoziladi). Qaytaradi:
  /// serverdan kelgan `celebrations` (tarmoq xatosida — bo'sh).
  Future<List<Map<String, dynamic>>> flush({
    Set<String> skip = const {},
  }) async {
    if (_flushing) return const [];
    final box = await _open();
    if (box == null || box.isEmpty) return const [];
    _flushing = true;
    final celebrations = <Map<String, dynamic>>[];
    try {
      final keys = box.keys
          .whereType<String>()
          .where((k) => !skip.contains(k))
          .toList();
      for (var i = 0; i < keys.length; i += _batchLimit) {
        final chunk = keys.skip(i).take(_batchLimit).toList();
        final items = <Map<String, dynamic>>[];
        final sent = <String>[];
        for (final k in chunk) {
          final raw = box.get(k);
          if (raw == null) continue;
          try {
            final m = jsonDecode(raw);
            if (m is Map<String, dynamic>) {
              items.add(m);
              sent.add(k);
              continue;
            }
          } catch (_) {}
          await box.delete(k); // buzilgan yozuv
        }
        if (items.isEmpty) continue;
        final (results, cel) = await _remote.batch(items);
        celebrations.addAll(cel);
        final byId = {for (final r in results) r.clientSessionId: r};
        for (final k in sent) {
          final r = byId[k];
          // Natijada yo'q — server qabul qilgan deb hisoblamaymiz (RETRY).
          if (r != null && r.isFinal) {
            if (r.status == 'REJECTED') {
              debugPrint('[activity] batch rejected $k: ${r.reason}');
            }
            await box.delete(k);
          }
        }
      }
    } on ApiException catch (e) {
      // Tarmoq yo'q (statusCode null) yoki 5xx — keyingi safar. 4xx — navbat
      // shakli serverga mos emas: abadiy aylanmasin, tashlab yuboramiz.
      final code = e.statusCode;
      if (code != null && code >= 400 && code < 500 && code != 401 &&
          code != 408 && code != 429) {
        debugPrint('[activity] batch dropped ($code): ${e.message}');
        final dead = box.keys.whereType<String>().where((k) => !skip.contains(k));
        await box.deleteAll(dead.toList());
      }
    } catch (e) {
      debugPrint('[activity] batch failed: $e');
    } finally {
      _flushing = false;
    }
    return celebrations;
  }

  /// `BatchSessionDto` yig'adi.
  static Map<String, dynamic> batchItem({
    required Map<String, dynamic> start,
    required List<ActivityHeartbeat> heartbeats,
    Map<String, dynamic>? end,
  }) => {
    ...start,
    'heartbeats': [
      for (final hb in heartbeats.take(200)) hb.toJson(),
    ],
    'end': ?end,
  };
}
