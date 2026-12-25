import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:easy_localization/easy_localization.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/book_cover.dart';
import '../../../../injection_container.dart';
import '../../../main/data/models/book_model.dart';

class GridBookCard extends StatelessWidget {
  final BookModel book;
  final VoidCallback? onTap;

  /// Muqova atrofida yengil soya — oq fonda kartani biroz ajratib turadi.
  final bool withShadow;

  const GridBookCard({
    super.key,
    required this.book,
    this.onTap,
    this.withShadow = false,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    // Format price with spaces, e.g. 45000 -> "45 000"
    String formattedPrice = '';
    if (book.price != null) {
      formattedPrice = NumberFormat('#,###', 'uz')
          .format(book.price)
          .replaceAll(',', ' ');
    }

    return GestureDetector(
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          // Cover image with AspectRatio 0.72 (Rectangular aspect ratio matching the mockup)
          DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(8),
              boxShadow: withShadow
                  ? [
                      BoxShadow(
                        color: isDark
                            ? Colors.black.withValues(alpha: 0.35)
                            : Colors.black.withValues(alpha: 0.12),
                        blurRadius: 10,
                        offset: const Offset(0, 4),
                      ),
                    ]
                  : null,
            ),
            child: AspectRatio(
              aspectRatio: 0.72,
              child: BookCover(
                source: book.imageSource,
                radius: 8,
              ),
            ),
          ),
          SizedBox(height: 6.h),
          // Title
          Text(
            book.title,
            style: TextStyle(
              fontFamily: 'Inter',
              fontSize: 12.sp,
              fontWeight: FontWeight.w500,
              color: isDark ? Colors.white : const Color(0xFF0F1115),
              height: 1.2,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          SizedBox(height: 2.h),
          // Price
          if (book.price != null && !sl<ReviewModeService>().isPaymentHidden)
            RichText(
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              text: TextSpan(
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 12.sp,
                  height: 1.2,
                ),
                children: [
                  TextSpan(
                    text: '$formattedPrice ',
                    style: const TextStyle(
                      color: AppColors.primary,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  TextSpan(
                    text: LocaleKeys.main_currency.tr(),
                    style: const TextStyle(
                      color: Color(0xFF788097),
                      fontWeight: FontWeight.w400,
                    ),
                  ),
                ],
              ),
            )
          else if (book.isSubscription)
            Text(
              LocaleKeys.premium_menu.tr(),
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 12.sp,
                fontWeight: FontWeight.w600,
                color: AppColors.primary,
                height: 1.2,
              ),
            )
          else
            Text(
              LocaleKeys.main_free.tr(),
              style: TextStyle(
                fontFamily: 'Inter',
                fontSize: 12.sp,
                fontWeight: FontWeight.w600,
                color: AppColors.primary,
                height: 1.2,
              ),
            ),
          SizedBox(height: 4.h),
          // Rating Row
          Row(
            children: [
              Icon(
                Icons.star_rounded,
                color: const Color(0xFF788297),
                size: 16.w,
              ),
              SizedBox(width: 2.w),
              Text(
                book.rating?.toString() ?? '0.0',
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 12.sp,
                  fontWeight: FontWeight.w400,
                  color: const Color(0xFF788297),
                  height: 1.2,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
