import '../../../core/ui/app_icon.dart';

/// Bildirishnomalar bo'limi (V2Notifs, V2NotifSettings, V2NotifDetail,
/// V2NotifEmpty) ikonkalari. Path'lar dizayndan 1:1. Umumiy — [AppIcons].
class NotifIcons {
  NotifIcons._();

  /// Sarlavhadagi "Sozlamalar" (slayderlar).
  static const sliders = AppIconData(
    'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  );

  /// Tishli g'ildirak ("Eslatmalarni sozlash").
  static const gear = AppIconData(
    'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M19 12l2-1-1-3-2.2.2-1.4-1.4L16.6 4.6l'
    '-3-1L12 5.5 10.4 3.6l-3 1 .2 2.2L6.2 8.2 4 8l-1 3 2 1-2 1 1 3 2.2-.2 1.4 '
    '1.4-.2 2.2 3 1L12 18.5l1.6 1.9 3-1-.2-2.2 1.4-1.4L20 16l1-3z',
  );

  /// Sovg'a qutisi (yutuqlar).
  static const gift = AppIconData(
    'M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C10.5 4 7 4 7.5 6.5c.3 1 2 1 '
    '4.5 1M12 7.5c1.5-3.5 5-3.5 4.5-1-.3 1-2 1-4.5 1',
  );

  /// Ma'lumot (tizim xabari).
  static const info = AppIconData(
    'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M12 11v5M12 8h.01',
  );

  /// Yorliq (aksiya).
  static const tag = AppIconData('M20 12l-8 8-8-8V4h8zM8 8h.01');

  /// Kalendar (muddat).
  static const calendar = AppIconData(
    'M5.5 6.5h13v13h-13zM5.5 10.5h13M9 4.5v4M15 4.5v4',
  );

  /// Xabar pufakchasi (sharhga javob).
  static const message = AppIconData('M4 5h16v11H9l-5 4z');

  /// Qo'ng'iroq (V2NotifEmpty illyustratsiyasi).
  static const bellEmpty = AppIconData(
    'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  );

  /// Qo'ng'iroq, ustidan chizilgan (OT ruxsati o'chiq).
  static const bellOff = AppIconData(
    'M6 16.5V11a6 6 0 0 1 9.2-5.1M18 10.5v6l1.5 2H8M10 20.5a2 2 0 0 0 4 0M4 4l16 16',
  );

  /// Quloqchin (V2NotifDetail chip).
  static const headphones = AppIconData(
    'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 '
    '0 1-1z',
  );

  /// "Tinglash" tugmasidagi play.
  static const play = AppIconData('M8.5 5.2v13.6L19.5 12z', filled: true);

  /// V2NotifDetail sarlavhasidagi "Orqaga".
  static const backBold = AppIconData('M15 5l-7 7 7 7');
}
