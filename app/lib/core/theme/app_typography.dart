import 'package:flutter/material.dart';

class AppTypography {
  AppTypography._();

  static const String _fontFamily = 'Inter';

  // Headline / Bold
  static const TextStyle headlineBold = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 24,
    fontWeight: FontWeight.w700,
    height: 32 / 24, 
  );

  // Body / Regular
  static const TextStyle bodyRegular = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 16,
    fontWeight: FontWeight.w400,
    height: 24 / 16, 
  );

  /// Bo'lim sarlavhasi.
  static const TextStyle sectionTitle = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 18,
    fontWeight: FontWeight.w800,
    height: 24 / 18,
  );

  /// Kichik yordamchi matn (muallif, sana, izoh). v2: caption 12/16·500.
  static const TextStyle caption = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 12,
    fontWeight: FontWeight.w500,
    height: 16 / 12,
  );

  // ── v2 type scale (Claude Design · Foundations). Rang berilmaydi —
  // chaqiruvchi `context.c.ink` / `inkSoft` bilan beradi.

  /// 32/38 · 800 · −0.02em — salomlashuv, katta sarlavha.
  static const TextStyle displayLg = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 32,
    fontWeight: FontWeight.w800,
    height: 38 / 32,
    letterSpacing: -0.64,
  );

  /// 24/30 · 800 — modal va bo'lim sarlavhalari.
  static const TextStyle titleLg = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 24,
    fontWeight: FontWeight.w800,
    height: 30 / 24,
  );

  /// 20/26 · 700 — bo'lim sarlavhasi ("Tavsiya etilgan").
  static const TextStyle titleMd = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 20,
    fontWeight: FontWeight.w700,
    height: 26 / 20,
  );

  /// 17/22 · 700 — karta sarlavhasi, app bar.
  static const TextStyle titleSm = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 17,
    fontWeight: FontWeight.w700,
    height: 22 / 17,
  );

  /// 16/24 · 400.
  static const TextStyle bodyLg = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 16,
    fontWeight: FontWeight.w400,
    height: 24 / 16,
  );

  /// 14/20 · 400.
  static const TextStyle bodyMd = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 14,
    fontWeight: FontWeight.w400,
    height: 20 / 14,
  );

  /// 16/20 · 600 — tugma yozuvi.
  static const TextStyle labelLg = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 16,
    fontWeight: FontWeight.w600,
    height: 20 / 16,
  );

  /// 13/16 · 600.
  static const TextStyle labelMd = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 13,
    fontWeight: FontWeight.w600,
    height: 16 / 13,
  );

  /// 11/14 · 600 · +0.04em — "HOZIR O'QILYAPTI" kabi overline.
  static const TextStyle labelSm = TextStyle(
    fontFamily: _fontFamily,
    fontSize: 11,
    fontWeight: FontWeight.w600,
    height: 14 / 11,
    letterSpacing: 0.44,
  );

  /// Reader standart serif: Tinos 19/30.
  static const TextStyle readerSerif = TextStyle(
    fontFamily: 'Tinos',
    fontSize: 19,
    height: 30 / 19,
  );

  /// Reader sans: Arimo 18/29.
  static const TextStyle readerSans = TextStyle(
    fontFamily: 'Arimo',
    fontSize: 18,
    height: 29 / 18,
  );
}
