import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../injection_container.dart';
import '../../../content/data/models/offline_entry.dart';
import '../../../content/domain/content_service.dart' show ContentFormat;
import '../../../content/domain/offline_download_service.dart';
import '../home_actions.dart';
import '../v2_icons.dart';
import 'home_book_sections.dart' show V2BookGrid;
import 'home_header.dart';
import 'v2_kit.dart';
import 'v2_skeleton.dart';
import '../../../../core/ui/acorn_refresh.dart';

// ── V2Skeleton: birinchi yuklanish ─────────────────────────────────────────

class HomeSkeleton extends StatelessWidget {
  const HomeSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: LocaleKeys.v2home_loading_a11y.tr(),
      liveRegion: true,
      child: V2Shimmer(
        child: SingleChildScrollView(
          physics: const NeverScrollableScrollPhysics(),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 60 - kDesignStatusBar),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 20),
                child: Row(
                  children: [
                    SkBox.circle(size: 48),
                    SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SkBox(width: 170, height: 18),
                          SizedBox(height: 8),
                          SkBox(width: 120, height: 12),
                        ],
                      ),
                    ),
                    SizedBox(width: 12),
                    SkBox.circle(size: 48),
                  ],
                ),
              ),
              // gap 24 + margin −4.
              const SizedBox(height: 20),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 20),
                child: SkBox(height: 52, radius: 14),
              ),
              const SizedBox(height: 24),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 20),
                child: SkBox(height: 180, radius: 24),
              ),
              const SizedBox(height: 24),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 20),
                child: SkBox(width: 130, height: 20),
              ),
              const SizedBox(height: 14),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                physics: const NeverScrollableScrollPhysics(),
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: Row(
                  children: [
                    for (var i = 0; i < 3; i++) ...[
                      if (i > 0) const SizedBox(width: 14),
                      const SizedBox(
                        width: 116,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            SkBox(width: 116, height: 174, radius: 10),
                            SizedBox(height: 8),
                            SkBox(width: 100, height: 12),
                            SizedBox(height: 8),
                            SkBox(width: 70, height: 10),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ── V2Offline: internet yo'q ───────────────────────────────────────────────

/// Asosiy sahifaning oflayn ko'rinishi: holat kartasi ("Qayta"), yuklab
/// olingan kitoblar va "Yangi" o'rnidagi izoh.
///
/// [serverError] — internet bor, lekin server javob bermadi (barcha bo'limlar
/// xato): "Internet yo'q" o'rniga "Server bilan bog'lanib bo'lmadi" kartasi.
class HomeOfflineView extends StatelessWidget {
  const HomeOfflineView({
    super.key,
    required this.onRetry,
    this.onAvatarTap,
    this.serverError = false,
  });

  final Future<void> Function() onRetry;
  final VoidCallback? onAvatarTap;
  final bool serverError;

  void _open(BuildContext context, OfflineEntry e) {
    if (!HomeActions.tryNavigate()) return;
    final extra = <String, dynamic>{
      'bookId': e.bookId,
      'isPreview': false,
      'title': e.title,
      'author': e.author,
      'coverUrl': e.coverUrl,
    };
    context.push(
      e.format == ContentFormat.audio
          ? AppRoutes.ebookListen
          : AppRoutes.ebookReader,
      extra: extra,
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final downloads = sl<OfflineDownloadService>().downloadedBooks();
    return AcornRefresh(
      onRefresh: onRetry,
      edgeOffset: MediaQuery.paddingOf(context).top,
      child: _scroll(context, c, downloads),
    );
  }

  Widget _scroll(
    BuildContext context,
    AppPalette c,
    List<OfflineEntry> downloads,
  ) {
    return CustomScrollView(
      physics: const ClampingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      slivers: [
        SliverToBoxAdapter(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 60 - kDesignStatusBar),
              HomeHeader(
                subtitle: serverError
                    ? LocaleKeys.v2home_subtitle_read.tr()
                    : LocaleKeys.v2home_subtitle_offline.tr(),
                showBadge: false,
                onAvatarTap: onAvatarTap,
              ),
              // gap 22 + margin −4.
              const SizedBox(height: 18),
              _OfflineStatusCard(onRetry: onRetry, serverError: serverError),
              if (downloads.isNotEmpty) ...[
                const SizedBox(height: 22),
                V2SectionHeader(
                  title: LocaleKeys.v2home_downloads_title.tr(
                    args: ['${downloads.length}'],
                  ),
                ),
                const SizedBox(height: 12),
                V2BookGrid(
                  itemCount: downloads.length,
                  rowGap: 12,
                  itemBuilder: (context, i) => _DownloadedCell(
                    entry: downloads[i],
                    onTap: () => _open(context, downloads[i]),
                  ),
                ),
              ],
              if (!serverError) ...[
                const SizedBox(height: 22),
                V2SectionHeader(
                  title: LocaleKeys.v2home_new_title.tr(),
                  titleColor: c.inkMuted,
                ),
                const SizedBox(height: 12),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: CustomPaint(
                    painter: DashedRRectPainter(
                      color: c.border,
                      radius: 20,
                      strokeWidth: 1.5,
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Row(
                        children: [
                          AppIcon(
                            HomeIcons.cloudOff,
                            size: 28,
                            color: c.inkSoft,
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Text(
                              LocaleKeys.v2home_offline_new_hint.tr(),
                              style: v2Text(14, 20, color: c.inkSoft),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
              SizedBox(height: MediaQuery.paddingOf(context).bottom + 30),
            ],
          ),
        ),
      ],
    );
  }
}

class _OfflineStatusCard extends StatelessWidget {
  const _OfflineStatusCard({required this.onRetry, this.serverError = false});

  final Future<void> Function() onRetry;
  final bool serverError;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Semantics(
        liveRegion: true,
        container: true,
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: c.errorSoft,
            borderRadius: BorderRadius.circular(20),
          ),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: c.surface,
                  shape: BoxShape.circle,
                ),
                alignment: Alignment.center,
                child: AppIcon(
                  serverError ? HomeIcons.cloudOff : HomeIcons.wifiOff,
                  size: 22,
                  color: c.errorStrong,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      serverError
                          ? LocaleKeys.v2home_server_error_title.tr()
                          : LocaleKeys.v2home_offline_title.tr(),
                      style: v2Text(
                        15,
                        20,
                        weight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      serverError
                          ? LocaleKeys.v2home_server_error_sub.tr()
                          : LocaleKeys.v2home_offline_sub.tr(),
                      style: v2Text(13, 18, color: c.inkSoft),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              V2PillButton(
                label: serverError
                    ? LocaleKeys.v2home_retry.tr()
                    : LocaleKeys.v2home_offline_retry.tr(),
                icon: HomeIcons.refresh,
                onTap: onRetry,
                horizontalPadding: 12,
                background: c.surface,
                foreground: c.ink,
                textStyle: v2Text(13, v2Normal(13), weight: FontWeight.w600),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DownloadedCell extends StatelessWidget {
  const _DownloadedCell({required this.entry, required this.onTap});

  final OfflineEntry entry;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AspectRatio(
            aspectRatio: 2 / 3,
            child: Stack(
              children: [
                Positioned.fill(child: V2Cover(url: entry.coverUrl)),
                Positioned(
                  right: 6,
                  bottom: 6,
                  child: Semantics(
                    label: LocaleKeys.v2home_offline_available_a11y.tr(),
                    child: Container(
                      width: 26,
                      height: 26,
                      decoration: BoxDecoration(
                        color: c.successStrong,
                        shape: BoxShape.circle,
                      ),
                      alignment: Alignment.center,
                      child: AppIcon(
                        AppIcons.check,
                        size: 14,
                        strokeWidth: 3,
                        color: c.bg,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 6),
          Text(
            entry.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: v2Text(13, 17, weight: FontWeight.w600, color: c.ink),
          ),
        ],
      ),
    );
  }
}

// ── Format tanlagich: Kitoblar | Audio kitoblar ─────────────────────────────

/// V2HomeAudio segmenti (A varianti): 2 ustun, padding 4, r16, surfaceSunken;
/// tanlangan — surfaceElevated + shadowCard, ikonka primary.
class HomeFormatSwitch extends StatelessWidget {
  const HomeFormatSwitch({
    super.key,
    required this.audio,
    required this.onChanged,
  });

  final bool audio;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Semantics(
        label: LocaleKeys.v2home_format_a11y.tr(),
        container: true,
        child: Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            color: c.surfaceSunken,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Row(
            children: [
              Expanded(
                child: _Segment(
                  icon: AppIcons.book,
                  label: LocaleKeys.v2home_tab_books.tr(),
                  selected: !audio,
                  onTap: () => onChanged(false),
                ),
              ),
              const SizedBox(width: 4),
              Expanded(
                child: _Segment(
                  icon: AppIcons.headphones,
                  label: LocaleKeys.v2home_tab_audio.tr(),
                  selected: audio,
                  onTap: () => onChanged(true),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Segment extends StatelessWidget {
  const _Segment({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final AppIconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      selected: selected,
      button: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: selected ? null : onTap,
        child: AnimatedContainer(
          // Tanlov darhol almashadi (eski element so'nib "yonmasin").
          duration: Duration.zero,
          constraints: const BoxConstraints(minHeight: 44),
          decoration: BoxDecoration(
            color: selected ? c.surfaceElevated : Colors.transparent,
            borderRadius: BorderRadius.circular(12),
            boxShadow: selected ? AppShadows.card(c.isDark) : null,
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              AppIcon(icon, size: 18, color: selected ? c.primary : c.inkSoft),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: v2Text(
                    15,
                    v2Normal(15),
                    weight: selected ? FontWeight.w700 : FontWeight.w600,
                    color: selected ? c.ink : c.inkSoft,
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
