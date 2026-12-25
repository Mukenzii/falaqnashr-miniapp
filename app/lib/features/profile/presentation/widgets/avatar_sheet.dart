import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../../gamification/data/gamification_repository.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../../domain/profile_frames.dart';
import '../bloc/profile_bloc.dart';
import '../bloc/profile_event.dart';
import '../bloc/profile_state.dart';
import '../profile_gamification.dart';
import 'framed_avatar.dart';
import 'profile_avatars.dart';
import 'v2_kit.dart';

/// V2Avatar ("Avatar tanlang"). `true` qaytarsa — serverdagi rasm o'chirish
/// so'rovi yuborildi (natijasini chaqiruvchi sahifa ko'rsatadi).
Future<bool?> showAvatarSheet(BuildContext context) => showProfileSheet<bool>(
  context,
  gap: 18,
  builder: (_) => const _AvatarSheet(),
);

class _AvatarSheet extends StatefulWidget {
  const _AvatarSheet();

  @override
  State<_AvatarSheet> createState() => _AvatarSheetState();
}

class _AvatarSheetState extends State<_AvatarSheet> {
  /// Tanlangan avatar — bosilganda faqat avatar to'ri qayta quriladi.
  late final ValueNotifier<String?> _selectedId;

  /// Tanlangan ramka kodi (`''` — ramkasiz).
  late final ValueNotifier<String> _frameCode;
  late final String _initialFrame;

  /// `app-config.frames` — faol ramkalar.
  late final List<ProfileFrame> _frames = ProfileFrame.fromConfig(
    AppConfigService.current,
  );

  /// Inventardagi sovrin ramkalari (`PROFILE_FRAME`).
  final ValueNotifier<Set<String>> _ownedFrames = ValueNotifier(const {});

  @override
  void initState() {
    super.initState();
    final st = context.read<ProfileBloc>().state;
    _initialFrame = st.frameCode ?? '';
    _frameCode = ValueNotifier(_initialFrame);
    if (_frames.any((f) => f.unlock == FrameUnlock.prize)) _loadOwnedFrames();
    final current = ProfileAvatars.byStorageKey(st.selectedMascot);
    final hasPhoto = st.user?.avatarUrl?.isNotEmpty ?? false;
    _selectedId = ValueNotifier(
      current?.id ?? (hasPhoto ? null : ProfileAvatars.fallback.id),
    );
  }

  Future<void> _loadOwnedFrames() async {
    try {
      final r = await GamificationRepository.instance.fetchRewards();
      if (!mounted) return;
      _ownedFrames.value = {
        for (final i in r.inventory)
          if (i.frameCode != null) i.frameCode!,
      };
    } catch (_) {
      // Tarmoq yo'q — sovrin ramkalari yopiq ko'rinadi.
    }
  }

  @override
  void dispose() {
    _selectedId.dispose();
    _frameCode.dispose();
    _ownedFrames.dispose();
    super.dispose();
  }

  void _save() {
    final bloc = context.read<ProfileBloc>();
    final st = bloc.state;
    final id = _selectedId.value;
    var deleteRequested = false;
    if (id != null) {
      final option = ProfileAvatars.all.firstWhere((o) => o.id == id);
      final current = ProfileAvatars.byStorageKey(st.selectedMascot);
      final hasPhoto = st.user?.avatarUrl?.isNotEmpty ?? false;
      final samePick =
          current?.id == option.id ||
          (current == null && !hasPhoto && option == ProfileAvatars.fallback);
      if (!samePick || hasPhoto) {
        bloc.add(ProfileMascotSelected(option.storageKey));
      }
      if (hasPhoto) {
        // Serverdagi rasm o'rniga maskot — keyingi yangilanishda qaytib
        // chiqmasligi uchun o'chiramiz (EditProfile bilan bir xil mantiq).
        bloc.add(const ProfileAvatarDeleteRequested(keepMascot: true));
        deleteRequested = true;
      }
    }
    if (_frameCode.value != _initialFrame) {
      bloc.add(ProfileFrameSelected(_frameCode.value));
    }
    Navigator.of(context).pop(deleteRequested);
  }

  /// Ramka plitkasidagi avatar — sheet'da hozir tanlangan avatar.
  Widget _previewAvatar(ProfileState st, double size) {
    final id = _selectedId.value;
    if (id != null) {
      final option = ProfileAvatars.all.firstWhere((o) => o.id == id);
      return AvatarOptionImage(option: option, size: size);
    }
    return ProfileAvatarImage(state: st, size: size);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return ListenableBuilder(
      listenable: ProfileGam.listenable,
      builder: (context, _) {
        final gam = ProfileGam.current();
        final level = gam.level.index;
        final next = gam.next;
        return SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                LocaleKeys.v2profile_avatar_title.tr(),
                style: TextStyle(
                  fontSize: 20,
                  height: 26 / 20,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                LocaleKeys.v2profile_avatar_sub.tr(),
                style: TextStyle(
                  fontSize: 14,
                  height: 20 / 14,
                  color: c.inkSoft,
                ),
              ),
              const SizedBox(height: 18),
              ValueListenableBuilder<String?>(
                valueListenable: _selectedId,
                builder: (context, selectedId, _) => _AvatarGrid(
                  level: level,
                  selectedId: selectedId,
                  onSelect: (o) => _selectedId.value = o.id,
                ),
              ),
              if (_frames.isNotEmpty) ...[
                const SizedBox(height: 22),
                Text(
                  LocaleKeys.v2profile_frame_title.tr(),
                  style: TextStyle(
                    fontSize: 16,
                    height: 22 / 16,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 12),
                ListenableBuilder(
                  listenable: Listenable.merge([
                    _frameCode,
                    _selectedId,
                    _ownedFrames,
                  ]),
                  builder: (context, _) {
                    final st = context.read<ProfileBloc>().state;
                    return _FrameGrid(
                      frames: _frames,
                      level: level,
                      owned: _ownedFrames.value,
                      selected: _frameCode.value,
                      avatar: (size) => _previewAvatar(st, size),
                      onSelect: (code) => _frameCode.value = code,
                    );
                  },
                ),
              ],
              if (next != null) ...[
                const SizedBox(height: 18),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: c.surfaceSunken,
                    borderRadius: BorderRadius.circular(AppRadius.md),
                  ),
                  child: Row(
                    children: [
                      AppIcon(AppIcons.lock, size: 18, color: c.primary),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          LocaleKeys.v2profile_avatar_hint.tr(
                            namedArgs: {
                              'name': next.name,
                              'count': formatThousands(gam.toNext),
                            },
                          ),
                          style: TextStyle(
                            fontSize: 13,
                            height: 18 / 13,
                            color: c.inkSoft,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 18),
              _SheetButton(
                label: LocaleKeys.v2profile_save.tr(),
                onPressed: _save,
              ),
            ],
          ),
        );
      },
    );
  }
}

class _AvatarGrid extends StatelessWidget {
  const _AvatarGrid({
    required this.level,
    required this.selectedId,
    required this.onSelect,
  });

  final int level;
  final String? selectedId;
  final ValueChanged<ProfileAvatarOption> onSelect;

  static const int _columns = 4;

  @override
  Widget build(BuildContext context) {
    final items = ProfileAvatars.all;
    final rows = <Widget>[];
    for (var i = 0; i < items.length; i += _columns) {
      final slice = items.skip(i).take(_columns).toList();
      if (rows.isNotEmpty) rows.add(const SizedBox(height: 16));
      rows.add(
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var j = 0; j < _columns; j++) ...[
              if (j > 0) const SizedBox(width: 10),
              Expanded(
                child: j < slice.length
                    ? _AvatarTile(
                        option: slice[j],
                        locked: !slice[j].unlockedAt(level),
                        selected: slice[j].id == selectedId,
                        onTap: () => onSelect(slice[j]),
                      )
                    : const SizedBox.shrink(),
              ),
            ],
          ],
        ),
      );
    }
    return Semantics(
      label: LocaleKeys.v2profile_avatar_title.tr(),
      child: Column(mainAxisSize: MainAxisSize.min, children: rows),
    );
  }
}

class _AvatarTile extends StatelessWidget {
  const _AvatarTile({
    required this.option,
    required this.locked,
    required this.selected,
    required this.onTap,
  });

  final ProfileAvatarOption option;
  final bool locked;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final name = option.nameKey.tr();
    final caption = locked
        ? LocaleKeys.v2profile_avatar_level_cap.tr(
            args: ['${option.unlockLevel}'],
          )
        : name;
    final List<BoxShadow> ring = selected
        ? [
            BoxShadow(color: c.primary, spreadRadius: 6),
            BoxShadow(color: c.surface, spreadRadius: 3),
          ]
        : const [];

    return Semantics(
      button: true,
      inMutuallyExclusiveGroup: true,
      checked: selected,
      label: locked
          ? LocaleKeys.v2profile_avatar_locked_a11y.tr(args: [caption])
          : name,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: locked
            ? () => AppToast.showInfo(
                context,
                message: LocaleKeys.v2profile_avatar_unlocks_at.tr(
                  namedArgs: {'name': name, 'level': '${option.unlockLevel}'},
                ),
              )
            : onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 44),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              AnimatedContainer(
                // Tanlov darhol almashadi (eski element so'nib "yonmasin").
                duration: Duration.zero,
                width: 72,
                height: 72,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  boxShadow: ring,
                ),
                foregroundDecoration: !selected && !locked
                    ? BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(color: c.outline),
                      )
                    : null,
                child: Stack(
                  children: [
                    AvatarOptionImage(
                      option: option,
                      size: 72,
                      opacity: locked ? .55 : 1,
                    ),
                    if (locked)
                      Positioned.fill(
                        child: ClipOval(
                          child: ColoredBox(
                            color: const Color(0x590F1115),
                            child: Center(
                              child: AppIcon(
                                AppIcons.lock,
                                size: 22,
                                strokeWidth: 2.2,
                                color: Colors.white,
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 6),
              Text(
                caption,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 12,
                  height: 16 / 12,
                  fontWeight: FontWeight.w600,
                  color: locked ? c.inkSoft : c.ink,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// "Ramka" bo'limi: "Ramkasiz" + katalogdagi ramkalar, 4 ustun.
class _FrameGrid extends StatelessWidget {
  const _FrameGrid({
    required this.frames,
    required this.level,
    required this.owned,
    required this.selected,
    required this.avatar,
    required this.onSelect,
  });

  final List<ProfileFrame> frames;
  final int level;
  final Set<String> owned;
  final String selected;
  final Widget Function(double size) avatar;
  final ValueChanged<String> onSelect;

  static const int _columns = 4;

  @override
  Widget build(BuildContext context) {
    final lang = apiLangFromLocale(context.locale);
    final items = <ProfileFrame?>[null, ...frames];
    final rows = <Widget>[];
    for (var i = 0; i < items.length; i += _columns) {
      final slice = items.skip(i).take(_columns).toList();
      if (rows.isNotEmpty) rows.add(const SizedBox(height: 12));
      rows.add(
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var j = 0; j < _columns; j++) ...[
              if (j > 0) const SizedBox(width: 10),
              Expanded(
                child: j < slice.length
                    ? _FrameTile(
                        frame: slice[j],
                        name: slice[j] == null
                            ? LocaleKeys.v2profile_frame_none.tr()
                            : slice[j]!.name.localize(lang),
                        locked:
                            slice[j] != null &&
                            !slice[j]!.unlockedFor(level: level, owned: owned),
                        selected: (slice[j]?.code ?? '') == selected,
                        avatar: avatar,
                        onTap: () => onSelect(slice[j]?.code ?? ''),
                      )
                    : const SizedBox.shrink(),
              ),
            ],
          ],
        ),
      );
    }
    return Semantics(
      label: LocaleKeys.v2profile_frame_title.tr(),
      child: Column(mainAxisSize: MainAxisSize.min, children: rows),
    );
  }
}

class _FrameTile extends StatelessWidget {
  const _FrameTile({
    required this.frame,
    required this.name,
    required this.locked,
    required this.selected,
    required this.avatar,
    required this.onTap,
  });

  final ProfileFrame? frame;
  final String name;
  final bool locked;
  final bool selected;
  final Widget Function(double size) avatar;
  final VoidCallback onTap;

  static const double _avatar = 48;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final f = frame;
    final prize = f?.unlock == FrameUnlock.prize;
    final caption = !locked
        ? name
        : prize
        ? LocaleKeys.v2profile_frame_prize_cap.tr()
        : LocaleKeys.v2profile_avatar_level_cap.tr(
            args: ['${f?.unlockLevel ?? 1}'],
          );
    return Semantics(
      button: true,
      inMutuallyExclusiveGroup: true,
      checked: selected,
      label: locked
          ? LocaleKeys.v2profile_avatar_locked_a11y.tr(args: [name])
          : name,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: locked
            ? () => AppToast.showInfo(
                context,
                message: prize
                    ? LocaleKeys.v2profile_frame_prize_toast.tr(
                        namedArgs: {'name': name},
                      )
                    : LocaleKeys.v2profile_avatar_unlocks_at.tr(
                        namedArgs: {
                          'name': name,
                          'level': '${f?.unlockLevel ?? 1}',
                        },
                      ),
              )
            : onTap,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              height: 76,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: selected ? c.primarySoft : null,
                borderRadius: BorderRadius.circular(AppRadius.md),
                border: Border.all(
                  color: selected ? c.primary : c.outline,
                  width: selected ? 2 : 1,
                ),
              ),
              child: Opacity(
                opacity: locked ? .45 : 1,
                child: FramedAvatar(
                  size: _avatar,
                  frame: f,
                  child: avatar(_avatar),
                ),
              ),
            ),
            const SizedBox(height: 6),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (locked) ...[
                  AppIcon(AppIcons.lock, size: 12, color: c.inkSoft),
                  const SizedBox(width: 3),
                ],
                Flexible(
                  child: Text(
                    caption,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 12,
                      height: 16 / 12,
                      fontWeight: FontWeight.w600,
                      color: locked ? c.inkSoft : c.ink,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// AvatarSheet'dagi "Saqlash": btnP o'lchamlari, lekin 16/600.
class _SheetButton extends StatelessWidget {
  const _SheetButton({required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Material(
      color: c.primaryStrong,
      shape: const StadiumBorder(),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onPressed,
        highlightColor: c.primaryPressed,
        child: Container(
          constraints: const BoxConstraints(minHeight: 52),
          alignment: Alignment.center,
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 16,
              height: 20 / 16,
              fontWeight: FontWeight.w600,
              color: c.onPrimary,
            ),
          ),
        ),
      ),
    );
  }
}
