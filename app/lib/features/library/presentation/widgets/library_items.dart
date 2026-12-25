import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/widgets/book_cover.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../content/data/models/offline_entry.dart';
import '../v2_icons.dart';

/// Kutubxona elementi (server kitobi yoki qurilmadagi yuklama) — grid va
/// ro'yxat ko'rinishlari uchun umumiy model.
class LibraryItem {
  const LibraryItem({
    required this.id,
    required this.title,
    required this.author,
    required this.coverUrl,
    required this.hasAudio,
    required this.hasEbook,
    required this.downloaded,
    this.percent,
    this.serverFinished,
    this.book,
    this.offline,
  });

  final String id;
  final String title;
  final String author;
  final String? coverUrl;
  final bool hasAudio;
  final bool hasEbook;
  final bool downloaded;

  /// Ma'lum bo'lgan progress (0–100) — `myProgress.percent` (oxirgi format);
  /// boshlanmagan kitobda `null`.
  final double? percent;

  /// `myProgress.status == FINISHED` — istalgan format bir marta ≥ 95% ga
  /// yetgan (qayta o'qishda foiz pasaysa ham saqlanadi, BACKEND_API §3.20).
  /// `null` — server holatni bermadi (foizdan hisoblanadi).
  final bool? serverFinished;
  final CatalogBookModel? book;
  final OfflineEntry? offline;

  /// "Tugatildi" chegarasi — backend sharh sharti bilan bir xil (≥ 95%).
  bool get finished => serverFinished ?? (percent ?? 0) >= 95;
  bool get inProgress => percent != null && percent! > 0 && !finished;
}

/// Yuklab olinmoqda: muqova ustida scrim + halqa + foiz.
class _DownloadingOverlay extends StatelessWidget {
  const _DownloadingOverlay({required this.progress});

  final double progress;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return ColoredBox(
      color: c.scrim,
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: 28,
              height: 28,
              child: CircularProgressIndicator(
                value: progress > 0 ? progress : null,
                strokeWidth: 2.5,
                color: Colors.white,
                backgroundColor: Colors.white24,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              '${(progress * 100).round()}%',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: Colors.white,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Muqova ustidagi 26px dumaloq nishon (rgba(15,17,21,.62), oq ikonka 15).
class _CoverBadge extends StatelessWidget {
  const _CoverBadge({required this.icon, required this.label});

  final AppIconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: label,
      child: Container(
        width: 26,
        height: 26,
        decoration: const BoxDecoration(
          color: Color(0x9E0F1115),
          shape: BoxShape.circle,
        ),
        alignment: Alignment.center,
        child: AppIcon(icon, size: 15, color: Colors.white),
      ),
    );
  }
}

/// Muqova: radius bilan kesilgan, shadowCard.
class LibraryCover extends StatelessWidget {
  const LibraryCover({
    super.key,
    required this.source,
    required this.radius,
    this.width,
    this.height,
  });

  final String? source;
  final double radius;
  final double? width;
  final double? height;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
        boxShadow: AppShadows.card(c.isDark),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: BookCover(
          source: source ?? '',
          width: width,
          height: height,
          radius: 0,
        ),
      ),
    );
  }
}

/// Panjara elementi (Library.dc.html): 2:3 muqova (r10) + nishonlar, nom
/// (13/17 · 600, 2 qator), holat (progress / "Tugatildi").
class LibraryGridItem extends StatelessWidget {
  const LibraryGridItem({
    super.key,
    required this.item,
    required this.downloadProgress,
    required this.onTap,
    required this.onLongPress,
  });

  final LibraryItem item;

  /// null — yuklanmayapti.
  final double? downloadProgress;
  final VoidCallback onTap;
  final VoidCallback onLongPress;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      onLongPress: onLongPress,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AspectRatio(
            aspectRatio: 2 / 3,
            child: Stack(
              fit: StackFit.expand,
              children: [
                // Kenglikni beramiz — muqova to'liq o'lchamda emas, katak
                // kengligida dekod qilinadi (BookCover memCacheWidth).
                LayoutBuilder(
                  builder: (context, box) => LibraryCover(
                    source: item.coverUrl,
                    radius: 10,
                    width: box.maxWidth,
                  ),
                ),
                if (downloadProgress != null)
                  ClipRRect(
                    borderRadius: BorderRadius.circular(10),
                    child: _DownloadingOverlay(progress: downloadProgress!),
                  ),
                if (item.hasAudio)
                  Positioned(
                    left: 6,
                    bottom: 6,
                    child: _CoverBadge(
                      icon: AppIcons.headphones,
                      label: LocaleKeys.v2library_audiobook.tr(),
                    ),
                  ),
                if (item.downloaded && downloadProgress == null)
                  Positioned(
                    right: 6,
                    bottom: 6,
                    child: _CoverBadge(
                      icon: AppIcons.download,
                      label: LocaleKeys.v2library_downloaded.tr(),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 6),
          Text(
            item.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 13,
              height: 17 / 13,
              fontWeight: FontWeight.w600,
              color: c.ink,
            ),
          ),
          if (item.inProgress) ...[
            const SizedBox(height: 6),
            Row(
              children: [
                Expanded(child: _Bar(value: item.percent! / 100, height: 4)),
                const SizedBox(width: 6),
                Text(
                  '${item.percent!.round()}%',
                  style: TextStyle(
                    fontSize: 11,
                    height: 14 / 11,
                    fontWeight: FontWeight.w600,
                    color: c.inkSoft,
                  ),
                ),
              ],
            ),
          ] else if (item.finished) ...[
            const SizedBox(height: 6),
            Align(alignment: Alignment.centerLeft, child: _FinishedChip()),
          ],
        ],
      ),
    );
  }
}

class _FinishedChip extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: const EdgeInsets.fromLTRB(6, 2, 8, 2),
      decoration: BoxDecoration(
        color: c.successSoft,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          AppIcon(
            AppIcons.check,
            size: 12,
            strokeWidth: 3,
            color: c.successStrong,
          ),
          const SizedBox(width: 4),
          Text(
            LocaleKeys.v2library_finished.tr(),
            style: TextStyle(
              fontSize: 11,
              height: 16 / 11,
              fontWeight: FontWeight.w700,
              color: c.successStrong,
            ),
          ),
        ],
      ),
    );
  }
}

class _Bar extends StatelessWidget {
  const _Bar({required this.value, required this.height, this.track});

  final double value;
  final double height;
  final Color? track;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return ClipRRect(
      borderRadius: BorderRadius.circular(AppRadius.pill),
      child: SizedBox(
        height: height,
        child: Stack(
          fit: StackFit.expand,
          children: [
            ColoredBox(color: track ?? c.track),
            FractionallySizedBox(
              alignment: Alignment.centerLeft,
              widthFactor: value.clamp(0.0, 1.0),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: c.primary,
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Ro'yxat qatori (V2LibraryList): 56x84 muqova, nom (16/600), muallif,
/// format tegi + yuklab olingan belgisi + holat, progress chizig'i, "···".
class LibraryListRow extends StatelessWidget {
  const LibraryListRow({
    super.key,
    required this.item,
    required this.downloadProgress,
    required this.onTap,
    required this.onMore,
  });

  final LibraryItem item;
  final double? downloadProgress;
  final VoidCallback onTap;
  final VoidCallback onMore;

  String get _format {
    if (item.hasAudio && item.hasEbook) {
      return LocaleKeys.v2library_format_dual.tr();
    }
    if (item.hasAudio) return LocaleKeys.v2library_format_audio.tr();
    return LocaleKeys.v2library_format_ebook.tr();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final status = item.finished
        ? '${LocaleKeys.v2library_finished.tr()} ✓'
        : (item.percent != null ? '${item.percent!.round()}%' : null);

    return InkWell(
      onTap: onTap,
      onLongPress: onMore,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          border: Border(bottom: BorderSide(color: c.outline)),
        ),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(
                width: 56,
                height: 84,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    LibraryCover(
                      source: item.coverUrl,
                      radius: 8,
                      width: 56,
                      height: 84,
                    ),
                    if (downloadProgress != null)
                      ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: _DownloadingOverlay(progress: downloadProgress!),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w600,
                        color: c.ink,
                      ),
                    ),
                    if (item.author.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        item.author,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 13,
                          height: 18 / 13,
                          color: c.inkSoft,
                        ),
                      ),
                    ],
                    const SizedBox(height: 3),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: c.surfaceSunken,
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            _format,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: c.inkSoft,
                            ),
                          ),
                        ),
                        if (item.downloaded)
                          Semantics(
                            label: LocaleKeys.v2library_downloaded.tr(),
                            child: AppIcon(
                              LibraryIcons.downloaded,
                              size: 14,
                              color: c.successStrong,
                            ),
                          ),
                        if (status != null)
                          Text(
                            status,
                            style: TextStyle(fontSize: 12, color: c.inkSoft),
                          ),
                      ],
                    ),
                    if (item.inProgress) ...[
                      const Spacer(),
                      const SizedBox(height: 3),
                      _Bar(value: item.percent! / 100, height: 4),
                    ],
                  ],
                ),
              ),
              Center(
                child: Tooltip(
                  message: LocaleKeys.v2library_more.tr(),
                  child: Material(
                    color: Colors.transparent,
                    shape: const CircleBorder(),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: onMore,
                      child: SizedBox(
                        width: 44,
                        height: 44,
                        child: Center(
                          child: AppIcon(
                            LibraryIcons.more,
                            size: 20,
                            color: c.inkMuted,
                          ),
                        ),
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

/// "Hozir o'qilyapti" kartasi (Library.dc.html): primarySoft, r24, 96x144
/// muqova, overline, nom, muallif · bob, progress (surface track), foiz,
/// "Davom etish".
class LibraryContinueCard extends StatelessWidget {
  const LibraryContinueCard({
    super.key,
    required this.coverUrl,
    required this.overline,
    required this.title,
    required this.subtitle,
    required this.percent,
    required this.onContinue,
  });

  final String? coverUrl;
  final String overline;
  final String title;
  final String subtitle;

  /// 0–100.
  final double percent;
  final VoidCallback onContinue;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Material(
      color: c.primarySoft,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onContinue,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Align(
                  alignment: Alignment.topCenter,
                  child: LibraryCover(
                    source: coverUrl,
                    radius: 10,
                    width: 96,
                    height: 144,
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        overline,
                        style: TextStyle(
                          fontSize: 11,
                          height: 14 / 11,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.44,
                          color: c.primary,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 18,
                          height: 23 / 18,
                          fontWeight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                      if (subtitle.isNotEmpty) ...[
                        const SizedBox(height: 6),
                        Text(
                          subtitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 13,
                            height: 18 / 13,
                            color: c.inkSoft,
                          ),
                        ),
                      ],
                      const SizedBox(height: 6),
                      const Spacer(),
                      _Bar(value: percent / 100, height: 6, track: c.surface),
                      const SizedBox(height: 6),
                      Text(
                        '${percent.round()}%',
                        style: TextStyle(
                          fontSize: 12,
                          height: 16 / 12,
                          color: c.inkSoft,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Material(
                        color: c.primaryStrong,
                        shape: const StadiumBorder(),
                        clipBehavior: Clip.antiAlias,
                        child: InkWell(
                          onTap: onContinue,
                          child: Container(
                            constraints: const BoxConstraints(minHeight: 44),
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            child: Center(
                              widthFactor: 1,
                              child: Text(
                                LocaleKeys.v2library_continue.tr(),
                                style: TextStyle(
                                  fontSize: 15,
                                  height: 20 / 15,
                                  fontWeight: FontWeight.w600,
                                  color: c.onPrimary,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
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

/// Bo'sh holat (LibraryEmpty.dc.html): 180px accentSoft doira ichida maskot,
/// sarlavha 20/26 · 700, matn 15/22, "Kitoblarni ko'rish" (48px pill).
class LibraryEmptyState extends StatelessWidget {
  const LibraryEmptyState({
    super.key,
    required this.title,
    required this.body,
    required this.action,
    required this.onAction,
  });

  final String title;
  final String body;
  final String action;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 36),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ClipOval(
            child: Container(
              width: 180,
              height: 180,
              color: c.accentSoft,
              alignment: Alignment.bottomCenter,
              child: Image.asset(
                'assets/images/mascots/mascot1.png',
                width: 150,
                height: 170,
                fit: BoxFit.contain,
                alignment: Alignment.bottomCenter,
              ),
            ),
          ),
          const SizedBox(height: 20),
          Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 20,
              height: 26 / 20,
              fontWeight: FontWeight.w700,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            body,
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 15, height: 22 / 15, color: c.inkSoft),
          ),
          const SizedBox(height: 20),
          Material(
            color: c.primaryStrong,
            shape: const StadiumBorder(),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: onAction,
              child: Container(
                constraints: const BoxConstraints(minHeight: 48),
                padding: const EdgeInsets.symmetric(horizontal: 22),
                child: Center(
                  widthFactor: 1,
                  child: Text(
                    action,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 15,
                      height: 20 / 15,
                      fontWeight: FontWeight.w600,
                      color: c.onPrimary,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
