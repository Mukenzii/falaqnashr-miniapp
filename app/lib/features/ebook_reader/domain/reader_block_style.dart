import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

import '../data/epub_document.dart';

/// Reader'ning asosiy matn uslubi (shrift, o'lcham, rang) + urg'u rangi.
class ReaderTextTheme {
  final TextStyle base;
  final Color accent; // izoh raqami rangi
  const ReaderTextTheme({required this.base, required this.accent});

  double get fontSize => base.fontSize ?? 16;
}

/// Blok qanday chizilishi: uslub, tekislash, chekka bo'shliqlar, tepa/past
/// oraliq va birinchi qator prefiksi (xatboshi / ro'yxat belgisi).
///
/// MUHIM: paginatsiya ham, render ham AYNAN shu qoidalardan foydalanadi —
/// aks holda sahifadagi satrlar soni mos kelmaydi.
class BlockStyle {
  final TextStyle style;
  final TextAlign align;
  final double indentLeft;
  final double indentRight;
  final double spaceAbove;
  final double spaceBelow;

  /// Birinchi qator boshiga qo'shiladigan matn: xatboshi (`1.5em` bo'shliq)
  /// yoki ro'yxat belgisi. Davom etayotgan paragrafda bo'lmaydi.
  final String prefix;

  const BlockStyle({
    required this.style,
    this.align = TextAlign.start,
    this.indentLeft = 0,
    this.indentRight = 0,
    this.spaceAbove = 0,
    this.spaceBelow = 0,
    this.prefix = '',
  });

  /// Paragraflar orasi: dizaynda 19px matnda 16px.
  static const double _paragraphGap = 16 / 19;

  /// Falaq EPUB Profile v1 jadvali bo'yicha.
  static BlockStyle resolve(EpubBlock block, ReaderTextTheme theme) {
    final f = theme.fontSize;
    final base = theme.base;
    switch (block.type) {
      case EpubBlockType.h1:
        return BlockStyle(
          style: base.copyWith(
            fontSize: f * 1.6,
            fontWeight: FontWeight.w700,
            height: 1.3,
          ),
          align: TextAlign.center,
          spaceAbove: f * 2.5,
          spaceBelow: f * 1.2,
        );
      case EpubBlockType.h2:
        // v2 (V2ReaderPage): bob sarlavhasi 26/32 · 700, chapga tekis,
        // ostida 18px (19px matnga nisbatan).
        return BlockStyle(
          style: base.copyWith(
            fontSize: f * 26 / 19,
            fontWeight: FontWeight.w700,
            height: 32 / 26,
          ),
          spaceAbove: f * 1.5,
          spaceBelow: f * 18 / 19,
        );
      case EpubBlockType.h3:
        return BlockStyle(
          style: base.copyWith(
            fontSize: f * 1.15,
            fontWeight: FontWeight.w700,
            height: 1.3,
          ),
          spaceAbove: f * 1.0,
          spaceBelow: f * 0.5,
        );
      case EpubBlockType.paragraph:
        // v2 (V2ReaderPage): xatboshi 24px ≈ 1.25em (em-space + four-per-em
        // space — ikkala shriftda ham glif bor), paragraflar orasi 16px.
        // Prefiks uzunligi (2 belgi) o'zgarmagan — iqtibos offsetlari mos.
        return BlockStyle(
          style: base,
          align: TextAlign.justify,
          prefix: '  ',
          spaceBelow: f * _paragraphGap,
        );
      case EpubBlockType.firstParagraph:
        return BlockStyle(
          style: base,
          align: TextAlign.justify,
          spaceBelow: f * _paragraphGap,
        );
      case EpubBlockType.quote:
        return BlockStyle(
          style: base.copyWith(fontStyle: FontStyle.italic),
          align: TextAlign.justify,
          indentLeft: f * 1.5,
          indentRight: f * 1.5,
          spaceAbove: f * 0.5,
          spaceBelow: f * 0.5,
        );
      case EpubBlockType.listItem:
        return BlockStyle(
          style: base,
          indentLeft: f * 1.0,
          prefix: block.marker ?? '• ',
        );
      case EpubBlockType.sceneBreak:
        return BlockStyle(
          style: base,
          align: TextAlign.center,
          spaceAbove: f * 1.0,
          spaceBelow: f * 1.0,
        );
      case EpubBlockType.image:
      case EpubBlockType.table:
        return BlockStyle(
          style: base.copyWith(fontSize: f * 0.9, height: 1.4),
          spaceAbove: f * 0.75,
          spaceBelow: f * 0.75,
        );
    }
  }

  /// Blok matnini [TextSpan]ga aylantiradi. [spans] — blokning (sahifaga
  /// bo'lingan bo'lsa qisman) parchalari; [continued] — paragraf davomi
  /// (prefiks yo'q). [onFootnote] berilsa izoh raqamlari bosiladigan bo'ladi;
  /// yaratilgan recognizer'lar [recognizers]ga qo'shiladi (chaqiruvchi dispose
  /// qiladi).
  ///
  /// [highlights] — iqtibos oraliqlari, [spans] xom matniga nisbatan (prefiks
  /// hisobga kirmaydi). Faqat `backgroundColor` beriladi — satr metrikasi
  /// o'zgarmaydi, paginatsiya bilan moslik buzilmaydi.
  TextSpan buildSpan(
    EpubBlock block,
    List<EpubSpan> spans,
    ReaderTextTheme theme, {
    bool continued = false,
    void Function(String footnoteId)? onFootnote,
    List<GestureRecognizer>? recognizers,
    List<HighlightRange> highlights = const [],
  }) {
    if (block.type == EpubBlockType.sceneBreak) {
      return TextSpan(text: '*  *  *', style: style);
    }
    final children = <InlineSpan>[];
    if (!continued && prefix.isNotEmpty) {
      children.add(TextSpan(text: prefix, style: style));
    }
    var pos = 0;
    for (final s in spans) {
      final spanStart = pos;
      pos += s.text.length;
      if (s.footnoteId != null) {
        GestureRecognizer? recognizer;
        if (onFootnote != null) {
          final id = s.footnoteId!;
          recognizer = TapGestureRecognizer()..onTap = () => onFootnote(id);
          recognizers?.add(recognizer);
        }
        // Izoh raqami bo'linmaydi: boshi iqtibos ichida bo'lsa foni bo'yaladi,
        // bosilishi esa izohni ochadi.
        final hl = _rangeAt(highlights, spanStart);
        children.add(
          TextSpan(
            text: s.text,
            recognizer: recognizer,
            style: style.copyWith(
              fontSize: (style.fontSize ?? theme.fontSize) * 0.75,
              fontWeight: FontWeight.w600,
              color: theme.accent,
              fontFeatures: const [FontFeature.superscripts()],
              backgroundColor: hl?.color,
            ),
          ),
        );
        continue;
      }
      final spanStyle = (s.bold || s.italic)
          ? style.copyWith(
              fontWeight: s.bold ? FontWeight.w700 : null,
              fontStyle: s.italic ? FontStyle.italic : null,
            )
          : null;
      if (highlights.isEmpty) {
        children.add(TextSpan(text: s.text, style: spanStyle));
        continue;
      }
      // Span'ni iqtibos chegaralarida bo'lamiz.
      final cuts = <int>{spanStart, pos};
      for (final h in highlights) {
        if (h.start > spanStart && h.start < pos) cuts.add(h.start);
        if (h.end > spanStart && h.end < pos) cuts.add(h.end);
      }
      final sorted = cuts.toList()..sort();
      for (var i = 0; i + 1 < sorted.length; i++) {
        final a = sorted[i], b = sorted[i + 1];
        if (a >= b) continue;
        final text = s.text.substring(a - spanStart, b - spanStart);
        final hl = _rangeAt(highlights, a);
        if (hl == null) {
          children.add(TextSpan(text: text, style: spanStyle));
          continue;
        }
        GestureRecognizer? recognizer;
        if (hl.onTap != null) {
          recognizer = TapGestureRecognizer()..onTap = hl.onTap;
          recognizers?.add(recognizer);
        }
        children.add(
          TextSpan(
            text: text,
            recognizer: recognizer,
            style: (spanStyle ?? const TextStyle()).copyWith(
              backgroundColor: hl.color,
            ),
          ),
        );
      }
    }
    return TextSpan(style: style, children: children);
  }

  /// [offset] belgini qoplaydigan oxirgi oraliq (ustma-ust bo'lsa keyingisi
  /// ustun).
  static HighlightRange? _rangeAt(List<HighlightRange> ranges, int offset) {
    HighlightRange? found;
    for (final r in ranges) {
      if (offset >= r.start && offset < r.end) found = r;
    }
    return found;
  }
}

/// Bitta sahifa qismi ichidagi iqtibos oralig'i [start, end) — qism span'lari
/// xom matniga nisbatan.
class HighlightRange {
  final int start;
  final int end;
  final Color color;
  final VoidCallback? onTap;

  const HighlightRange({
    required this.start,
    required this.end,
    required this.color,
    this.onTap,
  });
}
