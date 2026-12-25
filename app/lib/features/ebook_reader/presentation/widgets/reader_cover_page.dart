import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/widgets/book_cover.dart';
import '../v2_icons.dart';
import 'reader_theme.dart';

/// V2ReaderFirst — birinchi sahifa: muqova, nom, muallif, nashr; pastda
/// "Varaqlash uchun chapga suring →" va "Menyu uchun ekran o'rtasiga bosing".
///
/// Matn maydoni ichida chiziladi (dizaynda maydon tepasi 90px, muqova
/// 110px → 20px; pastki ko'rsatma maydon tagidan 10px yuqorida).
class ReaderCoverPage extends StatelessWidget {
  const ReaderCoverPage({
    super.key,
    required this.palette,
    required this.title,
    required this.author,
    this.coverUrl,
    this.fallbackAsset,
    this.publisherLine,
    this.vertical = false,
  });

  final ReaderPalette palette;
  final String title;
  final String author;
  final String? coverUrl;

  /// Demo rejim muqovasi (asset).
  final String? fallbackAsset;

  /// "Falaq Nashr, 2024" — nashr yili ma'lum bo'lsa.
  final String? publisherLine;

  /// "Lenta" rejimi — yuqoriga surish ko'rsatmasi.
  final bool vertical;

  static const double _coverW = 190;
  static const double _coverH = 285;

  @override
  Widget build(BuildContext context) {
    final p = palette;
    return LayoutBuilder(
      builder: (context, c) {
        // Kichik ekranda muqova kichrayadi (matn va ko'rsatma sig'sin).
        const reserved = 20 + 28 + 34 + 10 + 18 + 40 + 8 + 16 + 10 + 24;
        final extra = publisherLine == null ? 0 : 14 + 16;
        final coverH = (c.maxHeight - reserved - extra).clamp(120.0, _coverH);
        final coverW = coverH * _coverW / _coverH;

        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          child: Column(
            children: [
              const SizedBox(height: 20),
              Container(
                width: coverW,
                height: coverH,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(12),
                  boxShadow: p.barShadow,
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: _cover(coverW, coverH),
                ),
              ),
              const SizedBox(height: 28),
              Text(
                title,
                textAlign: TextAlign.center,
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontFamily: 'Tinos',
                  fontSize: 28,
                  height: 34 / 28,
                  fontWeight: FontWeight.w700,
                  color: p.ink,
                ),
              ),
              if (author.isNotEmpty) ...[
                const SizedBox(height: 10),
                Text(
                  author,
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 15,
                    height: 18 / 15,
                    color: p.soft,
                  ),
                ),
              ],
              if (publisherLine != null) ...[
                const SizedBox(height: 14),
                Text(
                  publisherLine!,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 12,
                    height: 16 / 12,
                    color: p.soft,
                  ),
                ),
              ],
              const Spacer(),
              _SwipeHint(palette: p, vertical: vertical),
              const SizedBox(height: 8),
              Text(
                LocaleKeys.v2reader_tap_hint.tr(),
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 12,
                  height: 16 / 12,
                  color: p.soft,
                ),
              ),
              const SizedBox(height: 10),
            ],
          ),
        );
      },
    );
  }

  Widget _cover(double w, double h) {
    final url = coverUrl;
    if (url != null && url.isNotEmpty) {
      return BookCover(source: url, width: w, height: h, radius: 0);
    }
    if (fallbackAsset != null) {
      return Image.asset(
        fallbackAsset!,
        width: w,
        height: h,
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => _placeholder(),
      );
    }
    return _placeholder();
  }

  Widget _placeholder() => ColoredBox(
    color: palette.chip,
    child: Center(child: AppIcon(AppIcons.book, size: 40, color: palette.soft)),
  );
}

class _SwipeHint extends StatelessWidget {
  const _SwipeHint({required this.palette, required this.vertical});

  final ReaderPalette palette;
  final bool vertical;

  @override
  Widget build(BuildContext context) {
    final p = palette;
    return Container(
      constraints: const BoxConstraints(minHeight: 40),
      padding: const EdgeInsets.symmetric(horizontal: 16),
      decoration: BoxDecoration(
        color: p.chip,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Flexible(
            child: Text(
              vertical
                  ? LocaleKeys.v2reader_swipe_hint_up.tr()
                  : LocaleKeys.v2reader_swipe_hint.tr(),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 14,
                height: 20 / 14,
                fontWeight: FontWeight.w600,
                color: p.primary,
              ),
            ),
          ),
          const SizedBox(width: 8),
          AppIcon(
            vertical ? ReaderIcons.arrowUp : ReaderIcons.arrowRight,
            size: 18,
            color: p.primary,
          ),
        ],
      ),
    );
  }
}
