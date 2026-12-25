import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter_svg/flutter_svg.dart';
import '../localization/locale_keys.g.dart';
import '../theme/app_colors.dart';
import '../theme/app_typography.dart';

class SearchInput extends StatelessWidget {
  final bool readOnly;
  final VoidCallback? onTap;
  final TextEditingController? controller;
  final FocusNode? focusNode;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final VoidCallback? onClear;
  final bool autoFocus;

  const SearchInput({
    super.key,
    this.readOnly = false,
    this.onTap,
    this.controller,
    this.focusNode,
    this.onChanged,
    this.onSubmitted,
    this.onClear,
    this.autoFocus = false,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    Widget inputField = Container(
      height: 54.h,
      padding: EdgeInsets.fromLTRB(12.w, 4.h, 12.w, 4.h),
      decoration: BoxDecoration(
        color: isDark ? AppColors.darkInputSurface : AppColors.inputSurface,
        borderRadius: BorderRadius.circular(16.r),
      ),
      child: Row(
        children: [
          SvgPicture.asset(
            'assets/icons/search_normal.svg',
            width: 24.w,
            height: 24.h,
            colorFilter: const ColorFilter.mode(AppColors.grey, BlendMode.srcIn),
          ),
          SizedBox(width: 12.w),
          Expanded(
            child: TextField(
              controller: controller,
              focusNode: focusNode,
              readOnly: readOnly,
              autofocus: autoFocus,
              onChanged: onChanged,
              onSubmitted: onSubmitted,
              decoration: InputDecoration(
                hintText: LocaleKeys.main_search.tr(),
                hintStyle: AppTypography.bodyRegular.copyWith(
                  color: AppColors.grey,
                  fontSize: 16.sp,
                ),
                border: InputBorder.none,
                isDense: true,
                contentPadding: EdgeInsets.zero,
              ),
              style: AppTypography.bodyRegular.copyWith(
                color: isDark ? Colors.white : Colors.black,
                fontSize: 16.sp,
              ),
            ),
          ),
          if (controller != null && controller!.text.isNotEmpty && !readOnly) ...[
            SizedBox(width: 8.w),
            Semantics(
              button: true,
              label: LocaleKeys.v2search_clear_a11y.tr(),
              excludeSemantics: true,
              child: GestureDetector(
                onTap: onClear,
                child: SvgPicture.asset(
                  'assets/icons/close_circle.svg',
                  width: 24.w,
                  height: 24.h,
                  colorFilter: const ColorFilter.mode(AppColors.grey, BlendMode.srcIn),
                ),
              ),
            ),
          ],
        ],
      ),
    );

    if (readOnly && onTap != null) {
      return GestureDetector(
        onTap: onTap,
        child: AbsorbPointer(
          child: inputField,
        ),
      );
    }

    return inputField;
  }
}
