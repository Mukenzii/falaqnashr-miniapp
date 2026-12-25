import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../core/ui/app_icon.dart';

/// Gamification dizaynidagi qo'shimcha ikonkalar (AppIcons'da yo'qlari).
/// Path'lar dizayn markup'idan 1:1.
class GamIcons {
  GamIcons._();

  /// LevelUp / Badge / LeaderWin / Wrapped dagi "Ulashish".
  static const shareAlt = AppIconData(
    'M12 4v11M7.5 8.5 12 4l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5',
  );

  /// Sovg'alar → "Qoidalar" (savol belgisi doirada).
  static const help = AppIconData(
    'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.8h.01',
  );

  /// Reyting → "Sovrinlar va qoidalar".
  static const info = AppIconData(
    'M12 11v5M12 8h.01M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0',
  );
  static const clock = AppIconData(
    'M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0',
  );
  static const close = AppIconData('M6 6l12 12M18 6 6 18');
  static const closeSm = AppIconData('M6.5 6.5l11 11M17.5 6.5l-11 11');
  static const download = AppIconData(
    'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14',
  );

  /// Reyting sarlavhasidagi "Orqaga" (AppIcons.back'dan biroz farqli).
  static const back = AppIconData('M15 5l-7 7 7 7');
  static const chevron = AppIconData('M9 5l7 7-7 7');
  static const trendUp = AppIconData('M7 14l5-5 5 5');
  static const trendFlat = AppIconData('M7 12h10');
  static const trendDown = AppIconData('M7 10l5 5 5-5');
  static const chartUp = AppIconData('M4 16l5-5 4 4 7-7M15 8h5v5');

  /// V2LevelUp "Keyingisi" qatoridagi qulf.
  static const lock = AppIconData('M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3');
  static const spark = AppIconData(
    'M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z',
  );
  static const sparkFilled = AppIconData(
    'M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z',
    filled: true,
  );
  static const quote = AppIconData(
    'M5 17c3-1 4.5-3.2 4.5-6.5V7H5v5h3M14.5 17c3-1 4.5-3.2 4.5-6.5V7h-4.5v5h3',
  );
  static const moonFilled = AppIconData(
    'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
    filled: true,
  );

  /// Sovg'a natijasidagi katta muzlatgich (stroke 1.6).
  static const snowflakeBig = AppIconData(
    'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 6l2.5-1.5M9.5 19.5 12 18l2.5 1.5M4 10.4l2.6-.4L6.2 7.4M17.8 16.6l-.4-2.6 2.6-.4M4 13.6l2.6.4-.4 2.6M17.8 7.4l-.4 2.6 2.6.4',
  );

  /// Nishon ikonkasi kaliti → ikonka. `fillable` — medalda oltin rangda
  /// to'ldiriladiganlar (oy, olov, yulduz, uchqun).
  static AppIconData badge(String key) => switch (key) {
    'flame' => AppIcons.flame,
    'check' => AppIcons.check,
    'moon' => AppIcons.moon,
    'headphones' => AppIcons.headphones,
    'book' => AppIcons.book,
    'quote' => quote,
    'star' => AppIcons.star,
    'spark' => spark,
    'trophy' => AppIcons.trophy,
    _ => AppIcons.star,
  };

  /// Medal ichida (V2Badge) — oy va uchqun to'ldirilgan holda.
  static AppIconData badgeMedal(String key) => switch (key) {
    'moon' => moonFilled,
    'spark' => sparkFilled,
    _ => badge(key),
  };
}

/// Yong'oq glifining faqat shakli — konfetti uchun bitta rang bilan.
const String kAcornShapePath =
    'M12 5V2.5M6.4 10h11.2c0 5.4-2.5 9.4-5.6 10.8C8.9 19.4 6.4 15.4 6.4 10zM4.6 10.4C4.6 7.3 7.9 5 12 5s7.4 2.3 7.4 5.4z';

/// Sovg'a qutisi ko'rinishlari (dizayndagi 64x64 SVG).
enum GiftBoxStyle {
  /// Sovg'alar sarlavhasi / "Olishga tayyor" kartasi — ilmoqlar #3A69CC, 4.
  loops,

  /// Sovg'a ochish ekrani — ilmoqlar #6E96EA, 3.5.
  loopsLight,

  /// Yo'ldagi "Keyingi" tugun — ilmoqsiz.
  plain,

  /// Reyting banneri / sovrinlar — yumaloq ilmoqlar, rx 4/3.
  ribbon,
}

class GiftBoxIcon extends StatelessWidget {
  const GiftBoxIcon({
    super.key,
    this.size = 44,
    this.style = GiftBoxStyle.loops,
  });

  final double size;
  final GiftBoxStyle style;

  static const _box =
      '<rect x="10" y="28" width="44" height="30" rx="5" fill="#F08C14"/>'
      '<rect x="6" y="18" width="52" height="12" rx="4" fill="#FBC539"/>'
      '<rect x="29" y="18" width="6" height="40" fill="#3A69CC"/>';

  String get _svg => switch (style) {
    GiftBoxStyle.loops =>
      '<path d="M23 18c-5-8 6-11 9 0M41 18c5-8-6-11-9 0" fill="none" stroke="#3A69CC" stroke-width="4" stroke-linecap="round"/>$_box',
    GiftBoxStyle.loopsLight =>
      '<path d="M23 18c-5-8 6-11 9 0M41 18c5-8-6-11-9 0" fill="none" stroke="#6E96EA" stroke-width="3.5" stroke-linecap="round"/>$_box',
    GiftBoxStyle.plain => _box,
    GiftBoxStyle.ribbon =>
      '<path d="M32 18c-4-9-15-9-13-2 1 3 6 3 13 2zM32 18c4-9 15-9 13-2-1 3-6 3-13 2z" fill="none" stroke="#3A69CC" stroke-width="3"/>'
          '<rect x="10" y="28" width="44" height="30" rx="4" fill="#F08C14"/>'
          '<rect x="6" y="18" width="52" height="12" rx="3" fill="#FBC539"/>'
          '<rect x="29" y="18" width="6" height="40" fill="#3A69CC"/>',
  };

  @override
  Widget build(BuildContext context) => SvgPicture.string(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">$_svg</svg>',
    width: size,
    height: size,
  );
}

/// Reyting tojisi (1-o'rin).
class CrownIcon extends StatelessWidget {
  const CrownIcon({super.key, this.size = 30});

  final double size;

  @override
  Widget build(BuildContext context) => SvgPicture.string(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
    '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="#FBC539" stroke="#A85406" stroke-width="1.2" stroke-linejoin="round"/>'
    '<circle cx="12" cy="15" r="1.6" fill="#A85406"/></svg>',
    width: size,
    height: size,
  );
}

/// Bitta rangli shakl (konfetti: yong'oq yoki uchqun).
class GamShape extends StatelessWidget {
  const GamShape({
    super.key,
    required this.path,
    required this.color,
    this.size = 20,
  });

  final String path;
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final hex = color.toARGB32().toRadixString(16).padLeft(8, '0').substring(2);
    return SvgPicture.string(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
      '<path d="$path" fill="#$hex"/></svg>',
      width: size,
      height: size,
    );
  }
}

/// Obuna (premium) belgisi — yaltiroq yong'oq. Valyuta yong'og'i bilan
/// bir xil o'lchamda yonma-yon qo'yilmaydi (Gamification konsepsiyasi).
class PremiumAcorn extends StatelessWidget {
  const PremiumAcorn({super.key, this.width = 30, this.height = 26});

  final double width;
  final double height;

  @override
  Widget build(BuildContext context) => SvgPicture.asset(
    'assets/images/v2/premium_acorn.svg',
    width: width,
    height: height,
    fit: BoxFit.contain,
  );
}
