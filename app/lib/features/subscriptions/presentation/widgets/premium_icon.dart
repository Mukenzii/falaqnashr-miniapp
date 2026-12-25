import 'package:flutter/widgets.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../domain/subscription_catalog.dart';

/// Obuna belgisi (yong'oq): Gold — sariq oltin, Silver va noma'lum daraja —
/// asosiy (bronza-to'q sariq) rang.
class PremiumIcon extends StatelessWidget {
  const PremiumIcon({
    super.key,
    this.tier,
    required this.width,
    required this.height,
  });

  final SubTier? tier;
  final double width;
  final double height;

  @override
  Widget build(BuildContext context) => SvgPicture.asset(
    tier == SubTier.gold
        ? 'assets/icons/premium_gold.svg'
        : 'assets/icons/premium.svg',
    width: width,
    height: height,
    fit: BoxFit.contain,
  );
}
