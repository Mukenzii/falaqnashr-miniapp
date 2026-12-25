import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/theme/app_palette.dart';
import '../../domain/highlight_category.dart';

/// Reader mavzulari (v2 · Oq / Sepiya / Kulrang / Tun). `black` — "Tun"
/// (nomi eski kod bilan moslik uchun saqlangan).
enum ReaderTheme { white, sepia, grey, black }

/// Reader shriftlari (bundle: Tinos = Times New Roman, Arimo = Arial muqobili).
enum ReaderFontFamily {
  tinos('Tinos'),
  arimo('Arimo');

  const ReaderFontFamily(this.family);
  final String family;
}

/// "Qator oralig'i": Zich · O'rtacha · Keng.
enum ReaderLineSpacing { dense, normal, wide }

/// "Varaqlash": Sahifa (gorizontal) · Lenta (vertikal, uzluksiz).
enum ReaderFlow { paged, scroll }

/// Foydalanuvchining reader sozlamalari (barcha kitoblar uchun bitta).
@immutable
class ReaderSettings {
  const ReaderSettings({
    this.theme = ReaderTheme.white,
    this.family = ReaderFontFamily.tinos,
    this.fontSize = defaultFontSize,
    this.spacing = ReaderLineSpacing.normal,
    this.flow = ReaderFlow.paged,
  });

  final ReaderTheme theme;
  final ReaderFontFamily family;

  /// Shrift o'lchami (logik px). Dizayn: Tinos 19/30 standart.
  final int fontSize;
  final ReaderLineSpacing spacing;
  final ReaderFlow flow;

  static const int defaultFontSize = 19;
  static const int minFontSize = 14;
  static const int maxFontSize = 25;

  /// Satr balandligi koeffitsienti. O'rtacha — dizayndagi standart:
  /// Tinos 19/30, Arimo 18/29.
  double get lineHeight => switch (spacing) {
    ReaderLineSpacing.dense => 1.4,
    ReaderLineSpacing.normal =>
      family == ReaderFontFamily.arimo ? 29 / 18 : 30 / 19,
    ReaderLineSpacing.wide => 1.8,
  };

  /// Slayderdagi o'rin (0..1).
  double get fontSizeFraction =>
      (fontSize - minFontSize) / (maxFontSize - minFontSize);

  ReaderSettings copyWith({
    ReaderTheme? theme,
    ReaderFontFamily? family,
    int? fontSize,
    ReaderLineSpacing? spacing,
    ReaderFlow? flow,
  }) => ReaderSettings(
    theme: theme ?? this.theme,
    family: family ?? this.family,
    fontSize: (fontSize ?? this.fontSize).clamp(minFontSize, maxFontSize),
    spacing: spacing ?? this.spacing,
    flow: flow ?? this.flow,
  );

  Map<String, dynamic> toJson() => {
    'theme': theme.name,
    'family': family.name,
    'fontSize': fontSize,
    'spacing': spacing.name,
    'flow': flow.name,
  };

  static ReaderSettings fromJson(Map<String, dynamic> m, ReaderTheme fallback) {
    T pick<T extends Enum>(List<T> values, Object? name, T def) {
      for (final v in values) {
        if (v.name == name) return v;
      }
      return def;
    }

    return ReaderSettings(
      theme: pick(ReaderTheme.values, m['theme'], fallback),
      family: pick(
        ReaderFontFamily.values,
        m['family'],
        ReaderFontFamily.tinos,
      ),
      fontSize: ((m['fontSize'] as num?)?.toInt() ?? defaultFontSize).clamp(
        minFontSize,
        maxFontSize,
      ),
      spacing: pick(
        ReaderLineSpacing.values,
        m['spacing'],
        ReaderLineSpacing.normal,
      ),
      flow: pick(ReaderFlow.values, m['flow'], ReaderFlow.paged),
    );
  }

  @override
  bool operator ==(Object other) =>
      other is ReaderSettings &&
      other.theme == theme &&
      other.family == family &&
      other.fontSize == fontSize &&
      other.spacing == spacing &&
      other.flow == flow;

  @override
  int get hashCode => Object.hash(theme, family, fontSize, spacing, flow);
}

/// Sozlamalarni qurilmada saqlaydi (SharedPreferences, JSON).
class ReaderSettingsStore {
  ReaderSettingsStore._();

  static const String _key = 'reader_settings_v2';

  /// Saqlangan sozlama yo'q bo'lsa — [fallbackTheme] (ilova rejimiga mos).
  static Future<ReaderSettings> load(ReaderTheme fallbackTheme) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_key);
      if (raw == null) return ReaderSettings(theme: fallbackTheme);
      final m = jsonDecode(raw);
      if (m is! Map<String, dynamic>) {
        return ReaderSettings(theme: fallbackTheme);
      }
      return ReaderSettings.fromJson(m, fallbackTheme);
    } catch (_) {
      return ReaderSettings(theme: fallbackTheme);
    }
  }

  static Future<void> save(ReaderSettings s) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_key, jsonEncode(s.toJson()));
    } catch (_) {}
  }
}

/// Reader mavzusi ranglari (dizayn tokenlari `.r-white/.r-sepia/.r-grey/
/// .r-night` — 1:1). "Reader UI chrome ilova temasiga emas, reader temasiga
/// bo'ysunadi" (Foundations).
///
/// [chrome] — ilova tokenlari bilan chizilgan oynalar (Mundarija/Iqtiboslar
/// sheet, iqtibosni ulashish, sessiya yakuni) uchun: Oq → light, Tun → dark
/// (aynan), Sepiya/Kulrang — o'sha ranglarga moslangan palitra.
@immutable
class ReaderPalette {
  const ReaderPalette._({
    required this.theme,
    required this.bg,
    required this.ink,
    required this.soft,
    required this.bar,
    required this.line,
    required this.track,
    required this.primary,
    required this.primarySoft,
    required this.chip,
    required this.sel,
    required this.barShadow,
    required this.tool,
    required this.toolLine,
    required this.toolShadow,
    required this.selection,
    required this.scrim,
    required this.danger,
    required this.success,
    required this.accentSoft,
    required this.isDark,
    required this.chrome,
  });

  final ReaderTheme theme;

  /// rBg — sahifa foni.
  final Color bg;

  /// rInk — matn.
  final Color ink;

  /// rSoft — ikkilamchi matn (sarlavha, sahifa raqami).
  final Color soft;

  /// rBar — panellar va sheet foni.
  final Color bar;

  /// rLine — chegara, tutqich.
  final Color line;

  /// rTrack — progress yo'li.
  final Color track;

  /// rPrimary — urg'u (slayder, xatcho'p).
  final Color primary;
  final Color primarySoft;

  /// rChip — segment/chip foni.
  final Color chip;

  /// rSel — tanlangan segment foni.
  final Color sel;

  /// rShadow — pastdan chiqadigan panel soyasi (faqat Oq).
  final List<BoxShadow> barShadow;

  /// Belgilash paneli (ReaderSelect: rTool, rLine, rShadow).
  final Color tool;
  final Color toolLine;
  final List<BoxShadow> toolShadow;

  /// Matn tanlash foni (`--sel`).
  final Color selection;
  final Color scrim;
  final Color danger;

  /// Mundarija "o'qilgan" belgisi.
  final Color success;
  final Color accentSoft;
  final bool isDark;
  final AppPalette chrome;

  /// Segment tanlanganda soya (faqat och temalarda ko'rinadi).
  List<BoxShadow> get selShadow => isDark
      ? const []
      : const [
          BoxShadow(
            color: Color(0x140F1115),
            blurRadius: 6,
            offset: Offset(0, 2),
          ),
        ];

  /// Iqtibos matni foni: turkum rangi 35% (Foundations: "category colour
  /// at 35% over the page").
  Color highlight(int categoryIndex) =>
      HighlightCategory.of(categoryIndex).color.withValues(alpha: 0.35);

  /// Status bar ikonkalari reader foniga mos.
  SystemUiOverlayStyle get overlayStyle => SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: isDark ? Brightness.light : Brightness.dark,
    statusBarBrightness: isDark ? Brightness.dark : Brightness.light,
    systemNavigationBarColor: bg,
    systemNavigationBarIconBrightness: isDark
        ? Brightness.light
        : Brightness.dark,
  );

  static ReaderPalette of(ReaderTheme theme) => switch (theme) {
    ReaderTheme.white => white,
    ReaderTheme.sepia => sepia,
    ReaderTheme.grey => grey,
    ReaderTheme.black => night,
  };

  static const ReaderPalette white = ReaderPalette._(
    theme: ReaderTheme.white,
    bg: Color(0xFFFFFFFF),
    ink: Color(0xFF1C1F26),
    soft: Color(0xFF5B6475),
    bar: Color(0xFFFFFFFF),
    line: Color(0xFFE3E7EE),
    track: Color(0xFFE6EAF1),
    primary: Color(0xFF3A69CC),
    primarySoft: Color(0xFFEEF3FC),
    chip: Color(0xFFF2F3F5),
    sel: Color(0xFFFFFFFF),
    // 0 -12px 28px rgba(25,47,89,.14)
    barShadow: [
      BoxShadow(
        color: Color(0x24192F59),
        blurRadius: 28,
        offset: Offset(0, -12),
      ),
    ],
    tool: Color(0xFFFFFFFF),
    toolLine: Color(0xFFE3E7EE),
    // 0 12px 28px rgba(25,47,89,.18)
    toolShadow: [
      BoxShadow(
        color: Color(0x2E192F59),
        blurRadius: 28,
        offset: Offset(0, 12),
      ),
    ],
    selection: Color(0x384D7DDD), // rgba(77,125,221,.22)
    scrim: Color(0x7A0F1115), // rgba(15,17,21,.48)
    danger: Color(0xFFC7292C),
    success: Color(0xFF2E7D5B),
    accentSoft: Color(0xFFFFF4E2),
    isDark: false,
    chrome: AppPalette.light,
  );

  static const ReaderPalette sepia = ReaderPalette._(
    theme: ReaderTheme.sepia,
    bg: Color(0xFFFAF6E8),
    ink: Color(0xFF4A3C31),
    soft: Color(0xFF7A6858),
    bar: Color(0xFFF3EDD9),
    line: Color(0xFFE4D9BF),
    track: Color(0xFFE4D9BF),
    primary: Color(0xFF3A69CC),
    primarySoft: Color(0xFFE6E6F0),
    chip: Color(0xFFEBE3CB),
    sel: Color(0xFFFAF6E8),
    barShadow: [],
    tool: Color(0xFFFAF6E8),
    toolLine: Color(0xFFE4D9BF),
    toolShadow: [
      BoxShadow(
        color: Color(0x244A3C31),
        blurRadius: 28,
        offset: Offset(0, 12),
      ),
    ],
    selection: Color(0x384D7DDD),
    scrim: Color(0x59281E14), // rgba(40,30,20,.35)
    danger: Color(0xFFB3261E),
    success: Color(0xFF2E7D5B),
    accentSoft: Color(0xFFF3E3C4),
    isDark: false,
    chrome: AppPalette(
      primary: Color(0xFF4D7DDD),
      primaryStrong: Color(0xFF3A69CC),
      primaryPressed: Color(0xFF2C55AA),
      primarySoft: Color(0xFFE6E6F0),
      primaryMuted: Color(0xFFBACDF2),
      onPrimary: Color(0xFFFFFFFF),
      accent: Color(0xFFF08C14),
      accentStrong: Color(0xFFA85406),
      accentSoft: Color(0xFFF3E3C4),
      gold: Color(0xFFFBC539),
      ink: Color(0xFF4A3C31),
      inkSoft: Color(0xFF7A6858),
      inkMuted: Color(0xFF94816F),
      bg: Color(0xFFFAF6E8),
      surface: Color(0xFFF3EDD9),
      surfaceSunken: Color(0xFFEBE3CB),
      surfaceElevated: Color(0xFFFAF6E8),
      outline: Color(0xFFE4D9BF),
      border: Color(0xFFE4D9BF),
      divider: Color(0xFFD9CCAD),
      track: Color(0xFFE4D9BF),
      success: Color(0xFF97CCB5),
      successStrong: Color(0xFF2E7D5B),
      successSoft: Color(0xFFEAF5F0),
      error: Color(0xFFED5052),
      errorStrong: Color(0xFFB3261E),
      errorSoft: Color(0xFFFDECEC),
      scrim: Color(0x59281E14),
      tint: Color(0xFFF4F1EC),
      hero: Color(0xFF13264F),
      skeletonHi: Color(0xFFFAF6E8),
      save: Color(0xFF6D28D9),
      toast: Color(0xFF0F1115),
      isDark: false,
    ),
  );

  static const ReaderPalette grey = ReaderPalette._(
    theme: ReaderTheme.grey,
    bg: Color(0xFF38404E),
    ink: Color(0xFFE4E7EC),
    soft: Color(0xFFB4BBC7),
    bar: Color(0xFF303744),
    line: Color(0xFF4A5262),
    track: Color(0xFF4A5262),
    primary: Color(0xFF8DB0F2),
    primarySoft: Color(0xFF3A4763),
    chip: Color(0xFF454D5C),
    sel: Color(0xFF525C6E),
    barShadow: [],
    tool: Color(0xFF454D5C),
    toolLine: Color(0xFF56606F),
    toolShadow: [],
    selection: Color(0x526E96EA), // rgba(110,150,234,.32)
    scrim: Color(0x99000000),
    danger: Color(0xFFF28B8C),
    success: Color(0xFF97CCB5),
    accentSoft: Color(0xFF4A4236),
    isDark: true,
    chrome: AppPalette(
      primary: Color(0xFF8DB0F2),
      primaryStrong: Color(0xFF3A69CC),
      primaryPressed: Color(0xFF2C55AA),
      primarySoft: Color(0xFF3A4763),
      primaryMuted: Color(0xFF34507F),
      onPrimary: Color(0xFFFFFFFF),
      accent: Color(0xFFF6A23A),
      accentStrong: Color(0xFFF7B562),
      accentSoft: Color(0xFF4A4236),
      gold: Color(0xFFF7CB52),
      ink: Color(0xFFE4E7EC),
      inkSoft: Color(0xFFB4BBC7),
      inkMuted: Color(0xFF8E96A6),
      bg: Color(0xFF38404E),
      surface: Color(0xFF303744),
      surfaceSunken: Color(0xFF454D5C),
      surfaceElevated: Color(0xFF525C6E),
      outline: Color(0xFF4A5262),
      border: Color(0xFF4A5262),
      divider: Color(0xFF4A5262),
      track: Color(0xFF4A5262),
      success: Color(0xFF97CCB5),
      successStrong: Color(0xFF97CCB5),
      successSoft: Color(0xFF2E3B3A),
      error: Color(0xFFF06A6C),
      errorStrong: Color(0xFFF28B8C),
      errorSoft: Color(0xFF4A3036),
      scrim: Color(0x99000000),
      tint: Color(0xFF303744),
      hero: Color(0xFF16213B),
      skeletonHi: Color(0xFF4A5262),
      save: Color(0xFF7C3AED),
      toast: Color(0xFF525C6E),
      isDark: true,
    ),
  );

  static const ReaderPalette night = ReaderPalette._(
    theme: ReaderTheme.black,
    bg: Color(0xFF0F1115),
    ink: Color(0xFFC9CED8),
    soft: Color(0xFF8E96A6),
    bar: Color(0xFF1A1C22),
    line: Color(0xFF2C3038),
    track: Color(0xFF2C3038),
    primary: Color(0xFF8DB0F2),
    primarySoft: Color(0xFF1C2742),
    chip: Color(0xFF23262D),
    sel: Color(0xFF30353F),
    barShadow: [],
    tool: Color(0xFF30353F),
    toolLine: Color(0xFF3A3F4A),
    toolShadow: [],
    selection: Color(0x526E96EA), // rgba(110,150,234,.32)
    scrim: Color(0x9E000000), // rgba(0,0,0,.62)
    danger: Color(0xFFF28B8C),
    success: Color(0xFF97CCB5),
    accentSoft: Color(0xFF2E2318),
    isDark: true,
    chrome: AppPalette.dark,
  );
}

/// Reader ichidagi oynalar (sheet, sahifa) ilova widgetlari (`context.c`)
/// reader palitrasini olishi uchun — [ReaderPalette.chrome] bilan tema.
class ReaderChromeTheme extends StatelessWidget {
  const ReaderChromeTheme({
    super.key,
    required this.palette,
    required this.child,
  });

  final ReaderPalette palette;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final base = Theme.of(context);
    final p = palette.chrome;
    return Theme(
      data: base.copyWith(
        brightness: p.isDark ? Brightness.dark : Brightness.light,
        colorScheme: base.colorScheme.copyWith(
          brightness: p.isDark ? Brightness.dark : Brightness.light,
          primary: p.primary,
          surface: p.surface,
          onSurface: p.ink,
          onSurfaceVariant: p.inkSoft,
        ),
        textSelectionTheme: TextSelectionThemeData(
          cursorColor: palette.primary,
          selectionColor: palette.selection,
          selectionHandleColor: palette.primary,
        ),
        // Boshqa kengaytmalar saqlanadi, faqat AppPalette almashadi.
        extensions: [
          ...base.extensions.values.where((e) => e is! AppPalette),
          p,
        ],
      ),
      child: child,
    );
  }
}
