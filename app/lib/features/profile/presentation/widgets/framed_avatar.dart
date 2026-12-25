import 'dart:math' as math;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../../../../core/network/app_image_cache.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../domain/profile_frames.dart';
import '../bloc/profile_state.dart';

/// Foydalanuvchining joriy ramkasi (lokal tanlov → server); katalogda
/// (`app-config.frames`) yo'q yoki o'chirilgan bo'lsa — `null`.
ProfileFrame? resolveProfileFrame(ProfileState state) =>
    ProfileFrame.byCode(AppConfigService.current, state.frameCode);

/// Avatar ([child], [size] x [size]) atrofiga ramka chizadi.
///
/// Joy egallamaydi: ramka avatar chegarasidan TASHQARIGA chiqadi
/// (`Clip.none`), shuning uchun mavjud joylashuvlar o'zgarmaydi.
/// * Rasmli ramka: kvadrat rasm, avatar uning o'rtasidagi
///   [ProfileFrame.avatarRatio] diametrli doirada.
/// * Faqat rang: avatar atrofida ingichka bo'shliq + rangli halqa.
class FramedAvatar extends StatelessWidget {
  const FramedAvatar({
    super.key,
    required this.size,
    required this.frame,
    required this.child,
  });

  final double size;
  final ProfileFrame? frame;
  final Widget child;

  /// Rangli halqa qalinligi va avatar bilan orasidagi bo'shliq.
  static double ringStroke(double size) => (size * .055).clamp(2.0, 5.0);
  static double ringGap(double size) => (size * .03).clamp(1.5, 3.0);

  @override
  Widget build(BuildContext context) {
    final f = frame;
    if (f == null) return SizedBox.square(dimension: size, child: child);

    final Widget overlay;
    final double outer;
    if (f.hasImage) {
      outer = size / ProfileFrame.avatarRatio;
      final dpr = MediaQuery.devicePixelRatioOf(context);
      overlay = CachedNetworkImage(
        imageUrl: f.imageUrl!,
        cacheManager: AppImageCache.instance,
        width: outer,
        height: outer,
        fit: BoxFit.contain,
        memCacheWidth: math.max(1, (outer * dpr).round()),
        fadeInDuration: const Duration(milliseconds: 120),
        placeholder: (_, _) => _Ring(size: size, color: f.color),
        errorWidget: (_, _, _) => _Ring(size: size, color: f.color),
      );
    } else {
      outer = size + 2 * (ringStroke(size) + ringGap(size));
      overlay = _Ring(size: size, color: f.color);
    }
    final inset = (outer - size) / 2;
    return SizedBox.square(
      dimension: size,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned.fill(child: child),
          Positioned(
            left: -inset,
            top: -inset,
            width: outer,
            height: outer,
            child: IgnorePointer(child: Center(child: overlay)),
          ),
        ],
      ),
    );
  }
}

/// Rangsiz ramka (rasm yuklanmoqda / xato) — hech narsa chizilmaydi.
class _Ring extends StatelessWidget {
  const _Ring({required this.size, required this.color});

  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final col = color;
    if (col == null) return const SizedBox.shrink();
    final stroke = FramedAvatar.ringStroke(size);
    final d = size + 2 * (stroke + FramedAvatar.ringGap(size));
    return Container(
      width: d,
      height: d,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: col, width: stroke),
      ),
    );
  }
}
