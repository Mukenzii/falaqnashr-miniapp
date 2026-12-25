import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../../core/constants/share_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../domain/gamification_feed.dart';
import '../v2_icons.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';

/// V2Badge — "YANGI NISHON" (pop bilan chiqadigan sheet).
Future<void> showBadgeUnlocked(BuildContext context, GamBadge badge) =>
    _show(context, badge, celebrate: true);

/// Nishon tafsiloti (Yutuqlar / Barcha nishonlar ro'yxatida bosilganda).
Future<void> showBadgeDetails(BuildContext context, GamBadge badge) =>
    _show(context, badge, celebrate: false);

Future<void> _show(
  BuildContext context,
  GamBadge badge, {
  required bool celebrate,
}) => showGeneralDialog<void>(
  context: context,
  useRootNavigator: true,
  barrierDismissible: true,
  barrierLabel: LocaleKeys.v2gam_close.tr(),
  barrierColor: context.c.scrim,
  transitionDuration: AppMotion.base,
  pageBuilder: (ctx, _, _) => Align(
    alignment: Alignment.bottomCenter,
    child: PopIn(
      alignment: Alignment.bottomCenter,
      child: BadgeSheet(badge: badge, celebrate: celebrate),
    ),
  ),
  transitionBuilder: (ctx, a, _, child) =>
      FadeTransition(opacity: a, child: child),
);

class BadgeSheet extends StatelessWidget {
  const BadgeSheet({super.key, required this.badge, required this.celebrate});

  final GamBadge badge;

  /// `true` — yangi ochilgan (V2Badge); `false` — ko'rish rejimi.
  final bool celebrate;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final name = badge.name.of(context);
    final rarity = badge.rarityPercent;
    final body = [
      badge.description.of(context).trim(),
      // "Atigi N%" faqat haqiqatan kam uchraydigan nishonga mos — ko'pchilikda
      // bor bo'lsa (masalan staging'da 100%) jumla ko'rsatilmaydi.
      if (rarity != null && badge.unlocked && rarity <= 30)
        LocaleKeys.v2gam_badge_rarity.tr(namedArgs: {'n': '$rarity'}),
    ].where((t) => t.isNotEmpty).join('. ').replaceAll('..', '.');

    final String overline;
    if (celebrate) {
      overline = LocaleKeys.v2gam_new_badge.tr();
    } else if (badge.unlocked) {
      overline = LocaleKeys.v2gam_badge_earned_on
          .tr(
            namedArgs: {
              // Server vaqti UTC — sana foydalanuvchi vaqti bo'yicha.
              'date': DateFormat(
                'dd.MM.yyyy',
              ).format(badge.unlockedAt!.toLocal()),
            },
          )
          .toUpperCase();
    } else {
      overline = LocaleKeys.v2gam_badge_locked.tr();
    }

    void share(BuildContext ctx) => gamShare(
      ctx,
      LocaleKeys.v2gam_share_badge_text.tr(
        namedArgs: {'badge': name, 'link': ShareLinks.webBase},
      ),
    );

    return Material(
      color: c.surface,
      shape: RoundedRectangleBorder(
        borderRadius: const BorderRadius.vertical(
          top: Radius.circular(AppRadius.xl),
        ),
        side: BorderSide(color: c.outline),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SheetGrab(),
              const SizedBox(height: 10 + 8),
              _Rosette(badge: badge),
              const SizedBox(height: 10),
              Text(overline, style: gsOver(c.accentStrong)),
              const SizedBox(height: 10),
              Text(
                name,
                textAlign: TextAlign.center,
                style: gs(24, lh: 30, w: FontWeight.w700, c: c.ink),
              ),
              const SizedBox(height: 10),
              if (body.isNotEmpty)
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 300),
                  child: Text(
                    body.endsWith('.') ? body : '$body.',
                    textAlign: TextAlign.center,
                    style: gs(15, lh: 21, c: c.inkSoft),
                  ),
                ),
              if (!badge.unlocked && badge.target > 1) ...[
                const SizedBox(height: 12),
                SizedBox(
                  width: 160,
                  child: GamBar(
                    value: badge.progress,
                    height: 6,
                    track: c.track,
                    fill: c.primary,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  LocaleKeys.v2gam_badge_progress.tr(
                    namedArgs: {
                      'current': '${badge.current}',
                      'target': '${badge.target}',
                    },
                  ),
                  style: gs(13, lh: 18, c: c.inkSoft),
                ),
              ],
              if (celebrate || !badge.unlocked) ...[
                const SizedBox(height: 10),
                GamChip(
                  leading: const AcornIcon(size: 18),
                  label: LocaleKeys.v2gam_acorns_plus.plural(
                    badge.rewardAcorns,
                  ),
                ),
              ],
              const SizedBox(height: 10 + 6),
              Row(
                children: [
                  if (badge.unlocked) ...[
                    Expanded(
                      child: Builder(
                        builder: (ctx) => AppButton.soft(
                          label: LocaleKeys.v2gam_share.tr(),
                          icon: GamIcons.shareAlt,
                          onPressed: () => share(ctx),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                  ],
                  Expanded(
                    child: AppButton(
                      label: celebrate
                          ? LocaleKeys.v2gam_great.tr()
                          : LocaleKeys.v2gam_close.tr(),
                      onPressed: () => Navigator.of(context).pop(),
                    ),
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

/// 132px rozetka: to'q ko'k tishli doira + oltin halqa + oltin ikonka.
/// Qulfli nishon — kulrang.
class _Rosette extends StatelessWidget {
  const _Rosette({required this.badge});

  final GamBadge badge;

  /// Simmetrik rozetka: 16 ta teng tish (tashqi r=60, ichki r=52, markaz
  /// 66,66). Avval qo'lda yozilgan yo'l notekis edi — tishlar har xil.
  static final String _rosettePath = () {
    const n = 16, cx = 66.0, cy = 66.0, ro = 60.0, ri = 52.0;
    final b = StringBuffer();
    for (var i = 0; i < n * 2; i++) {
      final r = i.isEven ? ro : ri;
      final a = -math.pi / 2 + i * math.pi / n;
      final x = (cx + r * math.cos(a)).toStringAsFixed(2);
      final y = (cy + r * math.sin(a)).toStringAsFixed(2);
      b.write(i == 0 ? 'M$x $y' : 'L$x $y');
    }
    b.write('Z');
    return b.toString();
  }();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final on = badge.unlocked;
    String hex(Color col) =>
        '#${col.toARGB32().toRadixString(16).padLeft(8, '0').substring(2)}';
    final outer = on ? '#13264F' : hex(c.surfaceSunken);
    final inner = on ? '#1C2742' : hex(c.surface);
    final ring = on ? '#FBC539' : hex(c.divider);
    return SizedBox(
      width: 132,
      height: 132,
      child: Stack(
        alignment: Alignment.center,
        children: [
          SvgPicture.string(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 132">'
            '<path d="$_rosettePath" fill="$outer"/>'
            '<circle cx="66" cy="66" r="44" fill="$inner" stroke="$ring" stroke-width="3"/></svg>',
            width: 132,
            height: 132,
          ),
          BadgeGlyph(
            badge: badge,
            size: 52,
            medal: true,
            strokeWidth: 2,
            color: on ? const Color(0xFFFBC539) : c.inkMuted,
          ),
        ],
      ),
    );
  }
}
