import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../localization/locale_keys.g.dart';
import '../services/notification_permission_service.dart';
import '../theme/app_colors.dart';
import '../theme/app_typography.dart';
import '../utils/responsive.dart';

/// OT (Android/iOS) bildirishnoma ruxsati o'chiq bo'lsa ko'rinadigan doimiy
/// eslatma. Bosilsa tizim sozlamalariga yo'naltiradi. Ruxsat berilgach
/// (fondan qaytishda holat yangilanadi) o'zi yo'qoladi.
///
/// Asosiy sahifada ham, bildirishnoma sozlamalari sahifasida ham ishlatiladi —
/// shuning uchun tashqi bo'shliq [margin] orqali sozlanadi.
class NotificationPermissionBanner extends StatelessWidget {
  const NotificationPermissionBanner({super.key, this.margin});

  /// Ko'ringanda qo'llaniladigan tashqi bo'shliq. Yashiringanda (ruxsat bor)
  /// hech qanday bo'shliq egallamaydi.
  final EdgeInsetsGeometry? margin;

  @override
  Widget build(BuildContext context) {
    final service = NotificationPermissionService.instance;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return ValueListenableBuilder<bool>(
      valueListenable: service.isGranted,
      builder: (context, granted, _) {
        if (granted) return const SizedBox.shrink();

        return Padding(
          // Keng ekranda banner butun bo'ylab cho'zilmasin.
          padding:
              margin ??
              context.pageHorizontalPadding(16.w).copyWith(bottom: 16.h),
          child: Material(
            color: isDark
                ? AppColors.primary.withValues(alpha: 0.14)
                : AppColors.primary.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(14),
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: service.openSystemSettings,
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 12.h),
                child: Row(
                  children: [
                    Container(
                      width: 40.w,
                      height: 40.w,
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.16),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        Icons.notifications_off_outlined,
                        color: AppColors.primary,
                        size: 22.w,
                      ),
                    ),
                    SizedBox(width: 12.w),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            LocaleKeys.notification_permission_off_title.tr(),
                            style: AppTypography.bodyRegular.copyWith(
                              fontSize: 14.sp,
                              fontWeight: FontWeight.w600,
                              color: isDark
                                  ? Colors.white
                                  : const Color(0xFF0F1115),
                            ),
                          ),
                          SizedBox(height: 2.h),
                          Text(
                            LocaleKeys.notification_permission_off_desc.tr(),
                            style: AppTypography.bodyRegular.copyWith(
                              fontSize: 12.sp,
                              color: isDark ? Colors.white70 : AppColors.grey,
                            ),
                          ),
                        ],
                      ),
                    ),
                    SizedBox(width: 8.w),
                    Container(
                      padding: EdgeInsets.symmetric(
                        horizontal: 12.w,
                        vertical: 7.h,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.primary,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        LocaleKeys.notification_permission_off_action.tr(),
                        style: AppTypography.bodyRegular.copyWith(
                          fontSize: 12.sp,
                          fontWeight: FontWeight.w600,
                          color: Colors.white,
                        ),
                      ),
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
