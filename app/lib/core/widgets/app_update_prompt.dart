import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:io';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
// Paket ham `AppUpdateInfo` nomini eksport qiladi — prefiks bilan ajratamiz.
import 'package:in_app_update/in_app_update.dart' as play;
import 'package:url_launcher/url_launcher.dart';

import '../localization/locale_keys.g.dart';
import '../services/app_update_service.dart';
import '../theme/app_colors.dart';
import '../theme/app_typography.dart';
import '../utils/toast_helper.dart';

/// Yangilash eslatmasini ko'rsatadi: `force` bo'lsa — yopib bo'lmaydigan
/// dialog, `soft` bo'lsa — "Keyinroq" tugmasi bor bottom sheet.
Future<void> showAppUpdatePrompt(
  BuildContext context,
  AppUpdateInfo info,
) async {
  if (info.level == AppUpdateLevel.none) return;

  if (info.level == AppUpdateLevel.force) {
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      useRootNavigator: true,
      builder: (dialogContext) => PopScope(
        // Bloklovchi ekran: orqaga tugmasi ham yopmaydi.
        canPop: false,
        child: _ForceUpdateDialog(info: info),
      ),
    );
    return;
  }

  await AppUpdateService.instance.markSoftPromptShown(info.latestVersion);
  if (!context.mounted) return;

  await showModalBottomSheet<void>(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (sheetContext) => _SoftUpdateSheet(info: info),
  );
}

/// "Yangilash" bosilganda: Android'da Play'ning o'z oqimi, aks holda
/// store sahifasi ochiladi.
Future<void> _startUpdate(
  BuildContext context,
  AppUpdateInfo info, {
  required bool immediate,
}) async {
  if (platIsAndroid && await _tryInAppUpdate(context, immediate)) return;

  final url = info.storeUrl;
  if (url == null || url.isEmpty) {
    if (context.mounted) {
      AppToast.showError(
        context,
        message: LocaleKeys.update_store_error.tr(),
      );
    }
    return;
  }

  try {
    final ok = await launchUrl(
      Uri.parse(url),
      mode: LaunchMode.externalApplication,
    );
    if (!ok && context.mounted) {
      AppToast.showError(context, message: LocaleKeys.update_store_error.tr());
    }
  } catch (e) {
    debugPrint('Store havolasini ochib bo\'lmadi: $e');
    if (context.mounted) {
      AppToast.showError(context, message: LocaleKeys.update_store_error.tr());
    }
  }
}

/// Play In-App Update oqimi. `true` — oqim boshlandi, store havolasi kerak
/// emas. Ilova Play orqali o'rnatilmagan bo'lsa (masalan `adb install`)
/// bu yerda xato bo'ladi va store havolasiga qaytamiz.
Future<bool> _tryInAppUpdate(BuildContext context, bool immediate) async {
  try {
    final updateInfo = await play.InAppUpdate.checkForUpdate();
    if (updateInfo.updateAvailability !=
        play.UpdateAvailability.updateAvailable) {
      return false;
    }

    if (immediate) {
      await play.InAppUpdate.performImmediateUpdate();
      return true;
    }

    if (context.mounted) {
      AppToast.showInfo(context, message: LocaleKeys.update_downloading.tr());
    }
    await play.InAppUpdate.startFlexibleUpdate();
    await play.InAppUpdate.completeFlexibleUpdate();
    return true;
  } catch (e) {
    debugPrint('In-app update ishlamadi, store havolasiga o\'tamiz: $e');
    return false;
  }
}

class _ForceUpdateDialog extends StatelessWidget {
  const _ForceUpdateDialog({required this.info});

  final AppUpdateInfo info;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Dialog(
      backgroundColor: isDark ? const Color(0xFF1D1E24) : Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16.r)),
      insetPadding: EdgeInsets.symmetric(horizontal: 24.w),
      child: Padding(
        padding: EdgeInsets.fromLTRB(20.w, 24.h, 20.w, 20.h),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _UpdateIcon(isDark: isDark),
            SizedBox(height: 16.h),
            Text(
              LocaleKeys.update_required_title.tr(),
              textAlign: TextAlign.center,
              style: AppTypography.headlineBold.copyWith(
                color: isDark ? Colors.white : Colors.black,
                fontSize: 18.sp,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              info.notes ?? LocaleKeys.update_required_body.tr(),
              textAlign: TextAlign.center,
              style: AppTypography.bodyRegular.copyWith(
                color: AppColors.grey,
                fontSize: 14.sp,
                height: 1.4,
              ),
            ),
            SizedBox(height: 24.h),
            _UpdateButton(
              onPressed: () => _startUpdate(context, info, immediate: true),
            ),
          ],
        ),
      ),
    );
  }
}

class _SoftUpdateSheet extends StatelessWidget {
  const _SoftUpdateSheet({required this.info});

  final AppUpdateInfo info;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return SafeArea(
      child: Container(
        margin: EdgeInsets.all(16.w),
        padding: EdgeInsets.fromLTRB(20.w, 24.h, 20.w, 20.h),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF1D1E24) : Colors.white,
          borderRadius: BorderRadius.circular(16.r),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _UpdateIcon(isDark: isDark),
            SizedBox(height: 16.h),
            Text(
              LocaleKeys.update_available_title.tr(),
              textAlign: TextAlign.center,
              style: AppTypography.headlineBold.copyWith(
                color: isDark ? Colors.white : Colors.black,
                fontSize: 18.sp,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              info.notes ?? LocaleKeys.update_available_body.tr(),
              textAlign: TextAlign.center,
              style: AppTypography.bodyRegular.copyWith(
                color: AppColors.grey,
                fontSize: 14.sp,
                height: 1.4,
              ),
            ),
            SizedBox(height: 24.h),
            _UpdateButton(
              onPressed: () {
                Navigator.of(context).pop();
                _startUpdate(context, info, immediate: false);
              },
            ),
            SizedBox(height: 8.h),
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: Text(
                LocaleKeys.update_action_later.tr(),
                style: AppTypography.bodyRegular.copyWith(
                  color: AppColors.grey,
                  fontSize: 15.sp,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _UpdateIcon extends StatelessWidget {
  const _UpdateIcon({required this.isDark});

  final bool isDark;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: 56.w,
        height: 56.w,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: AppColors.primary.withValues(alpha: 0.12),
        ),
        child: Icon(
          Icons.system_update_alt_rounded,
          color: AppColors.primary,
          size: 28.sp,
        ),
      ),
    );
  }
}

class _UpdateButton extends StatelessWidget {
  const _UpdateButton({required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return ElevatedButton(
      onPressed: onPressed,
      style: ElevatedButton.styleFrom(
        backgroundColor: AppColors.primary,
        minimumSize: Size(double.infinity, 52.h),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12.r),
        ),
        elevation: 0,
      ),
      child: Text(
        LocaleKeys.update_action_update.tr(),
        style: AppTypography.bodyRegular.copyWith(
          color: Colors.white,
          fontSize: 16.sp,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}
