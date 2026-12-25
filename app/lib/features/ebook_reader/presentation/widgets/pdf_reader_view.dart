import 'dart:typed_data';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:pdfx/pdfx.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/widgets/guest_login_sheet.dart';
import '../../../../injection_container.dart';
import '../../../../core/ui/app_button.dart';
import '../v2_icons.dart';
import 'reader_atoms.dart';
import 'reader_theme.dart';

/// Renders a decrypted PDF (memory bytes — never written to disk, doc §8)
/// with swipe pagination, page counter and the "The End" review prompt.
class PdfReaderView extends StatefulWidget {
  final Uint8List pdfBytes;
  final String? bookId;
  final bool isPreview;
  final String? title;
  final String? author;
  final ReaderPalette palette;

  /// Resume foizi (0–100) — hujjat ochilganda mos sahifaga o'tadi.
  final double? resumePercent;

  /// Sahifa o'zgarganda chaqiriladi (joriy sahifa, jami sahifa).
  final void Function(int page, int totalPages)? onProgress;

  const PdfReaderView({
    super.key,
    required this.pdfBytes,
    required this.palette,
    this.bookId,
    this.isPreview = false,
    this.title,
    this.author,
    this.resumePercent,
    this.onProgress,
  });

  @override
  State<PdfReaderView> createState() => _PdfReaderViewState();
}

class _PdfReaderViewState extends State<PdfReaderView> {
  late final PdfController _controller;
  int _currentPage = 1;
  int _totalPages = 0;
  bool _ready = false; // resume jump tugaguncha progress yubormaymiz

  @override
  void initState() {
    super.initState();
    _controller = PdfController(
      document: PdfDocument.openData(widget.pdfBytes),
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  bool get _isOnLastPage => _totalPages > 0 && _currentPage >= _totalPages;

  @override
  Widget build(BuildContext context) {
    final p = widget.palette;
    final top = ReaderInsets.top(context, 50);
    final bottom = ReaderInsets.bottom(context, 28);
    final showReview =
        _isOnLastPage && !widget.isPreview && widget.bookId != null;

    return Stack(
      children: [
        // ── PDF sahifalari ───────────────────────────────────────────────────
        Padding(
          padding: EdgeInsets.only(top: top + 44 + 8, bottom: bottom + 52),
          child: PdfView(
            controller: _controller,
            scrollDirection: Axis.horizontal,
            backgroundDecoration: BoxDecoration(color: p.bg),
            onDocumentLoaded: (document) {
              if (!mounted) return;
              setState(() => _totalPages = document.pagesCount);
              // Saqlangan progressdan davom ettirish.
              final rp = widget.resumePercent;
              if (rp != null && _totalPages > 0) {
                final target = ((rp / 100) * _totalPages).round().clamp(
                  1,
                  _totalPages,
                );
                if (target > 1) _controller.jumpToPage(target);
              }
              _ready = true; // shundan keyin progress yuborish mumkin
            },
            onPageChanged: (page) {
              if (!mounted) return;
              setState(() => _currentPage = page);
              if (_ready) widget.onProgress?.call(page, _totalPages);
            },
          ),
        ),

        // ── Tepa panel: orqaga + nom/muallif (V2ReaderBars uslubida) ─────────
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: Container(
            padding: EdgeInsets.fromLTRB(8, top, 8, 8),
            decoration: BoxDecoration(
              color: p.bar,
              border: Border(bottom: BorderSide(color: p.line)),
            ),
            child: Row(
              children: [
                ReaderIconButton(
                  icon: ReaderIcons.back,
                  color: p.ink,
                  tooltip: LocaleKeys.v2reader_back.tr(),
                  onTap: () => Navigator.of(context).maybePop(),
                ),
                const SizedBox(width: 2),
                Expanded(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.title ?? '',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 15,
                          height: 20 / 15,
                          fontWeight: FontWeight.w700,
                          color: p.ink,
                        ),
                      ),
                      if ((widget.author ?? '').isNotEmpty)
                        Text(
                          widget.author!,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: 'Inter',
                            fontSize: 12,
                            height: 16 / 12,
                            color: p.soft,
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 46),
              ],
            ),
          ),
        ),

        // ── Pastda: sahifa hisoblagichi yoki "Sharh qoldirish" ───────────────
        Positioned(
          bottom: 0,
          left: 0,
          right: 0,
          child: Container(
            color: p.bg,
            padding: EdgeInsets.fromLTRB(20, 8, 20, bottom),
            alignment: Alignment.center,
            child: showReview
                ? ReaderChromeTheme(
                    palette: p,
                    child: AppButton(
                      label: LocaleKeys.review_leave_review.tr(),
                      onPressed: () {
                        // Mehmon sharh yoza olmaydi (server 401) — avval kirish.
                        final authed =
                            sl<AuthHiveService>()
                                .getAccessToken()
                                ?.isNotEmpty ==
                            true;
                        if (!authed) {
                          showGuestLoginSheet(context);
                          return;
                        }
                        context.push(
                          AppRoutes.reviewWrite,
                          extra: widget.bookId,
                        );
                      },
                    ),
                  )
                : Text(
                    _totalPages > 0 ? '$_currentPage / $_totalPages' : '',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontFamily: 'Inter',
                      fontSize: 12,
                      height: 16 / 12,
                      color: p.soft,
                    ),
                  ),
          ),
        ),
      ],
    );
  }
}
