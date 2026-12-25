import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:hive_flutter/hive_flutter.dart';

/// EPUB'dagi belgilangan matn (iqtibos).
///
/// Pozitsiya sahifa raqami bilan emas, blok indeksi + blok xom matnidagi
/// belgi offseti bilan saqlanadi (`PageItem.blockRawText`) — shrift/o'lcham
/// o'zgarib qayta sahifalansa ham joyi to'g'ri qoladi.
class ReaderHighlight {
  final String id;
  final String bookId;
  final int blockStart;
  final int offStart;
  final int blockEnd;

  /// Exclusive.
  final int offEnd;
  final String text;
  final int colorIndex;
  final DateTime createdAt;

  /// Foydalanuvchi izohi (v2 · "Izohli" filtri). Bo'sh bo'lsa null.
  final String? note;

  const ReaderHighlight({
    required this.id,
    required this.bookId,
    required this.blockStart,
    required this.offStart,
    required this.blockEnd,
    required this.offEnd,
    required this.text,
    required this.colorIndex,
    required this.createdAt,
    this.note,
  });

  bool get hasNote => note != null && note!.trim().isNotEmpty;

  /// [note] uchun bo'sh satr — izohni o'chirish.
  ReaderHighlight copyWith({int? colorIndex, String? note}) => ReaderHighlight(
    id: id,
    bookId: bookId,
    blockStart: blockStart,
    offStart: offStart,
    blockEnd: blockEnd,
    offEnd: offEnd,
    text: text,
    colorIndex: colorIndex ?? this.colorIndex,
    createdAt: createdAt,
    note: note == null ? this.note : (note.trim().isEmpty ? null : note.trim()),
  );

  Map<String, dynamic> toMap() => {
    'id': id,
    'bookId': bookId,
    'blockStart': blockStart,
    'offStart': offStart,
    'blockEnd': blockEnd,
    'offEnd': offEnd,
    'text': text,
    'colorIndex': colorIndex,
    'createdAt': createdAt.toIso8601String(),
    if (hasNote) 'note': note,
  };

  static ReaderHighlight? fromMap(Map<dynamic, dynamic> m) {
    try {
      return ReaderHighlight(
        id: m['id'] as String,
        bookId: m['bookId'] as String,
        blockStart: (m['blockStart'] as num).toInt(),
        offStart: (m['offStart'] as num).toInt(),
        blockEnd: (m['blockEnd'] as num).toInt(),
        offEnd: (m['offEnd'] as num).toInt(),
        text: (m['text'] as String?) ?? '',
        colorIndex: (m['colorIndex'] as num?)?.toInt() ?? 0,
        createdAt:
            DateTime.tryParse((m['createdAt'] as String?) ?? '') ??
            DateTime.fromMillisecondsSinceEpoch(0),
        note: m['note'] as String?,
      );
    } catch (_) {
      return null; // buzuq yozuv — e'tiborsiz
    }
  }

  /// [block] ichidagi qoplangan oraliq [start, end) yoki null. [blockLength] —
  /// blok xom matni uzunligi (oxirgacha bo'lsa ishlatiladi).
  (int, int)? rangeInBlock(int block, int blockLength) {
    if (block < blockStart || block > blockEnd) return null;
    final s = block == blockStart ? offStart : 0;
    final e = block == blockEnd ? offEnd : blockLength;
    if (e <= s) return null;
    return (s, math.min(e, blockLength));
  }
}

/// Iqtiboslarni qurilmada (Hive, Map-in-box) saqlaydi. Server bilan
/// sinxronlanmaydi.
class HighlightService {
  static const String boxName = 'reader_highlights_v1';

  Box? _box;

  /// Har o'zgarishda oshadi — reader sahifalari qayta chiziladi.
  final ValueNotifier<int> revision = ValueNotifier<int>(0);

  Future<void> init() async {
    _box = await Hive.openBox(boxName);
  }

  Box get _b {
    final b = _box;
    if (b == null) throw StateError('HighlightService init qilinmagan');
    return b;
  }

  /// Kitob iqtiboslari matndagi tartibda (blockStart, offStart).
  List<ReaderHighlight> forBook(String bookId) {
    final list = <ReaderHighlight>[];
    for (final raw in _b.values) {
      if (raw is! Map) continue;
      final h = ReaderHighlight.fromMap(raw);
      if (h != null && h.bookId == bookId) list.add(h);
    }
    list.sort((a, b) {
      final c = a.blockStart.compareTo(b.blockStart);
      return c != 0 ? c : a.offStart.compareTo(b.offStart);
    });
    return list;
  }

  Future<ReaderHighlight> add({
    required String bookId,
    required int blockStart,
    required int offStart,
    required int blockEnd,
    required int offEnd,
    required String text,
    required int colorIndex,
  }) async {
    final now = DateTime.now();
    final h = ReaderHighlight(
      id: '${now.microsecondsSinceEpoch}_${math.Random().nextInt(1 << 20)}',
      bookId: bookId,
      blockStart: blockStart,
      offStart: offStart,
      blockEnd: blockEnd,
      offEnd: offEnd,
      text: text,
      colorIndex: colorIndex,
      createdAt: now,
    );
    await _b.put(h.id, h.toMap());
    revision.value++;
    return h;
  }

  Future<void> updateColor(String id, int colorIndex) async {
    final raw = _b.get(id);
    if (raw is! Map) return;
    final h = ReaderHighlight.fromMap(raw);
    if (h == null) return;
    await _b.put(id, h.copyWith(colorIndex: colorIndex).toMap());
    revision.value++;
  }

  /// Izohni saqlaydi; bo'sh matn — izohni o'chiradi.
  Future<void> updateNote(String id, String note) async {
    final raw = _b.get(id);
    if (raw is! Map) return;
    final h = ReaderHighlight.fromMap(raw);
    if (h == null) return;
    await _b.put(id, h.copyWith(note: note).toMap());
    revision.value++;
  }

  Future<void> remove(String id) async {
    await _b.delete(id);
    revision.value++;
  }
}
