import 'dart:collection';
import 'dart:convert';

import 'package:archive/archive.dart';
import 'package:flutter/foundation.dart';
import 'package:html/dom.dart' as dom;
import 'package:html/parser.dart' as html_parser;
import 'package:path/path.dart' as p;
import 'package:xml/xml.dart';

import '../../content/domain/perf_trace.dart';
import 'epub_document.dart';

/// EPUB (ZIP) → [EpubDocument]: bloklar (sarlavha/paragraf/iqtibos/ro'yxat/
/// jadval/rasm), izohlar va rasmlar. Falaq EPUB Profile v1 teglariga mo'ljallangan;
/// notanish teg tashlab yuborilmaydi — ichidagi matn oddiy matn sifatida chiqadi.
///
/// EPUB: `META-INF/container.xml` → OPF (manifest + spine) → XHTML fayllar
/// spine tartibida.
class EpubTextExtractor {
  /// Oxirgi ochilgan hujjatlar (RAM, sessiya davomida) — shu kitob qayta
  /// ochilganda (reader → orqaga → reader, tinglash ↔ o'qish, kitob sahifasi)
  /// EPUB qayta parse qilinmaydi va hujjat obyekti AYNAN o'sha bo'ladi — shu
  /// tufayl reader sahifalash keshi ham ishlaydi. Kalit — baytlar izi
  /// ([_fingerprint]): ZIP oxiridagi markaziy katalog har fayl CRC32'sini
  /// saqlaydi, shuning uchun boshqa versiya boshqa iz beradi.
  static final LinkedHashMap<String, EpubDocument> _cache =
      LinkedHashMap<String, EpubDocument>();
  static const int _cacheSize = 2;

  /// Chiqishda (logout) — boshqa foydalanuvchiga oldingi kitob matni qolmasin.
  static void clearCache() => _cache.clear();

  /// Bloklar bilan hujjat — fon isolate'da (sessiya keshi bilan).
  static Future<EpubDocument> extractDocument(Uint8List bytes) async {
    final sw = Stopwatch()..start();
    final key = _fingerprint(bytes);
    final hit = _cache.remove(key);
    if (hit != null) {
      _cache[key] = hit; // LRU
      PerfTrace.log(
        'epub parse: RAM cache hit ${sw.elapsedMilliseconds}ms '
        '(${hit.blocks.length} blocks)',
      );
      return hit;
    }
    final doc = await compute(_extractDocument, bytes);
    if (!doc.isEmpty) {
      _cache[key] = doc;
      while (_cache.length > _cacheSize) {
        _cache.remove(_cache.keys.first);
      }
    }
    PerfTrace.log(
      'epub parse: ${sw.elapsedMilliseconds}ms '
      '(${bytes.length ~/ 1024}KB, ${doc.blocks.length} blocks)',
    );
    return doc;
  }

  /// Arzon iz: uzunlik + boshi (4 KB) + oxiri (64 KB — ZIP markaziy katalogi)
  /// + har 16 KB dan 64 bayt namuna (FNV-1a). Bir necha MB'li faylda < 1 ms.
  static String _fingerprint(Uint8List b) {
    const prime = 0x01000193;
    var head = 0x811c9dc5;
    var tail = 0x811c9dc5;
    var mid = 0x811c9dc5;
    final n = b.length;
    final headEnd = n < 4096 ? n : 4096;
    for (var i = 0; i < headEnd; i++) {
      head = ((head ^ b[i]) * prime) & 0xFFFFFFFF;
    }
    final tailStart = n > 65536 ? n - 65536 : 0;
    for (var i = tailStart; i < n; i++) {
      tail = ((tail ^ b[i]) * prime) & 0xFFFFFFFF;
    }
    for (var s = 0; s < n; s += 16384) {
      final end = s + 64 < n ? s + 64 : n;
      for (var i = s; i < end; i++) {
        mid = ((mid ^ b[i]) * prime) & 0xFFFFFFFF;
      }
    }
    return '$n:$head:$tail:$mid';
  }

  /// Faqat toza matn (eski chaqiruvchilar uchun) — [EpubDocument.plainText].
  static Future<String> extract(Uint8List bytes) async =>
      (await extractDocument(bytes)).plainText;
}

EpubDocument _extractDocument(Uint8List bytes) =>
    _parseDocument(bytes)..warmUp();

EpubDocument _parseDocument(Uint8List bytes) {
  final archive = ZipDecoder().decodeBytes(bytes);

  // Indeks: ichki yo'l (normallashtirilgan) → fayl.
  final files = <String, ArchiveFile>{};
  for (final f in archive.files) {
    if (f.isFile) files[_norm(f.name)] = f;
  }

  String readString(String path) {
    final f = files[_norm(path)];
    if (f == null) return '';
    return const Utf8Decoder(allowMalformed: true).convert(f.content);
  }

  final ctx = _Ctx(files);

  // 1. OPF yo'lini container.xml'dan topamiz.
  String? opfPath;
  final container = readString('META-INF/container.xml');
  if (container.isNotEmpty) {
    try {
      final doc = XmlDocument.parse(container);
      final rootfile = doc.findAllElements('rootfile').firstOrNull;
      opfPath = rootfile?.getAttribute('full-path');
    } catch (_) {}
  }
  // Fallback: arxivdagi birinchi .opf fayl.
  opfPath ??= files.keys.firstWhereOrNull(
    (k) => k.toLowerCase().endsWith('.opf'),
  );
  if (opfPath == null) return _fallbackAllHtml(ctx, readString);

  final opfDir = p.url.dirname(opfPath);
  final opfXml = readString(opfPath);
  if (opfXml.isEmpty) return _fallbackAllHtml(ctx, readString);

  try {
    final opf = XmlDocument.parse(opfXml);

    // Profil versiyasi: <meta property="falaq:profile">1</meta>
    for (final meta in opf.findAllElements('meta')) {
      if (meta.getAttribute('property') == 'falaq:profile') {
        ctx.profile = int.tryParse(meta.innerText.trim());
      }
    }

    // manifest: id → href
    final manifest = <String, String>{};
    for (final item in opf.findAllElements('item')) {
      final id = item.getAttribute('id');
      final href = item.getAttribute('href');
      if (id != null && href != null) manifest[id] = href;
    }

    // spine: o'qish tartibi (idref ketma-ketligi)
    for (final ref in opf.findAllElements('itemref')) {
      final idref = ref.getAttribute('idref');
      if (idref == null) continue;
      final href = manifest[idref];
      if (href == null) continue;
      final fullPath = opfDir == '.' || opfDir.isEmpty
          ? href
          : p.url.join(opfDir, href);
      final decoded = Uri.decodeFull(fullPath);
      final html = readString(decoded);
      if (html.isEmpty) continue;
      _parseHtml(html, p.url.dirname(decoded), ctx);
    }
  } catch (_) {
    return _fallbackAllHtml(ctx, readString);
  }

  final doc = ctx.build();
  return doc.isEmpty ? _fallbackAllHtml(_Ctx(files), readString) : doc;
}

/// OPF parse bo'lmasa — barcha html/xhtml fayllarni nom bo'yicha tartiblab o'qiydi.
EpubDocument _fallbackAllHtml(_Ctx ctx, String Function(String) readString) {
  final htmlPaths = ctx.files.keys.where((k) {
    final l = k.toLowerCase();
    return l.endsWith('.xhtml') || l.endsWith('.html') || l.endsWith('.htm');
  }).toList()..sort();
  for (final path in htmlPaths) {
    _parseHtml(readString(path), p.url.dirname(path), ctx);
  }
  return ctx.build();
}

/// Bitta EPUB bo'ylab yig'iladigan holat.
class _Ctx {
  _Ctx(this.files);
  final Map<String, ArchiveFile> files;
  final blocks = <EpubBlock>[];
  final footnotes = <String, String>{};
  final images = <String, Uint8List>{};
  int? profile;

  EpubDocument build() => EpubDocument(
    blocks: blocks,
    footnotes: footnotes,
    images: images,
    profile: profile,
  );
}

const _skipTags = {'script', 'style', 'head', 'title', 'nav'};

void _parseHtml(String html, String baseDir, _Ctx ctx) {
  final dom.Document document = html_parser.parse(html);
  final body = document.body;
  if (body == null) return;
  _BlockWalker(ctx, baseDir).visitChildren(body);
}

class _BlockWalker {
  _BlockWalker(this.ctx, this.baseDir);
  final _Ctx ctx;
  final String baseDir;

  void visitChildren(dom.Element parent) {
    // Blok ichida bo'lmagan "yalang'och" matn/inline elementlar — paragraf.
    var loose = <EpubSpan>[];
    void flushLoose() {
      final block = _makeBlock(EpubBlockType.paragraph, loose);
      if (block != null) ctx.blocks.add(block);
      loose = <EpubSpan>[];
    }

    for (final node in parent.nodes) {
      if (node is dom.Text) {
        _collectInline(node, loose, false, false);
        continue;
      }
      if (node is! dom.Element) continue;
      final tag = node.localName?.toLowerCase() ?? '';
      if (_skipTags.contains(tag)) continue;
      if (_isBlockTag(tag)) {
        flushLoose();
        _visitBlock(node, tag);
      } else {
        _collectInline(node, loose, false, false);
      }
    }
    flushLoose();
  }

  static bool _isBlockTag(String tag) => const {
    'p',
    'div',
    'section',
    'article',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'ul',
    'ol',
    'li',
    'table',
    'img',
    'figure',
    'figcaption',
    'hr',
    'pre',
    'header',
    'footer',
    'aside',
    'main',
  }.contains(tag);

  void _visitBlock(dom.Element el, String tag) {
    final classes = el.classes;
    switch (tag) {
      case 'section':
      case 'aside':
        if (classes.contains('footnotes') ||
            el.attributes['epub:type'] == 'footnotes') {
          _collectFootnotes(el);
          return;
        }
        visitChildren(el);
      case 'div':
      case 'article':
      case 'header':
      case 'footer':
      case 'main':
      case 'figure':
        visitChildren(el);
      case 'h1':
        _add(EpubBlockType.h1, el);
      case 'h2':
        _add(EpubBlockType.h2, el);
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        _add(EpubBlockType.h3, el);
      case 'p':
        if (classes.contains('scene-break')) {
          ctx.blocks.add(EpubBlock(type: EpubBlockType.sceneBreak));
        } else if (classes.contains('first')) {
          _add(EpubBlockType.firstParagraph, el);
        } else {
          _add(EpubBlockType.paragraph, el);
        }
      case 'figcaption':
      case 'pre':
        _add(EpubBlockType.paragraph, el);
      case 'hr':
        ctx.blocks.add(EpubBlock(type: EpubBlockType.sceneBreak));
      case 'blockquote':
        final paragraphs = el.children.where(
          (c) => c.localName?.toLowerCase() == 'p',
        );
        if (paragraphs.isEmpty) {
          _add(EpubBlockType.quote, el);
        } else {
          for (final para in paragraphs) {
            _add(EpubBlockType.quote, para);
          }
        }
      case 'ul':
      case 'ol':
        var n = 0;
        for (final li in el.children) {
          if (li.localName?.toLowerCase() != 'li') continue;
          n++;
          _add(EpubBlockType.listItem, li, marker: tag == 'ol' ? '$n. ' : '• ');
        }
      case 'li':
        _add(EpubBlockType.listItem, el, marker: '• ');
      case 'table':
        _addTable(el);
      case 'img':
        _addImage(el);
    }
  }

  void _add(EpubBlockType type, dom.Element el, {String? marker}) {
    final spans = <EpubSpan>[];
    for (final node in el.nodes) {
      // Paragraf ichidagi rasm (nadir) — alohida blok.
      if (node is dom.Element && node.localName?.toLowerCase() == 'img') {
        final b = _makeBlock(type, spans, id: el.id, marker: marker);
        if (b != null) ctx.blocks.add(b);
        spans.clear();
        _addImage(node);
        continue;
      }
      _collectInline(node, spans, false, false);
    }
    final block = _makeBlock(type, spans, id: el.id, marker: marker);
    if (block != null) ctx.blocks.add(block);
  }

  /// Inline daraxt → span'lar. `br` → `\n`; `em/i` → kursiv; `strong/b` → qalin;
  /// `sup > a[href="#footnote-N"]` → izoh havolasi.
  void _collectInline(
    dom.Node node,
    List<EpubSpan> out,
    bool bold,
    bool italic,
  ) {
    if (node is dom.Text) {
      if (node.text.isNotEmpty) {
        out.add(EpubSpan(node.text, bold: bold, italic: italic));
      }
      return;
    }
    if (node is! dom.Element) return;
    final tag = node.localName?.toLowerCase() ?? '';
    if (_skipTags.contains(tag)) return;
    switch (tag) {
      case 'br':
        out.add(EpubSpan('\n', bold: bold, italic: italic));
      case 'em':
      case 'i':
        for (final c in node.nodes) {
          _collectInline(c, out, bold, true);
        }
      case 'strong':
      case 'b':
        for (final c in node.nodes) {
          _collectInline(c, out, true, italic);
        }
      case 'sup':
        final a = node.children.firstWhereOrNull(
          (c) => c.localName?.toLowerCase() == 'a',
        );
        final href = a?.attributes['href'] ?? '';
        if (a != null && href.startsWith('#footnote-')) {
          final label = a.text.trim();
          out.add(
            EpubSpan(
              label.isEmpty
                  ? '[${href.substring('#footnote-'.length)}]'
                  : label,
              footnoteId: href.substring(1),
            ),
          );
        } else {
          for (final c in node.nodes) {
            _collectInline(c, out, bold, italic);
          }
        }
      case 'a':
        final href = node.attributes['href'] ?? '';
        if (href.startsWith('#footnote-')) {
          out.add(EpubSpan(node.text.trim(), footnoteId: href.substring(1)));
        } else {
          // Tashqi/ichki havola — oddiy matn.
          for (final c in node.nodes) {
            _collectInline(c, out, bold, italic);
          }
        }
      case 'img':
        _addImage(node); // inline rasm — alohida blok
      default:
        for (final c in node.nodes) {
          _collectInline(c, out, bold, italic);
        }
    }
  }

  void _addTable(dom.Element table) {
    final rows = <List<String>>[];
    var hasHeader = false;
    for (final tr in table.querySelectorAll('tr')) {
      final cells = <String>[];
      var allTh = true;
      for (final cell in tr.children) {
        final t = cell.localName?.toLowerCase();
        if (t != 'td' && t != 'th') continue;
        if (t != 'th') allTh = false;
        cells.add(_collapse(cell.text));
      }
      if (cells.isEmpty) continue;
      if (rows.isEmpty &&
          (allTh || tr.parent?.localName?.toLowerCase() == 'thead')) {
        hasHeader = true;
      }
      rows.add(cells);
    }
    if (rows.isEmpty) return;
    ctx.blocks.add(
      EpubBlock(type: EpubBlockType.table, rows: rows, hasHeaderRow: hasHeader),
    );
  }

  void _addImage(dom.Element img) {
    final src = img.attributes['src'];
    if (src == null || src.isEmpty) return;
    final path = _norm(
      Uri.decodeFull(
        baseDir == '.' || baseDir.isEmpty ? src : p.url.join(baseDir, src),
      ),
    );
    final file = ctx.files[path];
    if (file == null) return; // rasm yo'q — tashlab yuboramiz
    ctx.images.putIfAbsent(path, () => Uint8List.fromList(file.content));
    ctx.blocks.add(
      EpubBlock(
        type: EpubBlockType.image,
        image: path,
        imageAlt: img.attributes['alt'],
      ),
    );
  }

  /// `section.footnotes > ol > li[id]` → izoh matni (orqaga havola `↩` olib
  /// tashlanadi). Bob oqimiga kirmaydi — bosilganda ko'rsatiladi.
  void _collectFootnotes(dom.Element section) {
    for (final li in section.querySelectorAll('li')) {
      final id = li.id;
      if (id.isEmpty) continue;
      // Orqaga havolalarni (href="#footnote-ref-N") olib tashlaymiz.
      for (final a in li.querySelectorAll('a')) {
        final href = a.attributes['href'] ?? '';
        if (href.startsWith('#footnote-ref')) a.remove();
      }
      final text = _collapse(li.text);
      if (text.isNotEmpty) ctx.footnotes[id] = text;
    }
  }
}

/// Span'larni tozalaydi (bo'shliqlarni yig'ish, bo'sh/qo'shni span'larni
/// birlashtirish) va blok yasaydi. Matn bo'sh bo'lsa null.
EpubBlock? _makeBlock(
  EpubBlockType type,
  List<EpubSpan> raw, {
  String? id,
  String? marker,
}) {
  final spans = <EpubSpan>[];
  for (final s in raw) {
    // `\n` (br) saqlanadi, qolgan bo'shliqlar bittaga yig'iladi.
    final text = s.footnoteId != null
        ? s.text
        : s.text
              .replaceAll(' ', ' ')
              .replaceAll(RegExp(r'[ \t\r\f]+'), ' ')
              .replaceAll(RegExp(r' *\n *'), '\n');
    if (text.isEmpty) continue;
    final last = spans.isEmpty ? null : spans.last;
    if (last != null &&
        last.footnoteId == null &&
        s.footnoteId == null &&
        last.bold == s.bold &&
        last.italic == s.italic) {
      spans[spans.length - 1] = last.copyWith(text: last.text + text);
    } else {
      spans.add(
        EpubSpan(
          text,
          bold: s.bold,
          italic: s.italic,
          footnoteId: s.footnoteId,
        ),
      );
    }
  }
  // Bosh/oxirdagi bo'shliqlar.
  if (spans.isNotEmpty && spans.first.footnoteId == null) {
    spans[0] = spans.first.copyWith(text: spans.first.text.trimLeft());
  }
  if (spans.isNotEmpty && spans.last.footnoteId == null) {
    spans[spans.length - 1] = spans.last.copyWith(
      text: spans.last.text.trimRight(),
    );
  }
  spans.removeWhere((s) => s.text.isEmpty);
  if (spans.isEmpty) return null;
  return EpubBlock(
    type: type,
    spans: spans,
    id: id != null && id.isNotEmpty ? id : null,
    marker: marker,
  );
}

String _collapse(String s) =>
    s.replaceAll(' ', ' ').replaceAll(RegExp(r'\s+'), ' ').trim();

String _norm(String path) =>
    path.replaceAll('\\', '/').replaceFirst(RegExp(r'^\./'), '');

extension _IterableX<E> on Iterable<E> {
  E? get firstOrNull {
    final it = iterator;
    return it.moveNext() ? it.current : null;
  }

  E? firstWhereOrNull(bool Function(E) test) {
    for (final e in this) {
      if (test(e)) return e;
    }
    return null;
  }
}
