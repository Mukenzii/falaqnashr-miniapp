import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../catalog/data/models/review_model.dart';
import '../v2_icons.dart';

/// Sharh ostidagi nashriyot javobi — "Admin javobi" (v2: primarySoft, r14).
///
/// Sarlavha + sana, ostida javob matni. [selectable] — matnni nusxalash.
class AdminReplyBlock extends StatelessWidget {
  final AdminReplyModel reply;
  final bool selectable;

  const AdminReplyBlock({
    super.key,
    required this.reply,
    this.selectable = false,
  });

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final textStyle = TextStyle(
      fontSize: 14,
      height: 20 / 14,
      fontWeight: FontWeight.w400,
      color: c.ink,
    );
    final date = reply.createdAt == null
        ? ''
        : DateFormat('dd.MM.yyyy').format(reply.createdAt!.toLocal());

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
      decoration: BoxDecoration(
        color: c.primarySoft,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              AppIcon(V2Icons.reply, size: 16, color: c.primary),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  LocaleKeys.review_admin_reply_title.tr(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: c.primary,
                  ),
                ),
              ),
              if (date.isNotEmpty)
                Text(
                  date,
                  style: TextStyle(
                    fontSize: 12,
                    height: 18 / 12,
                    color: c.inkSoft,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 6),
          selectable
              ? SelectableText(reply.text, style: textStyle)
              : Text(reply.text, style: textStyle),
        ],
      ),
    );
  }
}

/// Tor kartadagi qisqa belgi: "↩ Admin javob berdi". To'liq javob
/// "Sharhlar" sahifasida ko'rinadi.
class AdminRepliedBadge extends StatelessWidget {
  const AdminRepliedBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        AppIcon(V2Icons.reply, size: 14, color: c.primary),
        const SizedBox(width: 4),
        Flexible(
          child: Text(
            LocaleKeys.review_admin_replied.tr(),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: c.primary,
            ),
          ),
        ),
      ],
    );
  }
}
