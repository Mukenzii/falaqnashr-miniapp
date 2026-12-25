import 'package:falaq_nashr/features/ebook_reader/data/epub_document.dart';
import 'package:falaq_nashr/features/ebook_reader/domain/reader_block_style.dart';
import 'package:falaq_nashr/features/ebook_reader/domain/reader_paginator.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/widgets/reader_page_view.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const _theme = ReaderTextTheme(
  base: TextStyle(fontSize: 16, height: 1.8, color: Colors.black),
  accent: Colors.blue,
);

EpubBlock _p(String text, {EpubBlockType type = EpubBlockType.paragraph}) =>
    EpubBlock(type: type, spans: [EpubSpan(text)]);

String _long(int sentences) => List.generate(
  sentences,
  (i) => 'Bu ${i + 1}-gap, matn uzun bo\'lsin deb yozildi.',
).join(' ');

Future<List<ReaderPage>> _paginate(EpubDocument doc, {double h = 600}) async {
  final pages = await ReaderPaginator(
    document: doc,
    theme: _theme,
    width: 320,
    height: h,
    isCancelled: () => false,
  ).paginate();
  return pages!;
}

void main() {
  test(
    'h2 yangi sahifadan boshlanadi; paragraf satr chegarasidan bo\'linadi, matn yo\'qolmaydi',
    () async {
      final doc = EpubDocument(
        blocks: [
          _p('Kirish', type: EpubBlockType.h1),
          _p(_long(20), type: EpubBlockType.firstParagraph),
          _p(_long(30)),
          _p('1-bob', type: EpubBlockType.h2),
          _p(_long(5), type: EpubBlockType.firstParagraph),
        ],
      );
      final pages = await _paginate(doc);
      expect(pages.length, greaterThan(2));

      // h2 (blok 3) sahifaning birinchi elementi.
      final h2Page = pages.indexWhere((p) => p.items.first.blockIndex == 3);
      expect(h2Page, greaterThan(0));
      expect(pages[h2Page].items.first.continued, isFalse);

      // Bo'lingan paragraf: qismlar birlashtirilsa asl matn chiqadi.
      final joined = pages
          .expand((p) => p.items)
          .where((i) => i.blockIndex == 2)
          .map((i) => i.text)
          .join(' ')
          .replaceAll(RegExp(r'\s+'), ' ');
      expect(joined, _long(30));
      // Davom qismi belgilangan.
      final parts = pages
          .expand((p) => p.items)
          .where((i) => i.blockIndex == 2)
          .toList();
      expect(parts.length, greaterThan(1));
      expect(parts.first.toBeContinued, isTrue);
      expect(parts.last.continued, isTrue);
    },
  );

  test('anchor → blok → sahifa (mundarija sakrashi)', () async {
    final doc = EpubDocument(
      blocks: [
        _p(_long(40), type: EpubBlockType.firstParagraph),
        _p('2. Ikkinchi bob', type: EpubBlockType.h2),
        _p('Ikkinchi bob matni boshlandi.', type: EpubBlockType.firstParagraph),
      ],
    );
    final pages = await _paginate(doc);
    const anchor = '2. Ikkinchi bob\n\nIkkinchi bob matni';
    final off = doc.plainText.indexOf(anchor);
    expect(off, greaterThan(0));
    final block = doc.blockIndexForCharOffset(off);
    expect(block, 1);
    final page = pages.indexWhere((p) => p.startingBlocks.contains(block));
    expect(page, pages.length - 1);
    expect(pages[page].items.first.block.type, EpubBlockType.h2);
  });

  test(
    "backend anchor shakli (bir bo'shliq, so'z o'rtasidan) topiladi",
    () async {
      final doc = EpubDocument(
        blocks: [
          _p(_long(30), type: EpubBlockType.firstParagraph),
          _p('1. Hananning xonadoni', type: EpubBlockType.h2),
          _p(
            'Yoqub mehmonxona shiftiga uzoq tikilib qoldi.',
            type: EpubBlockType.firstParagraph,
          ),
          _p(_long(30)),
          _p('3-bob', type: EpubBlockType.h2),
          _p(
            "Sora tug'ilganidan bir necha kun o'tib, Nurga xabar keldi.",
            type: EpubBlockType.firstParagraph,
          ),
        ],
      );
      // Logdagi haqiqiy anchorlar: sarlavha + paragraf BITTA bo'shliq bilan.
      expect(
        doc.blockIndexForAnchor(
          'Hananning xonadoni Yoqub mehmonxona shiftiga uzoq',
        ),
        1,
      );
      expect(
        doc.blockIndexForAnchor("ob Sora tug'ilganidan bir necha kun o'tib"),
        4,
      );
      // Eski usul (ikki qator uzilishi bilan indexOf) topa olmasdi:
      expect(doc.plainText.indexOf('Hananning xonadoni Yoqub'), -1);
      final pages = await _paginate(doc);
      final page = pages.indexWhere((p) => p.startingBlocks.contains(4));
      expect(pages[page].items.first.block.type, EpubBlockType.h2);
    },
  );

  testWidgets('sahifa render: paginatsiya balandligiga sig\'adi, toshmaydi', (
    tester,
  ) async {
    final doc = EpubDocument(
      blocks: [
        _p('Sarlavha', type: EpubBlockType.h2),
        _p(_long(12), type: EpubBlockType.firstParagraph),
        _p(_long(12)),
        EpubBlock(type: EpubBlockType.sceneBreak),
        _p('Iqtibos', type: EpubBlockType.quote),
        EpubBlock(
          type: EpubBlockType.listItem,
          spans: const [EpubSpan('Band')],
          marker: '• ',
        ),
        EpubBlock(
          type: EpubBlockType.table,
          rows: const [
            ['A', 'B'],
            ['1', '2'],
          ],
          hasHeaderRow: true,
        ),
        _p(_long(40)),
      ],
    );
    const h = 500.0;
    // Paginator yield uchun real Future.delayed ishlatadi — FakeAsync'da
    // tugamaydi, shuning uchun runAsync.
    final pages = (await tester.runAsync(() => _paginate(doc, h: h)))!;
    for (var i = 0; i < pages.length; i++) {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 320,
              height: h,
              child: ReaderPageView(
                page: pages[i],
                document: doc,
                theme: _theme,
                width: 320,
              ),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull, reason: 'sahifa $i');
      final rect = tester.getRect(find.byType(ReaderPageView));
      // Kontent bo'yi sahifa balandligidan oshmasin (Column bo'yi).
      final column = tester.getRect(find.byType(Column).first);
      expect(
        column.height,
        lessThanOrEqualTo(rect.height + 0.5),
        reason: 'sahifa $i toshdi',
      );
    }
  });
}
