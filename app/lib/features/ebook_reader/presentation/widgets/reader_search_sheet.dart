import 'dart:async';
import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/ui/app_icon.dart';
import 'highlight_actions_sheet.dart';
import 'reader_atoms.dart';
import 'reader_theme.dart';

/// Qidiruv natijasi: sahifa (1-based) va atrofidagi parcha.
@immutable
class ReaderSearchHit {
  const ReaderSearchHit({
    required this.page,
    required this.before,
    required this.match,
    required this.after,
  });

  final int page;
  final String before;
  final String match;
  final String after;
}

/// Kitob ichidan qidiruv (V2ReaderBars "Qidirish"). [pages] — sahifa matnlari
/// (indeks 0 → [firstPage]). Tanlangan natija sahifasi qaytariladi.
Future<int?> showReaderSearchSheet(
  BuildContext context, {
  required ReaderPalette palette,
  required List<String> pages,
  required int firstPage,
}) {
  return showReaderSheet<int>(
    context,
    palette: palette,
    builder: (_) =>
        _SearchSheet(palette: palette, pages: pages, firstPage: firstPage),
  );
}

/// Apostrof turlari va katta-kichik harf farqisiz solishtirish uchun.
String _norm(String s) => s.toLowerCase().replaceAll(RegExp('[ʻʼ‘’`´]'), "'");

class _SearchSheet extends StatefulWidget {
  const _SearchSheet({
    required this.palette,
    required this.pages,
    required this.firstPage,
  });

  final ReaderPalette palette;
  final List<String> pages;
  final int firstPage;

  @override
  State<_SearchSheet> createState() => _SearchSheetState();
}

class _SearchSheetState extends State<_SearchSheet> {
  static const int _maxHits = 200;
  final TextEditingController _query = TextEditingController();
  Timer? _debounce;
  late final List<String> _normPages = [for (final p in widget.pages) _norm(p)];
  List<ReaderSearchHit>? _hits;

  @override
  void dispose() {
    _debounce?.cancel();
    _query.dispose();
    super.dispose();
  }

  void _onChanged(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), _run);
  }

  void _run() {
    final q = _norm(_query.text.trim());
    if (q.length < 2) {
      setState(() => _hits = null);
      return;
    }
    final hits = <ReaderSearchHit>[];
    for (var i = 0; i < _normPages.length && hits.length < _maxHits; i++) {
      final hay = _normPages[i];
      var from = 0;
      while (hits.length < _maxHits) {
        final at = hay.indexOf(q, from);
        if (at < 0) break;
        final raw = widget.pages[i];
        // Kichik harfga o'tkazish kamdan-kam uzunlikni o'zgartiradi — chegara.
        if (at >= raw.length) break;
        final mEnd = math.min(raw.length, at + q.length);
        final s = math.max(0, at - 40);
        final e = math.min(raw.length, mEnd + 60);
        hits.add(
          ReaderSearchHit(
            page: widget.firstPage + i,
            before:
                (s > 0 ? '…' : '') +
                raw.substring(s, at).replaceAll('\n', ' ').trimLeft(),
            match: raw.substring(at, mEnd),
            after:
                raw.substring(mEnd, e).replaceAll('\n', ' ') +
                (e < raw.length ? '…' : ''),
          ),
        );
        from = at + q.length;
      }
    }
    setState(() => _hits = hits);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.palette;
    final size = MediaQuery.sizeOf(context);
    final insets = MediaQuery.viewInsetsOf(context);
    final viewPadding = MediaQuery.viewPaddingOf(context);
    final height = math.min(
      650.0,
      size.height - insets.bottom - viewPadding.top - 8,
    );
    final hits = _hits;
    return Padding(
      padding: EdgeInsets.only(bottom: insets.bottom),
      child: Container(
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
            const SizedBox(height: 16),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: TextField(
                controller: _query,
                autofocus: true,
                textInputAction: TextInputAction.search,
                onChanged: _onChanged,
                onSubmitted: (_) => _run(),
                cursorColor: p.primary,
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 15,
                  height: 20 / 15,
                  color: p.ink,
                ),
                decoration: InputDecoration(
                  isDense: true,
                  hintText: LocaleKeys.v2reader_search_hint.tr(),
                  hintStyle: TextStyle(fontSize: 15, color: p.soft),
                  prefixIcon: Padding(
                    padding: const EdgeInsets.only(left: 14, right: 10),
                    child: AppIcon(AppIcons.search, size: 20, color: p.soft),
                  ),
                  prefixIconConstraints: const BoxConstraints(minHeight: 48),
                  filled: true,
                  fillColor: p.chip,
                  contentPadding: const EdgeInsets.symmetric(vertical: 14),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(14),
                    borderSide: BorderSide.none,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 12),
            if (hits != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
                child: Text(
                  hits.isEmpty
                      ? LocaleKeys.v2reader_search_empty.tr()
                      : LocaleKeys.v2reader_search_results.tr(
                          namedArgs: {'n': '${hits.length}'},
                        ),
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 13,
                    height: 16 / 13,
                    fontWeight: FontWeight.w600,
                    color: p.soft,
                  ),
                ),
              ),
            Expanded(
              child: ListView.builder(
                padding: EdgeInsets.fromLTRB(
                  8,
                  0,
                  8,
                  ReaderInsets.bottom(context, 28),
                ),
                itemCount: hits?.length ?? 0,
                itemBuilder: (context, i) {
                  final h = hits![i];
                  return ReaderTap(
                    radius: 14,
                    onTap: () => Navigator.of(context).pop(h.page),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Text.rich(
                              TextSpan(
                                children: [
                                  TextSpan(text: h.before),
                                  TextSpan(
                                    text: h.match,
                                    style: TextStyle(
                                      fontWeight: FontWeight.w700,
                                      color: p.ink,
                                      backgroundColor: p.selection,
                                    ),
                                  ),
                                  TextSpan(text: h.after),
                                ],
                              ),
                              maxLines: 3,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontFamily: 'Tinos',
                                fontSize: 15,
                                height: 22 / 15,
                                color: p.soft,
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Text(
                            '${h.page}',
                            style: TextStyle(
                              fontFamily: 'Inter',
                              fontSize: 13,
                              height: 22 / 13,
                              color: p.soft,
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
