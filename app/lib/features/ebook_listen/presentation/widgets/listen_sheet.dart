import 'package:flutter/material.dart';

import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../v2_icons.dart';

/// Pleyer sheet'lari (V2Chapters, V2Speed, V2Timer). Ko'rinishi
/// [showAppSheet] bilan bir xil (surface, tepasi r24, outline, grab 40x5,
/// padding 10/·/28) — farqi: dizaynda grab bilan kontent orasidagi masofa
/// va yon padding har sheet'da boshqacha.
Future<T?> showListenSheet<T>(
  BuildContext context, {
  required WidgetBuilder builder,
  double horizontalPadding = 20,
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
    builder: (ctx) => SafeArea(
      top: false,
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          horizontalPadding,
          10,
          horizontalPadding,
          28,
        ),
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
    ),
  );
}

/// Sheet sarlavhasi: chapda 18/700 sarlavha (+ ixtiyoriy izoh), o'ngda
/// yopish (iconBtn 44, X 22) — V2Speed / V2Timer.
class ListenSheetHeader extends StatelessWidget {
  const ListenSheetHeader({
    super.key,
    required this.title,
    required this.closeLabel,
    this.subtitle,
  });

  final String title;
  final String? subtitle;
  final String closeLabel;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                title,
                style: TextStyle(
                  fontSize: 18,
                  height: 22 / 18,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
              if (subtitle != null)
                Text(
                  subtitle!,
                  style: TextStyle(
                    fontSize: 13,
                    height: 18 / 13,
                    color: c.inkSoft,
                  ),
                ),
            ],
          ),
        ),
        AppIconButton(
          icon: PlayerIcons.close,
          iconSize: 22,
          tooltip: closeLabel,
          onPressed: () => Navigator.of(context).maybePop(),
        ),
      ],
    );
  }
}
