import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:go_router/go_router.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/network/http_cache.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/widgets/search_input.dart';
import '../../../../core/widgets/book_cover.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/book_model.dart' show CatalogBookModel;
import '../../../catalog/presentation/bloc/books_bloc.dart';
import '../../../catalog/presentation/bloc/categories_bloc.dart';
import '../../../main/data/models/book_model.dart';
import '../../../main/presentation/widgets/section_header.dart';

import '../widgets/grid_book_card.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// A market tab: either a special access/format filter or a real category.
class _MarketTab {
  final String label;
  final String? categoryId;
  final String? accessType;
  final String? format;
  const _MarketTab({
    required this.label,
    this.categoryId,
    this.accessType,
    this.format,
  });
}

class MarketPage extends StatelessWidget {
  const MarketPage({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(
          create: (_) => sl<BooksBloc>()..add(const BooksLoadRequested()),
        ),
        BlocProvider(
          create: (_) =>
              sl<CategoriesBloc>()..add(const CategoriesLoadRequested()),
        ),
      ],
      child: const _MarketView(),
    );
  }
}

class _MarketView extends StatefulWidget {
  const _MarketView();

  @override
  State<_MarketView> createState() => _MarketViewState();
}

class _MarketViewState extends State<_MarketView> {
  String _selectedTabKey = 'ALL';
  final ScrollController _scrollController = ScrollController();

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
      context.read<BooksBloc>().add(const BooksLoadMoreRequested());
    }
  }

  // "Barchasi" bo'limi: kategoriya bo'yicha guruhlash natijasi. Kitoblar
  // ro'yxati (identity) va til o'zgarmaguncha qayta hisoblanmaydi — aks holda
  // har rebuild'da (scroll, tab) barcha kitoblar qayta guruhlanardi.
  List<CatalogBookModel>? _groupedSource;
  String? _groupedLang;
  final Map<String, List<BookModel>> _grouped = {};

  List<BookModel> _booksOfCategory(
    String categoryId,
    List<CatalogBookModel> items,
    String lang,
  ) {
    if (!identical(_groupedSource, items) || _groupedLang != lang) {
      _groupedSource = items;
      _groupedLang = lang;
      _grouped.clear();
    }
    return _grouped[categoryId] ??= items
        .where((b) => b.categories.any((c) => c.id == categoryId))
        .map((b) => BookModel.fromCatalog(b, lang))
        .toList();
  }

  List<_MarketTab> _tabs(
    String lang,
    CategoriesState catState,
    BooksState booksState,
  ) {
    // Agar yuklangan kitoblar ichida bepul (FREE) kitob bo'lsa yoki hozir "Bepul" tanlangan bo'lsa
    final hasFree = booksState.items.any(
      (b) => b.accessType == 'FREE' || b.price == 0,
    );
    final isFreeSelected = _selectedTabKey == 'FREE';

    return [
      _MarketTab(label: LocaleKeys.main_all.tr()),
      if (hasFree || isFreeSelected)
        _MarketTab(label: LocaleKeys.main_free.tr(), accessType: 'FREE'),
      _MarketTab(label: LocaleKeys.main_audio_books.tr(), format: 'AUDIO'),
      ...catState.items.map(
        (c) => _MarketTab(label: c.name.localize(lang), categoryId: c.id),
      ),
    ];
  }

  void _onTabChanged(_MarketTab tab) {
    setState(() {
      if (tab.accessType == 'FREE') {
        _selectedTabKey = 'FREE';
      } else if (tab.format == 'AUDIO') {
        _selectedTabKey = 'AUDIO';
      } else if (tab.categoryId != null) {
        _selectedTabKey = tab.categoryId!;
      } else {
        _selectedTabKey = 'ALL';
      }
    });
    context.read<BooksBloc>().add(
      BooksLoadRequested(
        categoryId: tab.categoryId,
        accessType: tab.accessType,
        format: tab.format,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final lang = apiLangFromLocale(context.locale);
    final catState = context.watch<CategoriesBloc>().state;

    return Scaffold(
      backgroundColor: isDark
          ? Theme.of(context).scaffoldBackgroundColor
          : AppColors.background,
      body: SafeArea(
        child: Column(
          children: [
            SizedBox(height: 16.h),
            // ── Search Input ──────────────────────────────────────────────────
            Padding(
              padding: EdgeInsets.symmetric(horizontal: 16.w),
              child: SearchInput(
                readOnly: true,
                onTap: () => context.push(AppRoutes.search),
              ),
            ),
            SizedBox(height: 16.h),

            // ── Category Tabs Row ──────────────────────────────────────────────
            BlocBuilder<CategoriesBloc, CategoriesState>(
              builder: (context, catState) {
                return BlocBuilder<BooksBloc, BooksState>(
                  builder: (context, booksState) {
                    final tabs = _tabs(lang, catState, booksState);
                    return SizedBox(
                      height: 38.h,
                      child: ListView.separated(
                        padding: EdgeInsets.symmetric(horizontal: 16.w),
                        scrollDirection: Axis.horizontal,
                        itemCount: tabs.length,
                        separatorBuilder: (_, _) => SizedBox(width: 8.w),
                        itemBuilder: (context, index) {
                          final tab = tabs[index];
                          bool isSelected = false;
                          if (_selectedTabKey == 'FREE' &&
                              tab.accessType == 'FREE') {
                            isSelected = true;
                          } else if (_selectedTabKey == 'AUDIO' &&
                              tab.format == 'AUDIO') {
                            isSelected = true;
                          } else if (_selectedTabKey == tab.categoryId &&
                              tab.categoryId != null) {
                            isSelected = true;
                          } else if (_selectedTabKey == 'ALL' &&
                              tab.categoryId == null &&
                              tab.accessType == null &&
                              tab.format == null) {
                            isSelected = true;
                          }

                          final tabBgColor = isSelected
                              ? AppColors.primary
                              : (isDark
                                    ? AppColors.darkInputSurface
                                    : AppColors.inputSurface);
                          final tabTextColor = isSelected
                              ? Colors.white
                              : (isDark ? AppColors.grey : AppColors.darkGrey);

                          return GestureDetector(
                            onTap: () => _onTabChanged(tabs[index]),
                            child: Container(
                              padding: EdgeInsets.symmetric(horizontal: 16.w),
                              decoration: BoxDecoration(
                                color: tabBgColor,
                                borderRadius: BorderRadius.circular(8.r),
                              ),
                              alignment: Alignment.center,
                              child: Text(
                                tabs[index].label,
                                style: TextStyle(
                                  fontFamily: 'Inter',
                                  fontSize: 14.sp,
                                  fontWeight: FontWeight.w500,
                                  color: tabTextColor,
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    );
                  },
                );
              },
            ),

            SizedBox(height: 16.h),

            // ── Books Grid ─────────────────────────────────────────────────────
            Expanded(
              child: BlocBuilder<BooksBloc, BooksState>(
                builder: (context, state) {
                  if (state.status == FormStatus.loading &&
                      state.items.isEmpty) {
                    return const Center(child: CircularProgressIndicator());
                  }
                  if (state.status == FormStatus.failure &&
                      state.items.isEmpty) {
                    return _ErrorView(
                      message: state.errorMessage,
                      onRetry: () => context.read<BooksBloc>().add(
                        const BooksLoadRequested(),
                      ),
                    );
                  }
                  if (state.items.isEmpty) {
                    return Center(
                      child: Text(
                        LocaleKeys.main_no_books_found.tr(),
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 16.sp,
                          color: const Color(0xFF788297),
                        ),
                      ),
                    );
                  }

                  final books = state.items
                      .map((b) => BookModel.fromCatalog(b, lang))
                      .toList();

                  if (_selectedTabKey == 'ALL') {
                    final freeBooks = state.items
                        .where((b) => b.isFree)
                        .map((b) => BookModel.fromCatalog(b, lang))
                        .toList();

                    final recommendedBooks = state.items
                        .where((b) => b.avgRating >= 4.0)
                        .map((b) => BookModel.fromCatalog(b, lang))
                        .toList();
                    final recList = recommendedBooks.isNotEmpty
                        ? recommendedBooks
                        : books.take(5).toList();

                    return AcornRefresh(
                      onRefresh: () async {
                        await sl<HttpCache>().invalidatePrefixes(
                          CachePolicy.catalogPaths,
                        );
                        if (!context.mounted) return;
                        context.read<BooksBloc>().add(
                          const BooksLoadRequested(),
                        );
                      },
                      child: ListView(
                        controller: _scrollController,
                        physics: const ClampingScrollPhysics(
                          parent: AlwaysScrollableScrollPhysics(),
                        ),
                        padding: EdgeInsets.symmetric(vertical: 8.h),
                        children: [
                          // ── Free Section ─────────────────────────────────────
                          if (freeBooks.isNotEmpty) ...[
                            Padding(
                              padding: EdgeInsets.symmetric(horizontal: 16.w),
                              child: SectionHeader(
                                title: LocaleKeys.main_free.tr(),
                                actionLabel: LocaleKeys.main_all.tr(),
                                onActionTap: () {
                                  final tabs = _tabs(lang, catState, state);
                                  final freeTab = tabs.firstWhere(
                                    (t) => t.accessType == 'FREE',
                                    orElse: () => tabs[0],
                                  );
                                  _onTabChanged(freeTab);
                                },
                              ),
                            ),
                            SizedBox(height: 12.h),
                            SizedBox(
                              height: 110.h,
                              child: ListView.separated(
                                padding: EdgeInsets.symmetric(horizontal: 16.w),
                                scrollDirection: Axis.horizontal,
                                itemCount: freeBooks.length,
                                separatorBuilder: (_, _) =>
                                    SizedBox(width: 12.w),
                                itemBuilder: (context, index) {
                                  final book = freeBooks[index];
                                  return GestureDetector(
                                    onTap: () => context.push(
                                      AppRoutes.bookDetails,
                                      extra: book.id,
                                    ),
                                    child: BookCover(
                                      source: book.imageSource,
                                      width: 80.w,
                                      height: 110.h,
                                      radius: 8,
                                    ),
                                  );
                                },
                              ),
                            ),
                            SizedBox(height: 24.h),
                          ],

                          // ── Recommended Section ──────────────────────────────
                          if (recList.isNotEmpty) ...[
                            Padding(
                              padding: EdgeInsets.symmetric(horizontal: 16.w),
                              child: SectionHeader(
                                title: LocaleKeys.main_recommended.tr(),
                                actionLabel: LocaleKeys.main_all.tr(),
                                onActionTap: () {
                                  final tabs = _tabs(lang, catState, state);
                                  final famousTab = tabs.firstWhere(
                                    (t) =>
                                        t.label.toLowerCase().contains(
                                          'famous',
                                        ) ||
                                        t.label.toLowerCase().contains(
                                          'mashhur',
                                        ) ||
                                        t.label.toLowerCase().contains(
                                          'tavsiya',
                                        ) ||
                                        t.label.toLowerCase().contains('recom'),
                                    orElse: () => tabs.firstWhere(
                                      (t) => t.categoryId != null,
                                      orElse: () => tabs[0],
                                    ),
                                  );
                                  _onTabChanged(famousTab);
                                },
                              ),
                            ),
                            SizedBox(height: 12.h),
                            SizedBox(
                              // Muqova 100/0.72 ≈ 139 + nom/narx ≈ 50. Matn
                              // qismi tizim shrift koeffitsientiga qarab
                              // cho'ziladi — aks holda narx qirqilib qolardi.
                              height: context.bookRowHeight(
                                coverHeight: 139.h,
                                textBlock: 50.h,
                              ),
                              child: ListView.separated(
                                padding: EdgeInsets.symmetric(horizontal: 16.w),
                                scrollDirection: Axis.horizontal,
                                itemCount: recList.length,
                                separatorBuilder: (_, _) =>
                                    SizedBox(width: 12.w),
                                itemBuilder: (context, index) {
                                  return SizedBox(
                                    width: 100.w,
                                    child: GridBookCard(
                                      book: recList[index],
                                      onTap: () => context.push(
                                        AppRoutes.bookDetails,
                                        extra: recList[index].id,
                                      ),
                                    ),
                                  );
                                },
                              ),
                            ),
                            SizedBox(height: 24.h),
                          ],

                          // ── Dynamic Category Sections ────────────────────────
                          ...catState.items.map((category) {
                            final categoryBooks = _booksOfCategory(
                              category.id,
                              state.items,
                              lang,
                            );

                            if (categoryBooks.isEmpty) {
                              return const SizedBox.shrink();
                            }

                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Padding(
                                  padding: EdgeInsets.symmetric(
                                    horizontal: 16.w,
                                  ),
                                  child: SectionHeader(
                                    title: category.name.localize(lang),
                                    actionLabel: LocaleKeys.main_all.tr(),
                                    onActionTap: () {
                                      final tabs = _tabs(lang, catState, state);
                                      final matchedTab = tabs.firstWhere(
                                        (t) => t.categoryId == category.id,
                                        orElse: () => tabs[0],
                                      );
                                      _onTabChanged(matchedTab);
                                    },
                                  ),
                                ),
                                SizedBox(height: 12.h),
                                SizedBox(
                                  // Muqova 100/0.72 ≈ 139 + nom/narx ≈ 50.
                                  height: context.bookRowHeight(
                                    coverHeight: 139.h,
                                    textBlock: 50.h,
                                  ),
                                  child: ListView.separated(
                                    padding: EdgeInsets.symmetric(
                                      horizontal: 16.w,
                                    ),
                                    scrollDirection: Axis.horizontal,
                                    itemCount: categoryBooks.length,
                                    separatorBuilder: (_, _) =>
                                        SizedBox(width: 12.w),
                                    itemBuilder: (context, index) {
                                      return SizedBox(
                                        width: 100.w,
                                        child: GridBookCard(
                                          book: categoryBooks[index],
                                          onTap: () => context.push(
                                            AppRoutes.bookDetails,
                                            extra: categoryBooks[index].id,
                                          ),
                                        ),
                                      );
                                    },
                                  ),
                                ),
                                SizedBox(height: 24.h),
                              ],
                            );
                          }),

                          // ── New Books Section (Yangi kitoblar) ────────────────────────
                          if (books.isNotEmpty) ...[
                            Padding(
                              padding: EdgeInsets.symmetric(horizontal: 16.w),
                              child: SectionHeader(
                                title: LocaleKeys.main_new.tr(),
                                actionLabel: LocaleKeys.main_all.tr(),
                                onActionTap: () {
                                  // This represents all books in the catalog.
                                  // Keeps them on the current tab, scrolling back to top.
                                  _scrollController.animateTo(
                                    0,
                                    duration: const Duration(milliseconds: 300),
                                    curve: Curves.easeOut,
                                  );
                                },
                              ),
                            ),
                            SizedBox(height: 12.h),
                            SizedBox(
                              // Muqova 100/0.72 ≈ 139 + nom/narx ≈ 50. Matn
                              // qismi tizim shrift koeffitsientiga qarab
                              // cho'ziladi — aks holda narx qirqilib qolardi.
                              height: context.bookRowHeight(
                                coverHeight: 139.h,
                                textBlock: 50.h,
                              ),
                              child: ListView.separated(
                                padding: EdgeInsets.symmetric(horizontal: 16.w),
                                scrollDirection: Axis.horizontal,
                                itemCount: books.length,
                                separatorBuilder: (_, _) =>
                                    SizedBox(width: 12.w),
                                itemBuilder: (context, index) {
                                  return SizedBox(
                                    width: 100.w,
                                    child: GridBookCard(
                                      book: books[index],
                                      onTap: () => context.push(
                                        AppRoutes.bookDetails,
                                        extra: books[index].id,
                                      ),
                                    ),
                                  );
                                },
                              ),
                            ),
                            SizedBox(height: 24.h),
                          ],
                        ],
                      ),
                    );
                  }

                  return AcornRefresh(
                    onRefresh: () async {
                      // Foydalanuvchi ataylab yangiladi — keshni chetlab o'tamiz.
                      await sl<HttpCache>().invalidatePrefixes(
                        CachePolicy.catalogPaths,
                      );
                      if (!context.mounted) return;
                      context.read<BooksBloc>().add(const BooksLoadRequested());
                    },
                    child: GridView.builder(
                      controller: _scrollController,
                      physics: const ClampingScrollPhysics(
                        parent: AlwaysScrollableScrollPhysics(),
                      ),
                      padding: EdgeInsets.fromLTRB(16.w, 0, 16.w, 24.h),
                      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: context.gridColumns(phone: 3),
                        mainAxisSpacing: 16.h,
                        crossAxisSpacing: 12.w,
                        childAspectRatio: context.bookGridAspectRatio(
                          columns: context.gridColumns(phone: 3),
                          phoneRatio: 0.48,
                        ),
                      ),
                      itemCount: books.length + (state.hasReachedMax ? 0 : 1),
                      itemBuilder: (context, index) {
                        if (index >= books.length) {
                          return const Center(
                            child: Padding(
                              padding: EdgeInsets.all(8),
                              child: SizedBox(
                                width: 20,
                                height: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              ),
                            ),
                          );
                        }
                        return GridBookCard(
                          book: books[index],
                          onTap: () => context.push(
                            AppRoutes.bookDetails,
                            extra: books[index].id,
                          ),
                        );
                      },
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ErrorView extends StatelessWidget {
  final String? message;
  final VoidCallback onRetry;
  const _ErrorView({required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: 32.w),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.cloud_off_rounded, size: 48.w, color: AppColors.grey),
            SizedBox(height: 16.h),
            Text(
              message ?? 'Xatolik yuz berdi',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 14.sp, color: AppColors.grey),
            ),
            SizedBox(height: 16.h),
            TextButton(
              onPressed: onRetry,
              child: Text(LocaleKeys.main_all.tr()),
            ),
          ],
        ),
      ),
    );
  }
}
