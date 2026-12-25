import '../../../core/ui/app_icon.dart';

/// "3 · Kitob va muallif" bo'limi ekranlaridagi ikonkalar — path'lar dizayndagi
/// inline SVG'lardan 1:1 (V2BookEbook, V2BookAudio, V2BookDual, V2BookLocked,
/// V2ContinueSheet, V2Author, V2Reviews, V2ReviewWrite). Umumiy to'plamdagi
/// ([AppIcons]) shakllardan biroz farq qilgani uchun alohida.
class V2Icons {
  V2Icons._();

  /// Sahifa sarlavhasidagi "Orqaga".
  static const back = AppIconData('M15 5l-7 7 7 7');

  /// Kitob kartasi / muallif kartasidagi o'ng strelka.
  static const chevronRight = AppIconData('M9 5l7 7-7 7');

  static const close = AppIconData('M6 6l12 12M18 6 6 18');

  /// "Saqlash" (kutubxonaga).
  static const bookmark = AppIconData('M7 4h10v16l-5-3.5L7 20z');
  static const bookmarkFilled =
      AppIconData('M7 4h10v16l-5-3.5L7 20z', filled: true);

  static const share = AppIconData(
    'M12 4v11M7.5 8.5 12 4l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5',
  );

  static const download = AppIconData('M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14');

  /// Ochiq kitob (E-kitob formati, "O'qish").
  static const openBook = AppIcons.openBook;

  /// Quloqchin (Audio formati, "Tinglash").
  static const headphones = AppIconData(
    'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z',
  );

  static const play = AppIconData('M8.5 5.2v13.6L19.5 12z', filled: true);

  static const star = AppIconData(
    'M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z',
    filled: true,
  );

  /// V2BookLocked: qulf.
  static const lock = AppIconData('M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3');

  /// V2ContinueSheet: sinxron (aylana strelka).
  static const syncArrow = AppIconData('M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5');

  /// V2Reviews: "Sharh yozish" qalami.
  static const pencil = AppIconData('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4');

  static const trash = AppIcons.trash;

  /// V2ReviewWrite: tanlangan teg belgisi.
  static const check = AppIcons.check;

  /// Admin javobi belgisi (strelka chapga-pastga).
  static const reply = AppIconData('M9.5 7 5 11.5 9.5 16M5 11.5h9a5 5 0 0 1 5 5V18');

  /// V2Author: "Kuzatish".
  static const plus = AppIconData('M12 5v14M5 12h14');
}
