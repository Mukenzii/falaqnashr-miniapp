import 'dart:typed_data';

/// Falaq EPUB Profile v1 (backend `MOBILE_FLUTTER.md` + "EPUB Profile v1")
/// bo'yicha o'qilgan kitob: bloklar ro'yxati + izohlar + rasmlar.
///
/// Reader ilgari EPUB'ni oddiy matnga yassilab, hammasini bitta uslubda
/// chizardi (sarlavha ham, paragraf ham bir xil). Endi har blok o'z turi bilan
/// keladi va render/paginatsiya shunga qarab uslub beradi.
///
/// **Clean-text shartnomasi saqlanadi:** [plainText] — bloklarning matni
/// `\n\n` bilan qo'shilgan holda (avvalgi `EpubTextExtractor.extract` bilan bir
/// xil), backend `toc[].anchor` shu matnda qidiriladi.
class EpubDocument {
  final List<EpubBlock> blocks;

  /// Izohlar: `footnote-3` → izoh matni (`section.footnotes > li[id]`).
  final Map<String, String> footnotes;

  /// Rasmlar: EPUB ichidagi yo'l (`images/img-1.png`) → baytlar.
  final Map<String, Uint8List> images;

  /// OPF `<meta property="falaq:profile">` — null bo'lsa profil yo'q (eski EPUB).
  final int? profile;

  EpubDocument({
    required this.blocks,
    this.footnotes = const {},
    this.images = const {},
    this.profile,
  });

  /// Toza matn — anchor qidirish uchun (bloklar `\n\n` bilan).
  late final String plainText = blocks
      .map((b) => b.plainText)
      .where((t) => t.isNotEmpty)
      .join('\n\n');

  /// Lazy hisoblanadigan maydonlarni (butun kitob matni, regex) oldindan
  /// hisoblaydi. Ajratib oluvchi isolate ichida chaqiriladi — natija UI
  /// isolate'ga tayyor holda keladi va birinchi build'da UI qotmaydi.
  void warmUp() {
    plainText;
    _normalized;
  }

  /// Reader hozirgacha qo'llab kelgan profil versiyasi.
  static const int supportedProfile = 1;

  bool get isEmpty =>
      blocks.every((b) => b.plainText.isEmpty && b.image == null);

  /// Oddiy matndan (demo / eski `preLoadedEpubText`): bo'sh qator — paragraf
  /// chegarasi. Birinchi paragraf xatboshisiz.
  factory EpubDocument.fromPlainText(String text) {
    final parts = text
        .split(RegExp(r'\n\s*\n'))
        .map((s) => s.trim())
        .where((s) => s.isNotEmpty)
        .toList();
    return EpubDocument(
      blocks: [
        for (var i = 0; i < parts.length; i++)
          EpubBlock(
            type: i == 0
                ? EpubBlockType.firstParagraph
                : EpubBlockType.paragraph,
            spans: [EpubSpan(parts[i])],
          ),
      ],
    );
  }

  /// Mundarija `anchor`i qaysi blokda boshlanishini topadi (topilmasa null).
  ///
  /// Backend toza matnida bloklar ikki qator uzilishi emas, BITTA BO'SHLIQ bilan qo'shilgan
  /// ("Hananning xonadoni Yoqub…" — sarlavha + paragraf), anchor esa so'z
  /// o'rtasidan ham boshlanishi mumkin ("ob Sora…" — "3-bob"ning oxiri). Shuning
  /// uchun ikkala tomonda ham har qanday bo'shliq ketma-ketligi bitta probelga
  /// keltirilib qidiriladi.
  int? blockIndexForAnchor(String anchor) {
    final needle = _collapse(anchor);
    if (needle.length < 8) return null;
    final idx = _normalized.text.indexOf(needle);
    if (idx < 0) return null;
    final starts = _normalized.starts;
    var lo = 0, hi = starts.length - 1, found = 0;
    while (lo <= hi) {
      final mid = (lo + hi) >> 1;
      if (starts[mid].$1 <= idx) {
        found = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return starts.isEmpty ? null : starts[found].$2;
  }

  /// Bo'shliqlari normallashtirilgan matn + har blok boshlanish o'rni.
  late final ({String text, List<(int, int)> starts}) _normalized = () {
    final sb = StringBuffer();
    final starts = <(int, int)>[];
    for (var i = 0; i < blocks.length; i++) {
      final t = _collapse(blocks[i].plainText);
      if (t.isEmpty) continue;
      if (sb.isNotEmpty) sb.write(' ');
      starts.add((sb.length, i));
      sb.write(t);
    }
    return (text: sb.toString(), starts: starts);
  }();

  static String _collapse(String s) =>
      s.replaceAll(' ', ' ').replaceAll(RegExp(r'\s+'), ' ').trim();

  /// [plainText]dagi belgi o'rnini blok indeksiga aylantiradi (anchor → blok).
  int blockIndexForCharOffset(int offset) {
    var pos = 0;
    for (var i = 0; i < blocks.length; i++) {
      final t = blocks[i].plainText;
      if (t.isEmpty) continue;
      final end = pos + t.length;
      if (offset < end) return i;
      pos = end + 2; // '\n\n'
    }
    return blocks.isEmpty ? 0 : blocks.length - 1;
  }
}

enum EpubBlockType {
  h1,
  h2,
  h3,
  paragraph,
  firstParagraph, // `p.first` — xatboshisiz
  sceneBreak, // `p.scene-break` — "* * *"
  quote, // blockquote
  listItem, // li
  table,
  image,
}

/// Bitta blok (paragraf, sarlavha, ...). Matni inline uslubli [spans]dan iborat.
class EpubBlock {
  final EpubBlockType type;
  final List<EpubSpan> spans;

  /// `id` atributi (sarlavha/li) — hozircha ma'lumot uchun.
  final String? id;

  /// Jadval: qatorlar × katakchalar (matn). Faqat [EpubBlockType.table].
  final List<List<String>>? rows;

  /// Jadvalda birinchi qator sarlavha (thead) bo'lsa.
  final bool hasHeaderRow;

  /// Rasm yo'li ([EpubDocument.images] kaliti). Faqat [EpubBlockType.image].
  final String? image;
  final String? imageAlt;

  /// Ro'yxat belgisi (`• ` yoki `3. `) — faqat [EpubBlockType.listItem].
  /// Toza matnga kirmaydi (anchor mosligi buzilmasin).
  final String? marker;

  EpubBlock({
    required this.type,
    this.spans = const [],
    this.id,
    this.rows,
    this.hasHeaderRow = false,
    this.image,
    this.imageAlt,
    this.marker,
  });

  /// Blokning toza matni (izoh raqamlarisiz, jadvalda katakchalar bo'shliq bilan).
  late final String plainText = switch (type) {
    EpubBlockType.sceneBreak => '* * *',
    EpubBlockType.table =>
      (rows ?? const [])
          .map((r) => r.join(' '))
          .join('\n')
          .replaceAll(RegExp(r'[ \t]+'), ' ')
          .trim(),
    EpubBlockType.image => (imageAlt ?? '').trim(),
    _ =>
      spans
          .where((s) => s.footnoteId == null)
          .map((s) => s.text)
          .join()
          .replaceAll(RegExp(r'[ \t]+'), ' ')
          .trim(),
  };

  /// Yangi sahifadan boshlanadi (bob sarlavhasi).
  bool get startsNewPage => type == EpubBlockType.h2;

  /// Sahifalar orasida bo'linmaydi (rasm, jadval, sarlavha).
  bool get unsplittable =>
      type == EpubBlockType.image ||
      type == EpubBlockType.table ||
      type == EpubBlockType.sceneBreak ||
      type == EpubBlockType.h1 ||
      type == EpubBlockType.h2 ||
      type == EpubBlockType.h3;
}

/// Inline matn parchasi: kursiv/qalin, yoki izoh havolasi (`[3]`).
class EpubSpan {
  final String text;
  final bool bold;
  final bool italic;

  /// Izoh identifikatori (`footnote-3`) — bosilganda izoh ochiladi. Bu span'ning
  /// [text]i ko'rsatiladigan raqam (`[3]`).
  final String? footnoteId;

  const EpubSpan(
    this.text, {
    this.bold = false,
    this.italic = false,
    this.footnoteId,
  });

  EpubSpan copyWith({String? text}) => EpubSpan(
    text ?? this.text,
    bold: bold,
    italic: italic,
    footnoteId: footnoteId,
  );
}
