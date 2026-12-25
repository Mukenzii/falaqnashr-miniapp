import 'package:flutter/widgets.dart';

import '../../../core/utils/localized_text.dart';
import '../../app_config/domain/app_config.dart';

/// Ramka qanday ochiladi (`app-config.frames[].unlockType`).
enum FrameUnlock {
  /// Hamma uchun ochiq.
  open,

  /// [ProfileFrame.unlockLevel] darajasida.
  level,

  /// Reyting sovrini yoki sovg'a sifatida beriladi (inventarda bo'lsa ochiq).
  prize,
}

/// Profil ramkasi — admin panelda sozlanadi (`app-config.frames[]`,
/// docs/v2/ADMIN_PANEL.md §2.11).
///
/// Rasm shartnomasi ([FramedAvatar]): kvadrat, shaffof fonli PNG/WebP;
/// avatar o'rtadagi doirada, diametri rasm kengligining [avatarRatio] qismi.
/// Rasm yo'q bo'lsa — [color] li halqa chiziladi.
@immutable
class ProfileFrame {
  const ProfileFrame({
    required this.code,
    required this.name,
    this.color,
    this.imageUrl,
    this.unlock = FrameUnlock.open,
    this.unlockLevel,
    this.sortOrder = 0,
  });

  /// Rasmdagi avatar doirasi diametri / rasm kengligi (1024 px da ~800 px).
  static const double avatarRatio = 0.78;

  final String code;
  final LocalizedText name;
  final Color? color;
  final String? imageUrl;
  final FrameUnlock unlock;
  final int? unlockLevel;
  final int sortOrder;

  bool get hasImage => imageUrl != null && imageUrl!.isNotEmpty;

  /// Ochiqmi: daraja yetarli yoki sovrin inventarda bor.
  bool unlockedFor({required int level, Set<String> owned = const {}}) =>
      switch (unlock) {
        FrameUnlock.open => true,
        FrameUnlock.level => level >= (unlockLevel ?? 1),
        FrameUnlock.prize => owned.contains(code),
      };

  static ProfileFrame? tryParse(dynamic j) {
    if (j is! Map) return null;
    if (j['isActive'] == false) return null;
    final code = '${j['code'] ?? j['id'] ?? ''}'.trim();
    if (code.isEmpty) return null;
    final url = '${j['imageUrl'] ?? ''}'.trim();
    final color = parseHexColor(j['color']);
    // Na rasm, na rang — chizadigan narsa yo'q.
    if (url.isEmpty && color == null) return null;
    final level = j['unlockLevel'];
    return ProfileFrame(
      code: code,
      name: LocalizedText.fromJson(j['name']),
      color: color,
      imageUrl: url.isEmpty ? null : url,
      unlock: switch ('${j['unlockType'] ?? ''}'.toUpperCase()) {
        'LEVEL' => FrameUnlock.level,
        'PRIZE' || 'REWARD' => FrameUnlock.prize,
        _ => FrameUnlock.open,
      },
      unlockLevel: level is num ? level.toInt() : int.tryParse('$level'),
      sortOrder: j['sortOrder'] is num ? (j['sortOrder'] as num).toInt() : 0,
    );
  }

  /// `app-config.frames[]` dan faol ramkalar, `sortOrder` bo'yicha.
  static List<ProfileFrame> fromConfig(AppConfig config) {
    final list = config
        .list('frames')
        .map(tryParse)
        .whereType<ProfileFrame>()
        .toList();
    list.sort((a, b) => a.sortOrder.compareTo(b.sortOrder));
    return list;
  }

  static ProfileFrame? byCode(AppConfig config, String? code) {
    if (code == null || code.isEmpty) return null;
    for (final f in fromConfig(config)) {
      if (f.code == code) return f;
    }
    return null;
  }
}

/// `#RRGGBB` yoki `#AARRGGBB` → [Color]; noto'g'ri qiymat — `null`.
Color? parseHexColor(Object? v) {
  var s = '${v ?? ''}'.trim();
  if (s.startsWith('#')) s = s.substring(1);
  if (s.length == 6) s = 'FF$s';
  if (s.length != 8) return null;
  final n = int.tryParse(s, radix: 16);
  return n == null ? null : Color(n);
}
