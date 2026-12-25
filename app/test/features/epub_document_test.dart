import 'dart:convert';
import 'dart:typed_data';

import 'package:archive/archive.dart';
import 'package:falaq_nashr/features/ebook_reader/data/epub_document.dart';
import 'package:falaq_nashr/features/ebook_reader/data/epub_text_extractor.dart';
import 'package:flutter_test/flutter_test.dart';

/// Falaq EPUB Profile v1 bo'yicha kichik EPUB (ZIP) yasaydi.
Uint8List _buildEpub({
  required Map<String, String> chapters, // OEBPS/<name>.xhtml → body html
  Map<String, List<int>> images = const {},
  int? profile = 1,
}) {
  final a = Archive();
  void add(String path, List<int> bytes) =>
      a.addFile(ArchiveFile(path, bytes.length, bytes));
  void addText(String path, String text) => add(path, utf8.encode(text));

  addText('mimetype', 'application/epub+zip');
  addText('META-INF/container.xml', '''<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>''');
  final items = StringBuffer();
  final spine = StringBuffer();
  var i = 0;
  for (final name in chapters.keys) {
    i++;
    items.write('<item id="c$i" href="$name" media-type="application/xhtml+xml"/>');
    spine.write('<itemref idref="c$i"/>');
    addText('OEBPS/$name', '''<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>t</title></head>
<body>${chapters[name]}</body></html>''');
  }
  for (final e in images.entries) {
    add('OEBPS/${e.key}', e.value);
  }
  addText('OEBPS/content.opf', '''<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="id">x</dc:identifier>
    ${profile == null ? '' : '<meta property="falaq:profile">$profile</meta>'}
  </metadata>
  <manifest>$items</manifest>
  <spine>$spine</spine>
</package>''');
  return Uint8List.fromList(ZipEncoder().encode(a));
}

// 1x1 PNG.
final _png = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
);

void main() {
  test('Profile v1 teglari bloklarga to\'g\'ri ajraladi', () async {
    final bytes = _buildEpub(
      chapters: {
        'ch-001.xhtml': '''
<h2 id="ch1">1. Hananning xonadoni</h2>
<p class="first">Birinchi   paragraf <em>kursiv</em> va <strong>qalin</strong>.</p>
<p>Ikkinchi paragraf<sup><a href="#footnote-3" id="footnote-ref-3">[3]</a></sup> davomi.<br/>Yangi qator.</p>
<p class="scene-break">* * *</p>
<blockquote><p>Iqtibos matni.</p></blockquote>
<ul><li>Birinchi</li><li>Ikkinchi</li></ul>
<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>
<img src="images/img-1.png" alt="Rasm"/>
<section class="footnotes" epub:type="footnotes"><ol>
  <li id="footnote-3"><p>Izoh matni <a href="#footnote-ref-3">↩</a></p></li>
</ol></section>
''',
      },
      images: {'images/img-1.png': _png},
    );
    final doc = await EpubTextExtractor.extractDocument(bytes);

    expect(doc.profile, 1);
    final types = doc.blocks.map((b) => b.type).toList();
    expect(types, [
      EpubBlockType.h2,
      EpubBlockType.firstParagraph,
      EpubBlockType.paragraph,
      EpubBlockType.sceneBreak,
      EpubBlockType.quote,
      EpubBlockType.listItem,
      EpubBlockType.listItem,
      EpubBlockType.table,
      EpubBlockType.image,
    ]);

    // Inline uslublar va bo'shliqlar.
    final first = doc.blocks[1];
    expect(first.spans.map((s) => s.text).join(), 'Birinchi paragraf kursiv va qalin.');
    expect(first.spans.firstWhere((s) => s.italic).text, 'kursiv');
    expect(first.spans.firstWhere((s) => s.bold).text, 'qalin');

    // Izoh: raqam span'i, matni toza matnga kirmaydi, izoh alohida.
    final second = doc.blocks[2];
    final ref = second.spans.firstWhere((s) => s.footnoteId != null);
    expect(ref.footnoteId, 'footnote-3');
    expect(ref.text, '[3]');
    expect(second.plainText, 'Ikkinchi paragraf davomi.\nYangi qator.');
    expect(doc.footnotes['footnote-3'], 'Izoh matni');

    expect(doc.blocks[5].marker, '• ');
    expect(doc.blocks[7].rows, [
      ['A', 'B'],
      ['1', '2'],
    ]);
    expect(doc.blocks[7].hasHeaderRow, isTrue);
    expect(doc.images.containsKey('OEBPS/images/img-1.png'), isTrue);
    expect(doc.blocks[8].image, 'OEBPS/images/img-1.png');

    // Clean-text shartnomasi: bloklar `\n\n` bilan, anchor topiladi.
    expect(doc.plainText, startsWith('1. Hananning xonadoni\n\nBirinchi paragraf'));
    final off = doc.plainText.indexOf('Iqtibos matni');
    expect(doc.blockIndexForCharOffset(off), 4);
  });

  test('profil yo\'q, notanish teglar — matn yo\'qolmaydi', () async {
    final bytes = _buildEpub(
      profile: null,
      chapters: {
        'a.xhtml': '<div><span class="x">Yalang\'och matn</span><custom>ichida</custom></div><h4>Kichik</h4>',
      },
    );
    final doc = await EpubTextExtractor.extractDocument(bytes);
    expect(doc.profile, isNull);
    expect(doc.blocks.map((b) => b.plainText), ["Yalang'och matnichida", 'Kichik']);
    expect(doc.blocks[1].type, EpubBlockType.h3);
  });

  test('fromPlainText — bo\'sh qator paragraf chegarasi', () {
    final doc = EpubDocument.fromPlainText('Birinchi.\n\nIkkinchi.\n\n\nUchinchi.');
    expect(doc.blocks.length, 3);
    expect(doc.blocks.first.type, EpubBlockType.firstParagraph);
    expect(doc.blocks[1].type, EpubBlockType.paragraph);
    expect(doc.plainText, 'Birinchi.\n\nIkkinchi.\n\nUchinchi.');
  });
}
