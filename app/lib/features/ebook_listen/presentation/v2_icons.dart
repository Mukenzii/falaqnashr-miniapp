import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../core/ui/app_icon.dart';

/// v2 pleyer (Player.dc.html, PlayerSheets.dc.html, V2Speed, V2Timer)
/// ikonkalari — dizayndagi SVG path'lar 1:1, 24x24 viewBox. Umumiy
/// to'plamda ([AppIcons]) yo'qlari shu yerda.
class PlayerIcons {
  PlayerIcons._();

  /// Pleyerni yopish (pastga chevron).
  static const chevronDown = AppIconData('M6 9.5l6 6 6-6');

  /// 15 soniya orqaga (ichida "15" yozuvi alohida chiziladi).
  static const rewind = AppIconData(
    'M9 4.5H5.5V1M5.8 4.8A8.5 8.5 0 1 1 3.5 12',
  );

  /// 30 soniya oldinga.
  static const forward = AppIconData(
    'M15 4.5h3.5V1M18.2 4.8A8.5 8.5 0 1 0 20.5 12',
  );

  /// Katta play tugmasidagi uchburchak (pleyerda biroz o'ngga surilgan).
  static const play = AppIconData('M8.5 5.2v13.6L19.5 12', filled: true);
  static const pause = AppIconData(
    'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
    filled: true,
  );

  /// Sheet yopish (X).
  static const close = AppIconData('M6 6l12 12M18 6 6 18');
}

/// Bir nechta path'li (chiziq + to'ldirilgan) ikonkalar. [body] — `<svg>`
/// ichidagi elementlar; rang [color] bilan butunlay bo'yaladi.
class PlayerSvgIcon extends StatelessWidget {
  const PlayerSvgIcon(this.body, {super.key, this.size = 24, this.color});

  final String body;
  final double size;
  final Color? color;

  /// Oldingi bob: vertikal chiziq + chapga uchburchak.
  static const prevChapter =
      '<path d="M6 5v14" fill="none" stroke="#000" stroke-width="2" '
      'stroke-linecap="round"/><path d="M18 5.5v13L9 12z" fill="#000"/>';

  /// Keyingi bob.
  static const nextChapter =
      '<path d="M18 5v14" fill="none" stroke="#000" stroke-width="2" '
      'stroke-linecap="round"/><path d="M6 5.5v13L15 12z" fill="#000"/>';

  /// Boblar ro'yxatida ijro etilayotgan bob (karnay + to'lqinlar).
  static const speaker =
      '<path d="M4 9.5h3l4.5-4v13L7 14.5H4z" fill="#000"/>'
      '<path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" '
      'stroke="#000" stroke-width="1.8" stroke-linecap="round"/>';

  @override
  Widget build(BuildContext context) {
    final c = color ?? IconTheme.of(context).color ?? Colors.black;
    return SvgPicture.string(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">$body</svg>',
      width: size,
      height: size,
      colorFilter: ColorFilter.mode(c, BlendMode.srcIn),
    );
  }
}
