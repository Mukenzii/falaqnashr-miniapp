import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:go_router/go_router.dart';

import '../localization/locale_keys.g.dart';
import '../theme/app_colors.dart';
import '../theme/app_typography.dart';
import '../router/app_routes.dart';
import 'global_button.dart';

/// Premium bottom sheet prompting guests to log in/sign up.
void showGuestLoginSheet(BuildContext context) {
  final isDark = Theme.of(context).brightness == Brightness.dark;

  showModalBottomSheet(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    backgroundColor: isDark ? const Color(0xFF1D1E24) : Colors.white,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20.r)),
    ),
    builder: (context) {
      return SafeArea(
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 24.w, vertical: 20.h),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // Drag Handle
              Center(
                child: Container(
                  width: 40.w,
                  height: 4.h,
                  decoration: BoxDecoration(
                    color: isDark ? const Color(0xFF3E4049) : const Color(0xFFE5E7EB),
                    borderRadius: BorderRadius.circular(2.r),
                  ),
                ),
              ),
              SizedBox(height: 28.h),

              // Circular Key Icon
              Container(
                width: 72.w,
                height: 72.w,
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.1),
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  Icons.vpn_key_rounded,
                  color: AppColors.primary,
                  size: 32.w,
                ),
              ),
              SizedBox(height: 20.h),

              // Title
              Text(
                LocaleKeys.auth_guest_prompt_title.tr(),
                style: AppTypography.headlineBold.copyWith(
                  color: isDark ? Colors.white : const Color(0xFF0F1115),
                  fontSize: 20.sp,
                ),
                textAlign: TextAlign.center,
              ),
              SizedBox(height: 10.h),

              // Description Body
              Text(
                LocaleKeys.auth_guest_prompt_body.tr(),
                style: AppTypography.bodyRegular.copyWith(
                  color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF6B7280),
                  fontSize: 14.sp,
                  height: 1.4,
                ),
                textAlign: TextAlign.center,
              ),
              SizedBox(height: 32.h),

              // Login Button
              GlobalButton(
                text: LocaleKeys.auth_guest_prompt_login_btn.tr(),
                onPressed: () {
                  Navigator.pop(context); // close sheet
                  context.go(AppRoutes.signUp); // navigate to auth page
                },
              ),
              SizedBox(height: 8.h),
            ],
          ),
        ),
      );
    },
  );
}
