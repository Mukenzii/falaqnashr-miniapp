import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../library/data/models/library_models.dart';
import '../../data/highlight_service.dart';
import '../../domain/highlight_category.dart';
import '../v2_icons.dart';
import '../widgets/highlight_actions_sheet.dart';
import '../widgets/reader_atoms.dart';
import '../widgets/reader_theme.dart';
import '../widgets/reader_toc_sheet.dart'
    show ReaderBookmarkRow, readerBookmarkSubtitle;

enum _QuotesFilter { all, noted, bookmarks }

/// V2Quotes / V2QuotesEmpty — "Iqtiboslar" to'liq ekran: Hammasi · Izohli ·
/// Xatcho'plar filtrlari, iqtibos kartalari (izoh bilan).
///
/// Natija (pop): [ReaderHighlight] — o'sha joyga o'tish; `int` — xatcho'p
/// sahifasiga o'tish; null — shunchaki qaytish.
class ReaderQuotesPage extends StatefulWidget {
  const ReaderQuotesPage({
    super.key,
    required this.palette,
    required this.bookId,
    required this.bookTitle,
    required this.service,
    required this.pageOf,
    required this.chapterOfPage,
    required this.onShareHighlight,
    required this.onHighlightMore,
    required this.onShareBook,
    this.bookmarks,
    this.onDeleteBookmark,
  });

  final ReaderPalette palette;
  final String bookId;
  final String bookTitle;
  final HighlightService service;
  final int? Function(ReaderHighlight h) pageOf;
  final String? Function(int page) chapterOfPage;
  final void Function(BuildContext context, ReaderHighlight h) onShareHighlight;
  final void Function(BuildContext context, ReaderHighlight h) onHighlightMore;
  final void Function(BuildContext context) onShareBook;
  final ValueListenable<List<BookmarkModel>?>? bookmarks;
  final Future<bool> Function(BookmarkModel b)? onDeleteBookmark;

  @override
  State<ReaderQuotesPage> createState() => _ReaderQuotesPageState();
}

class _ReaderQuotesPageState extends State<ReaderQuotesPage> {
  _QuotesFilter _filter = _QuotesFilter.all;

  static final ValueNotifier<List<BookmarkModel>?> _noBookmarks = ValueNotifier(
    const [],
  );

  String _meta(ReaderHighlight h) {
    final date = readerRelativeDate(context, h.createdAt);
    final page = widget.pageOf(h);
    if (page == null || page < 1) return date;
    final chapter = widget.chapterOfPage(page);
    return chapter == null
        ? LocaleKeys.v2reader_page_meta.tr(
            namedArgs: {'page': '$page', 'date': date},
          )
        : LocaleKeys.v2reader_chapter_page_meta.tr(
            namedArgs: {'chapter': chapter, 'page': '$page', 'date': date},
          );
  }

  @override
  Widget build(BuildContext context) {
    return ReaderChromeTheme(
      palette: widget.palette,
      child: Builder(builder: _buildPage),
    );
  }

  Widget _buildPage(BuildContext context) {
    final c = context.c;
    return Scaffold(
      backgroundColor: c.bg,
      body: ValueListenableBuilder<int>(
        valueListenable: widget.service.revision,
        builder: (context, _, _) =>
            ValueListenableBuilder<List<BookmarkModel>?>(
              valueListenable: widget.bookmarks ?? _noBookmarks,
              builder: (context, marks, _) {
                final all = widget.service.forBook(widget.bookId);
                final noted = all.where((h) => h.hasNote).toList();
                final bookmarks = marks ?? const <BookmarkModel>[];
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _header(context),
                    if (all.isEmpty && bookmarks.isEmpty)
                      const Expanded(child: _QuotesEmpty())
                    else ...[
                      _chips(all.length, noted.length, bookmarks.length),
                      Expanded(
                        child: _filter == _QuotesFilter.bookmarks
                            ? _bookmarkList(context, bookmarks)
                            : _quoteList(
                                context,
                                _filter == _QuotesFilter.noted ? noted : all,
                              ),
                      ),
                    ],
                  ],
                );
              },
            ),
      ),
    );
  }

  Widget _header(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: EdgeInsets.fromLTRB(8, ReaderInsets.top(context, 54), 8, 6),
      child: Row(
        children: [
          ReaderIconButton(
            icon: ReaderIcons.back,
            color: c.ink,
            tooltip: LocaleKeys.v2reader_back.tr(),
            onTap: () => Navigator.of(context).pop(),
          ),
          const SizedBox(width: 4),
          Expanded(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  LocaleKeys.v2reader_quotes_title.tr(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 17,
                    height: 22 / 17,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
                Text(
                  widget.bookTitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 12,
                    height: 18 / 12,
                    color: c.inkSoft,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 4),
          ReaderIconButton(
            icon: ReaderIcons.shareUp,
            color: c.ink,
            tooltip: LocaleKeys.v2reader_share.tr(),
            onTap: () => widget.onShareBook(context),
          ),
        ],
      ),
    );
  }

  Widget _chips(int all, int noted, int marks) {
    Widget chip(_QuotesFilter f, String label) => AppChip(
      label: label,
      selected: _filter == f,
      onTap: () => setState(() => _filter = f),
    );
    return SizedBox(
      height: 40 + 14,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(20, 6, 20, 8),
        children: [
          chip(
            _QuotesFilter.all,
            LocaleKeys.v2reader_filter_all.tr(namedArgs: {'n': '$all'}),
          ),
          const SizedBox(width: 8),
          chip(
            _QuotesFilter.noted,
            LocaleKeys.v2reader_filter_noted.tr(namedArgs: {'n': '$noted'}),
          ),
          if (widget.bookmarks != null) ...[
            const SizedBox(width: 8),
            chip(
              _QuotesFilter.bookmarks,
              LocaleKeys.v2reader_filter_bookmarks.tr(
                namedArgs: {'n': '$marks'},
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _emptyFilter(BuildContext context, String text) => Padding(
    padding: const EdgeInsets.fromLTRB(32, 48, 32, 0),
    child: Text(
      text,
      textAlign: TextAlign.center,
      style: TextStyle(
        fontFamily: 'Inter',
        fontSize: 15,
        height: 22 / 15,
        color: context.c.inkSoft,
      ),
    ),
  );

  Widget _quoteList(BuildContext context, List<ReaderHighlight> list) {
    if (list.isEmpty) {
      return _emptyFilter(context, LocaleKeys.v2reader_quotes_empty_title.tr());
    }
    return ListView.separated(
      padding: EdgeInsets.fromLTRB(20, 6, 20, ReaderInsets.bottom(context, 28)),
      itemCount: list.length,
      separatorBuilder: (_, _) => const SizedBox(height: 12),
      itemBuilder: (context, i) {
        final h = list[i];
        return _QuoteCard(
          highlight: h,
          meta: _meta(h),
          onTap: () => Navigator.of(context).pop(h),
          onShare: () => widget.onShareHighlight(context, h),
          onMore: () => widget.onHighlightMore(context, h),
        );
      },
    );
  }

  Widget _bookmarkList(BuildContext context, List<BookmarkModel> list) {
    final c = context.c;
    if (list.isEmpty) {
      return _emptyFilter(context, LocaleKeys.v2reader_bookmarks_empty.tr());
    }
    return ListView.builder(
      padding: EdgeInsets.fromLTRB(8, 6, 8, ReaderInsets.bottom(context, 28)),
      itemCount: list.length,
      itemBuilder: (context, i) {
        final b = list[i];
        return ReaderBookmarkRow(
          bookmark: b,
          title: LocaleKeys.v2reader_page_n.tr(
            namedArgs: {'page': '${b.position}'},
          ),
          subtitle: readerBookmarkSubtitle(
            context,
            b,
            widget.chapterOfPage(b.position),
          ),
          ink: c.ink,
          soft: c.inkSoft,
          accent: c.primary,
          onTap: () => Navigator.of(context).pop(b.position),
          onDelete: () async {
            final ok = await widget.onDeleteBookmark?.call(b) ?? false;
            if (ok && context.mounted) {
              AppToast.showWarning(
                context,
                message: LocaleKeys.v2reader_bookmark_deleted.tr(),
              );
            }
          },
        );
      },
    );
  }
}

/// V2Quotes kartasi: chapda turkum rangi (4px), «iqtibos» Tinos 18/27,
/// izoh, meta + ulashish + boshqa amallar.
class _QuoteCard extends StatelessWidget {
  const _QuoteCard({
    required this.highlight,
    required this.meta,
    required this.onTap,
    required this.onShare,
    required this.onMore,
  });

  final ReaderHighlight highlight;
  final String meta;
  final VoidCallback onTap;
  final VoidCallback onShare;
  final VoidCallback onMore;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final cat = HighlightCategory.of(highlight.colorIndex);
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Ink(
          decoration: BoxDecoration(
            color: c.surfaceSunken,
            borderRadius: BorderRadius.circular(18),
            border: Border(left: BorderSide(color: cat.color, width: 4)),
          ),
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                '«${highlight.text}»',
                maxLines: 10,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontFamily: 'Tinos',
                  fontSize: 18,
                  height: 27 / 18,
                  color: c.ink,
                ),
              ),
              if (highlight.hasNote) ...[
                const SizedBox(height: 10),
                HighlightNoteBox(note: highlight.note!),
              ],
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      meta,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 12,
                        height: 18 / 12,
                        color: c.inkSoft,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  ReaderIconButton(
                    icon: ReaderIcons.shareUp,
                    color: c.inkSoft,
                    size: 36,
                    iconSize: 18,
                    tooltip: LocaleKeys.v2reader_share.tr(),
                    onTap: onShare,
                  ),
                  const SizedBox(width: 6),
                  ReaderIconButton(
                    icon: ReaderIcons.more,
                    color: c.inkSoft,
                    size: 36,
                    iconSize: 18,
                    tooltip: LocaleKeys.v2reader_more_actions.tr(),
                    onTap: onMore,
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// V2QuotesEmpty: maskot, "Hali iqtibos yo'q", tushuntirish, namunaviy
/// belgilash (punktir ramka) va "O'qishga qaytish".
class _QuotesEmpty extends StatelessWidget {
  const _QuotesEmpty();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(28, 40, 28, 24),
            child: Column(
              children: [
                Image.asset(
                  'assets/images/mascots/mascot1.png',
                  width: 140,
                  height: 140,
                  fit: BoxFit.contain,
                  cacheWidth: 420,
                ),
                const SizedBox(height: 10),
                Text(
                  LocaleKeys.v2reader_quotes_empty_title.tr(),
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 22,
                    height: 28 / 22,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  LocaleKeys.v2reader_quotes_page_empty_body.tr(),
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 15,
                    height: 21 / 15,
                    color: c.inkSoft,
                  ),
                ),
                const SizedBox(height: 24),
                const ExcludeSemantics(child: _DemoSelection()),
              ],
            ),
          ),
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            8,
            20,
            ReaderInsets.bottom(context, 34),
          ),
          child: AppButton.soft(
            label: LocaleKeys.v2reader_back_to_reading.tr(),
            onPressed: () => Navigator.of(context).pop(),
          ),
        ),
      ],
    );
  }
}

/// Punktir ramkadagi namuna: belgilangan jumla va kichik panel.
class _DemoSelection extends StatelessWidget {
  const _DemoSelection();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final pill = TextStyle(
      fontFamily: 'Inter',
      fontSize: 13,
      height: 16 / 13,
      fontWeight: FontWeight.w600,
      color: c.bg,
    );
    return CustomPaint(
      painter: _DashedBorderPainter(color: c.border, radius: 20),
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          children: [
            Text.rich(
              TextSpan(
                children: [
                  TextSpan(text: LocaleKeys.v2reader_demo_before.tr()),
                  TextSpan(
                    text: LocaleKeys.v2reader_demo_marked.tr(),
                    style: TextStyle(
                      color: c.ink,
                      backgroundColor: const Color(0x384D7DDD),
                    ),
                  ),
                  TextSpan(text: LocaleKeys.v2reader_demo_after.tr()),
                ],
              ),
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'Tinos',
                fontSize: 17,
                height: 26 / 17,
                color: c.inkSoft,
              ),
            ),
            const SizedBox(height: 12),
            FittedBox(fit: BoxFit.scaleDown, child: _demoPill(c, pill)),
          ],
        ),
      ),
    );
  }

  Widget _demoPill(AppPalette c, TextStyle pill) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: c.ink,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            decoration: BoxDecoration(
              color: c.primaryStrong,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              LocaleKeys.v2reader_demo_quote.tr(),
              style: pill.copyWith(color: const Color(0xFFFFFFFF)),
            ),
          ),
          const SizedBox(width: 2),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            child: Text(LocaleKeys.v2reader_copy.tr(), style: pill),
          ),
          const SizedBox(width: 2),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            child: Text(LocaleKeys.v2reader_share.tr(), style: pill),
          ),
        ],
      ),
    );
  }
}

/// 1.5px punktir ramka (CSS `border: 1.5px dashed`).
class _DashedBorderPainter extends CustomPainter {
  _DashedBorderPainter({required this.color, required this.radius});

  final Color color;
  final double radius;

  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 1.5;
    final rrect = RRect.fromRectAndRadius(
      (Offset.zero & size).deflate(stroke / 2),
      Radius.circular(radius),
    );
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke;
    final path = Path()..addRRect(rrect);
    for (final metric in path.computeMetrics()) {
      var d = 0.0;
      while (d < metric.length) {
        canvas.drawPath(metric.extractPath(d, d + 4.5), paint);
        d += 4.5 + 3;
      }
    }
  }

  @override
  bool shouldRepaint(_DashedBorderPainter old) =>
      old.color != color || old.radius != radius;
}
