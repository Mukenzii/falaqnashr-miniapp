import '../../../core/ui/app_icon.dart';

/// Profil bo'limi (V2Profile, V2EditProfile, V2Delete, V2Logout, V2Mode)
/// uchun qo'shimcha ikonkalar. Path'lar dizayndan 1:1 (24x24 viewBox).
/// Umumiy to'plam — [AppIcons].
class ProfileIcons {
  ProfileIcons._();

  /// Qalam — "Profilni tahrirlash", avatar nishoni.
  static const edit = AppIconData('M4 20l4-1 11-11-3-3L5 16zM14 6l3 3');

  /// Sovg'a qutisi.
  static const gift = AppIconData(
    'M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C10.5 4 7 4 7.5 6.5c.3 1 2 1 '
    '4.5 1M12 7.5c1.5-3.5 5-3.5 4.5-1-.3 1-2 1-4.5 1',
  );

  /// Chek (xaridlar tarixi).
  static const receipt = AppIconData(
    'M6 3.5h12v17l-3-1.8-3 1.8-3-1.8-3 1.8zM9 8h6M9 12h6',
  );

  /// Bank kartasi (to'lov kartalari).
  static const card = AppIconData(
    'M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h14a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5zM3.5 9.5h17M7 15h4',
  );

  /// Globus (til).
  static const globe = AppIconData(
    'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M3.5 12h17M12 3.5c2.5 2.5 '
    '3.5 5.3 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.3-3.5-8.5s1-6 3.5-8.5',
  );

  /// Slayderlar (sozlamalar).
  static const sliders = AppIconData(
    'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  );

  /// Savol belgisi (yordam).
  static const help = AppIconData(
    'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M9.6 9.5a2.5 2.5 0 1 1 3.4 '
    '2.3c-.6.3-1 .8-1 1.5v.4M12 16.8h.01',
  );

  /// Chiqish (profil menyusi qatori).
  static const logout = AppIconData(
    'M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 8l-4 4 4 '
    '4M6 12h10',
  );

  /// Chiqish (V2Logout oynasidagi katta ikonka).
  static const logoutDialog = AppIconData(
    'M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h9',
  );

  /// Yopish (sheet sarlavhasi).
  static const close = AppIconData('M6 6l12 12M18 6 6 18');

  /// V2Delete / V2NotifDetail sarlavhasidagi "Orqaga".
  static const backBold = AppIconData('M15 5l-7 7 7 7');

  /// Savat (V2Delete: 56px plitka).
  static const trashLines = AppIconData(
    'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
  );

  /// Xatcho'p (V2Delete ro'yxati).
  static const bookmark = AppIconData('M7 4h10v16l-5-3.5L7 20z');

  /// Kamera (o'z rasmini yuklash).
  static const camera = AppIconData(
    'M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.6-2.5h5.4L16.3 7h2.2A1.5 1.5 0 0 1 20 '
    '8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM8.8 12.6a3.2 3.2 '
    '0 1 0 6.4 0a3.2 3.2 0 1 0-6.4 0',
  );

  /// Rasm (galereya).
  static const image = AppIconData(
    'M4 5.5h16v13H4zM4 15.5l4.5-4.5 4 4 2.5-2.5 5 5M14.5 9.5h.01',
  );

  /// Bildirishnoma (sozlamalar qatori).
  static const bell = AppIconData(
    'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  );

  /// Nishon/maqsad (kunlik maqsad qatori).
  static const target = AppIconData(
    'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M7.5 12a4.5 4.5 0 1 0 9 0a4.5 '
    '4.5 0 1 0-9 0M12 12h.01',
  );

  /// Hujjat (foydalanish shartlari, oferta).
  static const document = AppIconData(
    'M6.5 3.5h7.5l4 4v13h-11.5zM13.5 3.5V8h4.5M9.5 12.5h5M9.5 16h5',
  );

  /// Qalqon (maxfiylik siyosati).
  static const shield = AppIconData(
    'M12 3.5l7 2.8v5.4c0 4.3-2.9 7.6-7 8.8-4.1-1.2-7-4.5-7-8.8V6.3zM9 12l2 2 4-4',
  );
}
