import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../../../../core/bloc/theme/theme_bloc.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/app_image_cache.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/network/http_cache.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/storage/bloc_cache.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/devline_copyright.dart';
import '../../../../core/constants/legal_links.dart';
import '../../../../injection_container.dart';
import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../auth/presentation/bloc/auth_event.dart';
import '../../../auth/presentation/bloc/auth_state.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../library/data/models/library_models.dart';
import '../../../library/domain/usecases/library_usecases.dart';
import '../../../notifications/presentation/widgets/v2_notification_bell.dart';
import '../../../subscriptions/presentation/pages/payment_cards_page.dart';
import '../../../subscriptions/presentation/widgets/premium_icon.dart';
import '../active_subscription.dart';
import '../bloc/profile_bloc.dart';
import '../bloc/profile_event.dart';
import '../bloc/profile_state.dart';
import '../../../gamification/presentation/gamification_actions.dart';
import '../profile_gamification.dart';
import '../v2_icons.dart';
import '../widgets/avatar_sheet.dart';
import '../widgets/language_sheet.dart';
import '../widgets/logout_dialog.dart';
import '../widgets/mode_sheet.dart';
import '../widgets/profile_level_card.dart';
import '../widgets/v2_kit.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// V2Profile — "Profil" tabi (suzuvchi pastki navigatsiya ostida).
class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  static String? _versionCache;

  List<CatalogBookModel> _shelf = const [];
  ActiveSubInfo? _sub;

  /// "To'lov kartalari" qatori — Payme karta yo'li yoqilgan bo'lsa. Boshlang'ich
  /// qiymat diskdagi oxirgi sozlamadan (qator keyin "sakrab" chiqmasin).
  bool _cardsOn = paymentCardsAvailableSync();

  /// Avatar sheet serverdagi rasmni o'chirishni so'radi — natijani shu
  /// sahifa ko'rsatadi (EditProfile ochiq emas).
  bool _awaitingAvatarResult = false;

  bool get _isAuthenticated =>
      sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;

  bool get _paymentHidden => sl<ReviewModeService>().isPaymentHidden;

  /// Javon va obuna qatori — oxirgi ma'lum qiymat diskda: Profil ochilganda
  /// "Mening javonim" ~2 s keyin chiqib menyuni pastga itarmasin.
  static const String _extrasKey = 'profile_extras_v1';

  void _seedExtras() {
    if (!_isAuthenticated) return;
    try {
      final m = sl<BlocCache>().read(_extrasKey, maxAge: const Duration(days: 30));
      if (m == null) return;
      final shelf = m['shelf'];
      if (shelf is List) {
        _shelf = shelf
            .whereType<Map>()
            .map((e) => CatalogBookModel.fromJson(e.cast<String, dynamic>()))
            .where((b) => (b.coverUrl ?? '').isNotEmpty)
            .toList(growable: false);
      }
      if (!_paymentHidden) _sub = ActiveSubInfo.fromJson(m['sub']);
    } catch (_) {}
  }

  void _saveExtras() {
    unawaited(
      sl<BlocCache>().write(_extrasKey, {
        'shelf': [
          for (final b in _shelf)
            {'id': b.id, 'title': b.title.toJson(), 'coverUrl': b.coverUrl},
        ],
        'sub': _sub?.toJson(),
      }),
    );
  }

  @override
  void initState() {
    super.initState();
    _seedExtras();
    _loadVersion();
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadExtras());
    // Sovg'a ochildi / daraja oshdi — menyu izohlari yangilansin.
    ProfileGam.listenable.addListener(_onGamChanged);
    sl<ReviewModeService>().addListener(_onReviewModeChanged);
  }

  @override
  void dispose() {
    sl<ReviewModeService>().removeListener(_onReviewModeChanged);
    ProfileGam.listenable.removeListener(_onGamChanged);
    super.dispose();
  }

  void _onReviewModeChanged() {
    if (mounted) {
      setState(() {});
      unawaited(_loadExtras());
    }
  }

  void _onGamChanged() {
    if (mounted) setState(() {});
  }

  Future<void> _loadVersion() async {
    if (_versionCache != null) return;
    try {
      final info = await PackageInfo.fromPlatform();
      if (!mounted) return;
      setState(() => _versionCache = info.version);
    } catch (_) {}
  }

  /// Javon (kutubxona) va obuna holati. Ikkalasi ham HTTP keshdan tez keladi.
  Future<void> _loadExtras() async {
    if (!_isAuthenticated) {
      if (mounted) {
        setState(() {
          _shelf = const [];
          _sub = null;
        });
      }
      return;
    }
    final lang = apiLangFromLocale(context.locale);
    final libraryFuture = sl<GetLibraryUseCase>()(
      tab: LibraryTab.all,
      page: 1,
      limit: 10,
    );
    final subFuture = _paymentHidden ? null : ActiveSubInfo.tryLoad(lang);
    final cardsFuture = _paymentHidden
        ? Future.value(false)
        : paymentCardsAvailable();

    final libraryRes = await libraryFuture;
    final sub = await subFuture;
    final cardsOn = await cardsFuture;
    if (!mounted) return;
    setState(() {
      _cardsOn = cardsOn;
      libraryRes.fold((_) {}, (page) {
        _shelf = page.items
            .where((b) => (b.coverUrl ?? '').isNotEmpty)
            .toList(growable: false);
      });
      // Tarmoq xatosida oldingi obuna qatori/Gold belgisi qoladi; faqat
      // server "obuna yo'q" desa (yoki to'lov yashirin bo'lsa) tozalanadi.
      if (sub == null || !sub.failed) _sub = sub?.info;
    });
    _saveExtras();
  }

  Future<void> _refresh() async {
    if (_isAuthenticated) {
      // Foydalanuvchi ataylab yangiladi — keshni chetlab o'tamiz.
      await sl<HttpCache>().invalidatePrefixes([
        ...CachePolicy.profilePaths,
        ...CachePolicy.libraryPaths,
        ...CachePolicy.subscriptionPaths,
      ]);
      if (!mounted) return;
      context.read<ProfileBloc>().add(const ProfileLoadRequested());
      await _loadExtras();
    }
    await Future<void>.delayed(const Duration(milliseconds: 600));
  }

  Future<void> _openAvatarSheet() async {
    final deleteRequested = await showAvatarSheet(context);
    if (deleteRequested == true && mounted) {
      // Faqat listenWhen o'qiydi — UI'ga ta'sir qilmaydi, setState shart emas.
      _awaitingAvatarResult = true;
    }
  }

  Future<void> _logout() async {
    final confirmed = await showLogoutDialog(context);
    if (!confirmed || !mounted) return;
    context.read<AuthBloc>().add(const AuthLogoutRequested());
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    // Til yoki rejim o'zgarsa izohlar yangilanadi.
    final locale = context.locale;
    final themeMode = context.select((ThemeBloc b) => b.state.themeMode);
    final isAuthenticated = _isAuthenticated;
    final bottom = MediaQuery.paddingOf(context).bottom;

    return ProfileStatusBarStyle(
      child: Scaffold(
        backgroundColor: c.bg,
        body: MultiBlocListener(
          listeners: [
            // Profil yuklash xatosi (yangilash/sozlash xatolari o'z sahifasida).
            BlocListener<ProfileBloc, ProfileState>(
              listenWhen: (prev, curr) =>
                  prev.status == FormStatus.loading &&
                  curr.status == FormStatus.failure,
              listener: (context, state) {
                if (state.errorMessage != null) {
                  AppToast.showError(context, message: state.errorMessage!);
                }
              },
            ),
            // Avatar sheet'dan boshlangan rasm o'chirish natijasi.
            BlocListener<ProfileBloc, ProfileState>(
              listenWhen: (prev, curr) =>
                  _awaitingAvatarResult &&
                  prev.avatarStatus != curr.avatarStatus &&
                  curr.avatarStatus != FormStatus.loading,
              listener: (context, state) {
                _awaitingAvatarResult = false; // UI'ga ta'sir qilmaydi
                final msg = state.avatarMessage;
                if (msg == null) return;
                if (state.avatarStatus == FormStatus.success) {
                  AppToast.showSuccess(context, message: msg.tr());
                } else if (state.avatarStatus == FormStatus.failure) {
                  AppToast.showError(context, message: msg);
                }
              },
            ),
            // Kirish/chiqishdan keyin javon va obuna qayta o'qiladi.
            BlocListener<AuthBloc, AuthState>(
              listenWhen: (prev, curr) => prev.status != curr.status,
              listener: (context, state) => _loadExtras(),
            ),
          ],
          child: BlocBuilder<ProfileBloc, ProfileState>(
            builder: (context, state) {
              final user = state.user;
              final name = isAuthenticated
                  ? (user?.fullName ?? '')
                  : LocaleKeys.auth_guest.tr();
              final side = context.pageHorizontalPadding(0);

              final sections = <Widget>[
                _Header(isAuthenticated: isAuthenticated),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: ProfileLevelCard(
                    state: state,
                    name: name,
                    isGuest: !isAuthenticated,
                    onAvatarTap: isAuthenticated ? _openAvatarSheet : null,
                    onTap: isAuthenticated
                        ? () => context.go(AppRoutes.achievements)
                        : null,
                  ),
                ),
                if (isAuthenticated && _shelf.isNotEmpty) _Shelf(books: _shelf),
                ..._groups(context, isAuthenticated, themeMode, locale),
                _VersionFooter(version: _versionCache),
              ];

              return AcornRefresh(
                onRefresh: _refresh,
                edgeOffset: MediaQuery.paddingOf(context).top,
                child: ListView.separated(
                  physics: const ClampingScrollPhysics(
                    parent: AlwaysScrollableScrollPhysics(),
                  ),
                  padding: EdgeInsets.fromLTRB(
                    side.left,
                    profileTopInset(context, 56),
                    side.right,
                    // Dizayn: kontent kapsuladan 164px yuqorida tugaydi.
                    bottom + 30,
                  ),
                  itemCount: sections.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 20),
                  itemBuilder: (_, i) => sections[i],
                ),
              );
            },
          ),
        ),
      ),
    );
  }

  List<Widget> _groups(
    BuildContext context,
    bool isAuthenticated,
    ThemeMode themeMode,
    Locale locale,
  ) {
    final c = context.c;

    final g1 = <ProfileMenuItem>[
      if (isAuthenticated) ...[
        ProfileMenuItem(
          title: LocaleKeys.v2profile_achievements.tr(),
          subtitle: LocaleKeys.v2profile_achievements_sub.tr(
            namedArgs: {
              'count': '${ProfileGam.current().summary.badgesUnlocked}',
              'level': ProfileGam.current().level.name,
            },
          ),
          icon: AppIcons.trophy,
          iconBg: c.accentSoft,
          iconFg: c.accent,
          onTap: () => context.go(AppRoutes.achievements),
        ),
        // Admin sovg'alarni o'chirgan bo'lsa — menyuda ham yo'q.
        if (gamRewardsEnabled)
          ProfileMenuItem(
            title: LocaleKeys.v2profile_gifts.tr(),
            subtitle: LocaleKeys.v2profile_gifts_sub.plural(
              ProfileGam.current().summary.giftsReady,
            ),
            icon: ProfileIcons.gift,
            iconBg: c.accentSoft,
            iconFg: c.accent,
            // V2Rewards — "Sovg'alar" sahifasi.
            onTap: () => openRewards(context),
          ),
      ],
      if (!_paymentHidden)
        ProfileMenuItem(
          title: LocaleKeys.v2profile_subscription.tr(),
          subtitle: _sub?.label(context),
          // Yong'oq rasmi — rangi boshqa qatorlar bilan bir xil (to'q sariq),
          // Gold bo'lsa ham sariq variant emas (egasi qarori, 2026-10-31).
          leading: const PremiumIcon(width: 30, height: 26),
          iconBg: c.accentSoft,
          // Qaytgach (to'lov/tiklashdan keyin) obuna izohi yangilansin.
          onTap: () async {
            await context.push(AppRoutes.subscription);
            if (mounted) unawaited(_loadExtras());
          },
        ),
      if (isAuthenticated && !_paymentHidden)
        ProfileMenuItem(
          title: LocaleKeys.v2profile_purchases.tr(),
          icon: ProfileIcons.receipt,
          onTap: () => context.push(AppRoutes.purchasedHistory),
        ),
      if (isAuthenticated && _cardsOn && !_paymentHidden)
        ProfileMenuItem(
          title: LocaleKeys.v2profile_cards.tr(),
          subtitle: LocaleKeys.v2card_menu_sub.tr(),
          icon: ProfileIcons.card,
          onTap: () => context.push(AppRoutes.paymentCards),
        ),
    ];

    final g2 = <ProfileMenuItem>[
      if (isAuthenticated)
        ProfileMenuItem(
          title: LocaleKeys.v2profile_edit_profile.tr(),
          icon: ProfileIcons.edit,
          onTap: () => context.push(AppRoutes.editProfile),
        )
      else
        ProfileMenuItem(
          title: LocaleKeys.auth_login.tr(),
          icon: AppIcons.profile,
          onTap: () => context.go(AppRoutes.signUp),
        ),
      ProfileMenuItem(
        title: LocaleKeys.v2profile_language.tr(),
        subtitle: AppLanguageOption.currentLabel(locale),
        icon: ProfileIcons.globe,
        onTap: () => showLanguageSheet(context),
      ),
      ProfileMenuItem(
        title: LocaleKeys.v2profile_mode.tr(),
        subtitle: themeModeLabel(themeMode),
        icon: AppIcons.moon,
        onTap: () => showModeSheet(context),
      ),
      ProfileMenuItem(
        title: LocaleKeys.v2profile_settings.tr(),
        subtitle: LocaleKeys.v2profile_settings_sub.tr(),
        icon: ProfileIcons.sliders,
        onTap: () => context.push(AppRoutes.settings),
      ),
    ];

    final g3 = <ProfileMenuItem>[
      ProfileMenuItem(
        title: LocaleKeys.v2profile_help.tr(),
        icon: ProfileIcons.help,
        onTap: () => context.push(AppRoutes.support),
      ),
      if (isAuthenticated)
        ProfileMenuItem(
          title: LocaleKeys.v2profile_logout.tr(),
          icon: ProfileIcons.logout,
          iconBg: c.errorSoft,
          iconFg: c.errorStrong,
          titleColor: c.errorStrong,
          showChevron: false,
          onTap: _logout,
        ),
    ];

    return [
      for (final g in [g1, g2, g3])
        if (g.isNotEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: ProfileMenuGroup(items: g),
          ),
    ];
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.isAuthenticated});

  final bool isAuthenticated;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 12, 0),
      child: SizedBox(
        height: 44,
        child: Row(
          children: [
            Expanded(
              child: Semantics(
                header: true,
                child: Text(
                  LocaleKeys.v2profile_title.tr(),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 28,
                    height: 34 / 28,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.28,
                    color: c.ink,
                  ),
                ),
              ),
            ),
            if (isAuthenticated) ...[
              const SizedBox(width: 8),
              const V2NotificationBell(),
            ],
          ],
        ),
      ),
    );
  }
}

/// "Mening javonim" — kutubxonadagi kitoblar muqovalari. Backendda
/// "tugatilganlar" tabi (`tab=FINISHED`) hali yo'q, shuning uchun javon
/// kutubxonaning umumiy ro'yxatidan olinadi.
class _Shelf extends StatelessWidget {
  const _Shelf({required this.books});

  final List<CatalogBookModel> books;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 12, 0),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  LocaleKeys.v2profile_shelf_title.tr(),
                  style: TextStyle(
                    fontSize: 18,
                    height: 24 / 18,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
              ),
              InkWell(
                borderRadius: BorderRadius.circular(999),
                onTap: () => context.go(AppRoutes.library),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 44),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          LocaleKeys.v2profile_see_all.tr(),
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: c.primary,
                          ),
                        ),
                        const SizedBox(width: 2),
                        AppIcon(
                          AppIcons.chevronRight,
                          size: 18,
                          color: c.primary,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 4),
        SizedBox(
          height: 96,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 20),
            itemCount: books.length,
            separatorBuilder: (_, _) => const SizedBox(width: 10),
            itemBuilder: (context, i) {
              final b = books[i];
              return Semantics(
                button: true,
                label: b.title.localize(lang),
                excludeSemantics: true,
                child: GestureDetector(
                  onTap: () => context.push(AppRoutes.bookDetails, extra: b.id),
                  child: _ShelfCover(url: b.coverUrl ?? ''),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _ShelfCover extends StatelessWidget {
  const _ShelfCover({required this.url});

  final String url;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final dpr = MediaQuery.devicePixelRatioOf(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(8),
        boxShadow: AppShadows.card(c.isDark),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(8),
        child: CachedNetworkImage(
          imageUrl: url,
          cacheManager: AppImageCache.instance,
          width: 64,
          height: 96,
          fit: BoxFit.cover,
          memCacheWidth: (64 * dpr).round(),
          fadeInDuration: const Duration(milliseconds: 100),
          placeholder: (_, _) => ColoredBox(color: c.surfaceSunken),
          errorWidget: (_, _, _) => Container(
            color: c.surfaceSunken,
            alignment: Alignment.center,
            child: AppIcon(AppIcons.book, size: 22, color: c.inkMuted),
          ),
        ),
      ),
    );
  }
}

/// "Falaq Nashr · v1.1.2" + ishlab chiquvchi belgisi.
class _VersionFooter extends StatelessWidget {
  const _VersionFooter({required this.version});

  final String? version;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final style = TextStyle(fontSize: 12, height: 16 / 12, color: c.inkSoft);
    return Column(
      children: [
        Text(
          version == null
              ? 'Falaq Nashr'
              : LocaleKeys.v2profile_version.tr(args: [version!]),
          textAlign: TextAlign.center,
          style: style,
        ),
        Semantics(
          link: true,
          label: 'Devline — devline.uz',
          excludeSemantics: true,
          child: InkWell(
            borderRadius: BorderRadius.circular(8),
            onTap: () => LegalLinks.open(DevlineCopyright.siteUrl),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              child: Text(
                '© ${DateTime.now().year} Devline.',
                style: style.copyWith(color: c.inkMuted),
              ),
            ),
          ),
        ),
      ],
    );
  }
}
