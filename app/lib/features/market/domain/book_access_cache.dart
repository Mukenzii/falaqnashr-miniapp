import 'package:flutter/foundation.dart';

import '../../../core/storage/auth_hive_service.dart';
import '../../../injection_container.dart';
import '../../library/data/models/library_models.dart';
import '../../library/domain/usecases/library_usecases.dart';
import '../../purchases/domain/usecases/purchases_usecases.dart';
import '../../subscriptions/domain/usecases/subscriptions_usecases.dart';

/// Foydalanuvchining kitoblarga kirish huquqi (faol obuna, sotib olingan va
/// saqlangan kitoblar) — sessiya davomida xotirada.
///
/// Book detail sahifasi shu keshdan BIRINCHI KADRDAYOQ to'g'ri tugmalarni
/// chizadi. Ilgari sahifa har safar "sotib olinmagan, obuna yo'q" deb ochilib,
/// uchta so'rov tugagach (bir necha soniya) "Obuna sotib olish" tugmasi
/// "O'qish/Tinglash"ga almashib qolardi.
class BookAccessCache {
  BookAccessCache._();
  static final BookAccessCache instance = BookAccessCache._();

  bool? _hasActiveSub;
  Set<String>? _purchasedIds;
  Set<String>? _savedIds;
  Future<void>? _inFlight;

  bool get _isGuest =>
      sl<AuthHiveService>().getAccessToken()?.isNotEmpty != true;

  /// Kirish huquqi ma'lummi. Mehmon uchun doim ma'lum (hech narsaga egalik
  /// qilmaydi) — so'rov ham, kutish ham kerak emas.
  bool get isResolved =>
      _isGuest || (_hasActiveSub != null && _purchasedIds != null);

  bool get hasActiveSub => _hasActiveSub ?? false;
  bool isPurchased(String bookId) => _purchasedIds?.contains(bookId) ?? false;
  bool isSaved(String bookId) => _savedIds?.contains(bookId) ?? false;

  /// Backenddan yangilaydi. Parallel chaqiruvlar bitta so'rovga birlashadi.
  /// Muvaffaqiyatsiz so'rov keshdagi oldingi (ma'lum) qiymatni o'chirmaydi.
  Future<void> refresh() {
    if (_isGuest) return Future.value();
    return _inFlight ??= _load().whenComplete(() => _inFlight = null);
  }

  Future<void> _load() async {
    try {
      // Uch so'rov parallel — har biri mustaqil.
      final purchasesFuture = sl<GetMyPurchasesUseCase>()();
      final subFuture = sl<HasActiveSubscriptionUseCase>()();
      final savedFuture = sl<GetLibraryUseCase>()(
        tab: LibraryTab.saved,
        page: 1,
        limit: 100,
      );

      (await purchasesFuture).fold(
        // Xato: birinchi marta bo'lsa "bo'sh" deb hal qilamiz — aks holda
        // sahifa cheksiz yuklanish holatida qolardi.
        (_) => _purchasedIds ??= <String>{},
        (list) => _purchasedIds = {
          for (final p in list)
            if (p.isPaid) p.bookId,
        },
      );
      (await subFuture).fold(
        (_) => _hasActiveSub ??= false,
        (active) => _hasActiveSub = active,
      );
      (await savedFuture).fold(
        (_) => _savedIds ??= <String>{},
        (page) => _savedIds = {for (final b in page.items) b.id},
      );
    } catch (e) {
      debugPrint('[BookAccessCache] yangilab bo\'lmadi: $e');
      _purchasedIds ??= <String>{};
      _hasActiveSub ??= false;
    }
  }

  /// Lokal o'zgarishlar — keyingi ochilishda so'rov kutmasdan to'g'ri ko'rinsin.
  void markPurchased(String bookId) => (_purchasedIds ??= <String>{}).add(bookId);

  void setSaved(String bookId, bool saved) {
    final ids = _savedIds ??= <String>{};
    saved ? ids.add(bookId) : ids.remove(bookId);
  }

  /// Logout / akkaunt o'chirilganda — boshqa foydalanuvchiga o'tib ketmasin.
  void clear() {
    _hasActiveSub = null;
    _purchasedIds = null;
    _savedIds = null;
  }
}
