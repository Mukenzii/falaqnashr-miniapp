import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/errors/failures.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/global_button.dart';
import '../../../../injection_container.dart';

/// Backend `403 code: SUBSCRIPTION_FORMAT_NOT_COVERED` — obuna so'ralgan
/// formatni (masalan Silver'da audio) qamramaydi.
const String formatNotCoveredCode = 'SUBSCRIPTION_FORMAT_NOT_COVERED';

bool isFormatNotCovered(Failure failure) =>
    failure is ServerFailure && failure.code == formatNotCoveredCode;

/// "Gold'ga o'tish" taklifi: bottom sheet, tugma obuna sahifasini ochadi.
/// [message] — backend xabari (foydalanuvchi tilida); bo'lmasa lokal matn.
Future<void> showFormatUpsellSheet(BuildContext context, {String? message}) {
  if (sl<ReviewModeService>().isPaymentHidden) return Future.value();
  final isDark = Theme.of(context).brightness == Brightness.dark;
  final textPrimary = isDark ? Colors.white : const Color(0xFF0F1115);
  return showModalBottomSheet<void>(
    context: context,
    useRootNavigator: true,
    backgroundColor: isDark ? const Color(0xFF1D1E24) : Colors.white,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20.r)),
    ),
    builder: (ctx) => SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(16.w, 12.h, 16.w, 16.h),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 40.w,
                height: 4.h,
                decoration: BoxDecoration(
                  color: AppColors.grey.withValues(alpha: 0.4),
                  borderRadius: BorderRadius.circular(2.r),
                ),
              ),
            ),
            SizedBox(height: 20.h),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                  width: 60.w,
                  height: 60.w,
                  child: Image.asset('assets/images/premium_sheet.png'),
                ),
                SizedBox(width: 12.w),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        LocaleKeys.premium_upsell_title.tr(),
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 16.sp,
                          fontWeight: FontWeight.w600,
                          color: textPrimary,
                        ),
                      ),
                      SizedBox(height: 4.h),
                      Text(
                        (message != null && message.isNotEmpty)
                            ? message
                            : LocaleKeys.premium_upsell_message.tr(),
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 14.sp,
                          color: AppColors.textSecondary,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            SizedBox(height: 24.h),
            GlobalButton(
              text: LocaleKeys.premium_upsell_button.tr(),
              onPressed: () {
                final router = GoRouter.of(ctx);
                Navigator.of(ctx).pop();
                router.push(AppRoutes.subscription);
              },
            ),
          ],
        ),
      ),
    ),
  );
}
