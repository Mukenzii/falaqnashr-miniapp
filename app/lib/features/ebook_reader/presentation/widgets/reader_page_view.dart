import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

import '../../data/epub_document.dart';
import '../../data/highlight_service.dart';
import '../../domain/highlight_category.dart';
import '../../domain/reader_block_style.dart';
import '../../domain/reader_paginator.dart';

/// Bitta tayyor sahifani chizadi: har element o'z blok uslubida (sarlavha,
/// paragraf xatboshi bilan, iqtibos, ro'yxat, jadval, rasm).
///
/// MUHIM: matn [BlockStyle.buildSpan] bilan, paginatsiyadagi kenglikda va
/// `TextScaler.noScaling` bilan chiziladi — satrlar soni paginatsiya bilan
/// aynan mos keladi.
class ReaderPageView extends StatefulWidget {
  const ReaderPageView({
    super.key,
    required this.page,
    required this.document,
    required this.theme,
    required this.width,
    this.onFootnote,
    this.highlights = const [],
    this.highlightColor,
    this.onHighlightTap,
  });

  final ReaderPage page;
  final EpubDocument document;
  final ReaderTextTheme theme;

  /// Matn ustuni kengligi (paginatsiya bilan bir xil).
  final double width;
  final void Function(String footnoteId)? onFootnote;

  /// Kitob iqtiboslari (faqat shu sahifadagi bloklarga tegishlilari chiziladi).
  final List<ReaderHighlight> highlights;

  /// Iqtibos rang indeksi → matn foni rangi. null bo'lsa iqtiboslar chizilmaydi.
  final Color Function(int colorIndex)? highlightColor;
  final void Function(ReaderHighlight highlight)? onHighlightTap;

  @override
  State<ReaderPageView> createState() => _ReaderPageViewState();
}

class _ReaderPageViewState extends State<ReaderPageView> {
  final List<GestureRecognizer> _recognizers = [];

  /// Oxirgi qurilgan daraxt va uning kaliti. Varaqlash yoki panellar
  /// ochilib-yopilganda ota-sahifa qayta quriladi, lekin sahifa mazmuni
  /// o'zgarmaydi — o'sha widget qaytarilsa Flutter RichText'larni (span
  /// daraxti, recognizer'lar, layout) qayta qurmaydi.
  List<Object?>? _cacheKey;
  Widget? _cached;

  List<Object?> _keyFor(BuildContext context) {
    final colorOf = widget.highlightColor;
    return [
      widget.page,
      widget.document,
      widget.width,
      widget.theme.base,
      widget.theme.accent,
      widget.highlights,
      widget.onFootnote != null,
      widget.onHighlightTap != null,
      // Rang funksiyasi har build'da yangi obyekt — natijalarini solishtiramiz.
      if (colorOf != null)
        for (var i = 0; i < HighlightCategory.all.length; i++) colorOf(i),
      SelectionContainer.maybeOf(context),
      DefaultSelectionStyle.of(context).selectionColor,
    ];
  }

  @override
  void dispose() {
    for (final r in _recognizers) {
      r.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final key = _keyFor(context);
    final cached = _cached;
    if (cached != null && listEquals(key, _cacheKey)) return cached;
    _cacheKey = key;

    for (final r in _recognizers) {
      r.dispose();
    }
    _recognizers.clear();

    final children = <Widget>[];
    final items = widget.page.items;
    for (var i = 0; i < items.length; i++) {
      final item = items[i];
      final bs = BlockStyle.resolve(item.block, widget.theme);
      final above = (i == 0 || item.continued) ? 0.0 : bs.spaceAbove;
      // Sahifadagi oxirgi elementning pastki oralig'i ko'rinmaydi — uni
      // chizmaymiz (paginator zaxirasidan oshib, Column toshmasin).
      final below = (item.toBeContinued || i == items.length - 1)
          ? 0.0
          : bs.spaceBelow;
      children.add(
        Padding(
          padding: EdgeInsets.only(
            top: above,
            bottom: below,
            left: bs.indentLeft,
            right: bs.indentRight,
          ),
          child: _buildItem(item, bs),
        ),
      );
    }
    return _cached = SizedBox(
      width: widget.width,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    );
  }

  Widget _buildItem(PageItem item, BlockStyle bs) {
    final block = item.block;
    switch (block.type) {
      case EpubBlockType.image:
        final bytes = widget.document.images[block.image];
        if (bytes == null) return const SizedBox.shrink();
        return SizedBox(
          height: item.imageHeight,
          child: Center(
            child: Image.memory(
              bytes,
              // Ustun kengligida dekod — to'liq o'lchamdagi rasm xotirani yemasin.
              cacheWidth:
                  (widget.width * MediaQuery.devicePixelRatioOf(context))
                      .round(),
              fit: BoxFit.contain,
              semanticLabel: block.imageAlt,
              gaplessPlayback: true,
            ),
          ),
        );
      case EpubBlockType.table:
        return _buildTable(item, bs);
      default:
        // RichText SelectionArea ichida o'zi tanlanmaydi (Text'dan farqli) —
        // registrar'ni qo'lda beramiz. Text.rich DefaultTextStyle'ni qo'shib
        // metrikani o'zgartirishi mumkin, shuning uchun RichText qoladi.
        return RichText(
          text: bs.buildSpan(
            block,
            item.spans,
            widget.theme,
            continued: item.continued,
            onFootnote: widget.onFootnote,
            recognizers: _recognizers,
            highlights: _rangesFor(item),
          ),
          textAlign: bs.align,
          textScaler: TextScaler.noScaling,
          selectionRegistrar: SelectionContainer.maybeOf(context),
          selectionColor:
              DefaultSelectionStyle.of(context).selectionColor ??
              DefaultSelectionStyle.defaultColor,
        );
    }
  }

  /// [item] ichiga tushadigan iqtibos oraliqlari (qism xom matniga nisbatan).
  List<HighlightRange> _rangesFor(PageItem item) {
    final colorOf = widget.highlightColor;
    if (colorOf == null || widget.highlights.isEmpty) return const [];
    final bi = item.blockIndex;
    int? blockLen;
    final ranges = <HighlightRange>[];
    for (final h in widget.highlights) {
      if (bi < h.blockStart || bi > h.blockEnd) continue;
      blockLen ??= PageItem.blockRawText(item.block).length;
      final r = h.rangeInBlock(bi, blockLen);
      if (r == null) continue;
      final start = r.$1 > item.startOffset ? r.$1 : item.startOffset;
      final end = r.$2 < item.endOffset ? r.$2 : item.endOffset;
      if (end <= start) continue;
      final onTap = widget.onHighlightTap;
      ranges.add(
        HighlightRange(
          start: start - item.startOffset,
          end: end - item.startOffset,
          color: colorOf(h.colorIndex),
          onTap: onTap == null ? null : () => onTap(h),
        ),
      );
    }
    return ranges;
  }

  Widget _buildTable(PageItem item, BlockStyle bs) {
    final rows = (item.block.rows ?? const []).sublist(
      item.rowStart,
      item.rowEnd,
    );
    if (rows.isEmpty) return const SizedBox.shrink();
    final cols = (item.block.rows ?? const []).fold<int>(
      0,
      (m, r) => r.length > m ? r.length : m,
    );
    final borderColor = (bs.style.color ?? Colors.black).withValues(
      alpha: 0.25,
    );
    const pad = ReaderPaginator.tableCellPadding;
    return Table(
      border: TableBorder.all(color: borderColor, width: 1),
      defaultVerticalAlignment: TableCellVerticalAlignment.top,
      children: [
        for (var r = 0; r < rows.length; r++)
          TableRow(
            children: [
              for (var c = 0; c < cols; c++)
                Padding(
                  padding: const EdgeInsets.all(pad),
                  child: Text(
                    c < rows[r].length ? rows[r][c] : '',
                    style:
                        (item.block.hasHeaderRow &&
                            item.rowStart == 0 &&
                            r == 0)
                        ? bs.style.copyWith(fontWeight: FontWeight.w700)
                        : bs.style,
                    textScaler: TextScaler.noScaling,
                  ),
                ),
            ],
          ),
      ],
    );
  }
}
