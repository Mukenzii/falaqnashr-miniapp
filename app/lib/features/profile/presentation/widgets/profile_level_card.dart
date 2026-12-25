import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../bloc/profile_state.dart';
import '../profile_gamification.dart';
import '../v2_icons.dart';
import 'framed_avatar.dart';
import 'profile_avatars.dart';

/// V2Profile "Daraja" kartasi: avatar, ism, daraja, yong'oq progressi va
/// 3 ta statistika. Avatar bosilsa — [onAvatarTap] (avatar sheet), qolgan
/// joyi — [onTap] (Yutuqlar tabi).
class ProfileLevelCard extends StatelessWidget {
  const ProfileLevelCard({
    super.key,
    required this.state,
    required this.name,
    required this.isGuest,
    this.onAvatarTap,
    this.onTap,
  });

  final ProfileState state;
  final String name;
  final bool isGuest;
  final VoidCallback? onAvatarTap;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        boxShadow: AppShadows.card(c.isDark),
      ),
      child: Material(
        color: c.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.xl),
          side: BorderSide(color: c.outline),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: isGuest
                ? _Identity(
                    state: state,
                    name: name,
                    onAvatarTap: null,
                    showLevel: false,
                  )
                : ListenableBuilder(
                    listenable: ProfileGam.listenable,
                    builder: (context, _) {
                      final gam = ProfileGam.current();
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          _Identity(
                            state: state,
                            name: name,
                            onAvatarTap: onAvatarTap,
                            showLevel: true,
                            gam: gam,
                          ),
                          const SizedBox(height: 14),
                          _Progress(gam: gam),
                          const SizedBox(height: 14),
                          _Stats(gam: gam),
                        ],
                      );
                    },
                  ),
          ),
        ),
      ),
    );
  }
}

class _Identity extends StatelessWidget {
  const _Identity({
    required this.state,
    required this.name,
    required this.onAvatarTap,
    required this.showLevel,
    this.gam,
  });

  final ProfileState state;
  final String name;
  final VoidCallback? onAvatarTap;
  final bool showLevel;
  final ProfileGam? gam;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final g = gam;
    return Row(
      children: [
        ProfileCardAvatar(state: state, onTap: onAvatarTap),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 22,
                  height: 28 / 22,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
              if (showLevel && g != null) ...[
                const SizedBox(height: 6),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: c.primarySoft,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    LocaleKeys.v2profile_level_label.tr(
                      namedArgs: {
                        'level': '${g.level.index}',
                        'name': g.level.name,
                      },
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: c.primary,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

/// 72px avatar, oltin halqa (3px) va qalam nishoni (28px). Ramka
/// tanlangan bo'lsa — halqa o'rniga ramka.
class ProfileCardAvatar extends StatelessWidget {
  const ProfileCardAvatar({super.key, required this.state, this.onTap});

  final ProfileState state;
  final VoidCallback? onTap;

  Widget _framed(BuildContext context, Widget avatar) {
    final frame = resolveProfileFrame(state);
    if (frame != null) {
      return FramedAvatar(size: 72, frame: frame, child: avatar);
    }
    return DecoratedBox(
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        boxShadow: [BoxShadow(color: context.c.gold, spreadRadius: 3)],
      ),
      child: avatar,
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final avatar = SizedBox(
      width: 72,
      height: 72,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          _framed(
            context,
            ProfileAvatarImage(
              state: state,
              size: 72,
              background: c.accentSoft,
            ),
          ),
          if (onTap != null)
            Positioned(
              right: -4,
              bottom: -4,
              child: Container(
                width: 28,
                height: 28,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: c.primaryStrong,
                  shape: BoxShape.circle,
                  boxShadow: [BoxShadow(color: c.surface, spreadRadius: 3)],
                ),
                child: AppIcon(
                  ProfileIcons.edit,
                  size: 14,
                  strokeWidth: 2.2,
                  color: c.onPrimary,
                ),
              ),
            ),
        ],
      ),
    );
    if (onTap == null) return avatar;
    return Semantics(
      button: true,
      label: LocaleKeys.v2profile_change_avatar.tr(),
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: avatar,
      ),
    );
  }
}

class _Progress extends StatelessWidget {
  const _Progress({required this.gam});

  final ProfileGam gam;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final next = gam.next;
    final style = TextStyle(fontSize: 12, height: 16 / 12, color: c.inkSoft);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppProgressBar(value: gam.progress, height: 8, color: c.accent),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: Text(
                next == null
                    ? LocaleKeys.v2profile_acorns_total.tr(
                        args: [formatThousands(gam.summary.acorns)],
                      )
                    : LocaleKeys.v2profile_acorns_progress.tr(
                        namedArgs: {
                          'current': formatThousands(gam.summary.acorns),
                          'target': formatThousands(next.minAcorns),
                        },
                      ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: style,
              ),
            ),
            const SizedBox(width: 8),
            Text(
              next == null
                  ? LocaleKeys.v2profile_max_level.tr()
                  : LocaleKeys.v2profile_to_next_level.tr(
                      namedArgs: {
                        'name': next.name,
                        'count': formatThousands(gam.toNext),
                      },
                    ),
              style: style,
            ),
          ],
        ),
      ],
    );
  }
}

class _Stats extends StatelessWidget {
  const _Stats({required this.gam});

  final ProfileGam gam;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      children: [
        Expanded(
          child: _StatTile(
            value: '${gam.summary.streakDays}',
            label: LocaleKeys.v2profile_stat_streak.tr(),
            background: c.accentSoft,
            leading: AppIcon(AppIcons.flame, size: 16, color: c.accent),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatTile(
            value: '${gam.summary.booksFinished}',
            label: LocaleKeys.v2profile_stat_books.tr(),
            background: c.surfaceSunken,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatTile(
            value: '${gam.summary.hoursTotal}',
            label: LocaleKeys.v2profile_stat_hours.tr(),
            background: c.surfaceSunken,
          ),
        ),
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({
    required this.value,
    required this.label,
    required this.background,
    this.leading,
  });

  final String value;
  final String label;
  final Color background;
  final Widget? leading;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 10),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (leading != null) ...[leading!, const SizedBox(width: 3)],
              Text(
                value,
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 12, color: c.inkSoft),
          ),
        ],
      ),
    );
  }
}
