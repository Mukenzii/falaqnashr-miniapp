import 'package:flutter/material.dart';

/// Burchak radiuslari — butun ilova bo'ylab bir xil shakl tili.
class AppRadius {
  AppRadius._();

  static const double xs = 6;
  static const double sm = 10;
  static const double md = 14;
  static const double lg = 18;
  static const double xl = 24;
  static const double hero = 32;
  static const double pill = 999;
}

/// Soyalar. Dark rejimda soya ko'rinmaydi — o'rniga yuza rangi farqi ishlaydi.
class AppShadows {
  AppShadows._();

  /// Karta va muqovalar uchun yumshoq, navy tusli soya.
  static List<BoxShadow> card(bool isDark) => isDark
      ? const []
      : const [
          BoxShadow(
            color: Color(0x14192F59),
            blurRadius: 18,
            offset: Offset(0, 8),
          ),
        ];

  /// Suzuvchi elementlar (pastki menyu, qidiruv hero ustida).
  static List<BoxShadow> floating(bool isDark) => [
    BoxShadow(
      color: isDark ? const Color(0x66000000) : const Color(0x29192F59),
      blurRadius: 24,
      offset: const Offset(0, 10),
    ),
  ];

  // ── v2 (Foundations). Dark rejimda hammasi yo'q.

  /// shadowFloat: 0 12 28 rgba(25,47,89,.14) — nav kapsula, mini-player.
  static List<BoxShadow> float(bool isDark) => isDark
      ? const []
      : const [
          BoxShadow(
            color: Color(0x24192F59),
            blurRadius: 28,
            offset: Offset(0, 12),
          ),
        ];

  /// shadowUp: 0 -8 24 rgba(25,47,89,.10) — pastdan chiqadigan panel.
  static List<BoxShadow> up(bool isDark) => isDark
      ? const []
      : const [
          BoxShadow(
            color: Color(0x1A192F59),
            blurRadius: 24,
            offset: Offset(0, -8),
          ),
        ];

  /// coverShadow: 0 18 40 rgba(25,47,89,.22) — katta muqova.
  static List<BoxShadow> cover(bool isDark) => isDark
      ? const []
      : const [
          BoxShadow(
            color: Color(0x38192F59),
            blurRadius: 40,
            offset: Offset(0, 18),
          ),
        ];
}

/// Oraliqlar (4 asosli shkala).
class AppSpace {
  AppSpace._();

  static const double s4 = 4;
  static const double s8 = 8;
  static const double s12 = 12;
  static const double s16 = 16;
  static const double s20 = 20;
  static const double s24 = 24;
  static const double s32 = 32;
  static const double s40 = 40;
  static const double s48 = 48;
  static const double s64 = 64;

  /// Ekran chetidan gorizontal padding.
  static const double screen = 20;
}

/// Animatsiya davomiyliklari.
class AppMotion {
  AppMotion._();

  /// Bosish, toggle, chip tanlash.
  static const Duration fast = Duration(milliseconds: 150);

  /// Sheet, tab almashish, panel ko'rinishi.
  static const Duration base = Duration(milliseconds: 250);

  /// Progress to'lishi, halqa.
  static const Duration slow = Duration(milliseconds: 400);

  /// Bayram modal (spring), konfetti, maskot.
  static const Duration celebrate = Duration(milliseconds: 900);
}

/// Umumiy neytral ranglar (sarlavha/ikkilamchi matn, chegara).
class AppNeutrals {
  AppNeutrals._();

  static const Color ink = Color(0xFF0F1115);
  static const Color inkSoft = Color(0xFF5B6475);
  static const Color border = Color(0xFFE3E7EE);
  static const Color borderDark = Color(0xFF2C3038);
  static const Color surfaceDark = Color(0xFF1A1C22);
}
