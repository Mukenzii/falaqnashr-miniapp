import 'dart:io';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/app_image_cache.dart';
import '../../../../core/theme/app_palette.dart';
import '../bloc/profile_state.dart';

/// AvatarSheet dizaynidagi `--av1..--av5` fon tonlari. av2/av3 umumiy
/// tokenlarga teng; av1 (dark), av4, av5 faqat shu dizaynda bor.
enum AvatarTone { av1, av2, av3, av4, av5 }

extension AvatarToneColor on AvatarTone {
  Color resolve(AppPalette c) => switch (this) {
    AvatarTone.av1 => c.isDark ? const Color(0xFF3A2C1C) : c.accentSoft,
    AvatarTone.av2 => c.primarySoft,
    AvatarTone.av3 => c.successSoft,
    AvatarTone.av4 =>
      c.isDark ? const Color(0xFF35202A) : const Color(0xFFFCEBF2),
    AvatarTone.av5 =>
      c.isDark ? const Color(0xFF2A2338) : const Color(0xFFF1ECFA),
  };
}

/// Maskot avatar (katalog elementi). Katalog backendda hali yo'q
/// (`app-config.avatars`, docs/v2/BACKEND_API.md §3.12) — hozircha mock:
/// rasmlar ilova ichida, ochilish darajasi gamification mock'idan.
@immutable
class ProfileAvatarOption {
  const ProfileAvatarOption({
    required this.id,
    required this.asset,
    required this.nameKey,
    required this.tone,
    this.flip = false,
    this.unlockLevel = 1,
  });

  final String id;
  final String asset;
  final String nameKey;
  final AvatarTone tone;

  /// Dizayndagi `transform: scaleX(-1)` — bir rasmdan ikkinchi avatar.
  final bool flip;

  /// Shu darajadan boshlab tanlash mumkin.
  final int unlockLevel;

  /// `ProfileState.selectedMascot` da saqlanadigan kalit.
  String get storageKey => flip ? '$asset${ProfileAvatars.flipSuffix}' : asset;

  bool unlockedAt(int level) => level >= unlockLevel;
}

class ProfileAvatars {
  ProfileAvatars._();

  static const String flipSuffix = '#flip';

  static const String _olmaxon = 'assets/images/v2/avatar_olmaxon.png';
  static const String _xursand = 'assets/images/mascots/mascot5.png';
  static const String _oychan = 'assets/images/mascots/mascot6.png';
  static const String _hayratda = 'assets/images/mascots/mascot7.png';

  /// AvatarSheet tartibi: 4 ustun x 2 qator.
  static const List<ProfileAvatarOption> all = [
    ProfileAvatarOption(
      id: 'olmaxon',
      asset: _olmaxon,
      nameKey: LocaleKeys.v2profile_av_olmaxon,
      tone: AvatarTone.av1,
    ),
    ProfileAvatarOption(
      id: 'xursand',
      asset: _xursand,
      nameKey: LocaleKeys.v2profile_av_xursand,
      tone: AvatarTone.av2,
    ),
    ProfileAvatarOption(
      id: 'oychan',
      asset: _oychan,
      nameKey: LocaleKeys.v2profile_av_oychan,
      tone: AvatarTone.av3,
    ),
    ProfileAvatarOption(
      id: 'hayratda',
      asset: _hayratda,
      nameKey: LocaleKeys.v2profile_av_hayratda,
      tone: AvatarTone.av4,
      unlockLevel: 3,
    ),
    ProfileAvatarOption(
      id: 'kitobxon',
      asset: _olmaxon,
      nameKey: LocaleKeys.v2profile_av_kitobxon,
      tone: AvatarTone.av5,
      flip: true,
      unlockLevel: 3,
    ),
    ProfileAvatarOption(
      id: 'bogbon',
      asset: _xursand,
      nameKey: LocaleKeys.v2profile_av_bogbon,
      tone: AvatarTone.av2,
      flip: true,
      unlockLevel: 4,
    ),
    ProfileAvatarOption(
      id: 'sayyoh',
      asset: _hayratda,
      nameKey: LocaleKeys.v2profile_av_sayyoh,
      tone: AvatarTone.av1,
      flip: true,
      unlockLevel: 4,
    ),
    ProfileAvatarOption(
      id: 'faylasuf',
      asset: _oychan,
      nameKey: LocaleKeys.v2profile_av_faylasuf,
      tone: AvatarTone.av3,
      flip: true,
      unlockLevel: 5,
    ),
  ];

  /// Avatar tanlanmagan foydalanuvchi uchun (dizayndagi "Olmaxon").
  static ProfileAvatarOption get fallback => all.first;

  /// "Profilni tahrirlash"dagi qator (dizaynda 4 ta).
  static List<ProfileAvatarOption> get quickPicks => all.take(4).toList();

  /// v1 dagi tanlovlar (eski asset yo'llari) — katalog elementiga.
  static const Map<String, String> _legacy = {
    'assets/images/profile_avatar1.png': 'olmaxon',
  };

  static ProfileAvatarOption? byStorageKey(String? key) {
    if (key == null || key.isEmpty) return null;
    final legacyId = _legacy[key];
    for (final o in all) {
      if (o.storageKey == key || o.id == legacyId) return o;
    }
    return null;
  }

  /// Saqlangan kalitdan asset yo'li (flip belgisisiz).
  static String assetOf(String key) => key.endsWith(flipSuffix)
      ? key.substring(0, key.length - flipSuffix.length)
      : key;
}

/// Bitta katalog avatarini doira ichida chizadi.
class AvatarOptionImage extends StatelessWidget {
  const AvatarOptionImage({
    super.key,
    required this.option,
    required this.size,
    this.background,
    this.zoom = 1,
    this.opacity = 1,
  });

  final ProfileAvatarOption option;
  final double size;
  final Color? background;
  final double zoom;
  final double opacity;

  @override
  Widget build(BuildContext context) {
    Widget img = Image.asset(
      option.asset,
      width: size,
      height: size,
      fit: BoxFit.cover,
      filterQuality: FilterQuality.medium,
    );
    if (option.flip) img = Transform.flip(flipX: true, child: img);
    if (zoom != 1) img = Transform.scale(scale: zoom, child: img);
    if (opacity < 1) img = Opacity(opacity: opacity, child: img);
    return _Circle(
      size: size,
      color: background ?? option.tone.resolve(context.c),
      child: img,
    );
  }
}

/// Foydalanuvchining joriy avatari: tanlangan (hali yuklanmagan) rasm →
/// maskot → serverdagi rasm → standart maskot. `resolveAvatarImage` bilan
/// bir xil tartib.
class ProfileAvatarImage extends StatelessWidget {
  const ProfileAvatarImage({
    super.key,
    required this.state,
    required this.size,
    this.includePending = false,
    this.background,
    this.zoom = 1,
  });

  final ProfileState state;
  final double size;
  final bool includePending;

  /// Maskot fonini majburlash (Profil kartasi va tahrirlashda accentSoft).
  final Color? background;
  final double zoom;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final pending = includePending ? state.pendingImagePath : null;
    if (pending != null) {
      return _Circle(
        size: size,
        color: background ?? c.surfaceSunken,
        child: kIsWeb
            ? Image.network(
                pending,
                width: size,
                height: size,
                fit: BoxFit.cover,
              )
            : Image.file(
                File(pending),
                width: size,
                height: size,
                fit: BoxFit.cover,
              ),
      );
    }

    final mascot = state.selectedMascot;
    if (mascot != null && mascot.isNotEmpty) {
      final option = ProfileAvatars.byStorageKey(mascot);
      if (option != null) {
        return AvatarOptionImage(
          option: option,
          size: size,
          background: background,
          zoom: zoom,
        );
      }
      return _Circle(
        size: size,
        color: background ?? c.accentSoft,
        child: Image.asset(
          ProfileAvatars.assetOf(mascot),
          width: size,
          height: size,
          fit: BoxFit.cover,
        ),
      );
    }

    final url = state.user?.avatarUrl;
    if (url != null && url.isNotEmpty) {
      final dpr = MediaQuery.devicePixelRatioOf(context);
      return _Circle(
        size: size,
        color: c.surfaceSunken,
        child: CachedNetworkImage(
          imageUrl: url,
          cacheManager: AppImageCache.instance,
          width: size,
          height: size,
          fit: BoxFit.cover,
          memCacheWidth: (size * dpr).round(),
          fadeInDuration: const Duration(milliseconds: 100),
          placeholder: (_, _) => const SizedBox.shrink(),
          errorWidget: (_, _, _) => AvatarOptionImage(
            option: ProfileAvatars.fallback,
            size: size,
            background: background,
          ),
        ),
      );
    }

    return AvatarOptionImage(
      option: ProfileAvatars.fallback,
      size: size,
      background: background,
      zoom: zoom,
    );
  }
}

class _Circle extends StatelessWidget {
  const _Circle({required this.size, required this.color, required this.child});

  final double size;
  final Color color;
  final Widget child;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: size,
    height: size,
    child: ClipOval(
      child: ColoredBox(color: color, child: child),
    ),
  );
}
