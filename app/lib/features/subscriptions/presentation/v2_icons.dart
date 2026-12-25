import '../../../core/ui/app_icon.dart';

/// Obuna / to'lov / xaridlar ekranlaridagi (V2Subscription, V2Payment,
/// V2PaySuccess, V2Purchases, V2Receipt) [AppIcons] da yo'q ikonkalar.
/// Path'lar dizayn HTML'idan 1:1 olingan (24x24 viewBox).
class SubIcons {
  SubIcons._();

  /// V2Payment / V2Receipt / V2PurchasesEmpty sarlavhasidagi "Orqaga".
  /// (Subscription/Purchases 1-sahifa fayllari [AppIcons.back] ishlatadi.)
  static const back = AppIconData('M15 5l-7 7 7 7');

  /// Solishtirish jadvalida "yo'q" belgisi.
  static const dash = AppIconData('M7 12h10');

  /// "To'lash" tugmasidagi qulf.
  static const lock = AppIconData('M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3');

  /// V2PaySuccess ro'yxatidagi quloqchin (Subscription'dagidan farqli path).
  static const headphones = AppIconData(
    'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z',
  );

  /// "Tinglashni boshlash" tugmasidagi to'ldirilgan play.
  static const play = AppIconData('M8.5 5.2v13.6L19.5 12z', filled: true);

  /// V2Receipt "Ulashish".
  static const share = AppIconData(
    'M12 4v11M7.5 8.5 12 4l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5',
  );

  /// V2Receipt "To'lov bo'yicha yordam" (info doirasi).
  static const info = AppIconData(
    'M12 11v5M12 8h.01M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0',
  );
}
