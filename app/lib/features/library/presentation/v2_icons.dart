import '../../../core/ui/app_icon.dart';

/// v2 kutubxona (Library.dc.html, V2LibraryList) ikonkalari — dizayndagi
/// SVG path'lar 1:1. Umumiy to'plamda ([AppIcons]) yo'qlari shu yerda.
class LibraryIcons {
  LibraryIcons._();

  /// "So'nggi ochilgan" yonidagi pastga chevron.
  static const chevronDown = AppIconData('M6 9.5l6 6 6-6');

  /// Panjara ko'rinishi.
  static const grid = AppIconData(
    'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z',
  );

  /// Ro'yxat ko'rinishi.
  static const list = AppIconData(
    'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  );

  /// "Boshqa amallar" (uch nuqta).
  static const more = AppIconData('M5 12h.01M12 12h.01M19 12h.01');

  /// Ro'yxatdagi "yuklab olingan" belgisi (V2LibraryList).
  static const downloaded = AppIconData(
    'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14',
  );
}
