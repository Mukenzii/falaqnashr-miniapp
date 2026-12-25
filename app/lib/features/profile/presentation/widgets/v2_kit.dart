import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../v2_icons.dart';

/// Dizayn kadri (390x844) holat paneli balandligi. Dizayndagi `padding-top`
/// qiymatlari shu panelni ham o'z ichiga oladi.
const double kDesignStatusBar = 47;

/// Dizayndagi yuqori bo'shliqni ([designTop], panel bilan birga) qurilmaning
/// haqiqiy holat paneliga moslaydi.
double profileTopInset(BuildContext context, double designTop) =>
    MediaQuery.paddingOf(context).top +
    math.max(0, designTop - kDesignStatusBar);

/// Pastki panel / sheet pastki bo'shlig'i: dizayn qiymati, tizim paneli
/// (gesture bar, 3 tugma) undan baland bo'lsa — uning ustida.
double profileBottomInset(BuildContext context, double designBottom) =>
    math.max(designBottom, MediaQuery.viewPaddingOf(context).bottom + 8);

/// AppBar'siz v2 sahifalar uchun holat paneli ikonkalari rangi.
class ProfileStatusBarStyle extends StatelessWidget {
  const ProfileStatusBarStyle({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final dark = context.c.isDark;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: (dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark)
          .copyWith(statusBarColor: Colors.transparent),
      child: child,
    );
  }
}

/// Ichki sahifa sarlavhasi: 44px "Orqaga" · markazda 17/22 sarlavha · 44px
/// o'ng slot. [designTop] — dizayndagi yuqori padding (panel bilan),
/// [gap] — ustunlar orasidagi masofa.
class ProfilePageHeader extends StatelessWidget {
  const ProfilePageHeader({
    super.key,
    required this.title,
    this.onBack,
    this.trailing,
    this.designTop = 52,
    this.bottom = 0,
    this.gap = 8,
    this.backIcon = AppIcons.back,
    this.backTooltip,
  });

  final String title;
  final VoidCallback? onBack;
  final Widget? trailing;
  final double designTop;
  final double bottom;
  final double gap;
  final AppIconData backIcon;
  final String? backTooltip;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: EdgeInsets.fromLTRB(
        8,
        profileTopInset(context, designTop),
        8,
        bottom,
      ),
      child: Row(
        children: [
          AppIconButton(
            icon: backIcon,
            tooltip:
                backTooltip ??
                MaterialLocalizations.of(context).backButtonTooltip,
            color: c.ink,
            onPressed: onBack ?? () => Navigator.of(context).maybePop(),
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

/// Menyu guruhidagi bitta qator ma'lumoti (V2Profile `groups[].rows`).
class ProfileMenuItem {
  const ProfileMenuItem({
    required this.title,
    required this.onTap,
    this.icon,
    this.leading,
    this.subtitle,
    this.iconBg,
    this.iconFg,
    this.titleColor,
    this.showChevron = true,
  });

  final String title;
  final String? subtitle;
  final AppIconData? icon;

  /// Ikonka o'rniga maxsus vidjet (masalan obuna rasmi).
  final Widget? leading;
  final Color? iconBg;
  final Color? iconFg;
  final Color? titleColor;
  final bool showChevron;
  final VoidCallback? onTap;
}

/// Karta ichidagi menyu guruhi: r24, surface, outline, shadowCard. Qatorlar
/// 60px, 40px ikonka plitkasi (r12), 16/22·600 sarlavha, 13/18 izoh.
class ProfileMenuGroup extends StatelessWidget {
  const ProfileMenuGroup({super.key, required this.items});

  final List<ProfileMenuItem> items;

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
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var i = 0; i < items.length; i++)
              _MenuRow(item: items[i], first: i == 0),
          ],
        ),
      ),
    );
  }
}

class _MenuRow extends StatelessWidget {
  const _MenuRow({required this.item, required this.first});

  final ProfileMenuItem item;
  final bool first;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final sub = item.subtitle;
    return InkWell(
      onTap: item.onTap,
      child: Container(
        constraints: const BoxConstraints(minHeight: 60),
        padding: const EdgeInsets.fromLTRB(16, 8, 14, 8),
        decoration: BoxDecoration(
          border: first ? null : Border(top: BorderSide(color: c.outline)),
        ),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: item.iconBg ?? c.surfaceSunken,
                borderRadius: BorderRadius.circular(12),
              ),
              child:
                  item.leading ??
                  (item.icon == null
                      ? null
                      : AppIcon(
                          item.icon!,
                          size: 22,
                          color: item.iconFg ?? c.ink,
                        )),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    item.title,
                    style: TextStyle(
                      fontSize: 16,
                      height: 22 / 16,
                      fontWeight: FontWeight.w600,
                      color: item.titleColor ?? c.ink,
                    ),
                  ),
                  if (sub != null && sub.isNotEmpty) ...[
                    const SizedBox(height: 1),
                    Text(
                      sub,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 13,
                        height: 18 / 13,
                        color: c.inkSoft,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            if (item.showChevron) ...[
              const SizedBox(width: 14),
              AppIcon(AppIcons.chevronRight, size: 20, color: c.inkMuted),
            ],
          ],
        ),
      ),
    );
  }
}

/// "Xavfli" asosiy tugma (btnP + `background: var(--error)`): 52px pill,
/// 16/700 oq matn. [onPressed] null — nofaol.
class ProfileDangerButton extends StatefulWidget {
  const ProfileDangerButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.loading = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool loading;

  @override
  State<ProfileDangerButton> createState() => _ProfileDangerButtonState();
}

class _ProfileDangerButtonState extends State<ProfileDangerButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final enabled = widget.onPressed != null && !widget.loading;
    var bg = _pressed ? c.errorStrong : c.error;
    var fg = c.onPrimary;
    if (!enabled && !widget.loading) {
      bg = c.surfaceSunken;
      fg = c.inkMuted;
    }
    return Semantics(
      button: true,
      enabled: enabled,
      label: widget.label,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: enabled ? (_) => setState(() => _pressed = true) : null,
        onTapUp: enabled ? (_) => setState(() => _pressed = false) : null,
        onTapCancel: enabled ? () => setState(() => _pressed = false) : null,
        onTap: enabled ? widget.onPressed : null,
        child: AnimatedContainer(
          duration: AppMotion.fast,
          constraints: const BoxConstraints(minHeight: 52),
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 20),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
          ),
          child: widget.loading
              ? SizedBox(
                  width: 22,
                  height: 22,
                  child: CircularProgressIndicator(strokeWidth: 2.4, color: fg),
                )
              : Text(
                  widget.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 16,
                    height: 20 / 16,
                    fontWeight: FontWeight.w700,
                    color: fg,
                  ),
                ),
        ),
      ),
    );
  }
}

/// Pastga yopishgan panel (V2EditProfile / V2Delete): `padding 14 20 B`,
/// fon, tepada outline chizig'i va shadowUp.
class ProfileBottomBar extends StatelessWidget {
  const ProfileBottomBar({
    super.key,
    required this.child,
    this.designBottom = 28,
    this.color,
  });

  final Widget child;
  final double designBottom;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: EdgeInsets.fromLTRB(
        20,
        14,
        20,
        profileBottomInset(context, designBottom),
      ),
      decoration: BoxDecoration(
        color: color ?? c.bg,
        border: Border(top: BorderSide(color: c.outline)),
        boxShadow: AppShadows.up(c.isDark),
      ),
      child: child,
    );
  }
}

/// Profil sheet'lari (V2Mode, V2Language, V2Avatar): tepasi r24, surface,
/// grab 40x5, padding 10/20/28. [gap] — grab bilan kontent orasidagi
/// masofa (dizaynda `.sheet` gap: 16, til 6, avatar 18).
Future<T?> showProfileSheet<T>(
  BuildContext context, {
  required WidgetBuilder builder,
  double gap = 16,
}) {
  final c = context.c;
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    useRootNavigator: true,
    useSafeArea: true,
    backgroundColor: c.surface,
    barrierColor: c.scrim,
    shape: RoundedRectangleBorder(
      borderRadius: const BorderRadius.vertical(
        top: Radius.circular(AppRadius.xl),
      ),
      side: BorderSide(color: c.outline),
    ),
    builder: (ctx) => Padding(
      padding: EdgeInsets.fromLTRB(20, 10, 20, profileBottomInset(ctx, 28)),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Center(child: SheetGrab()),
          SizedBox(height: gap),
          Flexible(child: builder(ctx)),
        ],
      ),
    ),
  );
}

/// Sheet sarlavhasi: 18/700 matn + 44px "Yopish" tugmasi.
class ProfileSheetTitle extends StatelessWidget {
  const ProfileSheetTitle({
    super.key,
    required this.title,
    required this.closeTooltip,
    this.icon,
  });

  final String title;
  final String closeTooltip;
  final AppIconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w700,
              color: c.ink,
            ),
          ),
        ),
        AppIconButton(
          icon: icon ?? ProfileIcons.close,
          tooltip: closeTooltip,
          iconSize: 22,
          color: c.ink,
          onPressed: () => Navigator.of(context).maybePop(),
        ),
      ],
    );
  }
}

/// Radio belgisi: tanlanganda qalin primary halqa ([selectedBorder]),
/// aks holda 2px divider.
class ProfileRadioDot extends StatelessWidget {
  const ProfileRadioDot({
    super.key,
    required this.selected,
    this.size = 20,
    this.selectedBorder = 6,
  });

  final bool selected;
  final double size;
  final double selectedBorder;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return AnimatedContainer(
      // Tanlov darhol almashadi (eski element so'nib "yonmasin").
      duration: Duration.zero,
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(
          color: selected ? c.primary : c.divider,
          width: selected ? selectedBorder : 2,
        ),
      ),
    );
  }
}
