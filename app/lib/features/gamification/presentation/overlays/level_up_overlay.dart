import 'dart:ui' as ui;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/constants/share_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_models.dart';
import '../v2_icons.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';

/// V2LevelUp — "YANGI DARAJA". [level] — erishilgan daraja.
/// [giftId] — daraja bilan berilgan sovg'a qutisi (`LEVEL_UP.payload
/// .unlocks[GIFT_BOX].giftId`); bo'lsa "Sovg'ani ochish" tugmasi chiqadi.
/// [onOpenGift] — shu tugma (berilmasa — sovg'a qutisi sahifasi ochiladi).
Future<void> showLevelUp(
  BuildContext context,
  GamLevel level, {
  int? acornsTotal,
  String? giftId,
  void Function(BuildContext context, String giftId)? onOpenGift,
}) {
  return showGeneralDialog<void>(
    context: context,
    useRootNavigator: true,
    barrierDismissible: false,
    barrierColor: Colors.transparent,
    transitionDuration: AppMotion.base,
    pageBuilder: (ctx, _, _) => LevelUpOverlay(
      level: level,
      acornsTotal: acornsTotal ?? level.minAcorns,
      giftId: giftId,
      onOpenGift: onOpenGift,
    ),
    transitionBuilder: (ctx, a, _, child) =>
        FadeTransition(opacity: a, child: child),
  );
}

class LevelUpOverlay extends StatelessWidget {
  const LevelUpOverlay({
    super.key,
    required this.level,
    required this.acornsTotal,
    this.giftId,
    this.onOpenGift,
  });

  final GamLevel level;
  final int acornsTotal;
  final String? giftId;
  final void Function(BuildContext context, String giftId)? onOpenGift;

  static const _ink = Color(0xFFF2F4F7);
  static const _soft = Color(0xFFC9D3E6);

  @override
  Widget build(BuildContext context) {
    final config = GamificationRepository.instance.config.value;
    final prev = config.previousLevel(level);
    final next = config.nextLevel(level);
    final lang = gamLang(context);
    final nav = Navigator.of(context);

    Widget row(
      AppIconData icon,
      String text,
      Color color, {
      Color? iconColor,
      double stroke = 1.8,
    }) => Row(
      children: [
        AppIcon(icon, size: 18, color: iconColor ?? color, strokeWidth: stroke),
        const SizedBox(width: 10),
        Expanded(
          child: Text(text, style: gs(15, c: color)),
        ),
      ],
    );

    return GamStatusBar(
      lightIcons: true,
      child: PopScope(
        child: Material(
          type: MaterialType.transparency,
          child: Stack(
            children: [
              Positioned.fill(
                child: BackdropFilter(
                  filter: ui.ImageFilter.blur(sigmaX: 8, sigmaY: 8),
                  child: const ColoredBox(color: Color(0xF50A1228)),
                ),
              ),
              const Positioned.fill(
                child: ConfettiRain(pieces: kRibbonConfetti),
              ),
              SafeArea(
                child: Center(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 400),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          PopIn(child: _Medal(level: level)),
                          const SizedBox(height: 10 + 22),
                          Text(
                            LocaleKeys.v2gam_new_level.tr(),
                            style: gsOver(const Color(0xFFFBC539)),
                          ),
                          const SizedBox(height: 10),
                          Text(
                            level.name,
                            textAlign: TextAlign.center,
                            style: gs(32, lh: 38, w: FontWeight.w800, c: _ink),
                          ),
                          const SizedBox(height: 10),
                          ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 300),
                            child: Text(
                              LocaleKeys.v2gam_level_up_body.tr(
                                namedArgs: {
                                  'acorns': formatThousands(acornsTotal),
                                  'prev': prev?.name ?? '',
                                  'level': level.name,
                                },
                              ),
                              textAlign: TextAlign.center,
                              style: gs(15, lh: 21, c: _soft),
                            ),
                          ),
                          const SizedBox(height: 10 + 8),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: .08),
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  LocaleKeys.v2gam_unlocked.tr(),
                                  style: gsOver(const Color(0xFF9DBBF5)),
                                ),
                                for (final u in level.unlocks) ...[
                                  const SizedBox(height: 10),
                                  row(
                                    AppIcons.check,
                                    u.title.localize(lang),
                                    _ink,
                                    iconColor: const Color(0xFF97CCB5),
                                    stroke: 2.6,
                                  ),
                                ],
                                if (next != null) ...[
                                  const SizedBox(height: 10),
                                  row(
                                    GamIcons.lock,
                                    LocaleKeys.v2gam_next_level.tr(
                                      namedArgs: {
                                        'level': next.name,
                                        'acorns': formatThousands(
                                          next.minAcorns,
                                        ),
                                      },
                                    ),
                                    const Color(0xFF9AA5BB),
                                  ),
                                ],
                              ],
                            ),
                          ),
                          const SizedBox(height: 10 + 6),
                          GamPillButton(
                            label: giftId != null
                                ? LocaleKeys.v2gam_open_gift.tr()
                                : LocaleKeys.v2gam_great.tr(),
                            background: Colors.white,
                            foreground: const Color(0xFF13264F),
                            onPressed: () {
                              final id = giftId;
                              final root = nav.context;
                              nav.pop();
                              if (id == null) return;
                              if (onOpenGift != null) {
                                onOpenGift!(root, id);
                              } else {
                                GoRouter.of(
                                  root,
                                ).push(AppRoutes.gamGift, extra: id);
                              }
                            },
                          ),
                          const SizedBox(height: 10),
                          Builder(
                            builder: (ctx) => GamPillButton(
                              label: LocaleKeys.v2gam_share.tr(),
                              icon: GamIcons.shareAlt,
                              iconSize: 18,
                              height: 44,
                              fontSize: 15,
                              fontWeight: FontWeight.w600,
                              background: Colors.transparent,
                              foreground: _soft,
                              onPressed: () => gamShare(
                                ctx,
                                LocaleKeys.v2gam_share_level_text.tr(
                                  namedArgs: {
                                    'level': level.name,
                                    'link': ShareLinks.webBase,
                                  },
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Oltin medal: 168px radial gradient + avatar + daraja raqami.
class _Medal extends StatelessWidget {
  const _Medal({required this.level});

  final GamLevel level;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: 168,
    height: 168,
    child: Stack(
      clipBehavior: Clip.none,
      alignment: Alignment.center,
      children: [
        Container(
          width: 168,
          height: 168,
          decoration: const BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(
              center: Alignment(0, -.2),
              radius: .781,
              colors: [Color(0xFFFBC539), Color(0xFFF08C14)],
              stops: [0, .7],
            ),
            boxShadow: [
              BoxShadow(color: Color(0x2EFBC539), spreadRadius: 10),
              BoxShadow(color: Color(0x99F08C14), blurRadius: 60),
            ],
          ),
        ),
        Container(
          width: 128,
          height: 128,
          padding: const EdgeInsets.all(4),
          decoration: const BoxDecoration(
            color: Colors.white,
            shape: BoxShape.circle,
          ),
          child: ClipOval(
            child: Image.asset(GamAssets.mascotAvatar, fit: BoxFit.cover),
          ),
        ),
        Positioned(
          bottom: -12,
          child: Container(
            constraints: const BoxConstraints(minWidth: 44),
            height: 32,
            padding: const EdgeInsets.symmetric(horizontal: 10),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: const Color(0xFF13264F),
              borderRadius: BorderRadius.circular(AppRadius.pill),
              border: Border.all(color: const Color(0xFFFBC539), width: 3),
            ),
            child: Text(
              '${level.index}',
              style: gs(15, w: FontWeight.w800, c: const Color(0xFFF2F4F7)),
            ),
          ),
        ),
      ],
    ),
  );
}
