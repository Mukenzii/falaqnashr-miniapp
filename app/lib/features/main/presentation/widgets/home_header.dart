import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../injection_container.dart';
import '../../../profile/presentation/bloc/profile_bloc.dart';
import '../../../profile/presentation/bloc/profile_state.dart';
import '../../../profile/presentation/widgets/framed_avatar.dart';
import '../../../profile/presentation/profile_avatar.dart';
import 'v2_kit.dart';

/// Kun vaqtiga qarab salomlashuv: "Xayrli tong/kun/kech, Ali".
String homeGreeting(String firstName, {DateTime? now}) {
  final h = (now ?? DateTime.now()).hour;
  final part = h >= 5 && h < 11
      ? 0
      : h >= 11 && h < 17
      ? 1
      : 2;
  if (firstName.isEmpty) {
    return [
      LocaleKeys.v2home_greeting_morning_anon,
      LocaleKeys.v2home_greeting_day_anon,
      LocaleKeys.v2home_greeting_evening_anon,
    ][part].tr();
  }
  return [
    LocaleKeys.v2home_greeting_morning,
    LocaleKeys.v2home_greeting_day,
    LocaleKeys.v2home_greeting_evening,
  ][part].tr(args: [firstName]);
}

/// V2Home sarlavhasi: avatar (48) · salom + izoh · obuna belgisi (48).
class HomeHeader extends StatelessWidget {
  const HomeHeader({
    super.key,
    required this.subtitle,
    this.showBadge = true,
    this.onAvatarTap,
    this.onBadgeTap,
  });

  final String subtitle;
  final bool showBadge;
  final VoidCallback? onAvatarTap;
  final VoidCallback? onBadgeTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return BlocBuilder<ProfileBloc, ProfileState>(
      buildWhen: (a, b) =>
          a.user != b.user ||
          a.selectedMascot != b.selectedMascot ||
          a.selectedFrame != b.selectedFrame,
      builder: (context, state) {
        final loggedIn =
            sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
        final fullName = loggedIn ? (state.user?.fullName ?? '') : '';
        final firstName = fullName.trim().split(RegExp(r'\s+')).first;
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Row(
            children: [
              Semantics(
                button: true,
                label: LocaleKeys.v2home_profile_a11y.tr(),
                excludeSemantics: true,
                child: GestureDetector(
                  onTap: onAvatarTap,
                  child: FramedAvatar(
                    size: 48,
                    frame: resolveProfileFrame(state),
                    child: Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        color: c.accentSoft,
                        shape: BoxShape.circle,
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Image(
                        // 48px avatar — katta maskot PNG/rasm to'liq
                        // o'lchamda dekod qilinmasin.
                        image: ResizeImage.resizeIfNeeded(
                          (48 * MediaQuery.devicePixelRatioOf(context)).round(),
                          null,
                          resolveAvatarImage(state),
                        ),
                        width: 48,
                        height: 48,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => const SizedBox.shrink(),
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Semantics(
                      header: true,
                      child: Text(
                        homeGreeting(firstName),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: v2Text(
                          22,
                          28,
                          weight: FontWeight.w800,
                          letterSpacing: -0.22,
                          color: c.ink,
                        ),
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: v2Text(14, 20, color: c.inkSoft),
                    ),
                  ],
                ),
              ),
              if (showBadge) ...[
                const SizedBox(width: 12),
                Semantics(
                  button: true,
                  label: LocaleKeys.v2home_subscription_a11y.tr(),
                  excludeSemantics: true,
                  child: GestureDetector(
                    onTap: onBadgeTap,
                    child: Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        color: c.accentSoft,
                        shape: BoxShape.circle,
                      ),
                      alignment: Alignment.center,
                      child: SvgPicture.asset(
                        'assets/icons/premium.svg',
                        width: 36,
                        height: 31,
                        fit: BoxFit.contain,
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}

/// Faqat o'qish uchun qidiruv maydoni (bosilsa qidiruv sahifasi ochiladi):
/// 52px, r14, surfaceSunken, 22px lupa, 16px matn.
class HomeSearchField extends StatelessWidget {
  const HomeSearchField({super.key, required this.hint, required this.onTap});

  final String hint;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Semantics(
        button: true,
        label: LocaleKeys.v2home_search_a11y.tr(),
        hint: hint,
        excludeSemantics: true,
        child: Material(
          color: c.surfaceSunken,
          borderRadius: BorderRadius.circular(14),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 52),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Row(
                  children: [
                    AppIcon(AppIcons.search, size: 22, color: c.inkSoft),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        hint,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: v2Text(16, v2Normal(16), color: c.inkSoft),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
