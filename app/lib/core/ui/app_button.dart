import 'package:flutter/material.dart';

import '../theme/app_palette.dart';
import '../theme/app_tokens.dart';
import 'app_icon.dart';

enum AppButtonVariant {
  /// btnP — primaryStrong fon, oq matn.
  primary,

  /// btnS — primarySoft fon, primary matn.
  soft,

  /// btnG — shaffof, inkSoft matn (44px).
  ghost,

  /// Mukofot — accent fon ("Mukofotni olish").
  reward,
}

/// Pill tugma (Claude Design · Components). Balandlik: primary/soft/reward
/// 52, ghost 44. [onPressed] null bo'lsa — "Nofaol" holat.
class AppButton extends StatefulWidget {
  const AppButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.variant = AppButtonVariant.primary,
    this.icon,
    this.expand = true,
    this.loading = false,
  });

  const AppButton.soft({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.expand = true,
    this.loading = false,
  }) : variant = AppButtonVariant.soft;

  const AppButton.ghost({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.expand = false,
    this.loading = false,
  }) : variant = AppButtonVariant.ghost;

  const AppButton.reward({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.expand = true,
    this.loading = false,
  }) : variant = AppButtonVariant.reward;

  final String label;
  final VoidCallback? onPressed;
  final AppButtonVariant variant;
  final AppIconData? icon;
  final bool expand;
  final bool loading;

  @override
  State<AppButton> createState() => _AppButtonState();
}

class _AppButtonState extends State<AppButton> {
  bool _pressed = false;

  /// Bosilgan holat faqat primary/ghost ko'rinishida chiziladi — qolganlarida
  /// (soft/reward) tugma bosilganda bekorga qayta qurilmaydi.
  void _setPressed(bool value) {
    if (_pressed == value) return;
    final visible =
        widget.variant == AppButtonVariant.primary ||
        widget.variant == AppButtonVariant.ghost;
    if (visible) {
      setState(() => _pressed = value);
    } else {
      _pressed = value;
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final enabled = widget.onPressed != null && !widget.loading;
    final ghost = widget.variant == AppButtonVariant.ghost;

    late Color bg;
    late Color fg;
    switch (widget.variant) {
      case AppButtonVariant.primary:
        bg = _pressed ? c.primaryPressed : c.primaryStrong;
        fg = c.onPrimary;
      case AppButtonVariant.soft:
        bg = c.primarySoft;
        fg = c.primary;
      case AppButtonVariant.ghost:
        bg = _pressed ? c.surfaceSunken : Colors.transparent;
        fg = c.inkSoft;
      case AppButtonVariant.reward:
        bg = c.accent;
        fg = c.onPrimary;
    }
    if (!enabled && !widget.loading) {
      bg = ghost ? Colors.transparent : c.surfaceSunken;
      fg = c.inkMuted;
    }

    final style = TextStyle(
      fontFamily: 'Inter',
      fontSize: ghost ? 15 : 16,
      height: 20 / 16,
      fontWeight: ghost ? FontWeight.w600 : FontWeight.w700,
      color: fg,
    );

    final child = widget.loading
        ? SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(strokeWidth: 2.4, color: fg),
          )
        : Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (widget.icon != null) ...[
                AppIcon(widget.icon!, size: 20, color: fg),
                const SizedBox(width: 8),
              ],
              Flexible(
                child: Text(
                  widget.label,
                  style: style,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                ),
              ),
            ],
          );

    return Semantics(
      button: true,
      enabled: enabled,
      label: widget.label,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: enabled ? (_) => _setPressed(true) : null,
        onTapUp: enabled ? (_) => _setPressed(false) : null,
        onTapCancel: enabled ? () => _setPressed(false) : null,
        onTap: enabled ? widget.onPressed : null,
        child: AnimatedContainer(
          duration: AppMotion.fast,
          constraints: BoxConstraints(minHeight: ghost ? 44 : 52),
          width: widget.expand ? double.infinity : null,
          padding: EdgeInsets.symmetric(horizontal: ghost ? 16 : 20),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
          ),
          child: child,
        ),
      ),
    );
  }
}

/// 44x44 dumaloq ikonka tugmasi (iconBtn). [filled] — surfaceSunken fon.
class AppIconButton extends StatelessWidget {
  const AppIconButton({
    super.key,
    required this.icon,
    required this.onPressed,
    required this.tooltip,
    this.color,
    this.filled = false,
    this.size = 44,
    this.iconSize = 24,
  });

  final AppIconData icon;
  final VoidCallback? onPressed;
  final String tooltip;
  final Color? color;
  final bool filled;
  final double size;
  final double iconSize;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Tooltip(
      message: tooltip,
      child: Material(
        color: filled ? c.surfaceSunken : Colors.transparent,
        shape: const CircleBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onPressed,
          child: SizedBox(
            width: size,
            height: size,
            child: Center(
              child: AppIcon(icon, size: iconSize, color: color ?? c.ink),
            ),
          ),
        ),
      ),
    );
  }
}
