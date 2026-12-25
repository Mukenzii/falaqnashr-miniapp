import 'package:flutter/material.dart';

import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/widgets/book_cover.dart';

/// Pleyer muqovasi (Player.dc.html): 2:3 nisbat (216x324), radius 14,
/// coverShadow (faqat light). O'lchamni maket beradi ([height]).
class ListenCoverArt extends StatelessWidget {
  const ListenCoverArt({
    super.key,
    required this.coverImagePath,
    required this.height,
  });

  final String coverImagePath;
  final double height;

  /// Kenglik / balandlik — dizayndagi 216x324.
  static const double aspect = 2 / 3;

  /// Telefondagi to'liq o'lcham balandligi.
  static const double designHeight = 324;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final width = height * aspect;
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(14),
        boxShadow: AppShadows.cover(c.isDark),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: BookCover(
          source: coverImagePath,
          width: width,
          height: height,
          radius: 0,
        ),
      ),
    );
  }
}

/// Nom (22/28 · 800), muallif (15/20 inkSoft) va bob pill'i
/// ("1-bob · 9 tadan", primarySoft). Gorizontal padding 24.
class ListenBookInfo extends StatelessWidget {
  const ListenBookInfo({
    super.key,
    required this.bookTitle,
    required this.authorName,
    this.chapterLabel,
  });

  final String bookTitle;
  final String authorName;

  /// null — pill ko'rsatilmaydi (bitta bobli kitob, preview).
  final String? chapterLabel;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            bookTitle,
            textAlign: TextAlign.center,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 22,
              height: 28 / 22,
              fontWeight: FontWeight.w800,
              color: c.ink,
            ),
          ),
          if (authorName.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              authorName,
              textAlign: TextAlign.center,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 15, height: 20 / 15, color: c.inkSoft),
            ),
          ],
          if (chapterLabel != null && chapterLabel!.isNotEmpty) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              decoration: BoxDecoration(
                color: c.primarySoft,
                borderRadius: BorderRadius.circular(AppRadius.pill),
              ),
              child: Text(
                chapterLabel!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 13,
                  height: 16 / 13,
                  fontWeight: FontWeight.w700,
                  color: c.primary,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
