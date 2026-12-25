import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../network/app_image_cache.dart';
import '../theme/app_colors.dart';

/// Renders a book cover from either a network URL (http...) or a local asset
/// path, with a graceful placeholder/error fallback. Used everywhere a cover
/// is shown so catalog (network) and legacy (asset) sources both work.
class BookCover extends StatelessWidget {
  final String source;
  final double? width;
  final double? height;
  final double radius;
  final BoxFit fit;

  const BookCover({
    super.key,
    required this.source,
    this.width,
    this.height,
    this.radius = 8,
    this.fit = BoxFit.cover,
  });

  bool get _isNetwork => source.startsWith('http');

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    // Rasmni ko'rsatiladigan o'lchamda dekod qilamiz (xotira tejaladi → ko'proq
    // rasm keshda qoladi → orqaga qaytganda qayta yuklash kamayadi).
    // MUHIM: width `double.infinity` bo'lishi mumkin (masalan listen player
    // muqovasi) — u holda `.round()` "Infinity or NaN toInt" bilan crash beradi,
    // shuning uchun faqat chekli, musbat kenglikda memCacheWidth qo'llaymiz.
    final dpr = MediaQuery.devicePixelRatioOf(context);
    final int? memCacheWidth = (width != null && width!.isFinite && width! > 0)
        ? (width! * dpr).round()
        : null;

    Widget placeholder() => Container(
          width: width,
          height: height,
          color: isDark ? const Color(0xFF2A2A2A) : AppColors.grey.withValues(alpha: 0.2),
        );

    Widget error() => Container(
          width: width,
          height: height,
          color: isDark ? const Color(0xFF2A2A2A) : const Color(0xFFF2F3F5),
          alignment: Alignment.center,
          child: Icon(Icons.book_outlined, size: 28.w, color: AppColors.grey),
        );

    final Widget image = _isNetwork
        ? CachedNetworkImage(
            imageUrl: source,
            cacheManager: AppImageCache.instance,
            width: width,
            height: height,
            fit: fit,
            memCacheWidth: memCacheWidth,
            // Keshdagi rasm darhol chiqsin — 500ms default fade "kechikish"
            // taassurotini beradi.
            fadeInDuration: const Duration(milliseconds: 100),
            placeholderFadeInDuration: Duration.zero,
            placeholder: (_, _) => placeholder(),
            errorWidget: (_, _, _) => error(),
          )
        : Image.asset(
            source,
            width: width,
            height: height,
            fit: fit,
            filterQuality: FilterQuality.medium,
            errorBuilder: (_, _, _) => error(),
          );

    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: image,
    );
  }
}
