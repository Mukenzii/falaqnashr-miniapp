import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../../../../core/theme/app_colors.dart';

/// Reusable section header: "New" + "All" / "See all" button
class SectionHeader extends StatelessWidget {
  final String title;
  final String actionLabel;
  final VoidCallback? onActionTap;
  final bool actionIsColored;

  const SectionHeader({
    super.key,
    required this.title,
    required this.actionLabel,
    this.onActionTap,
    this.actionIsColored = false,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Expanded(
          child: Text(
            title,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontFamily: 'Inter',
              fontSize: 18.sp,
              fontWeight: FontWeight.w400, // Regular
              color: isDark ? const Color(0xFFF2F3F5) : const Color(0xFF0F1115),
              height: 24 / 18,
            ),
          ),
        ),
        SizedBox(width: 12.w),
        GestureDetector(
          onTap: onActionTap,
          child: Text(
            actionLabel,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontFamily: 'Inter',
              fontSize: 14.sp,
              fontWeight: FontWeight.w500, // Medium
              color: actionIsColored
                  ? AppColors.primary
                  : (isDark ? const Color(0xFFC1C6CF) : const Color(0xFF788297)),
              height: 20 / 14,
            ),
          ),
        ),
      ],
    );
  }
}
