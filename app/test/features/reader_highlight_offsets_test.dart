import 'dart:io';

import 'package:falaq_nashr/features/ebook_reader/data/epub_document.dart';
import 'package:falaq_nashr/features/ebook_reader/data/highlight_service.dart';
import 'package:falaq_nashr/features/ebook_reader/domain/highlight_locator.dart';
import 'package:falaq_nashr/features/ebook_reader/domain/reader_block_style.dart';
import 'package:falaq_nashr/features/ebook_reader/domain/reader_paginator.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive/hive.dart';

const _theme = ReaderTextTheme(
  base: TextStyle(fontSize: 16, height: 1.8, color: Colors.black),
  accent: Colors.blue,
);

String _long(int sentences, [String tag = '']) => List.generate(
  sentences,
  (i) => 'Bu $tag${i + 1}-gap,   matn uzun bo\'lsin deb yozildi.',
).join('  ');

Future<List<ReaderPage>> _paginate(EpubDocument doc, {double h = 400}) async {
  final pages = await ReaderPaginator(
    document: doc,
    theme: _theme,
    width: 300,
    height: h,
    isCancelled: () => false,
  ).paginate();
  return pages!;
}

EpubDocument _doc() => EpubDocument(
  blocks: [
    EpubBlock(type: EpubBlockType.h1, spans: const [EpubSpan('Kirish')]),
    EpubBlock(
      type: EpubBlockType.firstParagraph,
      spans: [EpubSpan(_long(25, 'a'))],
    ),
    // Uslubli span'lar + izoh raqamlari + bo'shliqlar span chegarasida.
    EpubBlock(
      type: EpubBlockType.paragraph,
      spans: [
        EpubSpan(_long(8, 'b')),
        const EpubSpan('[1]', footnoteId: 'fn-1'),
        EpubSpan(' ${_long(10, 'c')} ', italic: true),
        EpubSpan(_long(12, 'd'), bold: true),
        const EpubSpan('[2]', footnoteId: 'fn-2'),
        EpubSpan('   ${_long(15, 'e')}'),
      ],
    ),
    EpubBlock(
      type: EpubBlockType.listItem,
      marker: '3. ',
      spans: [EpubSpan(_long(20, 'f'))],
    ),
  ],
);

void main() {
  test('startOffset: har qism blok xom matnining aynan o\'sha joyi', () async {
    final doc = _doc();
    final pages = await _paginate(doc);
    final items = pages.expand((p) => p.items).toList();
    var splitBlocks = 0;
    for (var bi = 0; bi < doc.blocks.length; bi++) {
      final full = PageItem.blockRawText(doc.blocks[bi]);
      final parts = items.where((i) => i.blockIndex == bi).toList();
      if (parts.length > 1) splitBlocks++;
      var prevEnd = 0;
      for (final item in parts) {
        final t = item.rawText;
        expect(
          full.substring(item.startOffset, item.startOffset + t.length),
          t,
          reason: 'blok $bi, offset ${item.startOffset}',
        );
        expect(item.startOffset, greaterThanOrEqualTo(prevEnd));
        // Qismlar orasida faqat bo'shliq tashlab ketilgan bo'lishi mumkin.
        expect(full.substring(prevEnd, item.startOffset).trim(), isEmpty);
        prevEnd = item.endOffset;
      }
      expect(prevEnd, full.length, reason: 'blok $bi oxirigacha');
    }
    expect(splitBlocks, greaterThanOrEqualTo(2));
  });

  test(
    'locator: tanlangan matn → blok offsetlari (sahifa chegarasida ham)',
    () async {
      final doc = _doc();
      final pages = await _paginate(doc);
      for (final page in pages) {
        for (final item in page.items) {
          if (item.block.type == EpubBlockType.h1) continue;
          final raw = item.rawText;
          if (raw.length < 40) continue;
          // Qism o'rtasidan parcha (bo'shliqlari buzilgan holda).
          const s = 10;
          final e = raw.length - 10;
          final selected = raw.substring(s, e).replaceAll(' ', '\n ');
          final pos = HighlightLocator.locate(page, selected, _theme)!;
          final full = PageItem.blockRawText(item.block);
          expect(pos.blockStart, item.blockIndex);
          expect(pos.blockEnd, item.blockIndex);
          expect(
            full.substring(pos.offStart, pos.offEnd).trim(),
            raw.substring(s, e).trim(),
          );
        }
      }
      // Ro'yxat prefiksi bilan tanlangan matn ham topiladi.
      final li = pages
          .expand((p) => p.items.map((i) => (p, i)))
          .firstWhere((e) => e.$2.block.type == EpubBlockType.listItem);
      final pos = HighlightLocator.locate(li.$1, '3. Bu f1-gap', _theme)!;
      expect(pos.blockStart, 3);
      expect(pos.offStart, 0);
      expect(HighlightLocator.textFor(doc, pos), 'Bu f1-gap');
      // Topilmaydigan matn.
      expect(HighlightLocator.locate(li.$1, 'yo\'q matn xyz', _theme), isNull);
    },
  );

  test('buildSpan: iqtibos faqat fon beradi, satr metrikasi o\'zgarmaydi', () {
    final block = _doc().blocks[2];
    final bs = BlockStyle.resolve(block, _theme);
    TextPainter layout(TextSpan span) => TextPainter(
      text: span,
      textAlign: bs.align,
      textDirection: TextDirection.ltr,
      textScaler: TextScaler.noScaling,
    )..layout(maxWidth: 300);
    final plain = bs.buildSpan(block, block.spans, _theme);
    final recognizers = <GestureRecognizer>[];
    final hl = bs.buildSpan(
      block,
      block.spans,
      _theme,
      highlights: [
        HighlightRange(start: 5, end: 400, color: Colors.yellow, onTap: () {}),
      ],
      recognizers: recognizers,
    );
    expect(hl.toPlainText(), plain.toPlainText());
    final a = layout(plain), b = layout(hl);
    expect(b.height, a.height);
    expect(b.computeLineMetrics().length, a.computeLineMetrics().length);
    var colored = 0;
    hl.visitChildren((s) {
      if (s is TextSpan && s.style?.backgroundColor != null) colored++;
      return true;
    });
    expect(colored, greaterThan(0));
    expect(recognizers, isNotEmpty);
    for (final r in recognizers) {
      r.dispose();
    }
  });

  group('HighlightService', () {
    late Directory dir;
    setUp(() async {
      dir = await Directory.systemTemp.createTemp('hl_test');
      Hive.init(dir.path);
    });
    tearDown(() async {
      await Hive.close();
      await dir.delete(recursive: true);
    });

    test('add / forBook tartibi / updateColor / remove', () async {
      final s = HighlightService();
      await s.init();
      final r0 = s.revision.value;
      final b = await s.add(
        bookId: 'k1',
        blockStart: 5,
        offStart: 10,
        blockEnd: 6,
        offEnd: 3,
        text: 'ikkinchi',
        colorIndex: 1,
      );
      final a = await s.add(
        bookId: 'k1',
        blockStart: 2,
        offStart: 0,
        blockEnd: 2,
        offEnd: 8,
        text: 'birinchi',
        colorIndex: 0,
      );
      await s.add(
        bookId: 'k2',
        blockStart: 0,
        offStart: 0,
        blockEnd: 0,
        offEnd: 1,
        text: 'boshqa',
        colorIndex: 2,
      );
      expect(s.revision.value, r0 + 3);
      expect(s.forBook('k1').map((h) => h.id), [a.id, b.id]);

      await s.updateColor(b.id, 3);
      expect(s.forBook('k1').last.colorIndex, 3);

      await s.remove(a.id);
      expect(s.forBook('k1').map((h) => h.text), ['ikkinchi']);
      expect(s.forBook('k2').length, 1);

      // Qayta ochilganda saqlanib qoladi.
      await Hive.close();
      final s2 = HighlightService();
      await s2.init();
      final h = s2.forBook('k1').single;
      expect((h.blockStart, h.offStart, h.blockEnd, h.offEnd), (5, 10, 6, 3));
      expect(h.rangeInBlock(5, 100), (10, 100));
      expect(h.rangeInBlock(6, 100), (0, 3));
      expect(h.rangeInBlock(7, 100), isNull);
    });
  });
}
