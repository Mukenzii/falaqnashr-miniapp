import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import '../data/epub_document.dart';
import 'reader_block_style.dart';

/// Sahifadagi bitta element: blok (yoki uning bir qismi).
class PageItem {
  final int blockIndex;
  final EpubBlock block;

  /// Matn bloklarida — shu sahifaga tushgan span'lar (bo'lingan bo'lsa qismi).
  final List<EpubSpan> spans;

  /// Paragraf oldingi sahifadan davom etyapti (prefiks/tepa bo'shliq yo'q).
  final bool continued;

  /// Paragraf keyingi sahifada davom etadi (pastki bo'shliq yo'q).
  final bool toBeContinued;

  /// Rasm: chizish balandligi (ustun kengligiga sig'dirilgan).
  final double? imageHeight;

  /// Jadval: shu sahifaga tushgan qatorlar oralig'i [rowStart, rowEnd).
  final int rowStart;
  final int rowEnd;

  /// Matn bloklarida — blokning to'liq span matnida ([blockRawText]) shu
  /// qismdan oldin nechta belgi bor (sahifa chegarasida `trimLeft` olib
  /// tashlagan bo'shliqlar ham hisobda). Iqtibos pozitsiyasi shu orqali
  /// blok ichidagi offsetga aylanadi — shrift o'zgarsa ham to'g'ri qoladi.
  final int startOffset;

  const PageItem({
    required this.blockIndex,
    required this.block,
    this.spans = const [],
    this.continued = false,
    this.toBeContinued = false,
    this.imageHeight,
    this.rowStart = 0,
    this.rowEnd = 0,
    this.startOffset = 0,
  });

  /// Shu qism span'larining xom matni (izoh raqamlari bilan, prefiks yo'q).
  String get rawText => spans.map((s) => s.text).join();

  /// Blok ichidagi [startOffset] + shu qism uzunligi (exclusive).
  int get endOffset => startOffset + rawText.length;

  /// Blokning to'liq xom matni — iqtibos offsetlari shunga nisbatan.
  static String blockRawText(EpubBlock block) =>
      block.spans.map((s) => s.text).join();

  /// Shu qismning toza matni (anchor qidirish uchun).
  String get text {
    if (block.type == EpubBlockType.table) {
      final rows = block.rows ?? const [];
      return rows.sublist(rowStart, rowEnd).map((r) => r.join(' ')).join('\n');
    }
    if (spans.isEmpty) return block.plainText;
    return spans.where((s) => s.footnoteId == null).map((s) => s.text).join();
  }
}

/// Tayyor sahifa.
class ReaderPage {
  final List<PageItem> items;
  const ReaderPage(this.items);

  /// Sahifadagi toza matn (`\n\n` bilan) — anchor qidirish uchun.
  String get text => items.map((i) => i.text).join('\n\n');

  /// Shu sahifada BOSHLANADIGAN bloklar indekslari.
  Iterable<int> get startingBlocks => items
      .where((i) => !i.continued && i.rowStart == 0)
      .map((i) => i.blockIndex);
}

/// Tayyor sahifalash natijalari keshi — hujjat obyektiga bog'langan (u bilan
/// birga GC bo'ladi). Kalit — sahifalashga ta'sir qiladigan hamma narsa
/// (shrift, o'lcham, qator oralig'i, ustun kengligi/balandligi). Shu kitob
/// sessiya ichida qayta ochilganda (hujjat [EpubTextExtractor] keshidan AYNAN
/// o'sha obyekt) sahifalar darhol tayyor — spinner yo'q.
class ReaderPaginationCache {
  ReaderPaginationCache._();

  static final Expando<Map<String, List<ReaderPage>>> _byDocument = Expando(
    'readerPagination',
  );
  static const int _perDocument = 3;

  static List<ReaderPage>? get(EpubDocument document, String key) {
    final map = _byDocument[document];
    final hit = map?.remove(key);
    if (hit != null) map![key] = hit; // LRU
    return hit;
  }

  static void put(EpubDocument document, String key, List<ReaderPage> pages) {
    final map = _byDocument[document] ??= <String, List<ReaderPage>>{};
    map.remove(key);
    map[key] = pages; // sahifalar o'zgartirilmaydi (faqat o'qiladi)
    while (map.length > _perDocument) {
      map.remove(map.keys.first);
    }
  }
}

/// Bloklarni sahifalarga bo'ladi.
///
/// Har blok bir marta layout qilinadi (TextPainter), satr metrikalari bo'yicha
/// sahifaga sig'gani qo'yiladi, sig'magani keyingi sahifaga (paragraf satr
/// chegarasidan bo'linadi). Sarlavha/rasm/`* * *` bo'linmaydi; `h2` yangi
/// sahifadan boshlanadi.
///
/// Har ~8 ms da event loop'ga yield qiladi — UI qotmaydi. [isCancelled] true
/// qaytarsa (shrift o'zgardi) ish to'xtaydi va null qaytadi.
class ReaderPaginator {
  ReaderPaginator({
    required this.document,
    required this.theme,
    required this.width,
    required this.height,
    required this.isCancelled,
  });

  final EpubDocument document;
  final ReaderTextTheme theme;
  final double width; // matn ustuni kengligi
  final double height; // sahifa balandligi
  final bool Function() isCancelled;

  /// Rasm o'lchamlari keshi — rasm baytlari obyektiga bog'langan: kitob
  /// hujjati bilan birga yashaydi va GC bo'ladi, turli kitoblarda bir xil
  /// ichki yo'l (`images/img-1.png`) bo'lsa ham aralashmaydi.
  static final Expando<(int, int)> _imageDims = Expando('epubImageDims');

  Future<List<ReaderPage>?> paginate() async {
    final pages = <ReaderPage>[];
    var items = <PageItem>[];
    var used = 0.0;
    final f = theme.fontSize;
    // Render har sahifani alohida layout qiladi — chegara satrida bitta ortiqcha
    // satr chiqib ketmasligi uchun sahifa balandligidan zaxira ayiramiz.
    final safeHeight = math.max(height - f * 0.9, f * 3);
    var sw = Stopwatch()..start();

    void closePage() {
      if (items.isNotEmpty) pages.add(ReaderPage(items));
      items = <PageItem>[];
      used = 0;
    }

    for (var bi = 0; bi < document.blocks.length; bi++) {
      if (isCancelled()) return null;
      // Faqat vaqt kelganda to'xtaymiz (ilgari har blokda `await` — minglab
      // keraksiz microtask almashinuvi).
      if (sw.elapsedMilliseconds >= 8) {
        await Future<void>.delayed(Duration.zero);
        sw = Stopwatch()..start();
      }
      final block = document.blocks[bi];
      final bs = BlockStyle.resolve(block, theme);
      if (block.startsNewPage && items.isNotEmpty) closePage();

      switch (block.type) {
        case EpubBlockType.image:
          final h = await _imageHeight(block);
          if (h == null) continue;
          final need = (items.isEmpty ? 0 : bs.spaceAbove) + h + bs.spaceBelow;
          if (used + need > safeHeight && items.isNotEmpty) closePage();
          items.add(PageItem(blockIndex: bi, block: block, imageHeight: h));
          used += (items.length == 1 ? 0 : bs.spaceAbove) + h + bs.spaceBelow;
        case EpubBlockType.table:
          _placeTable(
            bi,
            block,
            bs,
            safeHeight,
            () => items,
            (i) => items.add(i),
            () => used,
            (v) => used = v,
            closePage,
          );
        default:
          _placeText(
            bi,
            block,
            bs,
            safeHeight,
            () => items,
            (i) => items.add(i),
            () => used,
            (v) => used = v,
            closePage,
          );
      }
    }
    closePage();
    if (isCancelled()) return null;
    if (pages.isEmpty) pages.add(const ReaderPage([]));
    return pages;
  }

  // ── Matn bloklari ──────────────────────────────────────────────────────────

  void _placeText(
    int bi,
    EpubBlock block,
    BlockStyle bs,
    double safeHeight,
    List<PageItem> Function() items,
    void Function(PageItem) add,
    double Function() used,
    void Function(double) setUsed,
    void Function() closePage,
  ) {
    var spans = block.spans;
    var continued = false;
    var offset = 0; // [spans] blok xom matnining qayeridan boshlanadi
    final colW = math.max(1.0, width - bs.indentLeft - bs.indentRight);

    while (true) {
      final span = bs.buildSpan(block, spans, theme, continued: continued);
      final tp = TextPainter(
        text: span,
        textAlign: bs.align,
        textDirection: TextDirection.ltr,
        textScaler: TextScaler.noScaling,
      )..layout(maxWidth: colW);
      // Native paragraf — har qanday chiqishda (return/continue) bo'shatiladi.
      try {
        final metrics = tp.computeLineMetrics();
        final textH = metrics.fold<double>(0, (a, m) => a + m.height);
        final above = (items().isEmpty || continued) ? 0.0 : bs.spaceAbove;
        final remaining = safeHeight - used() - above;

        if (textH + bs.spaceBelow <= remaining || metrics.isEmpty) {
          add(
            PageItem(
              blockIndex: bi,
              block: block,
              spans: spans,
              continued: continued,
              startOffset: offset,
            ),
          );
          setUsed(used() + above + textH + bs.spaceBelow);
          return;
        }

        // Sig'madi. Bo'linmaydigan blok yoki bo'sh joy kam — yangi sahifa.
        if (block.unsplittable) {
          if (items().isNotEmpty) {
            closePage();
            continue; // yangi sahifada qayta urinamiz (endi sig'adi yoki majburan)
          }
          add(
            PageItem(
              blockIndex: bi,
              block: block,
              spans: spans,
              startOffset: offset,
            ),
          );
          setUsed(safeHeight); // to'lgan hisoblanadi
          return;
        }

        // Nechta satr sig'adi?
        var fit = 0;
        var acc = 0.0;
        for (final m in metrics) {
          if (acc + m.height > remaining) break;
          acc += m.height;
          fit++;
        }
        // Kamida 2 satr sig'masa — bu sahifada boshlamaymiz (yetim satr bo'lmasin).
        if (fit < 2 && items().isNotEmpty) {
          closePage();
          continue;
        }
        if (fit == 0) fit = 1; // bo'sh sahifada hech bo'lmasa bitta satr
        if (fit >= metrics.length) {
          add(
            PageItem(
              blockIndex: bi,
              block: block,
              spans: spans,
              continued: continued,
              startOffset: offset,
            ),
          );
          setUsed(used() + above + textH + bs.spaceBelow);
          return;
        }

        // Bo'lish nuqtasi: `fit`-satrning boshi (satrning vertikal o'rtasidan —
        // leading tufayli tepasi qo'shni satrga tushib qolishi mumkin).
        final line = metrics[fit];
        final y = line.baseline - line.ascent + line.height / 2;
        var cut = tp.getPositionForOffset(Offset(0, y)).offset;
        final prefixLen = continued ? 0 : bs.prefix.length;
        cut = math.max(0, cut - prefixLen);
        final (head, tail) = _splitSpans(spans, cut);
        if (head.isEmpty || tail.isEmpty) {
          // Bo'lib bo'lmadi — butunlay keyingi sahifaga.
          if (items().isNotEmpty) {
            closePage();
            continue;
          }
          add(
            PageItem(
              blockIndex: bi,
              block: block,
              spans: spans,
              continued: continued,
              startOffset: offset,
            ),
          );
          setUsed(safeHeight);
          return;
        }
        add(
          PageItem(
            blockIndex: bi,
            block: block,
            spans: head,
            continued: continued,
            toBeContinued: true,
            startOffset: offset,
          ),
        );
        closePage();
        // tail — joriy matnning suffiksi (trimLeft faqat boshidan qirqadi),
        // shuning uchun uning boshi = oxiridan tail uzunligicha orqada.
        offset += _len(spans) - _len(tail);
        spans = tail;
        continued = true;
      } finally {
        tp.dispose();
      }
    }
  }

  static int _len(List<EpubSpan> spans) =>
      spans.fold(0, (a, s) => a + s.text.length);

  /// Span'larni [cut] belgi (izoh raqamlari ham hisobga olinadi — ular ham
  /// layout matnining bir qismi) bo'yicha ikkiga bo'ladi.
  static (List<EpubSpan>, List<EpubSpan>) _splitSpans(
    List<EpubSpan> spans,
    int cut,
  ) {
    final head = <EpubSpan>[];
    final tail = <EpubSpan>[];
    var pos = 0;
    for (final s in spans) {
      final end = pos + s.text.length;
      if (end <= cut) {
        head.add(s);
      } else if (pos >= cut) {
        tail.add(s);
      } else {
        // Span o'rtasidan (izoh raqami bo'linmaydi — butunlay tail'ga).
        if (s.footnoteId != null) {
          tail.add(s);
        } else {
          final k = cut - pos;
          head.add(s.copyWith(text: s.text.substring(0, k)));
          tail.add(s.copyWith(text: s.text.substring(k).trimLeft()));
        }
      }
      pos = end;
    }
    tail.removeWhere((s) => s.text.isEmpty);
    head.removeWhere((s) => s.text.isEmpty);
    return (head, tail);
  }

  // ── Jadval ─────────────────────────────────────────────────────────────────

  /// Jadval qatorlari balandligi — katakcha matni ustun kengligida layout
  /// qilinadi. Sig'magan qatorlar keyingi sahifaga (qatorlar bo'yicha bo'linadi).
  void _placeTable(
    int bi,
    EpubBlock block,
    BlockStyle bs,
    double safeHeight,
    List<PageItem> Function() items,
    void Function(PageItem) add,
    double Function() used,
    void Function(double) setUsed,
    void Function() closePage,
  ) {
    final rows = block.rows ?? const [];
    if (rows.isEmpty) return;
    final heights = tableRowHeights(rows, bs.style, width);
    var start = 0;
    while (start < rows.length) {
      final above = items().isEmpty ? 0.0 : bs.spaceAbove;
      var remaining = safeHeight - used() - above - bs.spaceBelow;
      var end = start;
      var acc = 0.0;
      while (end < rows.length && acc + heights[end] <= remaining) {
        acc += heights[end];
        end++;
      }
      if (end == start) {
        if (items().isNotEmpty) {
          closePage();
          continue;
        }
        end = start + 1; // bo'sh sahifada hech bo'lmasa bitta qator
        acc = heights[start];
      }
      add(PageItem(blockIndex: bi, block: block, rowStart: start, rowEnd: end));
      setUsed(used() + above + acc + bs.spaceBelow);
      start = end;
      if (start < rows.length) closePage();
    }
  }

  /// Jadval qatorlarining balandligi (render bilan bir xil hisob).
  static List<double> tableRowHeights(
    List<List<String>> rows,
    TextStyle style,
    double width,
  ) {
    final cols = rows.fold<int>(0, (m, r) => math.max(m, r.length));
    final cellW = math.max(1.0, width / cols - tableCellPadding * 2);
    return [
      for (final r in rows)
        r.fold<double>(0, (m, cell) {
              final tp = TextPainter(
                text: TextSpan(text: cell, style: style),
                textDirection: TextDirection.ltr,
                textScaler: TextScaler.noScaling,
              )..layout(maxWidth: cellW);
              final h = tp.height;
              tp.dispose();
              return math.max(m, h);
            }) +
            tableCellPadding * 2 +
            1, // chegara chizig'i
    ];
  }

  static const double tableCellPadding = 6;

  // ── Rasm ───────────────────────────────────────────────────────────────────

  Future<double?> _imageHeight(EpubBlock block) async {
    final key = block.image;
    if (key == null) return null;
    final bytes = document.images[key];
    if (bytes == null) return null;
    var dims = _imageDims[bytes];
    if (dims == null) {
      // Faqat sarlavhadan o'lcham o'qiladi — rasm dekod qilinmaydi (katta
      // rasmni to'liq dekod qilish o'nlab MB xotira olardi).
      ui.ImmutableBuffer? buffer;
      ui.ImageDescriptor? descriptor;
      try {
        buffer = await ui.ImmutableBuffer.fromUint8List(bytes);
        descriptor = await ui.ImageDescriptor.encoded(buffer);
        dims = (descriptor.width, descriptor.height);
      } catch (_) {
        return null; // buzuq rasm — tashlab yuboramiz
      } finally {
        descriptor?.dispose();
        buffer?.dispose();
      }
      _imageDims[bytes] = dims;
    }
    final (w, h) = dims;
    if (w <= 0 || h <= 0) return null;
    // Ekran kengligiga sig'dirish; balandlik sahifaning 60% idan oshmasin.
    final natural = width * h / w;
    return math.min(natural, height * 0.6);
  }
}

/// Rasm baytlaridan kenglik/balandlikni o'qish (sinxron emas — paginatorda).
typedef ImageBytes = Uint8List;
