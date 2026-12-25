import 'package:flutter/foundation.dart';
import 'package:flutter_cache_manager/flutter_cache_manager.dart';

/// Rasm (muqova / banner) uchun umumiy disk kesh menejeri.
///
/// `cached_network_image`ning default keshi 30 kundan keyin eskiradi va kesh
/// obyektlari soni cheklangan — ko'p kitobli ro'yxatlarda eski rasmlar diskdan
/// o'chib, qaytib kirilganda qayta yuklanadi. Bu yerda muddatni va obyektlar
/// sonini kattalashtiramiz, shunda rasmlar amalda doimiy keshda qoladi.
class AppImageCache {
  AppImageCache._();

  static const String _key = 'falaqImageCacheV1';

  static final CacheManager instance = CacheManager(
    Config(
      _key,
      stalePeriod: const Duration(days: 60),
      maxNrOfCacheObjects: 1500,
    ),
  );

  /// Rasmlarni fonda DISK keshiga oldindan yuklaydi (dekod qilmaydi).
  ///
  /// Xotiraga (ImageCache) oldindan dekod qilish bu yerda foydasiz edi:
  /// kartalar `memCacheWidth` bilan boshqa o'lchamda (boshqa kesh kaliti)
  /// so'raydi, natijada har rasm to'liq o'lchamda bekorga dekod bo'lardi.
  /// Diskda bo'lsa karta uni darhol o'z o'lchamida o'qiydi.
  static void prefetchUrls(Iterable<String?> urls, {int limit = 20}) {
    final validUrls = urls
        .where((u) => u != null && u.startsWith('http'))
        .cast<String>()
        .toSet()
        .take(limit);
    for (final url in validUrls) {
      instance.getSingleFile(url).then(
        (_) {},
        onError: (Object e) => debugPrint('[AppImageCache] prefetch: $e'),
      );
    }
  }
}
