import 'dart:math' as math;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/app_image_cache.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../data/models/notification_model.dart';
import '../v2_icons.dart';

/// Dizayn kadri holat paneli (390x844) — `padding-top` shu bilan birga.
const double _designStatusBar = 47;

double notifTopInset(BuildContext context, double designTop) =>
    MediaQuery.paddingOf(context).top +
    math.max(0, designTop - _designStatusBar);

double notifBottomInset(BuildContext context, double designBottom) =>
    math.max(designBottom, MediaQuery.viewPaddingOf(context).bottom + 8);

/// AppBar'siz sahifalar uchun holat paneli ikonkalari rangi.
class NotifStatusBarStyle extends StatelessWidget {
  const NotifStatusBarStyle({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: (context.c.isDark
            ? SystemUiOverlayStyle.light
            : SystemUiOverlayStyle.dark)
        .copyWith(statusBarColor: Colors.transparent),
    child: child,
  );
}

/// Sarlavha: 44 "Orqaga" · markazda 17/22·700 · 44 o'ng slot.
class NotifHeader extends StatelessWidget {
  const NotifHeader({
    super.key,
    required this.title,
    this.trailing,
    this.designTop = 52,
    this.bottom = 0,
    this.gap = 8,
    this.backIcon = AppIcons.back,
  });

  final String title;
  final Widget? trailing;
  final double designTop;
  final double bottom;
  final double gap;
  final AppIconData backIcon;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: EdgeInsets.fromLTRB(
        8,
        notifTopInset(context, designTop),
        8,
        bottom,
      ),
      child: Row(
        children: [
          AppIconButton(
            icon: backIcon,
            tooltip: LocaleKeys.v2notif_back_a11y.tr(),
            color: c.ink,
            onPressed: () => Navigator.of(context).maybePop(),
          ),
          SizedBox(width: gap),
          Expanded(
            child: Text(
              title,
              textAlign: TextAlign.center,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 17,
                height: 22 / 17,
                fontWeight: FontWeight.w700,
                color: c.ink,
              ),
            ),
          ),
          SizedBox(width: gap),
          SizedBox(width: 44, height: 44, child: trailing),
        ],
      ),
    );
  }
}

/// Dizayndagi switch: 52x32 pill, 26px oq tugmacha. Yoqilgan — primaryStrong,
/// o'chiq — track (dizaynda light #D5D8DF = divider, dark #3A3F4A).
class V2Switch extends StatelessWidget {
  const V2Switch({
    super.key,
    required this.value,
    required this.onChanged,
    required this.label,
  });

  final bool value;
  final ValueChanged<bool>? onChanged;
  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final off = c.isDark ? const Color(0xFF3A3F4A) : c.divider;
    return Semantics(
      toggled: value,
      enabled: onChanged != null,
      label: label,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onChanged == null ? null : () => onChanged!(!value),
        child: AnimatedContainer(
          duration: AppMotion.fast,
          curve: Curves.easeOut,
          width: 52,
          height: 32,
          padding: const EdgeInsets.all(3),
          alignment: value ? Alignment.centerRight : Alignment.centerLeft,
          decoration: BoxDecoration(
            color: value ? c.primaryStrong : off,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Container(
            width: 26,
            height: 26,
            decoration: const BoxDecoration(
              color: Colors.white,
              shape: BoxShape.circle,
            ),
          ),
        ),
      ),
    );
  }
}

/// Tur bo'yicha ikonka va ranglar (dizayndagi `ibg/ifg`).
@immutable
class NotifVisual {
  const NotifVisual(this.icon, this.bg, this.fg);

  final AppIconData icon;
  final Color bg;
  final Color fg;

  factory NotifVisual.of(NotificationType type, AppPalette c) =>
      switch (type) {
        NotificationType.newBook => NotifVisual(
          AppIcons.book,
          c.primarySoft,
          c.primary,
        ),
        NotificationType.reminder => NotifVisual(
          AppIcons.flame,
          c.accentSoft,
          c.accent,
        ),
        NotificationType.promo => NotifVisual(
          NotifIcons.tag,
          c.primarySoft,
          c.primary,
        ),
        NotificationType.licenseExpiry => NotifVisual(
          NotifIcons.calendar,
          c.primarySoft,
          c.primary,
        ),
        NotificationType.reviewReply => NotifVisual(
          NotifIcons.message,
          c.primarySoft,
          c.primary,
        ),
        NotificationType.achievement => NotifVisual(
          NotifIcons.gift,
          c.accentSoft,
          c.accent,
        ),
        NotificationType.subscriptionExpiry => NotifVisual(
          NotifIcons.calendar,
          c.accentSoft,
          c.accent,
        ),
        NotificationType.system || NotificationType.unknown => NotifVisual(
          NotifIcons.info,
          c.surfaceSunken,
          c.ink,
        ),
      };
}

/// "Bugun" / "Kecha" / "25 sentabr 2026".
String notifDayLabel(BuildContext context, DateTime dt) {
  final local = dt.toLocal();
  final now = DateTime.now();
  final day = DateTime(local.year, local.month, local.day);
  final today = DateTime(now.year, now.month, now.day);
  final diff = today.difference(day).inDays;
  if (diff == 0) return LocaleKeys.v2notif_today.tr();
  if (diff == 1) return LocaleKeys.v2notif_yesterday.tr();
  return DateFormat('d MMMM y', context.locale.languageCode).format(local);
}

String notifTime(DateTime dt) => DateFormat('HH:mm').format(dt.toLocal());

/// Tarmoq rasmi (muqova) — xatoda [fallback].
class NotifNetworkImage extends StatelessWidget {
  const NotifNetworkImage({
    super.key,
    required this.url,
    required this.width,
    required this.height,
    this.fallback,
  });

  final String url;
  final double width;
  final double height;
  final Widget? fallback;

  @override
  Widget build(BuildContext context) {
    final dpr = MediaQuery.devicePixelRatioOf(context);
    return CachedNetworkImage(
      imageUrl: url,
      cacheManager: AppImageCache.instance,
      width: width,
      height: height,
      fit: BoxFit.cover,
      memCacheWidth: (width * dpr).round(),
      fadeInDuration: const Duration(milliseconds: 100),
      placeholder: (_, _) => ColoredBox(color: context.c.surfaceSunken),
      errorWidget: (_, _, _) =>
          fallback ?? ColoredBox(color: context.c.surfaceSunken),
    );
  }
}
