import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/storage/bloc_cache.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../catalog/domain/usecases/books_usecases.dart';
import '../../../catalog/presentation/bloc/books_bloc.dart';
import '../../../catalog/data/models/category_model.dart';
import '../../../catalog/presentation/bloc/categories_bloc.dart';
import '../v2_icons.dart';
import 'home_shelves.dart' show BookTap;
import 'v2_kit.dart';
import 'v2_skeleton.dart';

/// 3 ustunli muqova panjarasi (gap 18 / 12, padding 0 20). Ichki scroll yo'q.
class V2BookGrid extends StatelessWidget {
  const V2BookGrid({
    super.key,
    required this.itemCount,
    required this.itemBuilder,
    this.columns = 3,
    this.rowGap = 18,
    this.columnGap = 12,
    this.padding = const EdgeInsets.symmetric(horizontal: 20),
  });

  final int itemCount;
  final IndexedWidgetBuilder itemBuilder;
  final int columns;
  final double rowGap;
  final double columnGap;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    for (var start = 0; start < itemCount; start += columns) {
      if (start > 0) rows.add(SizedBox(height: rowGap));
      rows.add(
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = 0; i < columns; i++) ...[
              if (i > 0) SizedBox(width: columnGap),
              Expanded(
                child: start + i < itemCount
                    ? itemBuilder(context, start + i)
                    : const SizedBox.shrink(),
              ),
            ],
          ],
        ),
      );
    }
    return Padding(
      padding: padding,
      child: Column(children: rows),
    );
  }
}

/// Panjara katagi: 2:3 muqova (r10, shadowCard) + 13/17·600 nom (2 qator).
class V2GridBookCell extends StatelessWidget {
  const V2GridBookCell({super.key, required this.book, required this.onTap});

  final CatalogBookModel book;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AspectRatio(
            aspectRatio: 2 / 3,
            child: V2Cover(url: book.coverUrl),
          ),
          const SizedBox(height: 6),
          Text(
            book.title.localize(lang),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: v2Text(13, 17, weight: FontWeight.w600, color: c.ink),
          ),
        ],
      ),
    );
  }
}

/// Skeleton katak (V2SeeAll oxiridagi yuklanish kartalari kabi).
class V2GridSkeletonCell extends StatelessWidget {
  const V2GridSkeletonCell({super.key});

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, cons) {
        final w = cons.maxWidth;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SkBox(width: w, height: w * 3 / 2, radius: 10),
            const SizedBox(height: 8),
            SkBox(width: w * .85, height: 12),
            const SizedBox(height: 8),
            SkBox(width: w * .5, height: 10),
          ],
        );
      },
    );
  }
}

// ── Kitoblar rejimi: "Sizga yoqishi mumkin" ─────────────────────────────────

/// Sarlavha · chiplar (Barchasi, Audio kitoblar, janrlar) · 6 ta kitob.
/// "Audio kitoblar" chipi butun sahifani audio rejimiga o'tkazadi (prototip).
class ForYouSection extends StatelessWidget {
  const ForYouSection({
    super.key,
    required this.refreshTick,
    required this.onAudioChip,
    required this.onTap,
  });

  final int refreshTick;
  final VoidCallback onAudioChip;
  final BookTap onTap;

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (_) => sl<BooksBloc>()..add(const BooksLoadRequested()),
      child: _ForYouBody(
        refreshTick: refreshTick,
        onAudioChip: onAudioChip,
        onTap: onTap,
      ),
    );
  }
}

class _ForYouBody extends StatefulWidget {
  const _ForYouBody({
    required this.refreshTick,
    required this.onAudioChip,
    required this.onTap,
  });

  final int refreshTick;
  final VoidCallback onAudioChip;
  final BookTap onTap;

  @override
  State<_ForYouBody> createState() => _ForYouBodyState();
}

class _ForYouBodyState extends State<_ForYouBody> {
  String? _categoryId;

  @override
  void didUpdateWidget(covariant _ForYouBody old) {
    super.didUpdateWidget(old);
    if (old.refreshTick != widget.refreshTick) _load();
  }

  void _load() => context.read<BooksBloc>().add(
    BooksLoadRequested(categoryId: _categoryId),
  );

  void _select(String? id) {
    if (id == _categoryId) return;
    setState(() => _categoryId = id);
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        V2SectionHeader(title: LocaleKeys.v2home_for_you_title.tr()),
        const SizedBox(height: 14),
        BlocBuilder<CategoriesBloc, CategoriesState>(
          builder: (context, cats) => V2ChipRow(
            children: [
              V2FilterChip(
                label: LocaleKeys.v2home_chip_all.tr(),
                selected: _categoryId == null,
                onTap: () => _select(null),
              ),
              V2FilterChip(
                label: LocaleKeys.v2home_chip_audio.tr(),
                selected: false,
                onTap: widget.onAudioChip,
              ),
              for (final cat in cats.items)
                V2FilterChip(
                  label: cat.name.localize(lang),
                  selected: _categoryId == cat.id,
                  onTap: () => _select(cat.id),
                ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        BlocBuilder<BooksBloc, BooksState>(
          builder: (context, state) {
            if (state.items.isEmpty &&
                (state.status == FormStatus.loading ||
                    state.status == FormStatus.initial)) {
              return V2Shimmer(
                child: V2BookGrid(
                  itemCount: 6,
                  itemBuilder: (_, _) => const V2GridSkeletonCell(),
                ),
              );
            }
            // Yuklash xatosi — "Kitob topilmadi" emas, xato + qayta urinish.
            if (state.items.isEmpty && state.status == FormStatus.failure) {
              return Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 20,
                  vertical: 24,
                ),
                child: Column(
                  children: [
                    Text(
                      LocaleKeys.v2home_error.tr(),
                      textAlign: TextAlign.center,
                      style: v2Text(14, 20, color: c.inkSoft),
                    ),
                    const SizedBox(height: 14),
                    AppButton.soft(
                      label: LocaleKeys.v2home_retry.tr(),
                      onPressed: _load,
                      expand: false,
                    ),
                  ],
                ),
              );
            }
            if (state.items.isEmpty) {
              return Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 20,
                  vertical: 24,
                ),
                child: Text(
                  LocaleKeys.v2home_no_books.tr(),
                  textAlign: TextAlign.center,
                  style: v2Text(14, 20, color: c.inkSoft),
                ),
              );
            }
            final books = state.items.take(6).toList();
            return V2BookGrid(
              itemCount: books.length,
              itemBuilder: (context, i) => V2GridBookCell(
                book: books[i],
                onTap: () => widget.onTap(books[i]),
              ),
            );
          },
        ),
      ],
    );
  }
}

// ── Audio rejimi: chiplar + "Eng ko'p tinglangan" ───────────────────────────

/// Chiplar (Barchasi · janrlar) va reyting ro'yxati.
///
/// Hamma chip bitta manbadan (2026-11-07): `GET /books/popular?period=30d
/// &format=AUDIO` + `categoryId` / `maxDurationSeconds`. Mezon — haqiqiy
/// tinglash daqiqalari; `/books?sort=popular` esa sharh soni bo'yicha,
/// aralashtirilsa janr chipida tartib "Barchasi"dagidan farq qilardi.
class AudioTopSection extends StatelessWidget {
  const AudioTopSection({
    super.key,
    required this.refreshTick,
    required this.onTap,
    required this.onPlay,
  });

  final int refreshTick;
  final BookTap onTap;
  final BookTap onPlay;

  @override
  Widget build(BuildContext context) {
    return _AudioTopBody(
      refreshTick: refreshTick,
      onTap: onTap,
      onPlay: onPlay,
    );
  }
}

class _AudioTopBody extends StatefulWidget {
  const _AudioTopBody({
    required this.refreshTick,
    required this.onTap,
    required this.onPlay,
  });

  final int refreshTick;
  final BookTap onTap;
  final BookTap onPlay;

  @override
  State<_AudioTopBody> createState() => _AudioTopBodyState();
}

class _AudioTopBodyState extends State<_AudioTopBody> {
  static const int _limit = 10;

  /// "1 soatgacha" chipi.
  static const int _underHourSeconds = 3600;

  String? _categoryId;
  bool _underHour = false;

  /// Tanlangan chip uchun `/books/popular` natijasi (`null` — yuklanmoqda).
  List<CatalogBookModel>? _popular;
  bool _popularFailed = false;
  int _popularGen = 0;

  /// Chiplar bo'yicha oxirgi natijalar — qaytib bosilganda skeleton
  /// o'rniga darhol ko'rinadi, fonda yangilanadi.
  final Map<String, List<CatalogBookModel>> _byChip = {};

  String get _chipKey => '${_categoryId ?? ''}|$_underHour';

  bool get _filtered => _categoryId != null || _underHour;

  // ── Bo'sh chiplarni yashirish ─────────────────────────────────────────
  // Janrda audiokitob bo'lmasa (yoki 1 soatdan qisqasi yo'q) chip "Kitoblar
  // topilmadi" ko'rsatardi. Har chip oldindan bir marta so'raladi; natija
  // diskda saqlanadi — keyingi ochilishda chiplar darhol to'g'ri chiqadi.

  static const String _cacheKey = 'audio_top_chips_v1';
  static const String _underHourKey = '|true';

  /// Chip kaliti → kitobi bormi. Yo'q kalit — hali noma'lum.
  final Map<String, bool> _hasBooks = {};

  /// Joriy yangilash uchun tekshiruv tugadimi (xato bo'lgan chiplar ham
  /// shundan keyin ko'rsatiladi — xavfsiz tomon).
  bool _probesDone = false;
  int _probeGen = -1;

  static String _catKey(String id) => '$id|false';

  BlocCache? get _disk => sl.isRegistered<BlocCache>() ? sl<BlocCache>() : null;

  void _seedChips() {
    final m = _disk?.read(_cacheKey, maxAge: const Duration(days: 3));
    final raw = m?['hasBooks'];
    if (raw is Map) {
      raw.forEach((k, v) {
        if (v is bool) _hasBooks['$k'] = v;
      });
    }
  }

  bool _chipVisible(String key, {required bool selected}) {
    if (selected) return true;
    final known = _hasBooks[key];
    if (known != null) return known;
    return _probesDone;
  }

  Future<void> _probe(List<CategoryModel> cats) async {
    final gen = widget.refreshTick;
    if (_probeGen == gen || cats.isEmpty) return;
    _probeGen = gen;
    final usecase = sl<GetPopularBooksUseCase>();
    Future<void> one(
      String key, {
      String? categoryId,
      bool underHour = false,
    }) async {
      final res = await usecase(
        period: '30d',
        format: 'AUDIO',
        categoryId: categoryId,
        maxDurationSeconds: underHour ? _underHourSeconds : null,
        limit: _limit,
      );
      res.fold((_) {}, (list) {
        _byChip[key] = list;
        _hasBooks[key] = _top(list).isNotEmpty;
      });
    }

    await Future.wait([
      one(_underHourKey, underHour: true),
      for (final c in cats) one(_catKey(c.id), categoryId: c.id),
    ]);
    if (!mounted || _probeGen != gen) return;
    setState(() => _probesDone = true);
    unawaited(_disk?.write(_cacheKey, {'hasBooks': Map.of(_hasBooks)}));
  }

  @override
  void initState() {
    super.initState();
    _seedChips();
    _load();
  }

  @override
  void didUpdateWidget(covariant _AudioTopBody old) {
    super.didUpdateWidget(old);
    if (old.refreshTick != widget.refreshTick) _load();
  }

  Future<void> _load() async {
    final gen = ++_popularGen;
    final key = _chipKey;
    final res = await sl<GetPopularBooksUseCase>()(
      period: '30d',
      format: 'AUDIO',
      categoryId: _categoryId,
      maxDurationSeconds: _underHour ? _underHourSeconds : null,
      limit: _limit,
    );
    if (!mounted || gen != _popularGen) return;
    setState(() {
      res.fold((_) => _popularFailed = _popular == null, (list) {
        _byChip[key] = list;
        _popular = list;
        _popularFailed = false;
      });
    });
  }

  void _select({String? categoryId, bool underHour = false}) {
    if (categoryId == _categoryId && underHour == _underHour) return;
    setState(() {
      _categoryId = categoryId;
      _underHour = underHour;
      // Oldingi chipning kitoblari yangi chip ostida qolmasin.
      _popular = _byChip[_chipKey];
      _popularFailed = false;
    });
    _load();
  }

  List<CatalogBookModel> _top(List<CatalogBookModel> items) =>
      items.where((b) => b.hasAudio).take(_limit).toList();

  Widget _list(BuildContext context, List<CatalogBookModel>? items) {
    final c = context.c;
    if (items == null) {
      return V2Shimmer(
        child: Column(
          children: [
            for (var i = 0; i < 3; i++) ...[
              if (i > 0) const SizedBox(height: 6),
              const _TopRowSkeleton(),
            ],
          ],
        ),
      );
    }
    final ranked = _top(items);
    if (ranked.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
        child: Text(
          LocaleKeys.v2home_no_books.tr(),
          textAlign: TextAlign.center,
          style: v2Text(14, 20, color: c.inkSoft),
        ),
      );
    }
    return Column(
      children: [
        for (var i = 0; i < ranked.length; i++) ...[
          if (i > 0) const SizedBox(height: 6),
          _TopRow(
            rank: i + 1,
            book: ranked[i],
            onTap: () => widget.onTap(ranked[i]),
            onPlay: () => widget.onPlay(ranked[i]),
          ),
        ],
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        BlocBuilder<CategoriesBloc, CategoriesState>(
          builder: (context, cats) {
            // Har chipni bir marta oldindan so'raymiz (bo'shlarini yashirish).
            if (cats.items.isNotEmpty && _probeGen != widget.refreshTick) {
              WidgetsBinding.instance.addPostFrameCallback(
                (_) => _probe(cats.items),
              );
            }
            return V2ChipRow(
              children: [
                V2FilterChip(
                  label: LocaleKeys.v2home_chip_all.tr(),
                  selected: !_filtered,
                  onTap: () => _select(),
                ),
                if (_chipVisible(_underHourKey, selected: _underHour))
                  V2FilterChip(
                    label: LocaleKeys.v2home_chip_under_hour.tr(),
                    selected: _underHour,
                    onTap: () => _select(underHour: true),
                  ),
                for (final cat in cats.items)
                  if (_chipVisible(
                    _catKey(cat.id),
                    selected: _categoryId == cat.id,
                  ))
                    V2FilterChip(
                      label: cat.name.localize(lang),
                      selected: _categoryId == cat.id,
                      onTap: () => _select(categoryId: cat.id),
                    ),
              ],
            );
          },
        ),
        // gap 24 + margin-top −8.
        const SizedBox(height: 16),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Semantics(
            header: true,
            child: Text(
              LocaleKeys.v2home_top_listened_title.tr(),
              style: v2Text(20, 26, weight: FontWeight.w700, color: c.ink),
            ),
          ),
        ),
        // h2 margin-bottom 6 + gap 6.
        const SizedBox(height: 12),
        if (_popularFailed)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
            child: Text(
              LocaleKeys.v2home_no_books.tr(),
              textAlign: TextAlign.center,
              style: v2Text(14, 20, color: c.inkSoft),
            ),
          )
        else
          _list(context, _popular),
      ],
    );
  }
}

class _TopRow extends StatelessWidget {
  const _TopRow({
    required this.rank,
    required this.book,
    required this.onTap,
    required this.onPlay,
  });

  final int rank;
  final CatalogBookModel book;
  final VoidCallback onTap;
  final VoidCallback onPlay;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    final seconds = audioSecondsOf(book);
    final author = book.authorNames(lang);
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
        child: Row(
          children: [
            SizedBox(
              width: 18,
              child: Text(
                '$rank',
                textAlign: TextAlign.center,
                maxLines: 1,
                style: v2Text(
                  16,
                  v2Normal(16),
                  weight: FontWeight.w800,
                  color: c.inkSoft,
                ),
              ),
            ),
            const SizedBox(width: 14),
            V2Cover(url: book.coverUrl, width: 56, height: 84, radius: 8),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    book.title.localize(lang),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: v2Text(
                      15,
                      20,
                      weight: FontWeight.w600,
                      color: c.ink,
                    ),
                  ),
                  if (author.isNotEmpty) ...[
                    const SizedBox(height: 3),
                    Text(
                      author,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: v2Text(13, 18, color: c.inkSoft),
                    ),
                  ],
                  if (seconds != null) ...[
                    const SizedBox(height: 3),
                    Text(
                      formatListenDuration(seconds),
                      maxLines: 1,
                      style: v2Text(12, 16, color: c.inkSoft),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: 14),
            V2RoundButton(
              icon: HomeIcons.playAlt,
              tooltip: LocaleKeys.v2home_listen_a11y.tr(),
              iconSize: 18,
              background: c.primarySoft,
              foreground: c.primary,
              onTap: onPlay,
            ),
          ],
        ),
      ),
    );
  }
}

class _TopRowSkeleton extends StatelessWidget {
  const _TopRowSkeleton();

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      child: Row(
        children: [
          SizedBox(width: 18),
          SizedBox(width: 14),
          SkBox(width: 56, height: 84, radius: 8),
          SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SkBox(width: 160, height: 14),
                SizedBox(height: 8),
                SkBox(width: 110, height: 12),
                SizedBox(height: 8),
                SkBox(width: 70, height: 10),
              ],
            ),
          ),
          SizedBox(width: 14),
          SkBox.circle(size: 44),
        ],
      ),
    );
  }
}
