import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_bottom_nav.dart' show openContinueTarget;
import '../../../../core/services/audio_player_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../continue_target.dart';
import '../v2_icons.dart';
import 'v2_kit.dart';

/// "Davom ettiring" manbalari: o'qilayotgan e-kitob
/// (`GET /library/continue?format=EBOOK`) va tinglanayotgan audio (faol pleyer
/// yoki `?format=AUDIO`) — BACKEND_API §3.18: ikki alohida element.
class _ContinueItems {
  _ContinueItems._(this.reading, this.listening, this.live);

  final ContinueTarget? reading;
  final ContinueTarget? listening;

  /// [listening] hozir pleyerda (pozitsiya jonli).
  final bool live;

  static _ContinueItems read() {
    final svc = ContinueTargetService.instance;
    final audio = AudioPlayerService.instance;
    // Parcha (preview) jonli karta emas — nishon ham uni o'tkazib yuboradi
    // (aks holda serverdagi boshqa audio kitob "jonli" pozitsiya bilan
    // ko'rinardi).
    final active =
        audio.isBookActiveNotifier.value &&
            audio.currentBookId != null &&
            !audio.isPreview
        ? svc.target.value
        : null;
    final liveAudio = active != null && active.format == ContinueFormat.audio
        ? active
        : null;
    final reading = svc.reading;
    final listening = liveAudio ?? svc.listening;
    return _ContinueItems._(reading, listening, liveAudio != null);
  }

  /// Bir marta yaratiladi (singleton notifier'lar) — har qurilishda yangi
  /// `Listenable.merge` bo'lsa, AnimatedBuilder qayta obuna bo'ladi.
  static final Listenable listenable = Listenable.merge([
    ContinueTargetService.instance.target,
    AudioPlayerService.instance.isBookActiveNotifier,
    AudioPlayerService.instance.isPlayingNotifier,
    AudioPlayerService.instance.chapterIndexNotifier,
  ]);
}

/// Jonli bob ichidagi vaqt: "1-bob · 0:16 / 1:15" yoki "1-bob · 0:59 qoldi".
String _liveChapterLine({required bool remaining}) {
  final a = AudioPlayerService.instance;
  final pos = a.positionNotifier.value;
  final dur = a.durationNotifier.value;
  final chapter = LocaleKeys.v2home_chapter_short.tr(
    args: ['${a.currentChapterIndex + 1}'],
  );
  if (dur <= Duration.zero) return chapter;
  if (remaining) {
    final left = dur - pos;
    return '$chapter · ${LocaleKeys.v2home_time_left.tr(args: [formatClock(left.isNegative ? Duration.zero : left)])}';
  }
  return '$chapter · ${formatClock(pos)} / ${formatClock(dur)}';
}

double _liveChapterProgress() {
  final a = AudioPlayerService.instance;
  final dur = a.durationNotifier.value.inMilliseconds;
  if (dur <= 0) return 0;
  return (a.positionNotifier.value.inMilliseconds / dur).clamp(0.0, 1.0);
}

final Listenable _positionListenable = Listenable.merge([
  AudioPlayerService.instance.positionNotifier,
  AudioPlayerService.instance.durationNotifier,
]);

// ── Kitoblar rejimi: "Davom ettiring" ───────────────────────────────────────

class ContinueSection extends StatelessWidget {
  const ContinueSection({super.key, this.topGap = 28});

  /// Bo'lim ko'rinsagina qo'yiladigan yuqori oraliq.
  final double topGap;

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _ContinueItems.listenable,
      builder: (context, _) {
        final items = _ContinueItems.read();
        final cards = <Widget>[
          if (items.reading != null) _ReadingCard(target: items.reading!),
          if (items.listening != null)
            _ListeningCard(target: items.listening!, live: items.live),
        ];
        if (cards.isEmpty) return const SizedBox.shrink();
        final c = context.c;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SizedBox(height: topGap),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Semantics(
                header: true,
                child: Text(
                  LocaleKeys.v2home_continue_title.tr(),
                  style: v2Text(20, 26, weight: FontWeight.w700, color: c.ink),
                ),
              ),
            ),
            const SizedBox(height: 12),
            if (cards.length == 1)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: cards.first,
              )
            else
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (var i = 0; i < cards.length; i++) ...[
                        if (i > 0) const SizedBox(width: 12),
                        SizedBox(width: 306, child: cards[i]),
                      ],
                    ],
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

/// Karta qobig'i: surface, outline, r24, shadowCard, padding 14, gap 14.
class _CardShell extends StatelessWidget {
  const _CardShell({
    required this.coverUrl,
    required this.onTap,
    required this.child,
  });

  final String? coverUrl;
  final VoidCallback onTap;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final r = BorderRadius.circular(AppRadius.xl);
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: r,
        boxShadow: AppShadows.card(c.isDark),
      ),
      child: Material(
        color: c.surface,
        shape: RoundedRectangleBorder(
          borderRadius: r,
          side: BorderSide(color: c.outline),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Align(
                    alignment: Alignment.topLeft,
                    child: V2Cover(
                      url: coverUrl,
                      width: 76,
                      height: 114,
                      shadow: false,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(child: child),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Overline extends StatelessWidget {
  const _Overline({
    required this.icon,
    required this.text,
    required this.color,
  });

  final AppIconData icon;
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        AppIcon(icon, size: 14, color: color),
        const SizedBox(width: 5),
        Flexible(
          child: Text(
            text,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: v2Text(
              11,
              14,
              weight: FontWeight.w700,
              letterSpacing: .44,
              color: color,
            ),
          ),
        ),
      ],
    );
  }
}

class _ReadingCard extends StatelessWidget {
  const _ReadingCard({required this.target});

  final ContinueTarget target;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final t = target;
    final percent = (t.percent * 100).round();
    final total = t.pageCount;
    final progressText = total != null && total > 0
        ? LocaleKeys.v2home_reading_progress.tr(
            namedArgs: {
              'percent': '$percent',
              'page':
                  '${(t.printPage ?? (t.percent * total).round()).clamp(1, total)}',
              'total': '$total',
            },
          )
        : '$percent%';
    return _CardShell(
      coverUrl: t.coverUrl,
      onTap: () => openContinueTarget(context, t),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _Overline(
            icon: AppIcons.book,
            text: LocaleKeys.v2home_reading_label.tr(),
            color: c.primary,
          ),
          const SizedBox(height: 6),
          Text(
            t.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: v2Text(17, 22, weight: FontWeight.w700, color: c.ink),
          ),
          const SizedBox(height: 6),
          Text(
            t.author,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: v2Text(13, 18, color: c.inkSoft),
          ),
          const Spacer(),
          const SizedBox(height: 6),
          AppProgressBar(value: t.percent, height: 6),
          const SizedBox(height: 6),
          Text(
            progressText,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: v2Text(12, 16, color: c.inkSoft),
          ),
        ],
      ),
    );
  }
}

class _ListeningCard extends StatelessWidget {
  const _ListeningCard({required this.target, required this.live});

  final ContinueTarget target;
  final bool live;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final t = target;
    final audio = AudioPlayerService.instance;
    final playing = live && audio.isPlayingNotifier.value;
    return _CardShell(
      coverUrl: t.coverUrl,
      onTap: () => openContinueTarget(context, t),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _Overline(
            icon: AppIcons.headphones,
            text: LocaleKeys.v2home_listening_label.tr(),
            color: c.primary,
          ),
          const SizedBox(height: 6),
          Text(
            t.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: v2Text(17, 22, weight: FontWeight.w700, color: c.ink),
          ),
          const SizedBox(height: 6),
          if (live)
            AnimatedBuilder(
              animation: _positionListenable,
              builder: (context, _) => Text(
                _liveChapterLine(remaining: false),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: v2Text(13, 18, color: c.inkSoft),
              ),
            )
          else
            Text(
              t.author,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: v2Text(13, 18, color: c.inkSoft),
            ),
          const Spacer(),
          const SizedBox(height: 6),
          V2RoundButton(
            icon: playing ? AppIcons.pause : AppIcons.play,
            tooltip: playing
                ? LocaleKeys.v2home_pause_a11y.tr()
                : LocaleKeys.v2home_listen_a11y.tr(),
            background: c.primaryStrong,
            foreground: c.onPrimary,
            onTap: live
                ? audio.togglePlayPause
                : () => openContinueTarget(context, t),
          ),
        ],
      ),
    );
  }
}

// ── Audio rejimi: "TINGLASHDA DAVOM ETING" hero kartasi ─────────────────────

class ListeningHeroCard extends StatelessWidget {
  const ListeningHeroCard({super.key, this.topGap = 24});

  final double topGap;

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _ContinueItems.listenable,
      builder: (context, _) {
        final items = _ContinueItems.read();
        final t = items.listening;
        if (t == null) return const SizedBox.shrink();
        final c = context.c;
        final audio = AudioPlayerService.instance;
        final live = items.live;
        final playing = live && audio.isPlayingNotifier.value;
        return Padding(
          padding: EdgeInsets.fromLTRB(20, topGap, 20, 0),
          child: Material(
            color: c.hero,
            borderRadius: BorderRadius.circular(AppRadius.xl),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () => openContinueTarget(context, t),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    V2Cover(
                      url: t.coverUrl,
                      width: 84,
                      height: 126,
                      shadow: false,
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          // "TINGLASHDA DAVOM ETING" tor telefonda sig'maydi —
                          // "…" bilan kesilmasdan biroz kichrayadi.
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: AlignmentDirectional.centerStart,
                            child: Text(
                              LocaleKeys.v2home_listen_continue_label.tr(),
                              maxLines: 1,
                              style: v2Text(
                                11,
                                14,
                                weight: FontWeight.w700,
                                letterSpacing: .44,
                                color: V2Literal.heroAccent,
                              ),
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            t.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: v2Text(
                              18,
                              23,
                              weight: FontWeight.w700,
                              color: V2Literal.heroInk,
                            ),
                          ),
                          const SizedBox(height: 6),
                          if (live)
                            AnimatedBuilder(
                              animation: _positionListenable,
                              builder: (context, _) => Text(
                                _liveChapterLine(remaining: true),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: v2Text(
                                  13,
                                  18,
                                  color: V2Literal.heroSoft,
                                ),
                              ),
                            )
                          else
                            Text(
                              t.author,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: v2Text(13, 18, color: V2Literal.heroSoft),
                            ),
                          const SizedBox(height: 10),
                          if (live)
                            AnimatedBuilder(
                              animation: _positionListenable,
                              builder: (context, _) =>
                                  _HeroProgress(value: _liveChapterProgress()),
                            )
                          else
                            _HeroProgress(value: t.percent),
                        ],
                      ),
                    ),
                    const SizedBox(width: 16),
                    V2RoundButton(
                      icon: playing ? AppIcons.pause : HomeIcons.playAlt,
                      tooltip: playing
                          ? LocaleKeys.v2home_pause_a11y.tr()
                          : LocaleKeys.v2home_listen_a11y.tr(),
                      size: 56,
                      iconSize: 24,
                      background: Colors.white,
                      foreground: V2Literal.heroIcon,
                      onTap: live
                          ? audio.togglePlayPause
                          : () => openContinueTarget(context, t),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

class _HeroProgress extends StatelessWidget {
  const _HeroProgress({required this.value});

  final double value;

  @override
  Widget build(BuildContext context) => AppProgressBar(
    value: value,
    height: 4,
    color: V2Literal.heroAccent,
    trackColor: Colors.white.withValues(alpha: .18),
  );
}
