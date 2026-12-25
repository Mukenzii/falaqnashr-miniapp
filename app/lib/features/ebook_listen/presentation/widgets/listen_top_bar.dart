import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../v2_icons.dart';

/// Pleyer header'i (Player.dc.html): chapda yopish (chevron), o'rtada
/// "Yuklab olish" pill, o'ngda ulashish va xatcho'p. Balandlik 44,
/// gorizontal padding 8, oraliq 4.
class ListenTopBar extends StatelessWidget {
  const ListenTopBar({
    super.key,
    required this.isBookmarked,
    required this.onBookmarkTap,
    required this.onShareTap,
    this.onBackPressed,
    this.showDownload = false,
    this.isDownloaded = false,
    this.isDownloading = false,
    this.downloadProgress = 0,
    this.sizeLabel,
    this.onDownloadTap,
  });

  final bool isBookmarked;
  final VoidCallback onBookmarkTap;
  final VoidCallback onShareTap;
  final VoidCallback? onBackPressed;

  /// Yuklab olish pill — faqat tizimga kirgan, to'liq rejimdagi
  /// foydalanuvchi uchun.
  final bool showDownload;
  final bool isDownloaded;
  final bool isDownloading;
  final double downloadProgress;

  /// Yuklab olingan audio hajmi ("108 Mb").
  final String? sizeLabel;
  final VoidCallback? onDownloadTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8),
      child: SizedBox(
        height: 44,
        child: Row(
          children: [
            AppIconButton(
              icon: PlayerIcons.chevronDown,
              tooltip: LocaleKeys.v2player_close.tr(),
              onPressed: onBackPressed ?? () => context.pop(),
            ),
            const SizedBox(width: 4),
            Expanded(
              child: Center(
                child: showDownload
                    ? _DownloadPill(
                        isDownloaded: isDownloaded,
                        isDownloading: isDownloading,
                        progress: downloadProgress,
                        sizeLabel: sizeLabel,
                        onTap: onDownloadTap,
                      )
                    : const SizedBox.shrink(),
              ),
            ),
            const SizedBox(width: 4),
            AppIconButton(
              icon: AppIcons.share,
              iconSize: 22,
              tooltip: LocaleKeys.v2player_share.tr(),
              onPressed: onShareTap,
            ),
            const SizedBox(width: 4),
            AppIconButton(
              icon: isBookmarked ? AppIcons.bookmarkFilled : AppIcons.bookmark,
              iconSize: 22,
              color: isBookmarked ? c.primary : c.ink,
              tooltip: LocaleKeys.v2player_bookmark.tr(),
              onPressed: onBookmarkTap,
            ),
          ],
        ),
      ),
    );
  }
}

/// 40px pill (surfaceSunken, 14/600): yuklab olish → foiz → hajm + ✓.
class _DownloadPill extends StatelessWidget {
  const _DownloadPill({
    required this.isDownloaded,
    required this.isDownloading,
    required this.progress,
    required this.sizeLabel,
    required this.onTap,
  });

  final bool isDownloaded;
  final bool isDownloading;
  final double progress;
  final String? sizeLabel;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    late final Widget leading;
    late final String label;
    if (isDownloading) {
      leading = SizedBox(
        width: 16,
        height: 16,
        child: CircularProgressIndicator(
          strokeWidth: 2,
          value: progress > 0 ? progress : null,
          color: c.primary,
          backgroundColor: c.track,
        ),
      );
      label = '${(progress * 100).clamp(0, 100).round()}%';
    } else if (isDownloaded) {
      leading = AppIcon(
        AppIcons.check,
        size: 18,
        strokeWidth: 2.4,
        color: c.successStrong,
      );
      label = sizeLabel ?? LocaleKeys.v2player_downloaded.tr();
    } else {
      leading = AppIcon(AppIcons.download, size: 18, color: c.ink);
      label = LocaleKeys.v2player_download.tr();
    }

    final interactive = !isDownloading && !isDownloaded;
    return Semantics(
      button: interactive,
      label: label,
      excludeSemantics: true,
      child: Material(
        color: c.surfaceSunken,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: interactive ? onTap : null,
          child: Container(
            constraints: const BoxConstraints(minHeight: 40),
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                leading,
                const SizedBox(width: 6),
                // Tor ekranda (320dp) matn sig'masa qisqaradi.
                Flexible(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 14,
                      height: 20 / 14,
                      fontWeight: FontWeight.w600,
                      color: c.ink,
                    ),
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
