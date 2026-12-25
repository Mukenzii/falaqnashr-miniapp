import '../data/epub_document.dart';
import 'reader_block_style.dart';
import 'reader_paginator.dart';

/// Iqtibos pozitsiyasi: blok indeksi + blok xom matnidagi offset
/// ([PageItem.blockRawText]); [offEnd] exclusive.
class HighlightPosition {
  final int blockStart;
  final int offStart;
  final int blockEnd;
  final int offEnd;

  const HighlightPosition({
    required this.blockStart,
    required this.offStart,
    required this.blockEnd,
    required this.offEnd,
  });

  @override
  String toString() =>
      'HighlightPosition($blockStart:$offStart → $blockEnd:$offEnd)';
}

/// SelectionArea bergan oddiy matnni sahifa item'lari ichidan topib, blok
/// offsetlariga aylantiradi.
///
/// SelectionArea faqat matn beradi (qaysi RichText, qaysi offset — yo'q), shu
/// sabab sahifa matni qayta yig'iladi va har belgi (item, offset) ga bog'lanadi.
/// Bo'shliqlar ikkala tomonda ham butunlay olib tashlanadi: xatboshi prefiksi,
/// item'lar orasidagi ajratgich va `trimLeft` farqlari mos kelishiga xalaqit
/// bermasin. Prefiks (ro'yxat belgisi), jadval va `* * *` belgilari qidiruvda
/// qatnashadi, lekin pozitsiyaga aylanmaydi.
///
/// Cheklov: sahifada aynan shu fragment bir necha marta uchrasa birinchisi
/// olinadi.
class HighlightLocator {
  HighlightLocator._();

  static final RegExp _ws = RegExp(r'\s');

  static bool _isWs(int codeUnit) =>
      _ws.hasMatch(String.fromCharCode(codeUnit));

  static HighlightPosition? locate(
    ReaderPage page,
    String selected,
    ReaderTextTheme theme,
  ) {
    final needle = selected.replaceAll(_ws, '');
    if (needle.isEmpty) return null;

    final hay = StringBuffer();
    // Har normallashgan belgi uchun: item indeksi va qism ichidagi offset
    // (-1 — pozitsiyasiz belgi: prefiks, jadval, `* * *`).
    final itemOf = <int>[];
    final localOf = <int>[];

    void addText(String text, int item, bool mapped) {
      for (var j = 0; j < text.length; j++) {
        final cu = text.codeUnitAt(j);
        if (_isWs(cu)) continue;
        hay.writeCharCode(cu);
        itemOf.add(item);
        localOf.add(mapped ? j : -1);
      }
    }

    final items = page.items;
    for (var i = 0; i < items.length; i++) {
      final item = items[i];
      switch (item.block.type) {
        case EpubBlockType.image:
          continue;
        case EpubBlockType.table:
          addText(item.text, i, false);
        case EpubBlockType.sceneBreak:
          addText('*  *  *', i, false);
        default:
          if (!item.continued) {
            addText(BlockStyle.resolve(item.block, theme).prefix, i, false);
          }
          addText(item.rawText, i, true);
      }
    }

    final idx = hay.toString().indexOf(needle);
    if (idx < 0) return null;
    final endIdx = idx + needle.length; // exclusive

    var first = -1;
    for (var k = idx; k < endIdx; k++) {
      if (localOf[k] >= 0) {
        first = k;
        break;
      }
    }
    if (first < 0) return null;
    var last = first;
    for (var k = endIdx - 1; k >= first; k--) {
      if (localOf[k] >= 0) {
        last = k;
        break;
      }
    }
    final a = items[itemOf[first]];
    final b = items[itemOf[last]];
    return HighlightPosition(
      blockStart: a.blockIndex,
      offStart: a.startOffset + localOf[first],
      blockEnd: b.blockIndex,
      offEnd: b.startOffset + localOf[last] + 1,
    );
  }

  /// Pozitsiyadagi toza matn (izoh raqamlarisiz, bloklar `\n\n` bilan) —
  /// iqtibos sifatida saqlanadi/ulashiladi.
  static String textFor(EpubDocument document, HighlightPosition pos) {
    final parts = <String>[];
    for (var bi = pos.blockStart; bi <= pos.blockEnd; bi++) {
      if (bi < 0 || bi >= document.blocks.length) continue;
      final block = document.blocks[bi];
      if (block.type == EpubBlockType.image ||
          block.type == EpubBlockType.table ||
          block.type == EpubBlockType.sceneBreak) {
        continue;
      }
      final s = bi == pos.blockStart ? pos.offStart : 0;
      final e = bi == pos.blockEnd ? pos.offEnd : 1 << 30;
      final sb = StringBuffer();
      var p = 0;
      for (final span in block.spans) {
        final spanStart = p;
        p += span.text.length;
        if (span.footnoteId != null) continue;
        final from = s > spanStart ? s : spanStart;
        final to = e < p ? e : p;
        if (to > from) {
          sb.write(span.text.substring(from - spanStart, to - spanStart));
        }
      }
      final t = sb.toString().replaceAll(RegExp(r'[ \t]+'), ' ').trim();
      if (t.isNotEmpty) parts.add(t);
    }
    return parts.join('\n\n');
  }
}
