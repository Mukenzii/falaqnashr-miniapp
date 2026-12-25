import 'package:flutter/material.dart';

import '../../../core/localization/locale_keys.g.dart';
import '../../../core/theme/app_palette.dart';
import '../../../core/ui/app_icon.dart';

/// Iqtibos turkumi: nom, ikonka va rang (v2 · ReaderSelect).
///
/// Saqlashda indeks ishlatiladi (`ReaderHighlight.colorIndex`) — tartibni
/// o'zgartirmang, faqat oxiriga qo'shing. Birinchi to'rttasi eski 4 rang
/// (sariq, yashil, ko'k, pushti) bilan mos — avvalgi iqtiboslar o'z
/// turkumini oladi. Backend `categoryCode` ham shu tartibda
/// (docs/v2/BACKEND_API.md §3.26).
@immutable
class HighlightCategory {
  final String labelKey;
  final AppIconData icon;

  /// Turkum rangi (doira, chip foni, matn ostidagi belgi — 35%).
  final Color color;

  /// [color] ustidagi ikonka/yozuv rangi.
  final Color fg;

  const HighlightCategory({
    required this.labelKey,
    required this.icon,
    required this.color,
    required this.fg,
  });

  static const List<HighlightCategory> all = [
    HighlightCategory(
      labelKey: LocaleKeys.highlight_cat_important,
      icon: AppIconData('M6 21V4h11l-2.2 4L17 12H6'),
      color: AppPalette.hlMuhim,
      fg: Color(0xFF5C4300),
    ),
    HighlightCategory(
      labelKey: LocaleKeys.highlight_cat_idea,
      icon: AppIconData(
        'M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z',
      ),
      color: AppPalette.hlGoya,
      fg: Color(0xFF14532D),
    ),
    HighlightCategory(
      labelKey: LocaleKeys.highlight_cat_question,
      icon: AppIconData(
        'M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 17.5h.01',
      ),
      color: AppPalette.hlSavol,
      fg: Color(0xFF0B3A6B),
    ),
    HighlightCategory(
      labelKey: LocaleKeys.highlight_cat_favorite,
      icon: AppIconData(
        'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
      ),
      color: AppPalette.hlSevimli,
      fg: Color(0xFF6B1235),
    ),
    HighlightCategory(
      labelKey: LocaleKeys.highlight_cat_memorize,
      icon: AppIconData(
        'M4.5 12a7.5 7.5 0 0 1 12.8-5.3M19.5 12a7.5 7.5 0 0 1-12.8 5.3M17.5 3.5v3.4h-3.4M6.5 20.5v-3.4h3.4',
      ),
      color: AppPalette.hlYodlash,
      fg: Color(0xFF3B1E6E),
    ),
  ];

  /// Noma'lum indeks (eski/buzuq yozuv) — eng yaqin chegaraviy turkum.
  static HighlightCategory of(int index) => all[index.clamp(0, all.length - 1)];

  /// Ikonka rangi: och rang ustida ham o'qiladigan to'q ton.
  Color get iconColor => fg;
}
