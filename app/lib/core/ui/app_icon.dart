import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

/// Dizayndagi ikonka: 24x24 viewBox, SVG path. Odatda chiziqli
/// (stroke 1.8, yumaloq uchlar); [AppIconData.filled] bo'lsa to'ldiriladi.
@immutable
class AppIconData {
  const AppIconData(this.d, {this.filled = false});

  final String d;
  final bool filled;
}

/// v2 ikonkalar to'plami (Claude Design · Foundations). Path'lar 1:1.
class AppIcons {
  AppIcons._();

  static const home = AppIconData('M4 10.4 12 4l8 6.4V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z');
  static const library = AppIconData('M4.5 4.5h4v15h-4zM10.5 4.5h4v15h-4zM16.4 5.6l3.4-.9 2.4 14-3.4.9z');
  static const profile = AppIconData('M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5');
  static const search = AppIconData('M4 11a7 7 0 1 0 14 0a7 7 0 1 0-14 0M20 20l-3.6-3.6');
  static const book = AppIconData('M3 5.5c3-1 6-.7 9 1.3 3-2 6-2.3 9-1.3V19c-3-1-6-.7-9 1.3-3-2-6-2.3-9-1.3zM12 6.8v13.5');
  static const headphones = AppIconData('M4 15.5V12a8 8 0 0 1 16 0v3.5M4 14.5h3v6H5.5A1.5 1.5 0 0 1 4 19zM20 14.5h-3v6h1.5A1.5 1.5 0 0 0 20 19z');
  static const bookmark = AppIconData('M6.5 4h11v16.5L12 16.6l-5.5 3.9z');
  static const bookmarkFilled = AppIconData('M6.5 4h11v16.5L12 16.6l-5.5 3.9z', filled: true);
  static const share = AppIconData('M12 15V4M8 8l4-4 4 4M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13');
  static const download = AppIconData('M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14');
  static const contents = AppIconData('M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01');
  static const timer = AppIconData('M6 13.5a6 6 0 1 0 12 0a6 6 0 1 0-12 0M12 13.5V10.5M10 3.5h4');
  static const bell = AppIconData('M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0');
  static const play = AppIconData('M8 5.2v13.6L19 12z', filled: true);
  static const pause = AppIconData('M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', filled: true);
  static const star = AppIconData('M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z', filled: true);
  static const flame = AppIconData('M12 2.5c.7 3.3-1.7 4.9-3.3 6.9C7.3 11.1 6.5 12.7 6.5 14.7 6.5 18.1 9 21 12 21s5.5-2.7 5.5-6.2c0-2.2-1-4-2.4-5.3-.2 1.4-.9 2.4-2 2.9.5-3.4-.1-6.7-1.1-9.9z', filled: true);
  static const trophy = AppIconData('M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4.2M16 6h3a3 3 0 0 1-3 4.2M12 13v4M8.5 20.5h7');
  static const moon = AppIconData('M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z');

  // Navigatsiya / umumiy
  static const back = AppIconData('M14.5 6l-6 6 6 6');
  static const chevronRight = AppIconData('M9.5 6l6 6-6 6');
  static const check = AppIconData('M5 12.5l4.5 4.5L19 7.5');
  static const lock = AppIconData('M5.5 11h13v9h-13zM8.5 11V8a3.5 3.5 0 0 1 7 0v3');
  static const trash = AppIconData('M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13');
  static const snowflake = AppIconData('M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9');

  /// "Davom et" nishonidagi ochiq kitob (stroke 2.2).
  static const openBook = AppIconData('M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z');
}

class AppIcon extends StatelessWidget {
  const AppIcon(
    this.icon, {
    super.key,
    this.size = 24,
    this.color,
    this.strokeWidth = 1.8,
    this.fillOpacity = 0,
  });

  final AppIconData icon;
  final double size;

  /// Berilmasa — IconTheme rangi.
  final Color? color;
  final double strokeWidth;

  /// Chiziqli ikonka ichini yarim shaffof to'ldirish (faol tab: .18).
  final double fillOpacity;

  @override
  Widget build(BuildContext context) {
    final c = color ?? IconTheme.of(context).color ?? Colors.black;
    final fill = fillOpacity > 0
        ? 'fill="#000" fill-opacity="$fillOpacity"'
        : 'fill="none"';
    final paint = icon.filled
        ? 'fill="#000" stroke="none"'
        : '$fill stroke="#000" stroke-width="$strokeWidth" '
              'stroke-linecap="round" stroke-linejoin="round"';
    return SvgPicture.string(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
      '<path d="${icon.d}" $paint/></svg>',
      width: size,
      height: size,
      colorFilter: ColorFilter.mode(c, BlendMode.srcIn),
    );
  }
}
