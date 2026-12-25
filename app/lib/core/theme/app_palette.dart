import 'package:flutter/material.dart';

/// v2 dizayn tokenlari (Claude Design · Foundations). Light/dark avtomatik
/// almashadi: `context.c.primary`. Qiymatlar dizayndagi CSS'dan 1:1 olingan.
@immutable
class AppPalette extends ThemeExtension<AppPalette> {
  const AppPalette({
    required this.primary,
    required this.primaryStrong,
    required this.primaryPressed,
    required this.primarySoft,
    required this.primaryMuted,
    required this.onPrimary,
    required this.accent,
    required this.accentStrong,
    required this.accentSoft,
    required this.gold,
    required this.ink,
    required this.inkSoft,
    required this.inkMuted,
    required this.bg,
    required this.surface,
    required this.surfaceSunken,
    required this.surfaceElevated,
    required this.outline,
    required this.border,
    required this.divider,
    required this.track,
    required this.success,
    required this.successStrong,
    required this.successSoft,
    required this.error,
    required this.errorStrong,
    required this.errorSoft,
    required this.scrim,
    required this.tint,
    required this.hero,
    required this.skeletonHi,
    required this.save,
    required this.toast,
    required this.isDark,
  });

  /// Brend: ikonkalar, tanlov, progress, katta matn.
  final Color primary;

  /// To'ldirilgan tugmalar, kichik matnli havolalar.
  final Color primaryStrong;
  final Color primaryPressed;

  /// Chip, tanlangan holat, yumshoq karta foni.
  final Color primarySoft;

  /// Ikkilamchi ko'k: buferlangan audio, nofaol ustunlar.
  final Color primaryMuted;
  final Color onPrimary;

  /// Mukofot: yong'oq, streak olovi, maqsad halqasi (matn uchun emas).
  final Color accent;

  /// accentSoft ustidagi mukofot matni.
  final Color accentStrong;

  /// Gamification va premium yuzalari.
  final Color accentSoft;

  /// Premium chegarasi, nishon, konfetti.
  final Color gold;

  final Color ink;
  final Color inkSoft;
  final Color inkMuted;

  final Color bg;
  final Color surface;
  final Color surfaceSunken;
  final Color surfaceElevated;

  final Color outline;
  final Color border;
  final Color divider;
  final Color track;

  final Color success;
  final Color successStrong;
  final Color successSoft;
  final Color error;
  final Color errorStrong;
  final Color errorSoft;

  /// Sheet/modal orqasidagi qoplama (48% / 62%).
  final Color scrim;

  /// Kitob sahifasi header foni.
  final Color tint;

  /// Banner/hero to'q ko'k fon.
  final Color hero;

  /// Skeleton shimmer yorqin nuqtasi.
  final Color skeletonHi;

  /// "% tejang" nishoni (binafsha).
  final Color save;

  /// Toast foni.
  final Color toast;

  final bool isDark;

  // Highlight kategoriyalari — ikkala rejimda bir xil.
  static const Color hlMuhim = Color(0xFFFFE07A);
  static const Color hlGoya = Color(0xFF9FD8A8);
  static const Color hlSavol = Color(0xFF8EC2F5);
  static const Color hlSevimli = Color(0xFFF5A3C0);
  static const Color hlYodlash = Color(0xFFC3ABE8);

  static const AppPalette light = AppPalette(
    primary: Color(0xFF4D7DDD),
    primaryStrong: Color(0xFF3A69CC),
    primaryPressed: Color(0xFF2C55AA),
    primarySoft: Color(0xFFEEF3FC),
    primaryMuted: Color(0xFFBACDF2),
    onPrimary: Color(0xFFFFFFFF),
    accent: Color(0xFFF08C14),
    accentStrong: Color(0xFFA85406),
    accentSoft: Color(0xFFFFF4E2),
    gold: Color(0xFFFBC539),
    ink: Color(0xFF0F1115),
    inkSoft: Color(0xFF5B6475),
    inkMuted: Color(0xFF788297),
    bg: Color(0xFFFFFFFF),
    surface: Color(0xFFFFFFFF),
    surfaceSunken: Color(0xFFF2F3F5),
    surfaceElevated: Color(0xFFFFFFFF),
    outline: Color(0xFFEDF0F5),
    border: Color(0xFFE3E7EE),
    divider: Color(0xFFD5D8DF),
    track: Color(0xFFE6EAF1),
    success: Color(0xFF97CCB5),
    successStrong: Color(0xFF2E7D5B),
    successSoft: Color(0xFFEAF5F0),
    error: Color(0xFFED5052),
    errorStrong: Color(0xFFC7292C),
    errorSoft: Color(0xFFFDECEC),
    scrim: Color(0x7A0F1115),
    tint: Color(0xFFF4F1EC),
    hero: Color(0xFF13264F),
    skeletonHi: Color(0xFFFAFBFC),
    save: Color(0xFF6D28D9),
    toast: Color(0xFF0F1115),
    isDark: false,
  );

  static const AppPalette dark = AppPalette(
    primary: Color(0xFF6E96EA),
    primaryStrong: Color(0xFF3A69CC),
    primaryPressed: Color(0xFF2C55AA),
    primarySoft: Color(0xFF1C2742),
    primaryMuted: Color(0xFF34507F),
    onPrimary: Color(0xFFFFFFFF),
    accent: Color(0xFFF6A23A),
    accentStrong: Color(0xFFF7B562),
    accentSoft: Color(0xFF2E2318),
    gold: Color(0xFFF7CB52),
    ink: Color(0xFFF2F4F7),
    inkSoft: Color(0xFFA6AEBD),
    inkMuted: Color(0xFF7F889A),
    bg: Color(0xFF0F1115),
    surface: Color(0xFF1A1C22),
    surfaceSunken: Color(0xFF23262D),
    surfaceElevated: Color(0xFF30353F),
    outline: Color(0xFF2C3038),
    border: Color(0xFF2C3038),
    divider: Color(0xFF2C3038),
    track: Color(0xFF2C3038),
    success: Color(0xFF97CCB5),
    successStrong: Color(0xFF97CCB5),
    successSoft: Color(0xFF1C2B25),
    error: Color(0xFFF06A6C),
    errorStrong: Color(0xFFF28B8C),
    errorSoft: Color(0xFF3A1C1E),
    scrim: Color(0x9E000000),
    tint: Color(0xFF1B1A16),
    hero: Color(0xFF16213B),
    skeletonHi: Color(0xFF2C3038),
    save: Color(0xFF7C3AED),
    toast: Color(0xFF30353F),
    isDark: true,
  );

  @override
  AppPalette copyWith() => this;

  @override
  AppPalette lerp(ThemeExtension<AppPalette>? other, double t) {
    if (other is! AppPalette) return this;
    Color l(Color a, Color b) => Color.lerp(a, b, t)!;
    return AppPalette(
      primary: l(primary, other.primary),
      primaryStrong: l(primaryStrong, other.primaryStrong),
      primaryPressed: l(primaryPressed, other.primaryPressed),
      primarySoft: l(primarySoft, other.primarySoft),
      primaryMuted: l(primaryMuted, other.primaryMuted),
      onPrimary: l(onPrimary, other.onPrimary),
      accent: l(accent, other.accent),
      accentStrong: l(accentStrong, other.accentStrong),
      accentSoft: l(accentSoft, other.accentSoft),
      gold: l(gold, other.gold),
      ink: l(ink, other.ink),
      inkSoft: l(inkSoft, other.inkSoft),
      inkMuted: l(inkMuted, other.inkMuted),
      bg: l(bg, other.bg),
      surface: l(surface, other.surface),
      surfaceSunken: l(surfaceSunken, other.surfaceSunken),
      surfaceElevated: l(surfaceElevated, other.surfaceElevated),
      outline: l(outline, other.outline),
      border: l(border, other.border),
      divider: l(divider, other.divider),
      track: l(track, other.track),
      success: l(success, other.success),
      successStrong: l(successStrong, other.successStrong),
      successSoft: l(successSoft, other.successSoft),
      error: l(error, other.error),
      errorStrong: l(errorStrong, other.errorStrong),
      errorSoft: l(errorSoft, other.errorSoft),
      scrim: l(scrim, other.scrim),
      tint: l(tint, other.tint),
      hero: l(hero, other.hero),
      skeletonHi: l(skeletonHi, other.skeletonHi),
      save: l(save, other.save),
      toast: l(toast, other.toast),
      isDark: t < .5 ? isDark : other.isDark,
    );
  }
}

extension AppPaletteX on BuildContext {
  /// Joriy rejimdagi v2 ranglar.
  AppPalette get c => Theme.of(this).extension<AppPalette>() ?? AppPalette.light;
}
