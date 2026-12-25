import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../v2_icons.dart';
import 'listen_format.dart';

/// Boshqaruv qatori (Player.dc.html): uyqu taymeri (52) · 15s orqaga (56) ·
/// play (76, primaryStrong) · 30s oldinga (56) · tezlik pill (40).
/// Gorizontal padding 16, `space-between`.
class ListenPlayerControls extends StatelessWidget {
  const ListenPlayerControls({
    super.key,
    required this.isPlaying,
    this.isLoading = false,
    required this.playbackSpeed,
    this.sleepLabel,
    required this.onPlayPauseTap,
    required this.onRewind15,
    required this.onForward30,
    required this.onSleepTimerTap,
    required this.onSpeedTap,
  });

  final bool isPlaying;

  /// Audio tayyorlanmoqda va user play'ni kutyapti — play o'rnida spinner.
  final bool isLoading;
  final double playbackSpeed;

  /// Uyqu taymeri faol bo'lsa qolgan vaqt ("29:41").
  final String? sleepLabel;
  final VoidCallback onPlayPauseTap;
  final VoidCallback onRewind15;
  final VoidCallback onForward30;
  final VoidCallback onSleepTimerTap;
  final VoidCallback onSpeedTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final speedText = '${ListenFormat.speed(playbackSpeed)}x';
    final row = Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        _CircleButton(
          size: 52,
          tooltip: LocaleKeys.v2player_sleep_timer.tr(),
          onTap: onSleepTimerTap,
          child: sleepLabel == null
              ? AppIcon(AppIcons.moon, size: 26, color: c.ink)
              : _SleepActive(label: sleepLabel!),
        ),
        _SkipButton(
          icon: PlayerIcons.rewind,
          seconds: 15,
          tooltip: LocaleKeys.v2player_rewind.tr(),
          onTap: onRewind15,
        ),
        _PlayButton(
          isPlaying: isPlaying,
          isLoading: isLoading,
          onTap: onPlayPauseTap,
        ),
        _SkipButton(
          icon: PlayerIcons.forward,
          seconds: 30,
          tooltip: LocaleKeys.v2player_forward.tr(),
          onTap: onForward30,
        ),
        Semantics(
          button: true,
          label: LocaleKeys.v2player_speed_a11y.tr(args: [speedText]),
          excludeSemantics: true,
          child: Material(
            color: c.surfaceSunken,
            shape: const StadiumBorder(),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: onSpeedTap,
              child: Container(
                constraints: const BoxConstraints(minWidth: 52, minHeight: 40),
                padding: const EdgeInsets.symmetric(horizontal: 10),
                alignment: Alignment.center,
                child: Text(
                  speedText,
                  style: TextStyle(
                    fontSize: 15,
                    height: 20 / 15,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: LayoutBuilder(
        builder: (context, constraints) {
          // 52+56+76+56+52 = 292 (+ katta shriftda tezlik pill'i kengayadi).
          // Qator kamida mavjud kenglikda (`space-between`); tugmalar sig'masa
          // qator butunligicha kichrayadi — toshmaydi. Planshetda tugmalar
          // bir-biridan uzoqlashib ketmasin — [_maxWidth].
          final w = math.min(constraints.maxWidth, _maxWidth);
          return Center(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: ConstrainedBox(
                constraints: BoxConstraints(minWidth: w),
                child: IntrinsicWidth(child: row),
              ),
            ),
          );
        },
      ),
    );
  }

  static const double _maxWidth = 420;
}

/// Shaffof dumaloq tugma.
class _CircleButton extends StatelessWidget {
  const _CircleButton({
    required this.size,
    required this.tooltip,
    required this.onTap,
    required this.child,
  });

  final double size;
  final String tooltip;
  final VoidCallback onTap;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Material(
        color: Colors.transparent,
        shape: const CircleBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: SizedBox(
            width: size,
            height: size,
            child: Center(child: child),
          ),
        ),
      ),
    );
  }
}

/// Taymer faol: oy primary rangda + qolgan vaqt.
class _SleepActive extends StatelessWidget {
  const _SleepActive({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return FittedBox(
      fit: BoxFit.scaleDown,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          AppIcon(AppIcons.moon, size: 22, color: c.primary),
          const SizedBox(height: 1),
          Text(
            label,
            style: TextStyle(
              fontSize: 10,
              height: 12 / 10,
              fontWeight: FontWeight.w700,
              color: c.primary,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }
}

/// 56px: aylana o'q (34) va ichida soniyalar (10/800, tepadan 21).
class _SkipButton extends StatelessWidget {
  const _SkipButton({
    required this.icon,
    required this.seconds,
    required this.tooltip,
    required this.onTap,
  });

  final AppIconData icon;
  final int seconds;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return _CircleButton(
      size: 56,
      tooltip: tooltip,
      onTap: onTap,
      child: SizedBox(
        width: 56,
        height: 56,
        child: Stack(
          children: [
            Center(child: AppIcon(icon, size: 34, color: c.ink)),
            Positioned(
              top: 21,
              left: 0,
              right: 0,
              child: Text(
                '$seconds',
                textAlign: TextAlign.center,
                textScaler: TextScaler.noScaling,
                style: TextStyle(
                  fontSize: 10,
                  height: 12 / 10,
                  fontWeight: FontWeight.w800,
                  color: c.ink,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// 76px play/pause (primaryStrong, ikonka 32 onPrimary).
class _PlayButton extends StatelessWidget {
  const _PlayButton({
    required this.isPlaying,
    required this.isLoading,
    required this.onTap,
  });

  final bool isPlaying;
  final bool isLoading;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final label = isPlaying
        ? LocaleKeys.v2player_pause.tr()
        : LocaleKeys.v2player_play.tr();
    return Semantics(
      button: true,
      label: label,
      excludeSemantics: true,
      child: Material(
        color: c.primaryStrong,
        shape: const CircleBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: isLoading ? null : onTap,
          splashColor: c.primaryPressed,
          highlightColor: c.primaryPressed.withValues(alpha: .5),
          child: SizedBox(
            width: 76,
            height: 76,
            child: Center(
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 200),
                transitionBuilder: (child, animation) =>
                    ScaleTransition(scale: animation, child: child),
                child: isLoading
                    ? SizedBox(
                        key: const ValueKey('loading'),
                        width: 28,
                        height: 28,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.5,
                          color: c.onPrimary,
                        ),
                      )
                    : AppIcon(
                        isPlaying ? PlayerIcons.pause : PlayerIcons.play,
                        key: ValueKey<bool>(isPlaying),
                        size: 32,
                        color: c.onPrimary,
                      ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
