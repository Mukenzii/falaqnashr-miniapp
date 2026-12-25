import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../v2_icons.dart';
import 'v2_kit.dart';

enum ProfilePhotoAction { gallery, camera, remove }

/// O'z rasmini yuklash (qaror Q15: maskot avatarlar bilan birga qoladi).
/// Dizaynda alohida ekran yo'q — v2 sheet uslubida.
Future<ProfilePhotoAction?> showPhotoOptionsSheet(
  BuildContext context, {
  required bool canRemove,
}) {
  return showProfileSheet<ProfilePhotoAction>(
    context,
    gap: 6,
    builder: (ctx) {
      final c = ctx.c;
      Widget row(
        ProfilePhotoAction action,
        AppIconData icon,
        String label, {
        bool danger = false,
      }) {
        return InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () => Navigator.of(ctx).pop(action),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 60),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: danger ? c.errorSoft : c.surfaceSunken,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: AppIcon(
                    icon,
                    size: 22,
                    color: danger ? c.errorStrong : c.ink,
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Text(
                    label,
                    style: TextStyle(
                      fontSize: 16,
                      height: 22 / 16,
                      fontWeight: FontWeight.w600,
                      color: danger ? c.errorStrong : c.ink,
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      }

      return Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: ProfileSheetTitle(
              title: LocaleKeys.profile_photo.tr(),
              closeTooltip: LocaleKeys.v2profile_close.tr(),
            ),
          ),
          row(
            ProfilePhotoAction.gallery,
            ProfileIcons.image,
            LocaleKeys.profile_choose_from_gallery.tr(),
          ),
          row(
            ProfilePhotoAction.camera,
            ProfileIcons.camera,
            LocaleKeys.profile_take_photo.tr(),
          ),
          if (canRemove)
            row(
              ProfilePhotoAction.remove,
              AppIcons.trash,
              LocaleKeys.profile_remove_photo.tr(),
              danger: true,
            ),
        ],
      );
    },
  );
}
