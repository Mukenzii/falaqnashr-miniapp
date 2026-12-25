import 'dart:io';
import 'dart:ui' as ui;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/constants/share_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../v2_icons.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';

/// V2Wrapped — "Yil yakuni". Karta (fon + statistika + maskot) ilovaning
/// o'zida rasmga chiziladi (Q17) va ulashiladi. Yuqoridagi 5 chiziq —
/// hikoya uslubidagi ochilish animatsiyasi.
class WrappedPage extends StatefulWidget {
  const WrappedPage({super.key});

  @override
  State<WrappedPage> createState() => _WrappedPageState();
}

class _WrappedPageState extends State<WrappedPage>
    with SingleTickerProviderStateMixin {
  final _cardKey = GlobalKey();
  bool _busy = false;

  /// 5 bo'lim × 0.6s.
  late final AnimationController _story = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 3000),
  )..forward();

  @override
  void dispose() {
    _story.dispose();
    super.dispose();
  }

  Future<XFile?> _render() async {
    final boundary =
        _cardKey.currentContext?.findRenderObject() as RenderRepaintBoundary?;
    if (boundary == null) return null;
    final image = await boundary.toImage(pixelRatio: 3);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    if (bytes == null) return null;
    // Web build has no file system: hand the picture over from memory.
    if (kIsWeb) {
      return XFile.fromData(
        bytes.buffer.asUint8List(),
        mimeType: 'image/png',
        name: 'falaq_yil_yakuni.png',
      );
    }
    final dir = await getTemporaryDirectory();
    final file = File('${dir.path}/falaq_yil_yakuni.png');
    await file.writeAsBytes(bytes.buffer.asUint8List(), flush: true);
    return XFile(file.path, mimeType: 'image/png');
  }

  Future<void> _share(
    BuildContext ctx,
    GamWrapped w, {
    required bool withText,
  }) async {
    if (_busy) return;
    setState(() => _busy = true);
    _story.value = 1;
    await WidgetsBinding.instance.endOfFrame;
    try {
      final file = await _render();
      if (!ctx.mounted) return;
      if (file == null) throw StateError('render');
      await gamShare(
        ctx,
        withText
            // Tugatilgan kitob bo'lmasa "0 ta kitob o'qidim!" chiqmasin.
            ? (w.booksFinished > 0 && w.shows('BOOKS')
                      ? LocaleKeys.v2gam_wrapped_share_text
                      : LocaleKeys.v2gam_wrapped_share_text_plain)
                  .tr(
                    namedArgs: {
                      'year': '${w.year}',
                      'books': '${w.booksFinished}',
                      'link': ShareLinks.webBase,
                    },
                  )
            : '',
        files: [file],
      );
    } catch (_) {
      if (ctx.mounted) {
        AppToast.showError(ctx, message: LocaleKeys.v2gam_image_error.tr());
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// i-bo'lim ko'rinishi (0..1).
  double _part(int i) => ((_story.value * 5) - i).clamp(0.0, 1.0);

  /// Oyna hali yopiq (`available: false`) — sana bilan xabar.
  Widget _unavailable(BuildContext context, GamWrapped w) {
    final from = w.availableFrom;
    return Stack(
      children: [
        Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 32),
            child: Text(
              // Faollik yetmagan — sana emas: oyna ochiq bo'lishi mumkin,
              // "N-sanadan ochiladi" (o'tgan sana bilan) chalg'itardi.
              // Oyna yopilgan (availableUntil o'tgan) — "ochiladi" emas.
              w.lowActivity
                  ? LocaleKeys.v2gam_wrapped_low_activity.tr()
                  : w.windowClosed
                  ? LocaleKeys.v2gam_wrapped_closed.tr()
                  : LocaleKeys.v2gam_wrapped_unavailable.tr(
                      namedArgs: {
                        'date': from == null
                            ? '${w.year + 1}'
                            : DateFormat('dd.MM.yyyy').format(from),
                      },
                    ),
              textAlign: TextAlign.center,
              style: gs(17, lh: 24, w: FontWeight.w600, c: Colors.white),
            ),
          ),
        ),
        Positioned(
          right: 8,
          top: gamTop(context, 66) - 8,
          child: AppIconButton(
            icon: GamIcons.close,
            iconSize: 22,
            color: Colors.white,
            tooltip: LocaleKeys.v2gam_close.tr(),
            onPressed: () => Navigator.of(context).maybePop(),
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return GamStatusBar(
      lightIcons: true,
      child: Scaffold(
        backgroundColor: const Color(0xFF13264F),
        body: GamFuture<GamWrapped>(
          placeholderHeight: 0,
          load: () => GamificationRepository.instance.fetchWrapped(),
          // Yuklanish/xato holatida ham "Yopish" tugmasi bo'lsin.
          frame: (context, child) => Stack(
            children: [
              Center(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: Material(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(24),
                    child: child,
                  ),
                ),
              ),
              Positioned(
                right: 8,
                top: gamTop(context, 66) - 8,
                child: AppIconButton(
                  icon: GamIcons.close,
                  iconSize: 22,
                  color: Colors.white,
                  tooltip: LocaleKeys.v2gam_close.tr(),
                  onPressed: () => Navigator.of(context).maybePop(),
                ),
              ),
            ],
          ),
          builder: (context, w) => !w.available
              ? _unavailable(context, w)
              : AnimatedBuilder(
                  animation: _story,
                  builder: (context, _) => Stack(
                    children: [
                      Positioned.fill(
                        child: RepaintBoundary(
                          key: _cardKey,
                          child: _card(context, w),
                        ),
                      ),
                      // Hikoya chiziqlari.
                      Positioned(
                        left: 12,
                        right: 12,
                        top: gamTop(context, 54),
                        child: Row(
                          children: [
                            for (var i = 0; i < 5; i++) ...[
                              if (i > 0) const SizedBox(width: 4),
                              Expanded(
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(9),
                                  child: SizedBox(
                                    height: 3,
                                    child: LinearProgressIndicator(
                                      value: _part(i),
                                      backgroundColor: Colors.white.withValues(
                                        alpha: .35,
                                      ),
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      Positioned(
                        right: 8,
                        top: gamTop(context, 66) - 8,
                        child: AppIconButton(
                          icon: GamIcons.close,
                          iconSize: 22,
                          color: Colors.white,
                          tooltip: LocaleKeys.v2gam_close.tr(),
                          onPressed: () => Navigator.of(context).maybePop(),
                        ),
                      ),
                      Positioned(
                        left: 20,
                        right: 20,
                        bottom: gamBottom(context, 30),
                        child: Row(
                          children: [
                            Expanded(
                              child: Builder(
                                builder: (ctx) => GamPillButton(
                                  label: LocaleKeys.v2gam_share.tr(),
                                  icon: GamIcons.shareAlt,
                                  background: Colors.white,
                                  foreground: const Color(0xFF13264F),
                                  onPressed: () =>
                                      _share(ctx, w, withText: true),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Builder(
                              builder: (ctx) => Material(
                                color: Colors.white.withValues(alpha: .16),
                                shape: const CircleBorder(),
                                clipBehavior: Clip.antiAlias,
                                child: InkWell(
                                  onTap: () => _share(ctx, w, withText: false),
                                  child: SizedBox(
                                    width: 52,
                                    height: 52,
                                    child: Center(
                                      child: Semantics(
                                        label: LocaleKeys.v2gam_save.tr(),
                                        child: const AppIcon(
                                          GamIcons.download,
                                          size: 22,
                                          color: Colors.white,
                                        ),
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
      ),
    );
  }

  /// Ulashiladigan rasmning o'zi (boshqaruv elementlarisiz).
  Widget _card(BuildContext context, GamWrapped w) {
    final me = GamMe.of(context);
    final white = Colors.white;
    final tile = Colors.white.withValues(alpha: .12);
    Widget reveal(int i, Widget child) => Opacity(
      opacity: Curves.easeOut.transform(_part(i)),
      child: Transform.translate(
        offset: Offset(0, 12 * (1 - Curves.easeOut.transform(_part(i)))),
        child: child,
      ),
    );
    Widget stat(String v, String l) => Expanded(
      child: Column(
        children: [
          Text(
            v,
            style: gs(30, lh: 36, w: FontWeight.w800, c: white),
          ),
          Text(l, style: gs(12, c: white.withValues(alpha: .75))),
        ],
      ),
    );
    final cover = gamImage(w.longestBookCover);
    // Server `cards` da yo'q (qiymati 0) ko'rsatkichlar chiqmaydi.
    final statTiles = [
      if (w.shows('BOOKS'))
        stat('${w.booksFinished}', LocaleKeys.v2gam_unit_books.tr()),
      if (w.shows('PAGES'))
        stat(formatThousands(w.pages), LocaleKeys.v2gam_wrapped_pages.tr()),
      if (w.shows('HOURS'))
        stat('${w.hours}', LocaleKeys.v2gam_wrapped_hours.tr()),
    ];
    return DecoratedBox(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          // 165deg, #F08C14 140% da.
          begin: Alignment(-0.26, -1),
          end: Alignment(0.26, 1),
          colors: [Color(0xFF13264F), Color(0xFF2C55AA), Color(0xFF94725B)],
          stops: [0, .55, 1],
        ),
      ),
      child: Stack(
        children: [
          Positioned(
            left: 12,
            right: 60,
            top: gamTop(context, 66),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: Image.asset(GamAssets.appLogo, width: 28, height: 28),
                ),
                const SizedBox(width: 8),
                Text(
                  LocaleKeys.v2gam_wrapped_header.tr(
                    namedArgs: {'year': '${w.year}'},
                  ),
                  style: gs(14, w: FontWeight.w700, c: white),
                ),
              ],
            ),
          ),
          Positioned(
            right: -6,
            bottom: gamBottom(context, 100),
            child: reveal(
              4,
              Transform.rotate(
                angle: -0.14,
                child: Image.asset(
                  GamAssets.mascotFull,
                  width: 120,
                  height: 120,
                  fit: BoxFit.contain,
                ),
              ),
            ),
          ),
          Positioned(
            left: 24,
            right: 24,
            top: gamTop(context, 136),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                reveal(
                  0,
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        LocaleKeys.v2gam_wrapped_overline
                            .tr(namedArgs: {'name': me.greetingName})
                            .toUpperCase(),
                        style: gsOver(const Color(0xFFFBC539)),
                      ),
                      if (w.shows('TOP_PERCENT')) ...[
                        const SizedBox(height: 14),
                        Text(
                          LocaleKeys.v2gam_wrapped_headline.tr(
                            namedArgs: {'n': '${w.topPercent}'},
                          ),
                          style: gs(34, lh: 40, w: FontWeight.w800, c: white),
                        ),
                      ],
                    ],
                  ),
                ),
                if (statTiles.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  reveal(
                    1,
                    Container(
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      decoration: BoxDecoration(
                        color: tile,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Row(children: statTiles),
                    ),
                  ),
                ],
                if (w.shows('LONGEST_BOOK')) ...[
                  const SizedBox(height: 14),
                  reveal(
                    2,
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: tile,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Row(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(8),
                            child: Container(
                              width: 52,
                              height: 78,
                              color: tile,
                              child: cover == null
                                  ? null
                                  : Image(image: cover, fit: BoxFit.cover),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  LocaleKeys.v2gam_wrapped_longest_book.tr(),
                                  style: gs(
                                    12,
                                    c: white.withValues(alpha: .75),
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  w.longestBookTitle.of(context),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: gs(16, w: FontWeight.w700, c: white),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  // Server soatni butun beradi — 1 soatdan
                                  // kam bo'lsa "0 soat" o'rniga daqiqa (bor
                                  // bo'lsa), aks holda faqat kunlar.
                                  w.longestBookHours > 0
                                      ? LocaleKeys.v2gam_wrapped_book_meta.tr(
                                          namedArgs: {
                                            'hours': '${w.longestBookHours}',
                                            'days': '${w.longestBookDays}',
                                          },
                                        )
                                      : w.longestBookMinutes > 0
                                      ? LocaleKeys.v2gam_wrapped_book_meta_min
                                            .tr(
                                              namedArgs: {
                                                'minutes':
                                                    '${w.longestBookMinutes}',
                                                'days': '${w.longestBookDays}',
                                              },
                                            )
                                      : LocaleKeys.v2gam_days.plural(
                                          w.longestBookDays,
                                        ),
                                  style: gs(
                                    13,
                                    c: white.withValues(alpha: .85),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
                if (w.shows('FAVORITE_CATEGORY') ||
                    w.shows('LONGEST_STREAK')) ...[
                  const SizedBox(height: 14),
                  reveal(
                    3,
                    Row(
                      children: [
                        if (w.shows('FAVORITE_CATEGORY'))
                          Expanded(
                            child: _smallTile(
                              tile,
                              LocaleKeys.v2gam_wrapped_genre.tr(),
                              Text(
                                w.favoriteCategory.of(context),
                                style: gs(16, w: FontWeight.w700, c: white),
                              ),
                            ),
                          ),
                        if (w.shows('FAVORITE_CATEGORY') &&
                            w.shows('LONGEST_STREAK'))
                          const SizedBox(width: 10),
                        if (w.shows('LONGEST_STREAK'))
                          Expanded(
                            child: _smallTile(
                              tile,
                              LocaleKeys.v2gam_wrapped_streak.tr(),
                              Row(
                                children: [
                                  const AppIcon(
                                    AppIcons.flame,
                                    size: 16,
                                    color: Color(0xFFFBC539),
                                  ),
                                  const SizedBox(width: 4),
                                  Text(
                                    LocaleKeys.v2gam_days.plural(
                                      w.longestStreak,
                                    ),
                                    style: gs(16, w: FontWeight.w700, c: white),
                                  ),
                                ],
                              ),
                            ),
                          ),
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

  Widget _smallTile(Color bg, String label, Widget value) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: bg,
      borderRadius: BorderRadius.circular(18),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: gs(12, c: Colors.white.withValues(alpha: .75))),
        const SizedBox(height: 2),
        value,
      ],
    ),
  );
}
