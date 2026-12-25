import 'package:flutter/material.dart';
import 'app_palette.dart';

class AppTheme {
  AppTheme._();

  static ThemeData get lightTheme => _build(AppPalette.light);

  static ThemeData get darkTheme => _build(AppPalette.dark);

  static ThemeData _build(AppPalette p) {
    final brightness = p.isDark ? Brightness.dark : Brightness.light;
    return ThemeData(
      brightness: brightness,
      fontFamily: 'Inter',
      scaffoldBackgroundColor: p.bg,
      colorScheme: ColorScheme(
        brightness: brightness,
        primary: p.primary,
        onPrimary: p.onPrimary,
        secondary: p.accent,
        onSecondary: p.onPrimary,
        error: p.error,
        onError: p.onPrimary,
        surface: p.surface,
        onSurface: p.ink,
        onSurfaceVariant: p.inkSoft,
        outline: p.border,
        outlineVariant: p.outline,
        surfaceContainerHighest: p.surfaceSunken,
        scrim: p.scrim,
      ),
      dividerColor: p.divider,
      // v2: Material "siyoh" to'lqini va kulrang highlight yo'q — bosilgan
      // element (masalan oldingi tab) bir lahza yonib qolmasin. Bosilish
      // holatini komponentlar o'zi ko'rsatadi (AppButton va b.).
      splashFactory: NoSplash.splashFactory,
      splashColor: Colors.transparent,
      highlightColor: Colors.transparent,
      hoverColor: Colors.transparent,
      appBarTheme: AppBarTheme(
        backgroundColor: p.bg,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        iconTheme: IconThemeData(color: p.ink),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: p.surface,
        surfaceTintColor: Colors.transparent,
        modalBarrierColor: p.scrim,
      ),
      extensions: [p],
    );
  }
}
