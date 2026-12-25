import '../../../gamification/presentation/gamification_actions.dart';
import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/app_image_cache.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/network/http_cache.dart';
import '../../../../core/network/network_info.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/services/notification_permission_service.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/widgets/connectivity_status_bar.dart';
import '../../../../core/widgets/notification_permission_banner.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/banner_model.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../catalog/domain/usecases/home_usecases.dart';
import '../../../catalog/presentation/bloc/categories_bloc.dart';
import '../../../catalog/presentation/bloc/home_bloc.dart';
import '../../../catalog/presentation/pages/book_list_page.dart';
import '../../../gamification/data/gamification_repository.dart';
import '../continue_target.dart';
import '../home_actions.dart';
import '../home_subscription.dart';
import '../widgets/continue_cards.dart';
import '../widgets/daily_goal_card.dart';
import '../widgets/home_book_sections.dart';
import '../widgets/home_header.dart';
import '../widgets/home_shelves.dart';
import '../widgets/home_states.dart';
import '../widgets/promo_banner_carousel.dart';
import '../widgets/v2_kit.dart';
import '../widgets/v2_skeleton.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// V2Home "Asosiy" tabi: kitoblar rejimi (V2Home) va audio rejimi
/// (V2HomeAudio), yuklanish skeleti (V2Skeleton), oflayn holat (V2Offline),
/// tortib yangilash (V2Refresh), aksiya banneri (V2Banner).
class MainPage extends StatefulWidget {
  const MainPage({super.key});

  @override
  State<MainPage> createState() => _MainPageState();
}

class _MainPageState extends State<MainPage> {
  @override
  void initState() {
    super.initState();
    // Asosiy ekran birinchi ochilganda ruxsat so'raymiz (auth oqimi tugagach).
    NotificationPermissionService.instance.requestIfNeeded();
    // Server bayramlari (maqsad, daraja, nishon) — ilova bo'ylab, faqat
    // Yutuqlar ochilganda emas.
    installGamificationCelebrations();
  }

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(
          create: (_) => sl<HomeBloc>()..add(const HomeLoadRequested()),
        ),
        BlocProvider(
          create: (_) =>
              sl<CategoriesBloc>()..add(const CategoriesLoadRequested()),
        ),
      ],
      child: const _HomeView(),
    );
  }
}

class _HomeView extends StatefulWidget {
  const _HomeView();

  @override
  State<_HomeView> createState() => _HomeViewState();
}

class _HomeViewState extends State<_HomeView> {
  final ScrollController _scroll = ScrollController();

  /// Audio rejimi ("Audio kitoblar" chipi → V2HomeAudio).
  bool _audio = false;

  /// Audio paneli birinchi ochilganda quriladi, keyin xotirada qoladi
  /// (almashtirishda qayta qurilmaydi, qayta yuklanmaydi).
  bool _audioBuilt = false;

  /// Har bo'limning scroll joyi — qaytganda o'sha joydan davom etadi.
  final Map<bool, double> _tabOffsets = {};

  /// Tortib yangilashda bo'limlar (o'z bloclari bilan) qayta yuklanadi.
  int _refreshTick = 0;

  HomeSubscriptionInfo? _sub;
  bool _online = ConnectivityStatusBar.online.value;

  @override
  void initState() {
    super.initState();
    ConnectivityStatusBar.online.addListener(_onConnectivity);
    sl<ReviewModeService>().addListener(_onReviewModeChanged);
    _loadSub();
  }

  Locale? _locale;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Til almashdi — "Davom ettiring" va boshqa bo'limlar yangi tilda qayta
    // yuklansin (ilgari kartada eski tildagi muallif nomlari qolib ketardi).
    final locale = context.locale;
    if (_locale != null && _locale != locale) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) unawaited(_reload());
      });
    }
    _locale = locale;
  }

  @override
  void dispose() {
    sl<ReviewModeService>().removeListener(_onReviewModeChanged);
    ConnectivityStatusBar.online.removeListener(_onConnectivity);
    _scroll.dispose();
    super.dispose();
  }

  void _onReviewModeChanged() {
    if (mounted) setState(() {});
  }

  String get _lang => apiLangFromLocale(context.locale);

  bool get _loggedIn =>
      sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;

  void _onConnectivity() {
    final online = ConnectivityStatusBar.online.value;
    if (online == _online || !mounted) return;
    setState(() => _online = online);
    // Internet qaytdi — sahifani yangilaymiz.
    if (online) unawaited(_reload());
  }

  /// Har `_loadSub` chaqiruvi raqami — kechikib kelgan eski javob yangisini
  /// bosib ketmasin.
  int _subRequest = 0;

  Future<void> _loadSub() async {
    final request = ++_subRequest;
    final info = await HomeSubscriptionInfo.load();
    if (mounted && request == _subRequest) setState(() => _sub = info);
  }

  /// Barcha bo'limlarni qayta yuklaydi. [invalidate] — keshni chetlab o'tish.
  Future<void> _reload({bool invalidate = false}) async {
    if (invalidate) {
      await sl<HttpCache>().invalidatePrefixes([
        ...CachePolicy.homePaths,
        ...CachePolicy.catalogPaths,
        ...CachePolicy.subscriptionPaths,
        '/api/v1/library/continue',
      ]);
    }
    if (!mounted) return;
    final home = context.read<HomeBloc>();
    home.add(const HomeLoadRequested());
    context.read<CategoriesBloc>().add(const CategoriesLoadRequested());
    setState(() => _refreshTick++);
    unawaited(ContinueTargetService.instance.refresh(lang: _lang));
    unawaited(GamificationRepository.instance.refresh());
    unawaited(_loadSub());
    try {
      await home.stream
          .firstWhere((s) => s.status != FormStatus.loading)
          .timeout(const Duration(seconds: 20));
    } catch (_) {
      // Bloc yopildi yoki vaqt tugadi — indikatorni baribir yopamiz.
    }
  }

  /// Oflayn kartadagi "Qayta": tarmoqni qayta tekshirib, sahifani yangilaydi.
  bool _retrying = false;

  Future<void> _retry() async {
    if (_retrying) return;
    _retrying = true;
    try {
      await _doRetry();
    } finally {
      _retrying = false;
    }
  }

  Future<void> _doRetry() async {
    final online = await sl<NetworkInfo>().isConnected;
    if (!mounted) return;
    if (online && !_online) setState(() => _online = true);
    await _reload();
  }

  void _setAudio(bool audio) {
    if (audio == _audio) return;
    if (_scroll.hasClients) _tabOffsets[_audio] = _scroll.offset;
    setState(() {
      _audio = audio;
      if (audio) _audioBuilt = true;
    });
    final target = _tabOffsets[audio] ?? 0;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_scroll.hasClients) return;
      final max = _scroll.position.maxScrollExtent;
      _scroll.jumpTo(target.clamp(0, max).toDouble());
    });
  }

  // ── O'tishlar ──────────────────────────────────────────────────────────

  void _openBook(CatalogBookModel b) => HomeActions.openBook(context, b.id);

  Future<void> _play(CatalogBookModel b) async {
    final before = _sub;
    await HomeActions.playAudio(context, b, before);
    // Premium varaq → obuna sahifasi orqali sotib olingan bo'lishi mumkin.
    if (mounted && before != null && !before.coversAudio) unawaited(_loadSub());
  }

  void _openSearch() {
    if (!HomeActions.tryNavigate()) return;
    context.push(AppRoutes.search, extra: _audio ? 'AUDIO' : null);
  }

  void _openProfile() => context.go(AppRoutes.profile);

  /// Kunlik maqsad — V2Goal varag'i (istalgan vaqtda o'zgartiriladi).
  /// Kunlik maqsad kartasi (va seriya chipi) → seriya kalendari (Yutuqlar
  /// tabi ichida). Maqsadni o'zgartirish — Yutuqlar ekranidagi "Maqsadni
  /// o'zgartirish" havolasidan (egasi qarori, 2026-10-31).
  void _openStreak() {
    if (!HomeActions.tryNavigate()) return;
    context.go(AppRoutes.achievementsStreak);
  }

  Future<void> _openSubscription() async {
    if (!HomeActions.tryNavigate()) return;
    await context.push(AppRoutes.subscription);
    if (mounted) unawaited(_loadSub());
  }

  void _openSeeAll(BookListArgs args) {
    if (!HomeActions.tryNavigate()) return;
    context.push(AppRoutes.homeBookList, extra: args);
  }

  /// Reader App rejimida (iOS review / US) obunaga chorlovchi bannerlar
  /// (`plan` / `subscriptionPage`) ko'rsatilmaydi — kitob/kolleksiya/reyting
  /// bannerlari qoladi.
  List<BannerModel> _visibleBanners(List<BannerModel> banners, bool hidden) {
    if (!hidden) return banners;
    return banners
        .where(
          (b) =>
              b.targetType != BannerTargetType.plan &&
              b.targetType != BannerTargetType.subscriptionPage,
        )
        .toList();
  }

  void _onBannerTap(BannerModel b) {
    switch (b.targetType) {
      // BOOK_LISTEN ham kitob sahifasiga (u yerda kirish huquqi/Gold
      // tekshiruvi va "Tinglash" bor).
      case BannerTargetType.book:
      case BannerTargetType.bookListen:
        final id = b.targetBookId;
        if (id != null) HomeActions.openBook(context, id);
      // Tarif tanlash obuna sahifasida (`targetPlanId` oldindan tanlanmaydi).
      case BannerTargetType.plan:
      case BannerTargetType.subscriptionPage:
        unawaited(_openSubscription());
      case BannerTargetType.rewards:
        if (HomeActions.tryNavigate()) unawaited(openRewards(context));
      case BannerTargetType.leaderboard:
        if (HomeActions.tryNavigate()) unawaited(openLeaderboard(context));
      case BannerTargetType.collection:
        final id = b.targetCollectionId;
        if (id != null && id.isNotEmpty) {
          _openSeeAll(
            BookListArgs(
              title: b.title.localize(_lang),
              source: BookListSource.collection,
              collectionId: id,
            ),
          );
        }
      case BannerTargetType.url:
        unawaited(_openExternalUrl(b.targetUrl));
      default:
        break;
    }
  }

  /// Tashqi havolani brauzerda ochadi (targetType == URL).
  Future<void> _openExternalUrl(String? url) async {
    if (url == null || url.trim().isEmpty) return;
    final uri = Uri.tryParse(url.trim());
    if (uri == null) return;
    try {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {
      // Havolani ochib bo'lmadi — banner bosilishi kritik emas.
    }
  }

  // ── Qurilish ───────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    // Audio rejimida "orqaga" — avval kitoblar rejimiga qaytadi.
    return PopScope<Object?>(
      canPop: !_audio,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && _audio) _setAudio(false);
      },
      child: _scaffold(c),
    );
  }

  Widget _scaffold(AppPalette c) {
    return Scaffold(
      backgroundColor: c.bg,
      body: SafeArea(
        bottom: false,
        child: BlocConsumer<HomeBloc, HomeState>(
          // Faqat yuklash tugagan paytda (har state'da emas).
          listenWhen: (prev, curr) => prev.status != curr.status,
          listener: (context, state) {
            if (state.status == FormStatus.success) {
              AppImageCache.prefetchUrls([
                ...state.banners.map((b) => b.imageUrl),
                ...state.newBooks.map((b) => b.coverUrl),
                ...state.recommendedBooks.map((b) => b.coverUrl),
              ]);
            }
          },
          builder: (context, state) {
            final hasData =
                state.banners.isNotEmpty ||
                state.newBooks.isNotEmpty ||
                state.recommendedBooks.isNotEmpty;
            final Widget child;
            if (!_online) {
              child = HomeOfflineView(
                key: const ValueKey('offline'),
                onRetry: _retry,
                onAvatarTap: _openProfile,
              );
            } else if (state.status == FormStatus.failure && !hasData) {
              // Internet bor, lekin server javob bermadi — "Internet yo'q"
              // emas, "Server bilan bog'lanib bo'lmadi" + qayta urinish.
              child = HomeOfflineView(
                key: const ValueKey('server-error'),
                onRetry: _retry,
                onAvatarTap: _openProfile,
                serverError: true,
              );
            } else if (!hasData &&
                (state.status == FormStatus.loading ||
                    state.status == FormStatus.initial)) {
              child = const HomeSkeleton(key: ValueKey('skeleton'));
            } else {
              child = _content(state);
            }
            return AnimatedSwitcher(duration: AppMotion.base, child: child);
          },
        ),
      ),
    );
  }

  Widget _content(HomeState state) {
    // Tortib yangilash: kontent joyida qoladi, yong'oq ustida tushadi.
    return AcornRefresh(
      key: const ValueKey('content'),
      onRefresh: () => _reload(invalidate: true),
      edgeOffset: MediaQuery.paddingOf(context).top,
      child: _contentScroll(state),
    );
  }

  Widget _contentScroll(HomeState state) {
    return CustomScrollView(
      controller: _scroll,
      physics: const ClampingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      slivers: [
        SliverToBoxAdapter(
          // Chapga/o'ngga surib ham bo'lim almashadi (javonlar o'z
          // gorizontal scroll'ini saqlaydi — ular ustida surish ularniki).
          child: GestureDetector(
            behavior: HitTestBehavior.translucent,
            onHorizontalDragEnd: (d) {
              final v = d.primaryVelocity ?? 0;
              if (v < -300 && !_audio) _setAudio(true);
              if (v > 300 && _audio) _setAudio(false);
            },
            child: ResponsiveCenter(
              // Tepa qism (sarlavha · almashtirgich · qidiruv) bitta — almashtirishda
              // joyida qoladi. Ikkala bo'lim xotirada: yashirini chizilmaydi va
              // animatsiyalari to'xtaydi; ko'ringani yengil xiralashuv bilan chiqadi.
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _homeTop(),
                  _HomeTabPane(active: !_audio, child: _booksBody(state)),
                  if (_audioBuilt)
                    _HomeTabPane(active: _audio, child: _audioBody()),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _bottomGap() =>
      SizedBox(height: MediaQuery.paddingOf(context).bottom + 30);

  /// Ikkala bo'lim uchun umumiy tepa qism — faqat matnlar bo'limga qarab.
  Widget _homeTop() {
    final paymentsHidden = sl<ReviewModeService>().isPaymentHidden;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 60 - kDesignStatusBar),
        HomeHeader(
          subtitle: _audio
              ? LocaleKeys.v2home_subtitle_listen.tr()
              : LocaleKeys.v2home_subtitle_read.tr(),
          showBadge: !paymentsHidden,
          onAvatarTap: _openProfile,
          onBadgeTap: _openSubscription,
        ),
        // Elektron | Audio — ilovaga kirgan zahoti ko'rinadi.
        const SizedBox(height: 16),
        HomeFormatSwitch(audio: _audio, onChanged: _setAudio),
        const SizedBox(height: 14),
        HomeSearchField(
          hint: _audio
              ? LocaleKeys.v2home_search_hint_audio.tr()
              : LocaleKeys.v2home_search_hint.tr(),
          onTap: _openSearch,
        ),
      ],
    );
  }

  /// V2Home: sarlavha · qidiruv · banner · kunlik maqsad · davom ettiring ·
  /// Yangi · Tavsiya etilgan · Gold · Sizga yoqishi mumkin.
  Widget _booksBody(HomeState state) {
    final paymentsHidden = sl<ReviewModeService>().isPaymentHidden;
    final sub = _sub;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const NotificationPermissionBanner(
          margin: EdgeInsets.fromLTRB(20, 20, 20, 0),
        ),
        if (_visibleBanners(state.banners, paymentsHidden).isNotEmpty) ...[
          const SizedBox(height: 28),
          PromoBannerCarousel(
            banners: _visibleBanners(state.banners, paymentsHidden),
            onTap: _onBannerTap,
          ),
        ],
        if (_loggedIn) ...[
          const SizedBox(height: 28),
          DailyGoalCard(onTap: _openStreak, onStreakTap: _openStreak),
        ],
        const ContinueSection(topGap: 28),
        if (state.newBooks.isNotEmpty) ...[
          const SizedBox(height: 28),
          NewBooksShelf(
            books: state.newBooks,
            onTap: _openBook,
            onSeeAll: () => _openSeeAll(
              BookListArgs(
                title: LocaleKeys.v2home_new_title.tr(),
                source: BookListSource.newBooks,
              ),
            ),
          ),
        ],
        if (state.recommendedBooks.isNotEmpty) ...[
          const SizedBox(height: 28),
          FeaturedShelf(
            books: state.recommendedBooks,
            onTap: _openBook,
            onSeeAll: () => _openSeeAll(
              BookListArgs(
                title: LocaleKeys.v2home_recommended_title.tr(),
                source: BookListSource.recommended,
                description: LocaleKeys.v2home_recommended_desc.tr(),
              ),
            ),
          ),
        ],
        if (!paymentsHidden && sub != null && sub.showGoldUpsell) ...[
          const SizedBox(height: 28),
          GoldUpsellCard(
            monthlyPrice: sub.goldMonthlyPrice,
            onTap: _openSubscription,
          ),
        ],
        const SizedBox(height: 28),
        ForYouSection(
          refreshTick: _refreshTick,
          onAudioChip: () => _setAudio(true),
          onTap: _openBook,
        ),
        _bottomGap(),
      ],
    );
  }

  /// V2HomeAudio: sarlavha · Kitoblar|Audio · qidiruv · tinglashda davom
  /// eting · Yangi audiokitoblar · chiplar · Eng ko'p tinglangan.
  Widget _audioBody() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const ListeningHeroCard(topGap: 24),
        _NewAudioSection(
          refreshTick: _refreshTick,
          onTap: _openBook,
          onPlay: _play,
          onSeeAll: () => _openSeeAll(
            BookListArgs(
              title: LocaleKeys.v2home_new_audio_title.tr(),
              source: BookListSource.newBooks,
              format: 'AUDIO',
            ),
          ),
        ),
        const SizedBox(height: 24),
        AudioTopSection(
          refreshTick: _refreshTick,
          onTap: _openBook,
          onPlay: _play,
        ),
        _bottomGap(),
      ],
    );
  }
}

/// "Yangi audiokitoblar" — `GET /books/new?format=AUDIO` (backend formatni
/// qo'llamasa ham audiosi bor kitoblar ilovada ajratiladi).
class _NewAudioSection extends StatefulWidget {
  const _NewAudioSection({
    required this.refreshTick,
    required this.onTap,
    required this.onPlay,
    required this.onSeeAll,
  });

  final int refreshTick;
  final BookTap onTap;
  final BookTap onPlay;
  final VoidCallback onSeeAll;

  @override
  State<_NewAudioSection> createState() => _NewAudioSectionState();
}

class _NewAudioSectionState extends State<_NewAudioSection> {
  late Future<List<CatalogBookModel>> _future = _load();

  @override
  void didUpdateWidget(covariant _NewAudioSection old) {
    super.didUpdateWidget(old);
    if (old.refreshTick != widget.refreshTick) {
      setState(() => _future = _load());
    }
  }

  Future<List<CatalogBookModel>> _load() async {
    final res = await sl<GetNewBooksUseCase>()(limit: 10, format: 'AUDIO');
    return res.fold(
      (_) => const <CatalogBookModel>[],
      (list) => list.where((b) => b.hasAudio).toList(),
    );
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<CatalogBookModel>>(
      future: _future,
      builder: (context, snap) {
        final books = snap.data;
        if (books == null) {
          if (snap.connectionState == ConnectionState.done) {
            return const SizedBox.shrink();
          }
          return const Padding(
            padding: EdgeInsets.only(top: 24),
            child: _AudioShelfSkeleton(),
          );
        }
        if (books.isEmpty) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: 24),
          child: NewAudioShelf(
            books: books,
            onTap: widget.onTap,
            onPlay: widget.onPlay,
            onSeeAll: widget.onSeeAll,
          ),
        );
      },
    );
  }
}

class _AudioShelfSkeleton extends StatelessWidget {
  const _AudioShelfSkeleton();

  @override
  Widget build(BuildContext context) {
    return V2Shimmer(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          V2SectionHeader(
            title: LocaleKeys.v2home_new_audio_title.tr(),
            reserveSeeAll: true,
          ),
          const SizedBox(height: 6),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            physics: const NeverScrollableScrollPhysics(),
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Row(
              children: [
                for (var i = 0; i < 3; i++) ...[
                  if (i > 0) const SizedBox(width: 14),
                  const SizedBox(
                    width: 136,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SkBox(width: 136, height: 204, radius: 10),
                        SizedBox(height: 8),
                        SkBox(width: 110, height: 12),
                        SizedBox(height: 8),
                        SkBox(width: 70, height: 10),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Bosh sahifa bo'limi paneli: yashirin bo'lsa ham holati saqlanadi
/// (qayta qurilmaydi, qayta yuklanmaydi); ko'ringanda yengil xiralashuv.
class _HomeTabPane extends StatefulWidget {
  const _HomeTabPane({required this.active, required this.child});

  final bool active;
  final Widget child;

  @override
  State<_HomeTabPane> createState() => _HomeTabPaneState();
}

class _HomeTabPaneState extends State<_HomeTabPane>
    with SingleTickerProviderStateMixin {
  late final AnimationController _fade = AnimationController(
    vsync: this,
    duration: AppMotion.fast,
    value: 1,
  );

  @override
  void didUpdateWidget(_HomeTabPane old) {
    super.didUpdateWidget(old);
    if (widget.active && !old.active) _fade.forward(from: 0);
  }

  @override
  void dispose() {
    _fade.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Visibility(
    visible: widget.active,
    maintainState: true,
    child: FadeTransition(opacity: _fade, child: widget.child),
  );
}
