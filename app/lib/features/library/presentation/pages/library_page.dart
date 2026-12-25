import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/constants/share_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/network/http_cache.dart';
import '../../../../core/router/app_bottom_nav.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/services/audio_player_service.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/ui/app_surfaces.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/confirm_delete_download_dialog.dart';
import '../../../../injection_container.dart';
import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../content/data/models/offline_entry.dart';
import '../../../content/domain/content_service.dart';
import '../../../content/domain/offline_download_service.dart';
import '../../../main/presentation/continue_target.dart';
import '../../data/models/library_models.dart';
import '../../domain/usecases/library_usecases.dart';
import '../bloc/library_bloc.dart';
import '../v2_icons.dart';
import '../widgets/library_items.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// v2 kutubxona (V2Library → Library.dc.html, V2LibraryList,
/// V2LibraryEmpty → LibraryEmpty.dc.html). Suzuvchi pastki navigatsiya
/// ostidagi tab sahifa — kontent oxiri `MediaQuery.paddingOf(context).bottom`
/// (shell beradi) qadar bo'sh qoladi.
class LibraryPage extends StatelessWidget {
  final int? initialTabIndex;
  const LibraryPage({super.key, this.initialTabIndex});

  @override
  Widget build(BuildContext context) {
    context.watch<AuthBloc>();
    final bool isAuthenticated =
        sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;

    if (!isAuthenticated) {
      return const _GuestLibraryView();
    }

    final tab =
        (initialTabIndex != null &&
            initialTabIndex! >= 0 &&
            initialTabIndex! < LibraryTab.values.length)
        ? LibraryTab.values[initialTabIndex!]
        : LibraryTab.all;
    return BlocProvider(
      create: (_) => sl<LibraryBloc>()..add(LibraryLoadRequested(tab: tab)),
      child: const _LibraryView(),
    );
  }
}

enum _LibrarySort { recent, title }

class _LibraryView extends StatefulWidget {
  const _LibraryView();

  @override
  State<_LibraryView> createState() => _LibraryViewState();
}

class _LibraryViewState extends State<_LibraryView> {
  // Sessiya davomida eslab qolinadi (tab almashganda ham).
  static bool _listMode = false;
  static _LibrarySort _sort = _LibrarySort.recent;

  final ScrollController _scrollController = ScrollController();
  final Map<LibraryTab, GlobalKey> _tabKeys = {
    for (final t in LibraryTab.values) t: GlobalKey(),
  };

  /// Tablar tartibi — dizayndagidek (Library.dc.html).
  static const List<LibraryTab> _tabOrder = [
    LibraryTab.all,
    LibraryTab.nowReading,
    LibraryTab.audio,
    LibraryTab.saved,
    LibraryTab.purchased,
    LibraryTab.downloaded,
  ];

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
  }

  @override
  void dispose() {
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 300) {
      context.read<LibraryBloc>().add(const LibraryLoadMoreRequested());
    }
  }

  void _selectTab(LibraryTab tab) {
    final bloc = context.read<LibraryBloc>();
    if (bloc.state.tab == tab) return;
    bloc.add(LibraryLoadRequested(tab: tab));
    if (_scrollController.hasClients) _scrollController.jumpTo(0);
  }

  String _tabLabel(LibraryTab tab) => switch (tab) {
    LibraryTab.all => LocaleKeys.v2library_tab_all.tr(),
    LibraryTab.saved => LocaleKeys.v2library_tab_saved.tr(),
    LibraryTab.purchased => LocaleKeys.v2library_tab_purchased.tr(),
    LibraryTab.downloaded => LocaleKeys.v2library_tab_downloaded.tr(),
    LibraryTab.nowReading => LocaleKeys.v2library_tab_now_reading.tr(),
    LibraryTab.audio => LocaleKeys.v2library_tab_audio.tr(),
    // Sahifada tab sifatida ko'rsatilmaydi (Profil "Mening javonim").
    LibraryTab.finished => LocaleKeys.v2profile_shelf_title.tr(),
  };

  // ── Ma'lumot ────────────────────────────────────────────────────────────

  OfflineDownloadService get _offline => sl<OfflineDownloadService>();

  LibraryItem _fromBook(CatalogBookModel b, String lang, LibraryState s) {
    final cont = s.continueReading;
    final my = s.progress[b.id];
    return LibraryItem(
      id: b.id,
      title: b.title.localize(lang),
      author: b.authorNames(lang),
      coverUrl: b.coverUrl,
      hasAudio: b.hasAudio,
      hasEbook: b.hasEbook,
      downloaded: _offline.isBookDownloaded(b.id),
      // Pleyerdagi kitob — yuqoridagi "Hozir tinglanyapti" kartasi bilan bir
      // xil jonli foiz (server 30 s throttle bilan yangilanadi: kartada 2%,
      // to'rda 0% chiqardi). Aks holda `myProgress` (BACKEND_API §3.20); u
      // ham yo'q bo'lsa — "davom ettirish" kitobining foizi.
      percent:
          _livePercent(b.id, true) ??
          (my != null
              ? (my.isStarted ? my.percent : null)
              : (cont != null && cont.book.id == b.id
                    ? cont.lastProgress?.percent
                    : null)),
      serverFinished: my?.isFinished,
      book: b,
    );
  }

  LibraryItem _fromOffline(OfflineEntry e) => LibraryItem(
    id: e.bookId,
    title: e.title,
    author: e.author ?? '',
    coverUrl: e.coverUrl,
    hasAudio: _offline.isDownloaded(e.bookId, ContentFormat.audio),
    hasEbook: _offline.isDownloaded(e.bookId, ContentFormat.ebook),
    downloaded: true,
    offline: e,
  );

  /// Tanlangan tab elementlari. "Barchasi" va "Audio kitoblar"ga qurilmadagi
  /// (serverda ko'rinmagan) yuklamalar ham qo'shiladi — oflaynda ham ochilsin.
  List<LibraryItem> _items(LibraryState s, String lang) {
    final List<LibraryItem> items;
    if (s.tab == LibraryTab.downloaded) {
      items = _offline.downloadedBooks().map(_fromOffline).toList();
    } else {
      items = s.items.map((b) => _fromBook(b, lang, s)).toList();
      final mergeLocal =
          (s.tab == LibraryTab.all || s.tab == LibraryTab.audio) &&
          (s.hasReachedMax || s.status == FormStatus.failure);
      if (mergeLocal) {
        final ids = items.map((i) => i.id).toSet();
        for (final e in _offline.downloadedBooks()) {
          if (ids.contains(e.bookId)) continue;
          final local = _fromOffline(e);
          if (s.tab == LibraryTab.audio && !local.hasAudio) continue;
          ids.add(e.bookId);
          items.add(local);
        }
      }
    }
    if (_sort == _LibrarySort.title) {
      items.sort(
        (a, b) => a.title.toLowerCase().compareTo(b.title.toLowerCase()),
      );
    }
    return items;
  }

  /// Tab yonidagi son (Library.dc.html: "Barchasi 9", "Audio kitoblar 3").
  /// Server tablari — `GET /library/counts`; "Yuklab olingan" — qurilmadagi
  /// yuklamalar. Tanlangan tab yuklangan bo'lsa — uning `meta.total`i, ro'yxat
  /// to'liq kelgan bo'lsa (yoki xatoda faqat yuklamalar ko'rinsa) — ekrandagi
  /// qatorlar soni ("Barchasi"/"Audio"ga qo'shilgan yuklamalar bilan).
  int? _count(LibraryTab tab, LibraryState s, List<LibraryItem> items) {
    final int? n;
    if (tab == LibraryTab.downloaded) {
      n = tab == s.tab ? items.length : _offline.downloadedBooks().length;
    } else if (tab == s.tab &&
        (s.status == FormStatus.failure ||
            (s.status == FormStatus.success && s.hasReachedMax))) {
      n = s.status == FormStatus.failure && items.isEmpty
          ? (s.counts?[tab])
          : items.length;
    } else if (tab == s.tab && s.status == FormStatus.success) {
      n = s.total ?? s.counts?[tab];
    } else {
      n = s.counts?[tab];
    }
    return (n == null || n == 0) ? null : n;
  }

  // ── Amallar ─────────────────────────────────────────────────────────────

  void _open(LibraryItem item) {
    if (item.book == null && item.offline != null) {
      _openOffline(item.offline!);
      return;
    }
    context.push(AppRoutes.bookDetails, extra: item.id);
  }

  /// Yuklab olingan kitobni to'g'ridan-to'g'ri (offline) ochadi.
  void _openOffline(OfflineEntry e) {
    if (e.format == ContentFormat.audio) {
      context.push(
        AppRoutes.ebookListen,
        extra: {
          'bookId': e.bookId,
          'isPreview': false,
          'title': e.title,
          'author': e.author,
          'coverUrl': e.coverUrl,
        },
      );
    } else {
      context.push(
        AppRoutes.ebookReader,
        extra: {
          'bookId': e.bookId,
          'isPreview': false,
          'title': e.title,
          'author': e.author,
          // Muqova URL'ini ham uzatamiz — reader'dan listen sahifasiga o'tilganda
          // muqova ko'rinishi uchun (offline'da keshlangan rasmdan chiqadi).
          'coverUrl': e.coverUrl,
        },
      );
    }
  }

  Future<void> _deleteOffline(LibraryItem item) async {
    // Yuklama yuzlab MB bo'lishi mumkin — tasdiqsiz o'chirmaymiz.
    final confirmed = await confirmDeleteDownload(
      context,
      message: deleteBookDownloadMessage(item.title),
    );
    if (!confirmed || !mounted) return;
    await _offline.removeBook(item.id);
    if (!mounted) return;
    setState(() {});
    AppToast.showInfo(context, message: LocaleKeys.download_removed.tr());
  }

  Future<void> _unsave(LibraryItem item) async {
    final res = await sl<UnsaveBookUseCase>()(item.id);
    if (!mounted) return;
    res.fold(
      (f) => AppToast.showError(context, message: f.message),
      // Ro'yxat repository `libraryChanges` orqali fonda yangilanadi.
      (_) => AppToast.showSuccess(
        context,
        message: LocaleKeys.v2library_unsaved.tr(),
      ),
    );
  }

  void _share(LibraryItem item) {
    final box = context.findRenderObject() as RenderBox?;
    SharePlus.instance.share(
      ShareParams(
        text: ShareLinks.book(item.id),
        sharePositionOrigin: box != null
            ? box.localToGlobal(Offset.zero) & box.size
            : null,
      ),
    );
  }

  /// "Boshqa amallar" (···) / uzoq bosish.
  void _showActions(LibraryItem item, LibraryTab tab) {
    final saved = item.book?.isSaved == true || tab == LibraryTab.saved;
    showAppSheet<void>(
      context,
      builder: (ctx) => Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            item.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 18,
              height: 23 / 18,
              fontWeight: FontWeight.w700,
              color: ctx.c.ink,
            ),
          ),
          const SizedBox(height: 8),
          _ActionRow(
            icon: AppIcons.share,
            label: LocaleKeys.v2library_action_share.tr(),
            onTap: () {
              Navigator.of(ctx).pop();
              _share(item);
            },
          ),
          if (item.downloaded)
            _ActionRow(
              icon: AppIcons.trash,
              label: LocaleKeys.v2library_action_remove_download.tr(),
              destructive: true,
              onTap: () {
                Navigator.of(ctx).pop();
                _deleteOffline(item);
              },
            ),
          if (saved && item.book != null)
            _ActionRow(
              icon: AppIcons.bookmark,
              label: LocaleKeys.v2library_action_unsave.tr(),
              onTap: () {
                Navigator.of(ctx).pop();
                _unsave(item);
              },
            ),
        ],
      ),
    );
  }

  void _showSort() {
    showAppSheet<void>(
      context,
      builder: (ctx) => Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            LocaleKeys.v2library_sort.tr(),
            style: TextStyle(
              fontSize: 20,
              height: 26 / 20,
              fontWeight: FontWeight.w700,
              color: ctx.c.ink,
            ),
          ),
          const SizedBox(height: 8),
          for (final s in _LibrarySort.values)
            _ActionRow(
              label: _sortLabel(s),
              selected: s == _sort,
              onTap: () {
                Navigator.of(ctx).pop();
                setState(() => _sort = s);
              },
            ),
        ],
      ),
    );
  }

  String _sortLabel(_LibrarySort s) => switch (s) {
    _LibrarySort.recent => LocaleKeys.v2library_sort_recent.tr(),
    _LibrarySort.title => LocaleKeys.v2library_sort_title.tr(),
  };

  /// "Hozir o'qilyapti" → reader / pleyer (oxirgi joydan).
  void _continue(ContinueReadingModel data, String lang) {
    final book = data.book;
    final p = data.lastProgress;
    final isAudio = data.lastIsAudio;
    openContinueTarget(
      context,
      ContinueTarget(
        bookId: book.id,
        format: isAudio ? ContinueFormat.audio : ContinueFormat.ebook,
        title: book.title.localize(lang),
        author: book.authorNames(lang),
        coverUrl: book.coverUrl,
        percent: ((p?.percent ?? 0) / 100).clamp(0.0, 1.0),
        hasEbook: book.hasEbook,
        hasAudio: book.hasAudio,
      ),
    );
  }

  Future<void> _refresh(LibraryTab tab) async {
    // Foydalanuvchi ataylab yangiladi — keshni chetlab o'tamiz.
    await sl<HttpCache>().invalidatePrefixes(CachePolicy.libraryPaths);
    if (!mounted) return;
    context.read<LibraryBloc>().add(LibraryLoadRequested(tab: tab));
  }

  // ── UI ──────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);

    return Scaffold(
      backgroundColor: c.bg,
      body: BlocBuilder<LibraryBloc, LibraryState>(
        builder: (context, state) {
          // Yuklash foizi / tugashi — nishonlar va "Yuklab olingan" yangilanadi.
          return ValueListenableBuilder<Map<String, double>>(
            valueListenable: _offline.downloadProgressNotifier,
            builder: (context, progress, _) {
              final items = _items(state, lang);
              return AcornRefresh(
                edgeOffset: MediaQuery.viewPaddingOf(context).top,
                onRefresh: () => _refresh(state.tab),
                child: CustomScrollView(
                  controller: _scrollController,
                  physics: const ClampingScrollPhysics(
                    parent: AlwaysScrollableScrollPhysics(),
                  ),
                  slivers: [
                    SliverToBoxAdapter(
                      child: _Header(
                        onSearch: () => context.push(AppRoutes.search),
                      ),
                    ),
                    SliverToBoxAdapter(
                      child: _Tabs(
                        order: _tabOrder,
                        selected: state.tab,
                        keys: _tabKeys,
                        label: _tabLabel,
                        count: (t) => _count(t, state, items),
                        onSelect: _selectTab,
                      ),
                    ),
                    ..._content(state, items, progress, lang),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }

  List<Widget> _content(
    LibraryState s,
    List<LibraryItem> items,
    Map<String, double> progress,
    String lang,
  ) {
    final bottom = MediaQuery.paddingOf(context).bottom;

    if (s.tab != LibraryTab.downloaded &&
        (s.status == FormStatus.loading || s.status == FormStatus.initial)) {
      return [
        SliverFillRemaining(
          hasScrollBody: false,
          child: Padding(
            padding: EdgeInsets.only(bottom: bottom),
            child: Center(
              child: CircularProgressIndicator(color: context.c.primary),
            ),
          ),
        ),
      ];
    }

    if (s.status == FormStatus.failure && items.isEmpty) {
      return [
        SliverFillRemaining(
          hasScrollBody: false,
          child: Padding(
            padding: EdgeInsets.fromLTRB(36, 24, 36, bottom),
            child: _ErrorState(
              message: s.errorMessage,
              onRetry: () => context.read<LibraryBloc>().add(
                LibraryLoadRequested(tab: s.tab),
              ),
            ),
          ),
        ),
      ];
    }

    final cont = s.continueReading;
    final showContinue =
        cont != null &&
        (s.tab == LibraryTab.all || s.tab == LibraryTab.nowReading);

    if (items.isEmpty && !showContinue) {
      final (title, body) = _emptyTexts(s.tab);
      return [
        SliverFillRemaining(
          hasScrollBody: false,
          child: Padding(
            padding: EdgeInsets.only(top: 22, bottom: bottom + 46),
            child: Center(
              child: LibraryEmptyState(
                title: title,
                body: body,
                action: LocaleKeys.v2library_browse.tr(),
                onAction: () => context.go(AppRoutes.main),
              ),
            ),
          ),
        ),
      ];
    }

    final side = context.pageHorizontalPadding(20);
    return [
      if (showContinue)
        SliverPadding(
          padding: EdgeInsets.fromLTRB(side.left, 22, side.right, 0),
          sliver: SliverToBoxAdapter(
            // Faol pleyer foizi o'zgarganda karta ham yangilanadi.
            child: ValueListenableBuilder<ContinueTarget?>(
              valueListenable: ContinueTargetService.instance.target,
              builder: (_, _, _) => _continueCard(cont, lang),
            ),
          ),
        ),
      if (items.isNotEmpty) ...[
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(
              side.left,
              22,
              math.max(12.0, side.right - 8),
              0,
            ),
            child: _Toolbar(
              sortLabel: _sortLabel(_sort),
              listMode: _listMode,
              onSort: _showSort,
              onMode: (list) => setState(() => _listMode = list),
            ),
          ),
        ),
        SliverPadding(
          padding: EdgeInsets.fromLTRB(
            side.left,
            _listMode ? 0 : 12,
            side.right,
            bottom + 8,
          ),
          sliver: _listMode
              ? _list(items, progress, s.tab)
              : _grid(items, progress, s.tab),
        ),
      ] else
        SliverToBoxAdapter(child: SizedBox(height: bottom)),
    ];
  }

  Widget _continueCard(ContinueReadingModel data, String lang) {
    final book = data.book;
    final p = data.lastProgress;
    final isAudio = data.lastIsAudio;
    final audio = AudioPlayerService.instance;
    final parts = <String>[
      if (book.authorNames(lang).isNotEmpty) book.authorNames(lang),
      if (isAudio && audio.currentBookId == book.id)
        LocaleKeys.v2library_chapter_n.tr(
          args: ['${audio.currentChapterIndex + 1}'],
        )
      // Server progressidagi bob (0 dan → ekranda +1, BACKEND_API §3.18).
      else if (p?.chapterIndex != null)
        LocaleKeys.v2library_chapter_n.tr(args: ['${p!.chapterIndex! + 1}']),
    ];
    return LibraryContinueCard(
      coverUrl: book.coverUrl,
      overline: isAudio
          ? LocaleKeys.v2library_now_listening.tr()
          : LocaleKeys.v2library_now_reading.tr(),
      title: book.title.localize(lang),
      subtitle: parts.join(' · '),
      percent:
          _livePercent(book.id, isAudio) ??
          (p?.percent ?? 0).clamp(0, 100).toDouble(),
      onContinue: () => _continue(data, lang),
    );
  }

  /// Shu kitob hozir pleyerda bo'lsa — "Davom et" tugmasi/bosh sahifa
  /// kartasidagi jonli foiz (0–100). Server foizi 30 s throttle bilan
  /// yangilanadi — ikki joyda ikki xil son (83% / 86%) ko'rinmasin.
  double? _livePercent(String bookId, bool isAudio) {
    if (!isAudio) return null;
    final live = ContinueTargetService.instance.target.value;
    final a = AudioPlayerService.instance;
    if (live == null ||
        live.bookId != bookId ||
        live.format != ContinueFormat.audio ||
        !a.isBookActiveNotifier.value ||
        a.currentBookId != bookId ||
        a.isPreview) {
      return null;
    }
    return (live.percent * 100).clamp(0, 100).toDouble();
  }

  double? _progressFor(Map<String, double> progress, String id) =>
      progress['${id}_${ContentFormat.ebook}'] ??
      progress['${id}_${ContentFormat.audio}'];

  /// CSS grid kabi: qatorlar balandligi eng baland elementga teng (holat
  /// qatori faqat kerakli joyda).
  Widget _grid(
    List<LibraryItem> items,
    Map<String, double> progress,
    LibraryTab tab,
  ) {
    final cols = context.gridColumns(phone: 3);
    final rows = (items.length / cols).ceil();
    return SliverList.builder(
      itemCount: rows,
      itemBuilder: (context, r) => Padding(
        padding: EdgeInsets.only(top: r == 0 ? 0 : 22),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = 0; i < cols; i++) ...[
              if (i > 0) const SizedBox(width: 12),
              Expanded(
                child: r * cols + i < items.length
                    ? LibraryGridItem(
                        item: items[r * cols + i],
                        downloadProgress: _progressFor(
                          progress,
                          items[r * cols + i].id,
                        ),
                        onTap: () => _open(items[r * cols + i]),
                        onLongPress: () =>
                            _showActions(items[r * cols + i], tab),
                      )
                    : const SizedBox.shrink(),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _list(
    List<LibraryItem> items,
    Map<String, double> progress,
    LibraryTab tab,
  ) {
    return SliverList.builder(
      itemCount: items.length,
      itemBuilder: (context, i) => LibraryListRow(
        item: items[i],
        downloadProgress: _progressFor(progress, items[i].id),
        onTap: () => _open(items[i]),
        onMore: () => _showActions(items[i], tab),
      ),
    );
  }

  (String, String) _emptyTexts(LibraryTab tab) => switch (tab) {
    LibraryTab.all => (
      LocaleKeys.v2library_empty_all_title.tr(),
      LocaleKeys.v2library_empty_all_body.tr(),
    ),
    LibraryTab.nowReading => (
      LocaleKeys.v2library_empty_now_reading_title.tr(),
      LocaleKeys.v2library_empty_now_reading_body.tr(),
    ),
    LibraryTab.audio => (
      LocaleKeys.v2library_empty_audio_title.tr(),
      LocaleKeys.v2library_empty_audio_body.tr(),
    ),
    LibraryTab.saved => (
      LocaleKeys.v2library_empty_saved_title.tr(),
      LocaleKeys.v2library_empty_saved_body.tr(),
    ),
    LibraryTab.purchased => (
      LocaleKeys.v2library_empty_purchased_title.tr(),
      LocaleKeys.v2library_empty_purchased_body.tr(),
    ),
    LibraryTab.downloaded => (
      LocaleKeys.v2library_empty_downloaded_title.tr(),
      LocaleKeys.v2library_empty_downloaded_body.tr(),
    ),
    LibraryTab.finished => (
      LocaleKeys.v2library_empty_all_title.tr(),
      LocaleKeys.v2library_empty_all_body.tr(),
    ),
  };
}

/// "Kutubxona" (28/34 · 800) + qidiruv (44, surfaceSunken). Ekran tepasidan
/// 56 (status bar + 9) — Library.dc.html.
class _Header extends StatelessWidget {
  const _Header({required this.onSearch});

  final VoidCallback onSearch;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final side = context.pageHorizontalPadding(20);
    return Padding(
      padding: EdgeInsets.fromLTRB(
        side.left,
        MediaQuery.viewPaddingOf(context).top + 9,
        math.max(12.0, side.right - 8),
        0,
      ),
      child: Row(
        children: [
          Expanded(
            child: Semantics(
              header: true,
              child: Text(
                LocaleKeys.v2library_title.tr(),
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
          const SizedBox(width: 8),
          AppIconButton(
            icon: AppIcons.search,
            iconSize: 22,
            filled: true,
            tooltip: LocaleKeys.v2library_search.tr(),
            onPressed: onSearch,
          ),
        ],
      ),
    );
  }
}

/// Bo'lim tablari — ink to'ldirilgan pill'lar (Components: "Library tabs use
/// ink-filled pills"). Son faqat tanlangan tabda (backendda tab sonlari
/// yo'q — `GET /library/counts` keyingi bosqich).
class _Tabs extends StatefulWidget {
  const _Tabs({
    required this.order,
    required this.selected,
    required this.keys,
    required this.label,
    required this.count,
    required this.onSelect,
  });

  final List<LibraryTab> order;
  final LibraryTab selected;
  final Map<LibraryTab, GlobalKey> keys;
  final String Function(LibraryTab) label;
  final int? Function(LibraryTab) count;
  final ValueChanged<LibraryTab> onSelect;

  @override
  State<_Tabs> createState() => _TabsState();
}

class _TabsState extends State<_Tabs> {
  final ScrollController _scroll = ScrollController();
  final GlobalKey _rowKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    // Tashqaridan tanlangan tab (masalan `?tab=3`) ham ko'rinsin.
    WidgetsBinding.instance.addPostFrameCallback((_) => _reveal(false));
  }

  @override
  void didUpdateWidget(_Tabs old) {
    super.didUpdateWidget(old);
    if (old.selected != widget.selected) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _reveal(true));
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  /// Tanlangan tabni faqat gorizontal o'qda markazga suradi (sahifaning
  /// vertikal scroll'iga tegmaydi).
  void _reveal(bool animate) {
    if (!mounted || !_scroll.hasClients) return;
    final tab = widget.keys[widget.selected]?.currentContext
        ?.findRenderObject();
    final row = _rowKey.currentContext?.findRenderObject();
    if (tab is! RenderBox || row is! RenderBox) return;
    final x = tab.localToGlobal(Offset.zero, ancestor: row).dx;
    final pos = _scroll.position;
    final target = (x + tab.size.width / 2 - pos.viewportDimension / 2).clamp(
      pos.minScrollExtent,
      pos.maxScrollExtent,
    );
    if (animate) {
      _scroll.animateTo(
        target,
        duration: AppMotion.base,
        curve: Curves.easeOutCubic,
      );
    } else {
      _scroll.jumpTo(target);
    }
  }

  @override
  Widget build(BuildContext context) {
    final side = context.pageHorizontalPadding(20);
    return Padding(
      // Header'dan 16 (gap 22 − 6).
      padding: const EdgeInsets.only(top: 16),
      child: SingleChildScrollView(
        controller: _scroll,
        scrollDirection: Axis.horizontal,
        padding: EdgeInsets.symmetric(horizontal: side.left),
        child: Row(
          key: _rowKey,
          children: [
            for (var i = 0; i < widget.order.length; i++) ...[
              if (i > 0) const SizedBox(width: 8),
              _TabPill(
                key: widget.keys[widget.order[i]],
                label: widget.label(widget.order[i]),
                count: widget.count(widget.order[i]),
                selected: widget.order[i] == widget.selected,
                onTap: () => widget.onSelect(widget.order[i]),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _TabPill extends StatelessWidget {
  const _TabPill({
    super.key,
    required this.label,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final int? count;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = selected ? c.bg : c.ink;
    final style = TextStyle(
      fontSize: 14,
      height: 20 / 14,
      fontWeight: FontWeight.w600,
      color: fg,
    );
    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected ? c.ink : c.surfaceSunken,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Container(
            constraints: const BoxConstraints(minHeight: 40),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(label, style: style),
                if (count != null) ...[
                  const SizedBox(width: 6),
                  Opacity(
                    opacity: .7,
                    child: Text(
                      '$count',
                      style: style.copyWith(fontWeight: FontWeight.w500),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// "So'nggi ochilgan ⌄" + panjara/ro'yxat almashtirgich.
class _Toolbar extends StatelessWidget {
  const _Toolbar({
    required this.sortLabel,
    required this.listMode,
    required this.onSort,
    required this.onMode,
  });

  final String sortLabel;
  final bool listMode;
  final VoidCallback onSort;
  final ValueChanged<bool> onMode;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      children: [
        Flexible(
          child: InkWell(
            onTap: onSort,
            borderRadius: BorderRadius.circular(AppRadius.sm),
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 44),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Flexible(
                    child: Text(
                      sortLabel,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 14,
                        height: 20 / 14,
                        fontWeight: FontWeight.w600,
                        color: c.ink,
                      ),
                    ),
                  ),
                  const SizedBox(width: 4),
                  AppIcon(LibraryIcons.chevronDown, size: 18, color: c.ink),
                ],
              ),
            ),
          ),
        ),
        const Spacer(),
        Container(
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(
            color: c.surfaceSunken,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              _ModeButton(
                icon: LibraryIcons.grid,
                tooltip: LocaleKeys.v2library_grid_view.tr(),
                selected: !listMode,
                onTap: () => onMode(false),
              ),
              const SizedBox(width: 2),
              _ModeButton(
                icon: LibraryIcons.list,
                tooltip: LocaleKeys.v2library_list_view.tr(),
                selected: listMode,
                onTap: () => onMode(true),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ModeButton extends StatelessWidget {
  const _ModeButton({
    required this.icon,
    required this.tooltip,
    required this.selected,
    required this.onTap,
  });

  final AppIconData icon;
  final String tooltip;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Tooltip(
      message: tooltip,
      child: Semantics(
        selected: selected,
        button: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: onTap,
          child: AnimatedContainer(
            // Tanlov darhol almashadi (eski element so'nib "yonmasin").
            duration: Duration.zero,
            width: 40,
            height: 36,
            decoration: BoxDecoration(
              color: selected ? c.surface : Colors.transparent,
              borderRadius: BorderRadius.circular(9),
              boxShadow: selected ? AppShadows.card(c.isDark) : const [],
            ),
            alignment: Alignment.center,
            child: AppIcon(icon, size: 20, color: selected ? c.ink : c.inkSoft),
          ),
        ),
      ),
    );
  }
}

/// Amallar sheet'i qatori (ikonka + yozuv, ixtiyoriy belgi).
class _ActionRow extends StatelessWidget {
  const _ActionRow({
    required this.label,
    required this.onTap,
    this.icon,
    this.selected = false,
    this.destructive = false,
  });

  final AppIconData? icon;
  final String label;
  final VoidCallback onTap;
  final bool selected;
  final bool destructive;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = destructive ? c.errorStrong : c.ink;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AppRadius.md),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 52),
        child: Row(
          children: [
            if (icon != null) ...[
              AppIcon(icon!, size: 22, color: fg),
              const SizedBox(width: 14),
            ],
            Expanded(
              child: Text(
                label,
                style: TextStyle(
                  fontSize: 16,
                  height: 22 / 16,
                  fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                  color: fg,
                ),
              ),
            ),
            if (selected)
              AppIcon(
                AppIcons.check,
                size: 20,
                strokeWidth: 2.4,
                color: c.primary,
              ),
          ],
        ),
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, required this.onRetry});

  final String? message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            LocaleKeys.v2library_load_error.tr(),
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 20,
              height: 26 / 20,
              fontWeight: FontWeight.w700,
              color: c.ink,
            ),
          ),
          if (message != null && message!.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              message!,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 15, height: 22 / 15, color: c.inkSoft),
            ),
          ],
          const SizedBox(height: 20),
          AppButton.soft(
            label: LocaleKeys.v2library_retry.tr(),
            expand: false,
            onPressed: onRetry,
          ),
        ],
      ),
    );
  }
}

/// Mehmon: sarlavha + maskotli bo'sh holat, kirishga undov.
class _GuestLibraryView extends StatelessWidget {
  const _GuestLibraryView();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final bottom = AppBottomNavMetrics.of(context).contentInset;
    return Scaffold(
      backgroundColor: c.bg,
      body: CustomScrollView(
        slivers: [
          SliverToBoxAdapter(
            child: _Header(onSearch: () => context.push(AppRoutes.search)),
          ),
          SliverFillRemaining(
            hasScrollBody: false,
            child: Padding(
              padding: EdgeInsets.only(top: 22, bottom: bottom + 46),
              child: Center(
                child: LibraryEmptyState(
                  title: LocaleKeys.auth_guest_prompt_title.tr(),
                  body: LocaleKeys.auth_guest_prompt_body.tr(),
                  action: LocaleKeys.auth_guest_prompt_login_btn.tr(),
                  onAction: () => context.go(AppRoutes.signUp),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
