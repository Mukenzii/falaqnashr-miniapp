import '../../../core/ui/app_icon.dart';

/// V2Search* ekranlari uchun ikonkalar (dizayn SVG path'lari 1:1).
class SearchIcons {
  SearchIcons._();

  /// "So'nggi qidiruvlar" qatoridagi soat.
  static const history = AppIconData(
    'M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0',
  );

  /// O'chirish / tozalash (×).
  static const close = AppIconData('M6 6l12 12M18 6 6 18');

  /// Muallif kartasidagi strelka.
  static const chevron = AppIconData('M9 5l7 7-7 7');

  /// Natija muqovasidagi audio belgisi.
  static const headphones = AppIconData(
    'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z',
  );

  /// Natijadagi reyting yulduzi (gold).
  static const star = AppIconData(
    'M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z',
    filled: true,
  );
}
