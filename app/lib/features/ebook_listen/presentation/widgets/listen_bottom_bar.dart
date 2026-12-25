import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../v2_icons.dart';

/// Pastki qator (Player.dc.html): oldingi bob (44) · "Boblar" · "O'qish" ·
/// keyingi bob (44). Tugmalar 48px pill (surfaceSunken, 15/600), oraliq 8,
/// gorizontal padding 16.
class ListenBottomBar extends StatelessWidget {
  const ListenBottomBar({
    super.key,
    required this.onReadTap,
    required this.onChaptersTap,
    required this.onNextChapterTap,
    required this.onPrevChapterTap,
    this.hasEbook = true,
    this.chaptersEnabled = true,
    this.isPrevEnabled = true,
    this.isNextEnabled = true,
  });

  final VoidCallback onReadTap;
  final VoidCallback onChaptersTap;
  final VoidCallback onNextChapterTap;
  final VoidCallback onPrevChapterTap;

  /// E-kitob bo'lmasa "O'qish" ko'rsatilmaydi.
  final bool hasEbook;

  /// Boblar ro'yxati hali yuklanmagan (yoki preview) — "Boblar" nofaol.
  final bool chaptersEnabled;
  final bool isPrevEnabled;
  final bool isNextEnabled;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Row(
        children: [
          _ChapterSkip(
            svg: PlayerSvgIcon.prevChapter,
            tooltip: LocaleKeys.v2player_prev_chapter.tr(),
            enabled: isPrevEnabled,
            onTap: onPrevChapterTap,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: _PillButton(
              icon: AppIcons.contents,
              label: LocaleKeys.v2player_chapters.tr(),
              onTap: chaptersEnabled ? onChaptersTap : null,
            ),
          ),
          if (hasEbook) ...[
            const SizedBox(width: 8),
            Expanded(
              child: _PillButton(
                icon: AppIcons.book,
                label: LocaleKeys.v2player_read.tr(),
                onTap: onReadTap,
              ),
            ),
          ],
          const SizedBox(width: 8),
          _ChapterSkip(
            svg: PlayerSvgIcon.nextChapter,
            tooltip: LocaleKeys.v2player_next_chapter.tr(),
            enabled: isNextEnabled,
            onTap: onNextChapterTap,
          ),
        ],
      ),
    );
  }
}

/// 44px oldingi/keyingi bob. Nofaol holat — inkSoft (dizayndagi 1-bobdagi
/// "oldingi" tugmasi).
class _ChapterSkip extends StatelessWidget {
  const _ChapterSkip({
    required this.svg,
    required this.tooltip,
    required this.enabled,
    required this.onTap,
  });

  final String svg;
  final String tooltip;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Tooltip(
      message: tooltip,
      child: Semantics(
        button: true,
        enabled: enabled,
        child: Material(
          color: Colors.transparent,
          shape: const CircleBorder(),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: enabled ? onTap : null,
            child: SizedBox(
              width: 44,
              height: 44,
              child: Center(
                child: PlayerSvgIcon(
                  svg,
                  size: 22,
                  color: enabled ? c.ink : c.inkSoft,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _PillButton extends StatelessWidget {
  const _PillButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final AppIconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = onTap == null ? c.inkMuted : c.ink;
    return Material(
      color: c.surfaceSunken,
      shape: const StadiumBorder(),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 48),
          padding: const EdgeInsets.symmetric(horizontal: 8),
          alignment: Alignment.center,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              AppIcon(icon, size: 20, color: fg),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 15,
                    height: 20 / 15,
                    fontWeight: FontWeight.w600,
                    color: fg,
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
