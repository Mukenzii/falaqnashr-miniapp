import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:io';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../injection_container.dart';
import '../../../account_link/presentation/bloc/account_link_bloc.dart';
import '../../../account_link/presentation/bloc/account_link_event.dart';
import '../../../account_link/presentation/bloc/account_link_state.dart';
import '../../../account_link/presentation/widgets/account_phone_sheet.dart';
import '../../data/models/user_model.dart';
import '../bloc/profile_bloc.dart';
import '../bloc/profile_event.dart';
import '../bloc/profile_state.dart';
import '../profile_gamification.dart';
import '../v2_icons.dart';
import '../widgets/photo_options_sheet.dart';
import '../widgets/framed_avatar.dart';
import '../widgets/profile_avatars.dart';
import '../widgets/v2_kit.dart';

/// V2EditProfile — "Profilni tahrirlash".
class EditProfilePage extends StatefulWidget {
  const EditProfilePage({super.key});

  @override
  State<EditProfilePage> createState() => _EditProfilePageState();
}

class _EditProfilePageState extends State<EditProfilePage> {
  late final TextEditingController _nameController;
  final FocusNode _nameFocus = FocusNode();
  late final ProfileBloc _profileBloc;
  String? _initialMascot;

  /// "Saqlash" bosildi — avatar/ism natijasidan keyin sahifa yopiladi.
  /// Bosilmagan bo'lsa (masalan "Rasmni o'chirish") sahifa ochiq qoladi.
  bool _saveRequested = false;

  @override
  void initState() {
    super.initState();
    _profileBloc = context.read<ProfileBloc>();
    _initialMascot = _profileBloc.state.selectedMascot;
    final user = _profileBloc.state.user;
    _nameController = TextEditingController(text: user?.fullName ?? '');
    // Fokus o'zgarishida setState shart emas: chegara rangini TextField o'zi
    // almashtiradi (focusedBorder).
  }

  @override
  void dispose() {
    if (!_saveRequested) {
      _profileBloc.add(ProfileEditDiscarded(initialMascot: _initialMascot));
    }
    _nameController.dispose();
    _nameFocus.dispose();
    super.dispose();
  }

  void _saveChanges() {
    final name = _nameController.text.trim();
    final state = context.read<ProfileBloc>().state;
    final user = state.user;

    // Ism barcha foydalanuvchilar uchun tahrirlanadi. Email v2 da ko'rsatilmaydi
    // (Google email bog'langan akkauntlar kartasida) — o'zgartirilmaydi.
    final hasTextChanges = name != (user?.fullName ?? '').trim();
    final hasPendingImage = state.pendingImagePath != null;
    // Maskot tanlovi tarmoqsiz — state'ga allaqachon qo'llangan. Serverda rasm
    // bo'lsa uni o'chirish kerak, shuning uchun bu ham "o'zgarish".
    final hasMascotChange =
        state.selectedMascot != null &&
        (state.user?.avatarUrl?.isNotEmpty ?? false);

    if (!hasTextChanges && !hasPendingImage && !hasMascotChange) {
      context.pop();
      return;
    }

    if (hasTextChanges) {
      if (name.isEmpty) {
        AppToast.showError(
          context,
          message: LocaleKeys.profile_enter_name.tr(),
        );
        return;
      }
      final nameRegex = RegExp(r"^[a-zA-Zа-яА-ЯёЁўЎқҚғҒҳҲ'‘’ʻʼ\s]+$");
      if (!nameRegex.hasMatch(name)) {
        AppToast.showError(
          context,
          message: LocaleKeys.profile_name_only_letters.tr(),
        );
        return;
      }
      final letterCount = name
          .replaceAll(RegExp(r"[^a-zA-Zа-яА-ЯёЁўЎқҚғҒҳҲ'‘’ʻʼ]"), '')
          .length;
      if (letterCount < 3) {
        AppToast.showError(
          context,
          message: LocaleKeys.profile_name_min_length.tr(),
        );
        return;
      }
    }

    _saveRequested = true;
    if (hasPendingImage) {
      context.read<ProfileBloc>().add(
        ProfileAvatarUploadRequested(state.pendingImagePath!),
      );
    } else if (hasMascotChange) {
      // Serverdagi rasm maskotga almashtirildi — keyingi yangilanishda qaytib
      // chiqmasligi uchun o'chiramiz; muvaffaqiyatda maskot saqlanadi.
      context.read<ProfileBloc>().add(
        const ProfileAvatarDeleteRequested(keepMascot: true),
      );
    }

    if (hasTextChanges) {
      context.read<ProfileBloc>().add(ProfileUpdateRequested(fullName: name));
    }
  }

  Future<void> _pickImage(ImageSource source) async {
    try {
      final picked = await ImagePicker().pickImage(
        source: source,
        imageQuality: 85,
        maxWidth: 1024,
      );
      if (picked != null && mounted) {
        // Lokal saqlanadi — yuklash "Saqlash" bosilganda.
        context.read<ProfileBloc>().add(ProfileImagePicked(picked.path));
      }
    } catch (_) {
      if (mounted) {
        AppToast.showError(
          context,
          message: source == ImageSource.camera
              ? LocaleKeys.profile_camera_error.tr()
              : LocaleKeys.profile_gallery_error.tr(),
        );
      }
    }
  }

  Future<void> _openPhotoOptions(ProfileState state) async {
    final hasPhoto =
        state.selectedMascot != null ||
        (state.user?.avatarUrl?.isNotEmpty ?? false);
    final action = await showPhotoOptionsSheet(context, canRemove: hasPhoto);
    if (!mounted || action == null) return;
    switch (action) {
      case ProfilePhotoAction.gallery:
        _pickImage(ImageSource.gallery);
      case ProfilePhotoAction.camera:
        _pickImage(ImageSource.camera);
      case ProfilePhotoAction.remove:
        context.read<ProfileBloc>().add(const ProfileAvatarDeleteRequested());
    }
  }

  void _openPhoneSheet(UserModel? user) {
    showAccountPhoneSheet(
      context,
      currentPhone: user?.phone,
      onLinked: () =>
          context.read<ProfileBloc>().add(const ProfileLoadRequested()),
    );
  }

  @override
  Widget build(BuildContext context) {
    return BlocProvider<AccountLinkBloc>(
      create: (_) => sl<AccountLinkBloc>(),
      child: MultiBlocListener(
        listeners: [
          // Google/Apple bog'lash natijasi (telefon OTP sheet o'zi boshqaradi).
          BlocListener<AccountLinkBloc, AccountLinkState>(
            listenWhen: (prev, curr) =>
                curr.action == AccountLinkAction.google ||
                curr.action == AccountLinkAction.apple,
            listener: (context, state) {
              if (state.status == FormStatus.success) {
                AppToast.showSuccess(
                  context,
                  message:
                      state.successMessage ??
                      LocaleKeys.account_link_linked.tr(),
                );
                context.read<ProfileBloc>().add(const ProfileLoadRequested());
              } else if (state.status == FormStatus.failure &&
                  state.errorMessage != null) {
                AppToast.showError(
                  context,
                  message: state.isConflict
                      ? LocaleKeys.account_link_conflict.tr()
                      : state.errorMessage!,
                );
              }
            },
          ),
          // Profil yangilash oqimi (muvaffaqiyatda sahifani yopadi). Faqat
          // haqiqiy status o'tishi — eski xato qayta toast bo'lmasin.
          BlocListener<ProfileBloc, ProfileState>(
            listenWhen: (prev, curr) => prev.status != curr.status,
            listener: (context, state) {
              if (state.status == FormStatus.success &&
                  state.successMessage != null) {
                AppToast.showSuccess(context, message: state.successMessage!);
                context.pop();
              } else if (state.status == FormStatus.failure &&
                  state.errorMessage != null) {
                _saveRequested = false;
                AppToast.showError(context, message: state.errorMessage!);
              }
            },
          ),
          // Avatar yuklash / o'chirish oqimi — o'z statusi, o'z listener'i.
          BlocListener<ProfileBloc, ProfileState>(
            listenWhen: (prev, curr) => prev.avatarStatus != curr.avatarStatus,
            listener: (context, state) {
              if (state.avatarStatus == FormStatus.success &&
                  state.avatarMessage != null) {
                AppToast.showSuccess(
                  context,
                  message: state.avatarMessage!.tr(),
                );
                // Matn o'zgarmagan bo'lsa — avatardan keyin sahifani yopamiz.
                if (_saveRequested &&
                    state.status != FormStatus.loading &&
                    state.successMessage == null) {
                  context.pop();
                }
              } else if (state.avatarStatus == FormStatus.failure &&
                  state.avatarMessage != null) {
                _saveRequested = false;
                AppToast.showError(context, message: state.avatarMessage!);
              }
            },
          ),
        ],
        // Sahifa faqat status/user o'zgarganda qayta quriladi; maskot/rasm
        // tanlovi faqat avatar blokini yangilaydi (pastdagi BlocBuilder).
        child: BlocBuilder<ProfileBloc, ProfileState>(
          buildWhen: (prev, curr) =>
              prev.status != curr.status ||
              prev.avatarStatus != curr.avatarStatus ||
              prev.user != curr.user,
          builder: (context, state) => _buildPage(context, state),
        ),
      ),
    );
  }

  Widget _buildPage(BuildContext context, ProfileState state) {
    final c = context.c;
    final user = state.user;
    final isLoading =
        state.status == FormStatus.loading ||
        state.avatarStatus == FormStatus.loading;
    final side = context.pageHorizontalPadding(0);

    return ProfileStatusBarStyle(
      child: Scaffold(
        backgroundColor: c.bg,
        resizeToAvoidBottomInset: true,
        body: Column(
          children: [
            ProfilePageHeader(
              title: LocaleKeys.v2profile_edit_title.tr(),
              designTop: 52,
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(side.left, 20, side.right, 20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    BlocBuilder<ProfileBloc, ProfileState>(
                      builder: (context, state) => _AvatarBlock(
                        state: state,
                        onPhotoTap: state.avatarStatus == FormStatus.loading
                            ? null
                            : () => _openPhotoOptions(state),
                      ),
                    ),
                    const SizedBox(height: 20),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          _FieldLabel(LocaleKeys.v2profile_full_name.tr()),
                          const SizedBox(height: 6),
                          _NameField(
                            controller: _nameController,
                            focusNode: _nameFocus,
                          ),
                          const SizedBox(height: 16),
                          _PhoneField(
                            phone: user?.phone ?? '',
                            onChange: () => _openPhoneSheet(user),
                          ),
                          const SizedBox(height: 16),
                          _LinkedAccounts(user: user),
                          const SizedBox(height: 16),
                          Align(
                            alignment: Alignment.centerLeft,
                            child: InkWell(
                              borderRadius: BorderRadius.circular(8),
                              onTap: () =>
                                  context.push(AppRoutes.deleteAccount),
                              child: ConstrainedBox(
                                constraints: const BoxConstraints(
                                  minHeight: 44,
                                ),
                                child: Align(
                                  widthFactor: 1,
                                  child: Text(
                                    LocaleKeys.v2profile_delete_account.tr(),
                                    style: TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w600,
                                      color: c.errorStrong,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            ProfileBottomBar(
              designBottom: 28,
              child: ResponsiveCenter(
                child: AppButton(
                  label: LocaleKeys.v2profile_save_changes.tr(),
                  loading: isLoading,
                  onPressed: isLoading ? null : _saveChanges,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// 104px tanlangan avatar (oltin halqa) + 52px maskot qatori.
class _AvatarBlock extends StatelessWidget {
  const _AvatarBlock({required this.state, required this.onPhotoTap});

  final ProfileState state;
  final VoidCallback? onPhotoTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final uploading = state.avatarStatus == FormStatus.loading;
    return Column(
      children: [
        Semantics(
          button: true,
          label: LocaleKeys.v2profile_change_photo.tr(),
          excludeSemantics: true,
          child: GestureDetector(
            onTap: onPhotoTap,
            child: SizedBox(
              width: 104,
              height: 104,
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  Builder(
                    builder: (context) {
                      final avatar = ProfileAvatarImage(
                        state: state,
                        size: 104,
                        includePending: true,
                        background: c.accentSoft,
                        zoom: 1.08,
                      );
                      final frame = resolveProfileFrame(state);
                      if (frame != null) {
                        return FramedAvatar(
                          size: 104,
                          frame: frame,
                          child: avatar,
                        );
                      }
                      return DecoratedBox(
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(color: c.gold, spreadRadius: 3),
                          ],
                        ),
                        child: avatar,
                      );
                    },
                  ),
                  if (uploading)
                    Positioned.fill(
                      child: DecoratedBox(
                        decoration: const BoxDecoration(
                          shape: BoxShape.circle,
                          color: Color(0x660F1115),
                        ),
                        child: const Center(
                          child: SizedBox(
                            width: 24,
                            height: 24,
                            child: CircularProgressIndicator(
                              color: Colors.white,
                              strokeWidth: 2,
                            ),
                          ),
                        ),
                      ),
                    ),
                  // Dizaynda yo'q: o'z rasmini yuklash (Q15) shu nishon orqali.
                  Positioned(
                    right: -2,
                    bottom: -2,
                    child: Container(
                      width: 32,
                      height: 32,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: c.primaryStrong,
                        shape: BoxShape.circle,
                        boxShadow: [BoxShadow(color: c.bg, spreadRadius: 3)],
                      ),
                      child: AppIcon(
                        ProfileIcons.camera,
                        size: 16,
                        strokeWidth: 2,
                        color: c.onPrimary,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 14),
        ListenableBuilder(
          listenable: ProfileGam.listenable,
          builder: (context, _) {
            final level = ProfileGam.current().level.index;
            final selected = ProfileAvatars.byStorageKey(state.selectedMascot);
            final picks = ProfileAvatars.quickPicks;
            return Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var i = 0; i < picks.length; i++) ...[
                  if (i > 0) const SizedBox(width: 10),
                  _QuickAvatar(
                    option: picks[i],
                    selected:
                        selected?.id == picks[i].id ||
                        (selected == null &&
                            state.selectedMascot == null &&
                            state.pendingImagePath == null &&
                            (state.user?.avatarUrl?.isEmpty ?? true) &&
                            picks[i] == ProfileAvatars.fallback),
                    locked: !picks[i].unlockedAt(level),
                  ),
                ],
              ],
            );
          },
        ),
      ],
    );
  }
}

class _QuickAvatar extends StatelessWidget {
  const _QuickAvatar({
    required this.option,
    required this.selected,
    required this.locked,
  });

  final ProfileAvatarOption option;
  final bool selected;
  final bool locked;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final name = option.nameKey.tr();
    final unlockText = LocaleKeys.v2profile_avatar_unlocks_at.tr(
      namedArgs: {'name': name, 'level': '${option.unlockLevel}'},
    );
    return Semantics(
      button: true,
      inMutuallyExclusiveGroup: true,
      checked: selected,
      label: locked ? unlockText : name,
      excludeSemantics: true,
      child: GestureDetector(
        onTap: () {
          if (locked) {
            AppToast.showInfo(context, message: unlockText);
            return;
          }
          context.read<ProfileBloc>().add(
            ProfileMascotSelected(option.storageKey),
          );
        },
        child: Container(
          width: 52,
          height: 52,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            boxShadow: selected
                ? [
                    BoxShadow(color: c.primary, spreadRadius: 4.5),
                    BoxShadow(color: c.bg, spreadRadius: 2),
                  ]
                : null,
          ),
          child: Stack(
            children: [
              AvatarOptionImage(
                option: option,
                size: 52,
                background: c.accentSoft,
                zoom: 1.08,
                opacity: locked ? .6 : 1,
              ),
              if (locked)
                Positioned.fill(
                  child: ClipOval(
                    child: ColoredBox(
                      color: const Color(0x660F1115),
                      child: Center(
                        child: AppIcon(
                          AppIcons.lock,
                          size: 16,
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
      ),
    );
  }
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Text(
    text,
    style: TextStyle(
      fontSize: 13,
      fontWeight: FontWeight.w600,
      color: context.c.inkSoft,
    ),
  );
}

class _NameField extends StatelessWidget {
  const _NameField({required this.controller, required this.focusNode});

  final TextEditingController controller;
  final FocusNode focusNode;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    OutlineInputBorder border(Color color) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: BorderSide(color: color, width: 1.5),
    );
    return TextField(
      controller: controller,
      focusNode: focusNode,
      textCapitalization: TextCapitalization.words,
      // Ism barcha foydalanuvchilar uchun tahrirlanadi (Google user ham).
      inputFormatters: [
        FilteringTextInputFormatter.allow(
          RegExp(r"[a-zA-Zа-яА-ЯёЁўЎқҚғҒҳҲ'‘’ʻʼ\s]"),
        ),
      ],
      cursorColor: c.primary,
      style: TextStyle(fontSize: 16, color: c.ink),
      decoration: InputDecoration(
        isDense: true,
        hintText: LocaleKeys.profile_your_name.tr(),
        hintStyle: TextStyle(fontSize: 16, color: c.inkMuted),
        filled: true,
        fillColor: c.bg,
        constraints: const BoxConstraints(minHeight: 52),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 16,
          vertical: 15,
        ),
        enabledBorder: border(c.border),
        focusedBorder: border(c.primary),
        border: border(c.border),
      ),
    );
  }
}

/// Telefon raqami — o'qish uchun; almashtirish account-link (OTP) oqimi
/// orqali (qaror Q20).
class _PhoneField extends StatelessWidget {
  const _PhoneField({required this.phone, required this.onChange});

  final String phone;
  final VoidCallback onChange;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final hasPhone = phone.trim().isNotEmpty;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(child: _FieldLabel(LocaleKeys.v2profile_phone.tr())),
            InkWell(
              borderRadius: BorderRadius.circular(6),
              onTap: onChange,
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 28),
                child: Align(
                  widthFactor: 1,
                  child: Text(
                    hasPhone
                        ? LocaleKeys.account_link_phone_edit.tr()
                        : LocaleKeys.account_link_phone_add.tr(),
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: c.primary,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        Container(
          constraints: const BoxConstraints(minHeight: 52),
          padding: const EdgeInsets.symmetric(horizontal: 16),
          decoration: BoxDecoration(
            color: c.surfaceSunken,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Row(
            children: [
              AppIcon(AppIcons.lock, size: 18, color: c.inkSoft),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  hasPhone
                      ? formatUzPhone(phone)
                      : LocaleKeys.v2profile_phone_empty.tr(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 16, color: c.inkSoft),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// "+998901234567" → "+998 90 123 45 67". Boshqa format — o'zgarishsiz.
String formatUzPhone(String raw) {
  final digits = raw.replaceAll(RegExp(r'\D'), '');
  if (digits.length == 12 && digits.startsWith('998')) {
    return '+998 ${digits.substring(3, 5)} ${digits.substring(5, 8)} '
        '${digits.substring(8, 10)} ${digits.substring(10)}';
  }
  return raw;
}

/// "Bog'langan akkauntlar": bog'langanlar — "✓ Ulangan", qolganlari —
/// "Ulash" (Google; iOS'da Apple ham).
class _LinkedAccounts extends StatelessWidget {
  const _LinkedAccounts({required this.user});

  final UserModel? user;

  @override
  Widget build(BuildContext context) {
    final linked = <String, LinkedAccount>{
      for (final a in user?.resolvedLinkedAccounts ?? const <LinkedAccount>[])
        if (a.provider == 'GOOGLE' || a.provider == 'APPLE') a.provider: a,
    };
    final providers = <String>[
      'GOOGLE',
      if (platIsIOS || linked.containsKey('APPLE')) 'APPLE',
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _FieldLabel(LocaleKeys.v2profile_linked_accounts.tr()),
        const SizedBox(height: 6),
        for (var i = 0; i < providers.length; i++) ...[
          if (i > 0) const SizedBox(height: 8),
          _LinkedAccountTile(
            provider: providers[i],
            account: linked[providers[i]],
          ),
        ],
      ],
    );
  }
}

class _LinkedAccountTile extends StatelessWidget {
  const _LinkedAccountTile({required this.provider, required this.account});

  final String provider;
  final LinkedAccount? account;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final isApple = provider == 'APPLE';
    final isLinked = account != null;
    final sub = isLinked
        ? account!.display?.trim()
        : LocaleKeys.v2profile_not_linked.tr();

    return Container(
      constraints: const BoxConstraints(minHeight: 60),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: c.surface, shape: BoxShape.circle),
            child: isApple
                ? SvgPicture.asset(
                    'assets/icons/apple.svg',
                    width: 18,
                    height: 18,
                    colorFilter: ColorFilter.mode(c.ink, BlendMode.srcIn),
                  )
                : Text(
                    'G',
                    style: TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w800,
                      color: c.ink,
                    ),
                  ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  isApple ? 'Apple' : 'Google',
                  style: TextStyle(
                    fontSize: 15,
                    height: 20 / 15,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
                if (sub != null && sub.isNotEmpty)
                  Text(
                    sub,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13,
                      height: 18 / 13,
                      color: c.inkSoft,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          if (isLinked)
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                AppIcon(
                  AppIcons.check,
                  size: 16,
                  strokeWidth: 2.6,
                  color: c.successStrong,
                ),
                const SizedBox(width: 4),
                Text(
                  LocaleKeys.v2profile_linked.tr(),
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: c.successStrong,
                  ),
                ),
              ],
            )
          else
            BlocBuilder<AccountLinkBloc, AccountLinkState>(
              builder: (context, state) {
                final busy =
                    state.status == FormStatus.loading &&
                    state.action ==
                        (isApple
                            ? AccountLinkAction.apple
                            : AccountLinkAction.google);
                return InkWell(
                  borderRadius: BorderRadius.circular(999),
                  onTap: busy
                      ? null
                      : () => context.read<AccountLinkBloc>().add(
                          isApple
                              ? const AccountLinkAppleRequested()
                              : const AccountLinkGoogleRequested(),
                        ),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minHeight: 44),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      child: Align(
                        widthFactor: 1,
                        child: busy
                            ? SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: c.primary,
                                ),
                              )
                            : Text(
                                LocaleKeys.v2profile_link_action.tr(),
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: c.primary,
                                ),
                              ),
                      ),
                    ),
                  ),
                );
              },
            ),
        ],
      ),
    );
  }
}
