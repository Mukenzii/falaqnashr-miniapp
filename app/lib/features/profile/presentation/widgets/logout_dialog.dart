import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../v2_icons.dart';
import 'v2_kit.dart';

/// V2Logout — "Hisobdan chiqasizmi?" markaziy oynasi (`.pop` animatsiyasi).
/// `true` — foydalanuvchi chiqishni tasdiqladi.
Future<bool> showLogoutDialog(BuildContext context) async {
  final c = context.c;
  final label = MaterialLocalizations.of(context).modalBarrierDismissLabel;
  final result = await showGeneralDialog<bool>(
    context: context,
    useRootNavigator: true,
    barrierDismissible: true,
    barrierLabel: label,
    barrierColor: c.scrim,
    transitionDuration: const Duration(milliseconds: 500),
    pageBuilder: (ctx, _, _) => const _LogoutCard(),
    transitionBuilder: (ctx, animation, _, child) {
      // pvPop: scale .7 → 1.05 → 1, cubic-bezier(.2,.9,.3,1.2).
      final scale = Tween<double>(begin: .7, end: 1).animate(
        CurvedAnimation(
          parent: animation,
          curve: const Cubic(.2, .9, .3, 1.2),
          reverseCurve: Curves.easeIn,
        ),
      );
      final fade = CurvedAnimation(
        parent: animation,
        curve: const Interval(0, .7, curve: Curves.easeOut),
      );
      return FadeTransition(
        opacity: fade,
        child: ScaleTransition(scale: scale, child: child),
      );
    },
  );
  return result ?? false;
}

class _LogoutCard extends StatelessWidget {
  const _LogoutCard();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(28),
              boxShadow: AppShadows.float(c.isDark),
            ),
            child: Material(
              color: c.surfaceElevated,
              borderRadius: BorderRadius.circular(28),
              clipBehavior: Clip.antiAlias,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 24, 20, 16),
                child: Semantics(
                  scopesRoute: true,
                  namesRoute: true,
                  label: LocaleKeys.v2profile_logout_title.tr(),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 60,
                        height: 60,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: c.errorSoft,
                          shape: BoxShape.circle,
                        ),
                        child: AppIcon(
                          ProfileIcons.logoutDialog,
                          size: 28,
                          color: c.errorStrong,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        LocaleKeys.v2profile_logout_title.tr(),
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 20,
                          height: 26 / 20,
                          fontWeight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        LocaleKeys.v2profile_logout_body.tr(),
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 15,
                          height: 21 / 15,
                          color: c.inkSoft,
                        ),
                      ),
                      const SizedBox(height: 18),
                      ProfileDangerButton(
                        label: LocaleKeys.v2profile_logout_confirm.tr(),
                        onPressed: () => Navigator.of(context).pop(true),
                      ),
                      const SizedBox(height: 10),
                      AppButton.ghost(
                        label: LocaleKeys.v2profile_cancel.tr(),
                        expand: true,
                        onPressed: () => Navigator.of(context).pop(false),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
