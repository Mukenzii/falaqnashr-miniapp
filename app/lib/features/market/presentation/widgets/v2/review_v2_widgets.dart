import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../../core/localization/locale_keys.g.dart';
import '../../../../../core/theme/app_palette.dart';
import '../../../../../core/ui/app_icon.dart';
import '../../../../../core/ui/app_surfaces.dart';
import '../../../../catalog/data/models/review_model.dart';
import '../../v2_icons.dart';
import '../admin_reply_block.dart';
import 'book_v2_atoms.dart';
import 'book_v2_sections.dart' show V2ReviewAuthorRow;

// V2Reviews: reyting xulosasi, filtr chiplari, sharh qatori.

/// Reyting xulosasi (`margin:8px 20px 0; padding:16; r20; surfaceSunken`):
/// chapda katta baho, o'ngda 5..1 taqsimot chiziqlari.
class V2RatingSummary extends StatelessWidget {
  const V2RatingSummary({
    super.key,
    required this.average,
    required this.count,
    this.distribution,
  });

  final double average;
  final int count;

  /// Yulduz → ulush (0..1). `null` — noma'lum (chiziqlar ko'rsatilmaydi).
  final Map<int, double>? distribution;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final dist = distribution;
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 8, 20, 0),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        children: [
          SizedBox(
            width: 96,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  count > 0 ? v2Rating(average) : '—',
                  style: TextStyle(
                    fontSize: 40,
                    height: 44 / 40,
                    fontWeight: FontWeight.w800,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 4),
                V2Stars(filled: average.round().clamp(0, 5)),
                const SizedBox(height: 4),
                Text(
                  LocaleKeys.v2review_ratings_n.plural(count),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: v2Cap(c, size: 12),
                ),
              ],
            ),
          ),
          const SizedBox(width: 18),
          Expanded(
            child: dist == null
                ? const SizedBox.shrink()
                : Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      for (var s = 5; s >= 1; s--) ...[
                        if (s < 5) const SizedBox(height: 5),
                        Row(
                          children: [
                            SizedBox(
                              width: 8,
                              child: Text(
                                '$s',
                                softWrap: false,
                                overflow: TextOverflow.visible,
                                style: TextStyle(
                                  fontSize: 12,
                                  color: c.inkSoft,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: AppProgressBar(
                                value: dist[s] ?? 0,
                                height: 6,
                                color: c.gold,
                                trackColor: c.track,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

/// Filtr chipi (`.chip` / `.chipOn` 40px); [star] — oldida oltin yulduz.
class V2FilterChip extends StatelessWidget {
  const V2FilterChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
    this.star = false,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final bool star;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = selected ? c.onPrimary : c.ink;
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? c.primaryStrong : c.surfaceSunken,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 40),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (star) ...[
                    AppIcon(V2Icons.star, size: 14, color: c.gold),
                    const SizedBox(width: 6),
                  ],
                  Text(
                    star ? ' $label' : label,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: fg,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Ro'yxatdagi sharh (`padding:14px 0; border-bottom outline; gap:8`).
/// O'z sharhida "Tahrirlash / O'chirish" (dizayndagi "Foydali" tugmasi
/// uslubida — `btnG` 36px, surfaceSunken).
class V2ReviewTile extends StatelessWidget {
  const V2ReviewTile({
    super.key,
    required this.review,
    this.onEdit,
    this.onDelete,
  });

  final ReviewModel review;
  final VoidCallback? onEdit;
  final VoidCallback? onDelete;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final text = review.text?.trim() ?? '';
    final children = <Widget>[
      V2ReviewAuthorRow(review: review, avatarBackground: c.surfaceSunken),
      if (review.isMyReview &&
          review.isRejected &&
          (review.moderationReason?.isNotEmpty ?? false))
        Text(
          LocaleKeys.v2review_reject_reason.tr(
            args: [review.moderationReason!],
          ),
          style: TextStyle(
            fontSize: 13,
            height: 18 / 13,
            color: c.errorStrong,
          ),
        ),
      if (text.isNotEmpty)
        Text(
          text,
          style: TextStyle(fontSize: 15, height: 21 / 15, color: c.ink),
        ),
      if (review.adminReply != null)
        AdminReplyBlock(reply: review.adminReply!, selectable: true),
      if (review.isMyReview && (onEdit != null || onDelete != null))
        Row(
          children: [
            if (onEdit != null)
              _SmallAction(
                icon: V2Icons.pencil,
                label: LocaleKeys.v2review_edit.tr(),
                onTap: onEdit!,
              ),
            if (onEdit != null && onDelete != null) const SizedBox(width: 4),
            if (onDelete != null)
              _SmallAction(
                icon: V2Icons.trash,
                label: LocaleKeys.v2review_delete.tr(),
                onTap: onDelete!,
                color: c.errorStrong,
              ),
          ],
        ),
    ];
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 14),
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: c.outline)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const SizedBox(height: 8),
            children[i],
          ],
        ],
      ),
    );
  }
}

class _SmallAction extends StatelessWidget {
  const _SmallAction({
    required this.icon,
    required this.label,
    required this.onTap,
    this.color,
  });

  final AppIconData icon;
  final String label;
  final VoidCallback onTap;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = color ?? c.inkSoft;
    return Material(
      color: c.surfaceSunken,
      shape: const StadiumBorder(),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 36),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                AppIcon(icon, size: 16, color: fg),
                const SizedBox(width: 8),
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: fg,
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
