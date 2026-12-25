import 'package:falaq_nashr/features/ebook_reader/data/epub_document.dart';
import 'package:falaq_nashr/features/ebook_reader/data/highlight_service.dart';
import 'package:falaq_nashr/features/ebook_reader/domain/reader_block_style.dart';
import 'package:falaq_nashr/features/ebook_reader/domain/reader_paginator.dart';
import 'package:falaq_nashr/features/ebook_reader/presentation/widgets/reader_page_view.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const _theme = ReaderTextTheme(
  base: TextStyle(fontSize: 16, height: 1.8, color: Colors.black),
  accent: Colors.blue,
);

final _doc = EpubDocument(
  blocks: [
    EpubBlock(
      type: EpubBlockType.firstParagraph,
      spans: const [EpubSpan('Ilm talab qilish har bir musulmonga farzdir.')],
    ),
  ],
);

final _highlight = ReaderHighlight(
  id: 'h1',
  bookId: 'b',
  blockStart: 0,
  offStart: 0,
  blockEnd: 0,
  offEnd: 4,
  text: 'Ilm ',
  colorIndex: 0,
  createdAt: DateTime(2026),
);

Widget _view(
  ReaderPage page, {
  ReaderTextTheme theme = _theme,
  List<ReaderHighlight> highlights = const [],
}) {
  return MaterialApp(
    home: Scaffold(
      body: ReaderPageView(
        page: page,
        document: _doc,
        theme: theme,
        width: 300,
        highlights: highlights,
        // Har build'da yangi closure — kesh baribir ishlashi kerak.
        highlightColor: (i) => Colors.yellow.withValues(alpha: 0.5),
        onHighlightTap: (_) {},
      ),
    ),
  );
}

RichText _richText(WidgetTester t) =>
    t.widget<RichText>(find.byType(RichText).first);

void main() {
  late ReaderPage page;

  setUpAll(() async {
    page = (await ReaderPaginator(
      document: _doc,
      theme: _theme,
      width: 300,
      height: 400,
      isCancelled: () => false,
    ).paginate())!.first;
  });

  testWidgets("bir xil kirishda daraxt qayta qurilmaydi", (t) async {
    await t.pumpWidget(_view(page));
    final first = _richText(t);
    await t.pumpWidget(_view(page));
    expect(identical(_richText(t), first), isTrue);
  });

  testWidgets("iqtibos qo'shilsa qayta quriladi", (t) async {
    await t.pumpWidget(_view(page));
    final first = _richText(t);
    await t.pumpWidget(_view(page, highlights: [_highlight]));
    expect(identical(_richText(t), first), isFalse);
  });

  testWidgets("tema rangi o'zgarsa qayta quriladi", (t) async {
    await t.pumpWidget(_view(page));
    final first = _richText(t);
    await t.pumpWidget(
      _view(
        page,
        theme: ReaderTextTheme(
          base: _theme.base.copyWith(color: Colors.white),
          accent: _theme.accent,
        ),
      ),
    );
    expect(identical(_richText(t), first), isFalse);
    expect(_richText(t).text.style?.color, Colors.white);
  });
}
