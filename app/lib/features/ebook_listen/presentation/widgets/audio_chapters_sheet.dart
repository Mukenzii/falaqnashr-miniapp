import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/services/audio_player_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../injection_container.dart';
import '../../../content/data/models/content_keys_model.dart';
import '../../../content/domain/content_service.dart';
import '../../../content/domain/offline_download_service.dart';
import '../v2_icons.dart';
import 'listen_format.dart';
import 'listen_sheet.dart';

/// "Boblar" sheet'i (V2Chapters → PlayerSheets.dc.html): backenddan kelgan
/// `chapters[]` ro'yxati, joriy bob ajratilgan, har bobni alohida yoki
/// hammasini birdan yuklab olish. Bob bosilsa — o'sha bob o'ynaydi.
///
/// Yuklash holati sheet'da emas, [OfflineDownloadService]da
/// (`downloadProgressNotifier`): sheet yopilib qayta ochilsa ham foiz
/// ko'rinadi, yuklash fonda davom etadi.
Future<void> showAudioChaptersSheet(
  BuildContext context, {
  required String? bookId,
  required List<ChapterModel> chapters,
  required int currentIndex,
  required String lang,
  required void Function(int index) onSelect,
  required Future<void> Function(int index)? onDownloadChapter,
  required Future<void> Function()? onDownloadAll,
  required Future<void> Function()? onRemoveAll,
}) {
  return showListenSheet<void>(
    context,
    horizontalPadding: 0,
    gap: 14,
    builder: (_) => AudioChaptersSheetContent(
      bookId: bookId,
      chapters: chapters,
      currentIndex: currentIndex,
      lang: lang,
      onSelect: onSelect,
      onDownloadChapter: onDownloadChapter,
      onDownloadAll: onDownloadAll,
      onRemoveAll: onRemoveAll,
    ),
  );
}

class AudioChaptersSheetContent extends StatefulWidget {
  const AudioChaptersSheetContent({
    super.key,
    required this.bookId,
    required this.chapters,
    required this.currentIndex,
    required this.lang,
    required this.onSelect,
    required this.onDownloadChapter,
    required this.onDownloadAll,
    required this.onRemoveAll,
  });

  final String? bookId;
  final List<ChapterModel> chapters;
  final int currentIndex;
  final String lang;
  final void Function(int index) onSelect;
  final Future<void> Function(int index)? onDownloadChapter;
  final Future<void> Function()? onDownloadAll;
  final Future<void> Function()? onRemoveAll;

  @override
  State<AudioChaptersSheetContent> createState() =>
      _AudioChaptersSheetContentState();
}

class _AudioChaptersSheetContentState extends State<AudioChaptersSheetContent> {
  static const double _rowHeight = 54;
  late final ScrollController _scroll;

  @override
  void initState() {
    super.initState();
    // Joriy bob ko'rinib tursin (uzun ro'yxatda tepadan 2 qator pastda).
    _scroll = ScrollController(
      initialScrollOffset: math.max(0, (widget.currentIndex - 2) * _rowHeight),
    );
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  OfflineDownloadService get _offline => sl<OfflineDownloadService>();

  bool _isDownloaded(ChapterModel ch) =>
      widget.bookId != null &&
      _offline.isChapterDownloaded(
        widget.bookId!,
        ContentFormat.audio,
        ch.order,
      );

  String _summary() {
    final count = widget.chapters.length;
    var total = 0;
    for (final ch in widget.chapters) {
      final s = ch.durationSeconds;
      if (s == null || s <= 0) {
        return LocaleKeys.v2player_chapters_count.tr(args: ['$count']);
      }
      total += s;
    }
    return LocaleKeys.v2player_chapters_summary.tr(
      args: ['$count', ListenFormat.total(total)],
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final maxHeight = MediaQuery.sizeOf(context).height * 0.85;
    final audio = AudioPlayerService.instance;
    final canDownload = widget.bookId != null;

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: maxHeight),
      child: ListenableBuilder(
        listenable: Listenable.merge([
          _offline.downloadProgressNotifier,
          _offline.queuedChaptersNotifier,
          _offline.pausedChaptersNotifier,
        ]),
        builder: (context, _) {
          final progressMap = _offline.downloadProgressNotifier.value;
          final queued = _offline.queuedChaptersNotifier.value;
          final paused = _offline.pausedChaptersNotifier.value;
          final fullKey = '${widget.bookId}_${ContentFormat.audio}';
          final double? fullProgress = canDownload
              ? progressMap[fullKey]
              : null;
          final n = widget.chapters.length;
          final allDownloaded =
              canDownload && n > 0 && widget.chapters.every(_isDownloaded);
          final orders = [for (final ch in widget.chapters) ch.order];

          return Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            LocaleKeys.v2player_chapters.tr(),
                            style: TextStyle(
                              fontSize: 20,
                              height: 26 / 20,
                              fontWeight: FontWeight.w700,
                              color: c.ink,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            _summary(),
                            style: TextStyle(
                              fontSize: 13,
                              height: 18 / 13,
                              color: c.inkSoft,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 12),
                    if (canDownload)
                      _DownloadAllButton(
                        allDownloaded: allDownloaded,
                        progress: fullProgress,
                        onPauseAll: () => _offline.pauseAll(
                          widget.bookId!,
                          ContentFormat.audio,
                          orders,
                        ),
                        onCancelAll: () => _offline.cancelAll(
                          widget.bookId!,
                          ContentFormat.audio,
                          orders,
                        ),
                        onDownloadAll: widget.onDownloadAll,
                        onRemoveAll: widget.onRemoveAll == null
                            ? null
                            : () {
                                // Tasdiq dialogi sheet ostida qolmasin.
                                Navigator.of(context).pop();
                                widget.onRemoveAll!();
                              },
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              Flexible(
                child: ValueListenableBuilder<int>(
                  valueListenable: audio.chapterIndexNotifier,
                  builder: (context, _, _) {
                    final current =
                        audio.currentBookId == widget.bookId &&
                            widget.bookId != null
                        ? audio.currentChapterIndex
                        : widget.currentIndex;
                    return ListView.builder(
                      controller: _scroll,
                      shrinkWrap: true,
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      itemCount: n,
                      itemBuilder: (context, i) {
                        final ch = widget.chapters[i];
                        final _ChapterState state;
                        double progress = 0;
                        final singleKey = canDownload
                            ? OfflineDownloadService.chapterProgressKey(
                                widget.bookId!,
                                ContentFormat.audio,
                                ch.order,
                              )
                            : null;
                        final single = singleKey == null
                            ? null
                            : progressMap[singleKey];
                        if (single != null) {
                          state = _ChapterState.loading;
                          progress = single;
                        } else if (queued.contains(singleKey)) {
                          state = _ChapterState.queued;
                        } else if (paused.contains(singleKey)) {
                          state = _ChapterState.paused;
                        } else if (_isDownloaded(ch)) {
                          state = _ChapterState.done;
                        } else {
                          state = _ChapterState.idle;
                        }
                        return _ChapterRow(
                          index: i,
                          title:
                              ch.title?.localize(widget.lang) ??
                              LocaleKeys.v2player_chapter_n.tr(
                                args: ['${i + 1}'],
                              ),
                          duration: (ch.durationSeconds ?? 0) > 0
                              ? ListenFormat.clock(
                                  Duration(seconds: ch.durationSeconds!),
                                )
                              : '',
                          isCurrent: i == current,
                          showResume:
                              i == current &&
                              audio.currentBookId == widget.bookId,
                          state: state,
                          progress: progress,
                          showDownload:
                              canDownload && widget.onDownloadChapter != null,
                          onTap: () {
                            Navigator.of(context).pop();
                            widget.onSelect(i);
                          },
                          onDownload: widget.onDownloadChapter == null
                              ? null
                              : () => widget.onDownloadChapter!(i),
                          onPause: () => _offline.pauseChapter(
                            widget.bookId!,
                            ContentFormat.audio,
                            ch.order,
                          ),
                          onCancel: () => _offline.cancelChapter(
                            widget.bookId!,
                            ContentFormat.audio,
                            ch.order,
                          ),
                        );
                      },
                    );
                  },
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

enum _ChapterState { idle, queued, loading, paused, done }

enum _DlAction { pause, resume, cancel }

/// Yuklash boshqaruvi menyusi (bob yoki "hammasi"): to'xtatib turish /
/// davom ettirish / bekor qilish.
class _DlMenu extends StatelessWidget {
  const _DlMenu({
    required this.actions,
    required this.onSelected,
    required this.tooltip,
    required this.child,
  });

  final List<_DlAction> actions;
  final void Function(_DlAction) onSelected;
  final String tooltip;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return PopupMenuButton<_DlAction>(
      tooltip: tooltip,
      color: c.surface,
      position: PopupMenuPosition.under,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      onSelected: onSelected,
      itemBuilder: (_) => [
        for (final a in actions)
          PopupMenuItem(
            value: a,
            child: Row(
              children: [
                switch (a) {
                  _DlAction.pause => AppIcon(
                    AppIcons.pause,
                    size: 18,
                    color: c.ink,
                  ),
                  _DlAction.resume => AppIcon(
                    AppIcons.download,
                    size: 18,
                    color: c.ink,
                  ),
                  _DlAction.cancel => AppIcon(
                    AppIcons.trash,
                    size: 18,
                    color: c.errorStrong,
                  ),
                },
                const SizedBox(width: 10),
                Text(
                  switch (a) {
                    _DlAction.pause => LocaleKeys.v2player_download_pause,
                    _DlAction.resume => LocaleKeys.v2player_download_resume,
                    _DlAction.cancel => LocaleKeys.v2player_download_cancel,
                  }.tr(),
                  style: TextStyle(
                    fontSize: 15,
                    color: a == _DlAction.cancel ? c.errorStrong : c.ink,
                  ),
                ),
              ],
            ),
          ),
      ],
      child: child,
    );
  }
}

/// "Barchasini yuklash" (primarySoft pill) / yuklanmoqda / "Barchasini
/// o'chirish".
class _DownloadAllButton extends StatelessWidget {
  const _DownloadAllButton({
    required this.allDownloaded,
    required this.progress,
    required this.onPauseAll,
    required this.onCancelAll,
    required this.onDownloadAll,
    required this.onRemoveAll,
  });

  final bool allDownloaded;
  final double? progress;
  final VoidCallback onPauseAll;
  final VoidCallback onCancelAll;
  final Future<void> Function()? onDownloadAll;
  final VoidCallback? onRemoveAll;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    late final Color bg;
    late final Color fg;
    late final Widget leading;
    late final String label;
    VoidCallback? onTap;

    if (progress != null) {
      bg = c.primarySoft;
      fg = c.primary;
      leading = SizedBox(
        width: 18,
        height: 18,
        child: CircularProgressIndicator(
          value: progress! > 0 ? progress : null,
          strokeWidth: 2,
          color: c.primary,
          backgroundColor: c.track,
        ),
      );
      label = '${(progress! * 100).round()}%';
    } else if (allDownloaded) {
      if (onRemoveAll == null) return const SizedBox.shrink();
      bg = c.errorSoft;
      fg = c.errorStrong;
      leading = AppIcon(AppIcons.trash, size: 18, color: fg);
      label = LocaleKeys.v2player_delete_all.tr();
      onTap = onRemoveAll;
    } else {
      if (onDownloadAll == null) return const SizedBox.shrink();
      bg = c.primarySoft;
      fg = c.primary;
      leading = AppIcon(AppIcons.download, size: 18, color: fg);
      label = LocaleKeys.v2player_download_all.tr();
      onTap = () => onDownloadAll!();
    }

    final body = Container(
      constraints: const BoxConstraints(minHeight: 44),
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          leading,
          const SizedBox(width: 6),
          Text(
            label,
            style: TextStyle(
              fontSize: 14,
              height: 20 / 14,
              fontWeight: FontWeight.w600,
              color: fg,
            ),
          ),
        ],
      ),
    );

    return Material(
      color: bg,
      shape: const StadiumBorder(),
      clipBehavior: Clip.antiAlias,
      // Yuklanayotganda bosilsa — "Hammasini to'xtatib turish / bekor qilish".
      child: progress != null
          ? PopupMenuButton<_DlAction>(
              tooltip: LocaleKeys.v2player_download_pause_all.tr(),
              color: c.surface,
              position: PopupMenuPosition.under,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(14),
              ),
              onSelected: (a) =>
                  a == _DlAction.cancel ? onCancelAll() : onPauseAll(),
              itemBuilder: (_) => [
                PopupMenuItem(
                  value: _DlAction.pause,
                  child: Text(
                    LocaleKeys.v2player_download_pause_all.tr(),
                    style: TextStyle(fontSize: 15, color: c.ink),
                  ),
                ),
                PopupMenuItem(
                  value: _DlAction.cancel,
                  child: Text(
                    LocaleKeys.v2player_download_cancel_all.tr(),
                    style: TextStyle(fontSize: 15, color: c.errorStrong),
                  ),
                ),
              ],
              child: body,
            )
          : InkWell(onTap: onTap, child: body),
    );
  }
}

class _ChapterRow extends StatelessWidget {
  const _ChapterRow({
    required this.index,
    required this.title,
    required this.duration,
    required this.isCurrent,
    required this.showResume,
    required this.state,
    required this.progress,
    required this.showDownload,
    required this.onTap,
    required this.onDownload,
    required this.onPause,
    required this.onCancel,
  });

  final VoidCallback onPause;
  final VoidCallback onCancel;
  final int index;
  final String title;
  final String duration;
  final bool isCurrent;
  final bool showResume;
  final _ChapterState state;
  final double progress;
  final bool showDownload;
  final VoidCallback onTap;
  final VoidCallback? onDownload;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = isCurrent ? c.primary : c.ink;

    return Material(
      color: isCurrent ? c.primarySoft : Colors.transparent,
      borderRadius: BorderRadius.circular(14),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 54),
          padding: const EdgeInsets.fromLTRB(12, 0, 4, 0),
          child: Row(
            children: [
              SizedBox(
                width: 24,
                child: Center(
                  child: isCurrent
                      ? Semantics(
                          label: LocaleKeys.v2player_playing.tr(),
                          child: PlayerSvgIcon(
                            PlayerSvgIcon.speaker,
                            size: 20,
                            color: c.primary,
                          ),
                        )
                      : Text(
                          '${index + 1}',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: c.inkSoft,
                          ),
                        ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 44),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 15,
                          height: 20 / 15,
                          fontWeight: isCurrent
                              ? FontWeight.w700
                              : FontWeight.w500,
                          color: fg,
                        ),
                      ),
                      if (showResume) _ResumeLine(color: c.primary),
                    ],
                  ),
                ),
              ),
              if (duration.isNotEmpty) ...[
                const SizedBox(width: 12),
                Text(
                  duration,
                  style: TextStyle(fontSize: 13, color: c.inkSoft),
                ),
              ],
              const SizedBox(width: 12),
              SizedBox(
                width: 44,
                height: 44,
                child: showDownload ? _status(context) : null,
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _onAction(_DlAction a) => switch (a) {
    _DlAction.pause => onPause(),
    _DlAction.resume => onDownload?.call(),
    _DlAction.cancel => onCancel(),
  };

  Widget _status(BuildContext context) {
    final c = context.c;
    switch (state) {
      case _ChapterState.done:
        return Center(
          child: Semantics(
            label: LocaleKeys.v2player_downloaded.tr(),
            child: Container(
              width: 26,
              height: 26,
              decoration: BoxDecoration(
                color: c.successSoft,
                shape: BoxShape.circle,
              ),
              alignment: Alignment.center,
              child: AppIcon(
                AppIcons.check,
                size: 14,
                strokeWidth: 3,
                color: c.successStrong,
              ),
            ),
          ),
        );
      case _ChapterState.loading:
        final pct = (progress * 100).round();
        return _DlMenu(
          tooltip: LocaleKeys.v2player_chapter_downloading.tr(args: ['$pct']),
          actions: const [_DlAction.pause, _DlAction.cancel],
          onSelected: _onAction,
          child: Center(
            child: SizedBox(
              width: 26,
              height: 26,
              child: CustomPaint(
                painter: _DownloadRingPainter(
                  progress: progress,
                  track: c.track,
                  color: c.primary,
                ),
              ),
            ),
          ),
        );
      case _ChapterState.queued:
        // Navbatda — bo'sh halqa (soat o'rniga): bosilsa to'xtatish/bekor.
        return _DlMenu(
          tooltip: LocaleKeys.v2player_chapter_queued.tr(),
          actions: const [_DlAction.pause, _DlAction.cancel],
          onSelected: _onAction,
          child: Center(
            child: SizedBox(
              width: 26,
              height: 26,
              child: CustomPaint(
                painter: _DownloadRingPainter(
                  progress: 0,
                  track: c.track,
                  color: c.primary,
                ),
              ),
            ),
          ),
        );
      case _ChapterState.paused:
        return _DlMenu(
          tooltip: LocaleKeys.v2player_chapter_paused.tr(),
          actions: const [_DlAction.resume, _DlAction.cancel],
          onSelected: _onAction,
          child: Center(
            child: Container(
              width: 26,
              height: 26,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: c.track, width: 2.5),
              ),
              alignment: Alignment.center,
              child: AppIcon(AppIcons.pause, size: 12, color: c.inkSoft),
            ),
          ),
        );
      case _ChapterState.idle:
        return Tooltip(
          message: LocaleKeys.v2player_download_chapter.tr(args: [title]),
          child: Material(
            color: Colors.transparent,
            shape: const CircleBorder(),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: onDownload,
              child: Center(
                child: AppIcon(AppIcons.download, size: 20, color: c.inkSoft),
              ),
            ),
          ),
        );
    }
  }
}

/// "0:16 dan davom etadi" — joriy bobning jonli pozitsiyasi.
class _ResumeLine extends StatelessWidget {
  const _ResumeLine({required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) {
    final position = AudioPlayerService.instance.positionNotifier;
    return ValueListenableBuilder<Duration>(
      valueListenable: position,
      builder: (context, pos, _) {
        if (pos.inSeconds <= 0) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: 1),
          child: Text(
            LocaleKeys.v2player_resume_from.tr(args: [ListenFormat.clock(pos)]),
            style: TextStyle(
              fontSize: 12,
              height: 16 / 12,
              fontWeight: FontWeight.w600,
              color: color,
            ),
          ),
        );
      },
    );
  }
}

/// 26x26: track halqa (r10, 2.5) + progress yoyi (tepadan) + markazda 6x6
/// kvadrat (PlayerSheets "Yuklanmoqda").
class _DownloadRingPainter extends CustomPainter {
  _DownloadRingPainter({
    required this.progress,
    required this.track,
    required this.color,
  });

  final double progress;
  final Color track;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / 26;
    final center = Offset(13 * s, 13 * s);
    final radius = 10 * s;
    final stroke = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5 * s;
    canvas.drawCircle(center, radius, stroke..color = track);
    if (progress > 0) {
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        -math.pi / 2,
        2 * math.pi * progress.clamp(0.0, 1.0),
        false,
        stroke
          ..color = color
          ..strokeCap = StrokeCap.round,
      );
    }
    canvas.drawRect(
      Rect.fromLTWH(10 * s, 10 * s, 6 * s, 6 * s),
      Paint()..color = color,
    );
  }

  @override
  bool shouldRepaint(_DownloadRingPainter old) =>
      old.progress != progress || old.track != track || old.color != color;
}
