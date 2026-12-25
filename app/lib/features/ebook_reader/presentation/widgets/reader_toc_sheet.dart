import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../library/data/models/library_models.dart';
import '../../data/highlight_service.dart';
import '../../domain/highlight_category.dart';
import '../v2_icons.dart';
import 'highlight_actions_sheet.dart';
import 'reader_atoms.dart';
import 'reader_theme.dart';

/// Mundarijadagi bob (sahifasi joriy sahifalashdan hisoblangan).
@immutable
class ReaderTocChapter {
  const ReaderTocChapter({
    required this.title,
    required this.page,
    required this.done,
    required this.current,
  });

  final String title;

  /// 1-based (muqova = 1).
  final int page;
  final bool done;
  final bool current;
}

enum ReaderSheetTab { contents, quotes, bookmarks }

/// Sheet uchun ma'lumot va amallar (reader holati bilan bog'lanadi).
class ReaderSheetData {
  const ReaderSheetData({
    required this.palette,
    required this.bookTitle,
    required this.percent,
    required this.currentPage,
    required this.chapters,
    required this.chapterOfPage,
    required this.onJumpPage,
    this.highlights,
    this.bookId,
    this.pageOfHighlight,
    this.onOpenHighlight,
    this.onShareHighlight,
    this.onHighlightMore,
    this.bookmarks,
    this.onAddBookmark,
    this.onDeleteBookmark,
  });

  final ReaderPalette palette;
  final String bookTitle;
  final int percent;
  final int currentPage;
  final List<ReaderTocChapter> chapters;
  final String? Function(int page) chapterOfPage;
  final void Function(int page) onJumpPage;

  /// null — "Iqtiboslar" tabi yo'q (preview/demo).
  final HighlightService? highlights;
  final String? bookId;
  final int? Function(ReaderHighlight h)? pageOfHighlight;
  final void Function(ReaderHighlight h)? onOpenHighlight;
  final void Function(ReaderHighlight h)? onShareHighlight;
  final void Function(ReaderHighlight h)? onHighlightMore;

  /// null — "Xatcho'plar" tabi yo'q. Qiymat null — yuklanmoqda.
  final ValueListenable<List<BookmarkModel>?>? bookmarks;
  final Future<bool> Function(String note)? onAddBookmark;
  final Future<bool> Function(BookmarkModel b)? onDeleteBookmark;

  bool get hasQuotes => highlights != null && bookId != null;
  bool get hasBookmarks => bookmarks != null;
}

/// V2ReaderToc (ReaderSheets) + V2Bookmarks (Bookmarks): "Mundarija |
/// Iqtiboslar | Xatcho'plar" tablari bitta oynada.
Future<void> showReaderTocSheet(
  BuildContext context, {
  required ReaderSheetData data,
  ReaderSheetTab initialTab = ReaderSheetTab.contents,
}) {
  return showReaderSheet<void>(
    context,
    palette: data.palette,
    builder: (_) => _ReaderTocSheet(data: data, initialTab: initialTab),
  );
}

class _ReaderTocSheet extends StatefulWidget {
  const _ReaderTocSheet({required this.data, required this.initialTab});

  final ReaderSheetData data;
  final ReaderSheetTab initialTab;

  @override
  State<_ReaderTocSheet> createState() => _ReaderTocSheetState();
}

class _ReaderTocSheetState extends State<_ReaderTocSheet> {
  late ReaderSheetTab _tab;

  List<ReaderSheetTab> get _tabs => [
    ReaderSheetTab.contents,
    if (widget.data.hasQuotes) ReaderSheetTab.quotes,
    if (widget.data.hasBookmarks) ReaderSheetTab.bookmarks,
  ];

  @override
  void initState() {
    super.initState();
    _tab = _tabs.contains(widget.initialTab)
        ? widget.initialTab
        : ReaderSheetTab.contents;
  }

  String _tabLabel(ReaderSheetTab t) => switch (t) {
    ReaderSheetTab.contents => LocaleKeys.v2reader_tab_contents.tr(),
    ReaderSheetTab.quotes => LocaleKeys.v2reader_tab_quotes.tr(),
    ReaderSheetTab.bookmarks => LocaleKeys.v2reader_tab_bookmarks.tr(),
  };

  @override
  Widget build(BuildContext context) {
    final p = widget.data.palette;
    final keyboard = MediaQuery.viewInsetsOf(context).bottom;
    // Dizayn: Mundarija/Iqtiboslar 650, Xatcho'plar 560.
    final designH = _tab == ReaderSheetTab.bookmarks ? 560.0 : 650.0;
    final maxH =
        MediaQuery.sizeOf(context).height -
        keyboard -
        MediaQuery.viewPaddingOf(context).top -
        8;
    final height = math.min(designH, maxH);
    final gap = _tab == ReaderSheetTab.bookmarks ? 16.0 : 14.0;

    return Padding(
      padding: EdgeInsets.only(bottom: keyboard),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOutCubic,
        height: height,
        padding: const EdgeInsets.only(top: 10),
        decoration: BoxDecoration(
          color: p.bar,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
          border: Border(top: BorderSide(color: p.line)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ReaderGrab(color: p.line),
            SizedBox(height: gap),
            if (_tabs.length > 1) ...[
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: ReaderSegmented<ReaderSheetTab>(
                  values: _tabs,
                  selected: _tab,
                  background: p.chip,
                  selectedBackground: p.sel,
                  selectedShadow: p.selShadow,
                  minHeight: 40,
                  onChanged: (t) {
                    FocusScope.of(context).unfocus();
                    setState(() => _tab = t);
                  },
                  itemBuilder: (t, sel) => Text(
                    _tabLabel(t),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: 'Inter',
                      fontSize: 14,
                      height: 20 / 14,
                      fontWeight: FontWeight.w600,
                      color: sel ? p.ink : p.soft,
                    ),
                  ),
                ),
              ),
              SizedBox(height: gap),
            ],
            Expanded(
              child: switch (_tab) {
                ReaderSheetTab.contents => _ContentsTab(data: widget.data),
                ReaderSheetTab.quotes => _QuotesTab(data: widget.data),
                ReaderSheetTab.bookmarks => _BookmarksTab(data: widget.data),
              },
            ),
          ],
        ),
      ),
    );
  }
}

// ── Mundarija ──────────────────────────────────────────────────────────────

class _ContentsTab extends StatefulWidget {
  const _ContentsTab({required this.data});

  final ReaderSheetData data;

  @override
  State<_ContentsTab> createState() => _ContentsTabState();
}

class _ContentsTabState extends State<_ContentsTab> {
  static const double _rowH = 52;
  late final ScrollController _scroll;

  @override
  void initState() {
    super.initState();
    final i = widget.data.chapters.indexWhere((c) => c.current);
    _scroll = ScrollController(
      initialScrollOffset: math.max(0, (i - 2) * _rowH),
    );
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final d = widget.data;
    final bottom = ReaderInsets.bottom(context, 28);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Expanded(
                child: Text(
                  d.bookTitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 16,
                    height: 20 / 16,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Text(
                LocaleKeys.v2reader_read_percent.tr(
                  namedArgs: {'percent': '${d.percent}'},
                ),
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 13,
                  height: 16 / 13,
                  color: c.inkSoft,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Expanded(
          child: d.chapters.isEmpty
              ? Padding(
                  padding: EdgeInsets.fromLTRB(32, 0, 32, bottom + 40),
                  child: Center(
                    child: Text(
                      LocaleKeys.v2reader_toc_empty.tr(),
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 15,
                        height: 22 / 15,
                        color: c.inkSoft,
                      ),
                    ),
                  ),
                )
              : ListView.builder(
                  controller: _scroll,
                  padding: EdgeInsets.fromLTRB(12, 0, 12, bottom),
                  itemExtent: _rowH,
                  itemCount: d.chapters.length,
                  itemBuilder: (context, i) => _ChapterRow(
                    chapter: d.chapters[i],
                    onTap: () {
                      Navigator.of(context).pop();
                      d.onJumpPage(d.chapters[i].page);
                    },
                  ),
                ),
        ),
      ],
    );
  }
}

class _ChapterRow extends StatelessWidget {
  const _ChapterRow({required this.chapter, required this.onTap});

  final ReaderTocChapter chapter;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final ch = chapter;
    final Widget leading;
    if (ch.current) {
      leading = AppIcon(ReaderIcons.bookOpenFilled, size: 18, color: c.primary);
    } else if (ch.done) {
      leading = Semantics(
        label: LocaleKeys.v2reader_read_done.tr(),
        child: AppIcon(
          AppIcons.check,
          size: 18,
          strokeWidth: 2.4,
          color: c.successStrong,
        ),
      );
    } else {
      leading = Container(
        width: 6,
        height: 6,
        decoration: BoxDecoration(color: c.border, shape: BoxShape.circle),
      );
    }
    return ReaderTap(
      radius: 14,
      color: ch.current ? c.primarySoft : Colors.transparent,
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12),
        child: Row(
          children: [
            SizedBox(width: 24, child: Center(child: leading)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    ch.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: 'Inter',
                      fontSize: 15,
                      height: 20 / 15,
                      fontWeight: ch.current
                          ? FontWeight.w700
                          : FontWeight.w500,
                      color: ch.done && !ch.current ? c.inkSoft : c.ink,
                    ),
                  ),
                  if (ch.current)
                    Text(
                      LocaleKeys.v2reader_now_at_page.tr(
                        namedArgs: {'page': '${ch.page}'},
                      ),
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 12,
                        height: 16 / 12,
                        fontWeight: FontWeight.w600,
                        color: c.primary,
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Text(
              '${ch.page}',
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 13,
                height: 16 / 13,
                color: c.inkSoft,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Iqtiboslar ─────────────────────────────────────────────────────────────

class _QuotesTab extends StatefulWidget {
  const _QuotesTab({required this.data});

  final ReaderSheetData data;

  @override
  State<_QuotesTab> createState() => _QuotesTabState();
}

class _QuotesTabState extends State<_QuotesTab> {
  /// null — barchasi.
  int? _category;

  @override
  Widget build(BuildContext context) {
    final d = widget.data;
    return ValueListenableBuilder<int>(
      valueListenable: d.highlights!.revision,
      builder: (context, _, _) {
        final all = d.highlights!.forBook(d.bookId!);
        if (all.isEmpty) return const ReaderQuotesEmpty();
        final counts = List<int>.filled(HighlightCategory.all.length, 0);
        for (final h in all) {
          counts[h.colorIndex.clamp(0, counts.length - 1)]++;
        }
        final cat = _category;
        final list = cat == null
            ? all
            : all
                  .where((h) => h.colorIndex.clamp(0, counts.length - 1) == cat)
                  .toList();
        final bottom = ReaderInsets.bottom(context, 28);
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SizedBox(
              height: 36,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 20),
                children: [
                  _FilterChip(
                    label: LocaleKeys.v2reader_all_count.tr(
                      namedArgs: {'n': '${all.length}'},
                    ),
                    selected: cat == null,
                    onTap: () => setState(() => _category = null),
                  ),
                  for (var i = 0; i < HighlightCategory.all.length; i++)
                    if (counts[i] > 0) ...[
                      const SizedBox(width: 8),
                      _FilterChip(
                        label: LocaleKeys.v2reader_category_count.tr(
                          namedArgs: {
                            'name': HighlightCategory.all[i].labelKey.tr(),
                            'n': '${counts[i]}',
                          },
                        ),
                        dot: HighlightCategory.all[i].color,
                        selected: cat == i,
                        onTap: () =>
                            setState(() => _category = cat == i ? null : i),
                      ),
                    ],
                ],
              ),
            ),
            const SizedBox(height: 14),
            Expanded(
              child: ListView.separated(
                padding: EdgeInsets.fromLTRB(20, 0, 20, bottom),
                itemCount: list.length,
                separatorBuilder: (_, _) => const SizedBox(height: 12),
                itemBuilder: (context, i) {
                  final h = list[i];
                  final page = d.pageOfHighlight?.call(h);
                  final date = readerRelativeDate(
                    context,
                    h.createdAt,
                  ).toLowerCase();
                  final meta = page == null || page < 1
                      ? date
                      : LocaleKeys.v2reader_page_meta.tr(
                          namedArgs: {'page': '$page', 'date': date},
                        );
                  return _SheetQuoteCard(
                    highlight: h,
                    meta: meta,
                    onTap: () {
                      Navigator.of(context).pop();
                      d.onOpenHighlight?.call(h);
                    },
                    onShare: () {
                      Navigator.of(context).pop();
                      d.onShareHighlight?.call(h);
                    },
                    onMore: () {
                      Navigator.of(context).pop();
                      d.onHighlightMore?.call(h);
                    },
                  );
                },
              ),
            ),
          ],
        );
      },
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    required this.label,
    required this.selected,
    required this.onTap,
    this.dot,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final Color? dot;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? c.ink : c.surfaceSunken,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Container(
            constraints: const BoxConstraints(minHeight: 36),
            padding: EdgeInsets.symmetric(horizontal: dot == null ? 14 : 12),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (dot != null) ...[
                  Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                      color: dot,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 6),
                ],
                Text(
                  label,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 13,
                    height: 16 / 13,
                    fontWeight: FontWeight.w600,
                    color: selected ? c.bg : c.ink,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// ReaderSheets iqtibos kartasi: turkum belgisi, Tinos 17/25 matn, meta,
/// ulashish va "ko'proq".
class _SheetQuoteCard extends StatelessWidget {
  const _SheetQuoteCard({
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
    return ReaderTap(
      radius: 20,
      color: c.surfaceSunken,
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.fromLTRB(6, 3, 10, 3),
              decoration: BoxDecoration(
                color: cat.color,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  AppIcon(cat.icon, size: 14, strokeWidth: 2.2, color: cat.fg),
                  const SizedBox(width: 6),
                  Text(
                    cat.labelKey.tr(),
                    style: TextStyle(
                      fontFamily: 'Inter',
                      fontSize: 12,
                      height: 16 / 12,
                      fontWeight: FontWeight.w700,
                      color: cat.fg,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            Text(
              highlight.text,
              maxLines: 8,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontFamily: 'Tinos',
                fontSize: 17,
                height: 25 / 17,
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
                      height: 16 / 12,
                      color: c.inkSoft,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                ReaderIconButton(
                  icon: AppIcons.share,
                  color: c.inkSoft,
                  size: 40,
                  iconSize: 18,
                  tooltip: LocaleKeys.v2reader_share.tr(),
                  onTap: onShare,
                ),
                const SizedBox(width: 2),
                ReaderIconButton(
                  icon: ReaderIcons.moreDots,
                  color: c.inkSoft,
                  size: 40,
                  iconSize: 18,
                  strokeWidth: 3,
                  tooltip: LocaleKeys.v2reader_more.tr(),
                  onTap: onMore,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// ReaderSheets bo'sh holati: maskot (accentSoft doira), "Hali iqtibos
/// yo'q", tushuntirish va 5 turkum.
class ReaderQuotesEmpty extends StatelessWidget {
  const ReaderQuotesEmpty({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(32, 0, 32, 60),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 140,
              height: 140,
              clipBehavior: Clip.antiAlias,
              alignment: Alignment.bottomCenter,
              decoration: BoxDecoration(
                color: c.accentSoft,
                shape: BoxShape.circle,
              ),
              child: Image.asset(
                'assets/images/mascots/mascot1.png',
                width: 118,
                height: 134,
                fit: BoxFit.contain,
                alignment: Alignment.bottomCenter,
                cacheWidth: 354,
              ),
            ),
            const SizedBox(height: 18),
            Text(
              LocaleKeys.v2reader_quotes_empty_title.tr(),
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 20,
                height: 26 / 20,
                fontWeight: FontWeight.w700,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              LocaleKeys.v2reader_quotes_empty_body.tr(),
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 15,
                height: 22 / 15,
                color: c.inkSoft,
              ),
            ),
            const SizedBox(height: 18),
            Wrap(
              alignment: WrapAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final cat in HighlightCategory.all)
                  HighlightCategoryPill(category: cat),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

// ── Xatcho'plar (V2Bookmarks) ──────────────────────────────────────────────

class _BookmarksTab extends StatefulWidget {
  const _BookmarksTab({required this.data});

  final ReaderSheetData data;

  @override
  State<_BookmarksTab> createState() => _BookmarksTabState();
}

class _BookmarksTabState extends State<_BookmarksTab> {
  final TextEditingController _note = TextEditingController();
  bool _saving = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final add = widget.data.onAddBookmark;
    if (_saving || add == null) return;
    setState(() => _saving = true);
    final ok = await add(_note.text);
    if (!mounted) return;
    setState(() => _saving = false);
    if (ok) {
      _note.clear();
      FocusScope.of(context).unfocus();
      AppToast.showSuccess(
        context,
        message: LocaleKeys.v2reader_bookmark_saved.tr(),
      );
    }
  }

  Future<void> _delete(BookmarkModel b) async {
    final del = widget.data.onDeleteBookmark;
    if (del == null) return;
    final ok = await del(b);
    if (!mounted || !ok) return;
    AppToast.showWarning(
      context,
      message: LocaleKeys.v2reader_bookmark_deleted.tr(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.data;
    final p = d.palette;
    final chapter = d.chapterOfPage(d.currentPage);
    final place = chapter == null
        ? LocaleKeys.v2reader_current_place.tr(
            namedArgs: {'page': '${d.currentPage}'},
          )
        : LocaleKeys.v2reader_current_place_chapter.tr(
            namedArgs: {'page': '${d.currentPage}', 'chapter': chapter},
          );
    final bottom = ReaderInsets.bottom(context, 28);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          margin: const EdgeInsets.symmetric(horizontal: 20),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: p.chip,
            borderRadius: BorderRadius.circular(18),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  AppIcon(ReaderIcons.bookOpen, size: 16, color: p.soft),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      place,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 13,
                        height: 16 / 13,
                        fontWeight: FontWeight.w600,
                        color: p.soft,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _note,
                      textInputAction: TextInputAction.done,
                      onSubmitted: (_) => _save(),
                      maxLength: 200,
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 15,
                        height: 20 / 15,
                        color: p.ink,
                      ),
                      cursorColor: p.primary,
                      decoration: InputDecoration(
                        counterText: '',
                        isDense: true,
                        hintText: LocaleKeys.v2reader_note_hint.tr(),
                        hintStyle: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 15,
                          color: p.soft,
                        ),
                        filled: true,
                        fillColor: p.bg,
                        constraints: const BoxConstraints(minHeight: 48),
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 14,
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(color: p.line),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                          borderSide: BorderSide(color: p.primary, width: 1.5),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Material(
                    color: const Color(0xFF3A69CC),
                    borderRadius: BorderRadius.circular(12),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: _saving ? null : _save,
                      child: Container(
                        constraints: const BoxConstraints(minHeight: 48),
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        alignment: Alignment.center,
                        child: _saving
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Color(0xFFFFFFFF),
                                ),
                              )
                            : Text(
                                LocaleKeys.v2reader_save.tr(),
                                style: const TextStyle(
                                  fontFamily: 'Inter',
                                  fontSize: 15,
                                  height: 20 / 15,
                                  fontWeight: FontWeight.w600,
                                  color: Color(0xFFFFFFFF),
                                ),
                              ),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        Expanded(
          child: ValueListenableBuilder<List<BookmarkModel>?>(
            valueListenable: d.bookmarks!,
            builder: (context, list, _) {
              if (list == null) {
                return Center(
                  child: CircularProgressIndicator(color: p.primary),
                );
              }
              if (list.isEmpty) {
                return Padding(
                  padding: EdgeInsets.only(bottom: bottom + 24),
                  child: Center(
                    child: Text(
                      LocaleKeys.v2reader_bookmarks_empty.tr(),
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 15,
                        height: 22 / 15,
                        color: p.soft,
                      ),
                    ),
                  ),
                );
              }
              return ListView.builder(
                padding: EdgeInsets.fromLTRB(8, 0, 8, bottom),
                itemCount: list.length,
                itemBuilder: (context, i) => ReaderBookmarkRow(
                  bookmark: list[i],
                  title: LocaleKeys.v2reader_page_n.tr(
                    namedArgs: {'page': '${list[i].position}'},
                  ),
                  subtitle: readerBookmarkSubtitle(
                    context,
                    list[i],
                    d.chapterOfPage(list[i].position),
                  ),
                  ink: p.ink,
                  soft: p.soft,
                  accent: p.primary,
                  onTap: () {
                    Navigator.of(context).pop();
                    d.onJumpPage(list[i].position);
                  },
                  onDelete: () => _delete(list[i]),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

/// "Muqaddima · bugun" yoki izoh bo'lsa "2-bob · «izoh»".
String readerBookmarkSubtitle(
  BuildContext context,
  BookmarkModel b,
  String? chapter,
) {
  final note = (b.note ?? '').trim();
  final tail = note.isNotEmpty
      ? '«$note»'
      : readerRelativeDate(context, b.createdAt).toLowerCase();
  if (chapter == null || chapter.isEmpty) return tail;
  if (tail.isEmpty) return chapter;
  return '$chapter · $tail';
}

/// Xatcho'p qatori (Bookmarks.dc.html): 🔖 · sahifa + izoh/sana · o'chirish.
class ReaderBookmarkRow extends StatelessWidget {
  const ReaderBookmarkRow({
    super.key,
    required this.bookmark,
    required this.title,
    required this.subtitle,
    required this.ink,
    required this.soft,
    required this.accent,
    required this.onTap,
    required this.onDelete,
  });

  final BookmarkModel bookmark;
  final String title;
  final String subtitle;
  final Color ink;
  final Color soft;
  final Color accent;
  final VoidCallback onTap;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    return ReaderTap(
      radius: 14,
      onTap: onTap,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 64),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 6, 4, 6),
          child: Row(
            children: [
              AppIcon(AppIcons.bookmarkFilled, size: 22, color: accent),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 15,
                        height: 20 / 15,
                        fontWeight: FontWeight.w700,
                        color: ink,
                      ),
                    ),
                    if (subtitle.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        subtitle,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 13,
                          height: 18 / 13,
                          color: soft,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 12),
              ReaderIconButton(
                icon: AppIcons.trash,
                color: soft,
                iconSize: 20,
                tooltip: LocaleKeys.v2reader_delete.tr(),
                onTap: onDelete,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
