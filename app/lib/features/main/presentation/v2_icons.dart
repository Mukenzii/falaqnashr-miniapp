import '../../../core/ui/app_icon.dart';

/// Asosiy sahifa, "Barchasi" va oflayn holat uchun qo'shimcha v2 ikonkalar.
/// Path'lar dizayn SVG'laridan 1:1 (V2Home, V2HomeAudio, V2SeeAll, V2Offline,
/// V2Online, V2Refresh). Umumiylari — `AppIcons` (core/ui).
class HomeIcons {
  HomeIcons._();

  /// Davomiylik soati ("1 soat 49 daq", "1 soatgacha").
  static const clock = AppIconData(
    'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 8v4l2.5 2',
  );

  /// Katta "Tinglash" tugmalaridagi o'ynatish belgisi (HomeAudio, Banner).
  static const playAlt = AppIconData('M8.5 5.2v13.6L19.5 12z', filled: true);

  /// "Reyting bo'yicha ⌄".
  static const chevronDown = AppIconData('M6 9.5l6 6 6-6');

  /// Internet yo'q (V2Offline holat kartasi).
  static const wifiOff = AppIconData(
    'M3 3l18 18M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5-2.7M19 12.9a10 10 0 0 0-3-2.1M2 9.3a15 15 0 0 1 4.4-2.6M22 9.3A15 15 0 0 0 11 5.1M12 20h.01',
  );

  /// Internet bor (V2Online toast).
  static const wifi = AppIconData(
    'M2 9.3a15 15 0 0 1 20 0M5 12.9a10 10 0 0 1 14 0M8.5 16.4a5 5 0 0 1 7 0M12 20h.01',
  );

  /// "Qayta" (qayta urinish).
  static const refresh = AppIconData('M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5');

  /// Bulut ustidan chiziq — "Yangi kitoblar internetga ulanganingizda…".
  static const cloudOff = AppIconData(
    'M3 3l18 18M7 18h10a4 4 0 0 0 1.4-7.7M9.2 6.4A6 6 0 0 1 17.5 9M5 11.5A4 4 0 0 0 7 18',
  );
}
