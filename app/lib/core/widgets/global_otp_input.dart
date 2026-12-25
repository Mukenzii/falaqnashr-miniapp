import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:pinput/pinput.dart';
import '../theme/app_colors.dart';
import '../theme/app_typography.dart';

class GlobalOtpInput extends StatelessWidget {
  final TextEditingController? controller;
  final void Function(String)? onCompleted;
  final int length;
  final bool hasError;
  final bool isSuccess;
  final FocusNode? focusNode;
  final bool autofocus;

  const GlobalOtpInput({
    super.key,
    this.controller,
    this.onCompleted,
    this.length = 5,
    this.hasError = false,
    this.isSuccess = false,
    this.focusNode,
    this.autofocus = true,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    // Standart ko'rinish (#D5D8DF)
    final defaultTheme = PinTheme(
      width: 56.w,
      height: 56.h,
      textStyle: AppTypography.bodyRegular.copyWith(
        fontSize: 20.sp,
        color: isDark ? Colors.white : AppColors.darkGrey,
      ),
      decoration: BoxDecoration(
        color: isDark ? AppColors.darkInputSurface : Colors.white,
        borderRadius: BorderRadius.circular(16.r),
        border: Border.all(
          color: isDark
              ? AppColors.divider.withValues(alpha: 0.3)
              : AppColors.divider,
          width: 1.w,
        ),
      ),
    );

    // Tanlangan (Fokuslangan) holat (#99B4EC)
    final focusedTheme = defaultTheme.copyWith(
      decoration: defaultTheme.decoration!.copyWith(
        border: Border.all(color: const Color(0xFF99B4EC), width: 1.5.w),
      ),
    );

    // Xato holat (Qizil)
    final errorTheme = defaultTheme.copyWith(
      decoration: defaultTheme.decoration!.copyWith(
        border: Border.all(color: AppColors.error, width: 1.5.w),
      ),
    );

    // Muvaffaqiyatli holat (#97CCB5)
    final successTheme = defaultTheme.copyWith(
      decoration: defaultTheme.decoration!.copyWith(
        border: Border.all(color: AppColors.success, width: 1.5.w),
      ),
    );

    return Pinput(
      length: length,
      controller: controller,
      focusNode: focusNode,
      autofocus: autofocus,
      onCompleted: onCompleted,
      defaultPinTheme: hasError
          ? errorTheme
          : isSuccess
          ? successTheme
          : defaultTheme,
      focusedPinTheme: focusedTheme,
      errorPinTheme: errorTheme,
      forceErrorState: hasError,

      // ── SMS Autofill Sozlamalari ──────────────────────────────────────────────
      // iOS va Android uchun klaviatura tepasida SMS taklifini chiqaradi
      autofillHints: const [AutofillHints.oneTimeCode],

      keyboardType: TextInputType.number,
      textInputAction: TextInputAction.done,
      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
      hapticFeedbackType: HapticFeedbackType.lightImpact,
      showCursor: true,
    );
  }
}
