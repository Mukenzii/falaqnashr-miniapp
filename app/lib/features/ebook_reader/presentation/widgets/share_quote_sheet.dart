import 'dart:io';
import 'dart:ui' as ui;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../core/widgets/book_cover.dart';
import '../v2_icons.dart';
import 'highlight_actions_sheet.dart';
import 'reader_atoms.dart';
import 'reader_theme.dart';

/// V2ShareQuote — iqtibosni rasm-karta qilib ulashish: fon tanlash,
/// Telegram · Stories · Saqlash · Nusxa. Karta [RepaintBoundary] orqali PNG
/// bo'ladi va tizim ulashish oynasi bilan yuboriladi.
Future<void> showShareQuoteSheet(
  BuildContext context, {
  required ReaderPalette palette,
  required String quote,
  required String bookTitle,
  required String author,
  required String caption,
  required VoidCallback onCopy,
  String? coverUrl,
}) {
  return showReaderSheet<void>(
    context,
    palette: palette,
    builder: (_) => _ShareQuoteSheet(
      quote: quote,
      bookTitle: bookTitle,
      author: author,
      caption: caption,
      coverUrl: coverUrl,
      onCopy: onCopy,
    ),
  );
}

@immutable
class _CardStyle {
  const _CardStyle(this.bg, this.fg, this.mark, this.blob);

  final Color bg;
  final Color fg;
  final Color mark;
  final Color blob;
}

/// Dizayndagi 4 fon. Navy — dizayndan 1:1; qolganlari uchun matn/belgi
/// ranglari kontrast bo'yicha tanlangan.
const _styles = [
  _CardStyle(
    Color(0xFF13264F),
    Color(0xFFF2F4F7),
    Color(0xFFF6A23A),
    Color(0x2EF08C14),
  ),
  _CardStyle(
    Color(0xFFFAF6E8),
    Color(0xFF4A3C31),
    Color(0xFFF08C14),
    Color(0x24F08C14),
  ),
  _CardStyle(
    Color(0xFFF08C14),
    Color(0xFFFFFFFF),
    Color(0xFF13264F),
    Color(0x2EFFFFFF),
  ),
  _CardStyle(
    Color(0xFF2E7D5B),
    Color(0xFFFFFFFF),
    Color(0xFFFBC539),
    Color(0x2EFBC539),
  ),
];

class _ShareQuoteSheet extends StatefulWidget {
  const _ShareQuoteSheet({
    required this.quote,
    required this.bookTitle,
    required this.author,
    required this.caption,
    required this.coverUrl,
    required this.onCopy,
  });

  final String quote;
  final String bookTitle;
  final String author;
  final String caption;
  final String? coverUrl;
  final VoidCallback onCopy;

  @override
  State<_ShareQuoteSheet> createState() => _ShareQuoteSheetState();
}

class _ShareQuoteSheetState extends State<_ShareQuoteSheet> {
  final GlobalKey _cardKey = GlobalKey();
  int _style = 0;
  bool _busy = false;

  Future<XFile?> _renderCard() async {
    final boundary =
        _cardKey.currentContext?.findRenderObject() as RenderRepaintBoundary?;
    if (boundary == null) return null;
    final image = await boundary.toImage(pixelRatio: 3);
    final data = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    if (data == null) return null;
    // Web build has no file system: hand the picture over from memory.
    if (kIsWeb) {
      return XFile.fromData(
        data.buffer.asUint8List(),
        mimeType: 'image/png',
        name: 'falaq_iqtibos.png',
      );
    }
    final dir = await getTemporaryDirectory();
    final file = File(
      '${dir.path}/falaq_iqtibos_${DateTime.now().millisecondsSinceEpoch}.png',
    );
    await file.writeAsBytes(data.buffer.asUint8List(), flush: true);
    return XFile(file.path, mimeType: 'image/png');
  }

  /// Rasmni tizim oynasi orqali ulashadi; [withCaption] — iqtibos matni va
  /// kitob havolasi ham (Telegram), Stories/Saqlash — faqat rasm.
  Future<void> _shareImage({required bool withCaption}) async {
    if (_busy) return;
    setState(() => _busy = true);
    final box = context.findRenderObject() as RenderBox?;
    try {
      final file = await _renderCard();
      if (file == null) throw StateError('card not ready');
      await SharePlus.instance.share(
        ShareParams(
          files: [file],
          text: withCaption ? widget.caption : null,
          sharePositionOrigin: box != null
              ? box.localToGlobal(Offset.zero) & box.size
              : null,
        ),
      );
    } catch (_) {
      if (mounted) {
        AppToast.showError(
          context,
          message: LocaleKeys.v2reader_share_failed.tr(),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return ReaderSheetFrame(
      gap: 14,
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    LocaleKeys.v2reader_share_title.tr(),
                    style: TextStyle(
                      fontFamily: 'Inter',
                      fontSize: 18,
                      height: 24 / 18,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                ),
                ReaderIconButton(
                  icon: ReaderIcons.close,
                  color: c.ink,
                  iconSize: 22,
                  tooltip: LocaleKeys.v2reader_close.tr(),
                  onTap: () => Navigator.of(context).pop(),
                ),
              ],
            ),
            const SizedBox(height: 14),
            Center(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(20),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x40000000),
                      blurRadius: 40,
                      offset: Offset(0, 18),
                    ),
                  ],
                ),
                child: RepaintBoundary(
                  key: _cardKey,
                  child: _QuoteCard(
                    style: _styles[_style],
                    quote: widget.quote,
                    bookTitle: widget.bookTitle,
                    author: widget.author,
                    coverUrl: widget.coverUrl,
                    brand: LocaleKeys.v2reader_brand.tr(),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Semantics(
              label: LocaleKeys.v2reader_background.tr(),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var i = 0; i < _styles.length; i++) ...[
                    if (i > 0) const SizedBox(width: 12),
                    _Swatch(
                      color: _styles[i].bg,
                      selected: i == _style,
                      bordered: i == 1,
                      onTap: () => setState(() => _style = i),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 14),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _ShareAction(
                  icon: ReaderIcons.shareUp,
                  label: LocaleKeys.v2reader_telegram.tr(),
                  onTap: () => _shareImage(withCaption: true),
                ),
                const SizedBox(width: 6),
                _ShareAction(
                  icon: ReaderIcons.stories,
                  label: LocaleKeys.v2reader_stories.tr(),
                  onTap: () => _shareImage(withCaption: false),
                ),
                const SizedBox(width: 6),
                _ShareAction(
                  icon: ReaderIcons.save,
                  label: LocaleKeys.v2reader_save_image.tr(),
                  onTap: () => _shareImage(withCaption: false),
                ),
                const SizedBox(width: 6),
                _ShareAction(
                  icon: ReaderIcons.copyAlt,
                  label: LocaleKeys.v2reader_copy.tr(),
                  onTap: () {
                    Navigator.of(context).pop();
                    widget.onCopy();
                  },
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// 246×328 karta: “ belgisi, iqtibos (sig'magunicha kichrayadi), muqova +
/// nom + muallif, "FALAQ NASHR".
class _QuoteCard extends StatelessWidget {
  const _QuoteCard({
    required this.style,
    required this.quote,
    required this.bookTitle,
    required this.author,
    required this.coverUrl,
    required this.brand,
  });

  final _CardStyle style;
  final String quote;
  final String bookTitle;
  final String author;
  final String? coverUrl;
  final String brand;

  static const double _w = 246;
  static const double _h = 328;

  /// Iqtibos maydoniga sig'adigan eng katta shrift (19 dan 12 gacha).
  static double _fitFontSize(String text, double width, double height) {
    for (var size = 19.0; size > 12; size -= 1) {
      final tp = TextPainter(
        text: TextSpan(
          text: text,
          style: TextStyle(
            fontFamily: 'Tinos',
            fontSize: size,
            height: 27 / 19,
          ),
        ),
        textDirection: ui.TextDirection.ltr,
        textScaler: TextScaler.noScaling,
      )..layout(maxWidth: width);
      final fits = tp.height <= height;
      tp.dispose();
      if (fits) return size;
    }
    return 12;
  }

  @override
  Widget build(BuildContext context) {
    final s = style;
    return ClipRRect(
      borderRadius: BorderRadius.circular(20),
      child: Container(
        width: _w,
        height: _h,
        color: s.bg,
        child: Stack(
          children: [
            Positioned(
              right: -30,
              top: -30,
              width: 120,
              height: 120,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: s.blob,
                  shape: BoxShape.circle,
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(22, 24, 22, 18),
              child: MediaQuery.withNoTextScaling(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    SizedBox(
                      height: 28,
                      child: OverflowBox(
                        alignment: Alignment.topLeft,
                        maxHeight: 48,
                        child: Text(
                          '“',
                          style: TextStyle(
                            fontFamily: 'Tinos',
                            fontSize: 56,
                            height: 32 / 56,
                            color: s.mark,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Expanded(
                      child: LayoutBuilder(
                        builder: (context, c) {
                          final size = _fitFontSize(
                            quote,
                            c.maxWidth,
                            c.maxHeight,
                          );
                          return Text(
                            quote,
                            overflow: TextOverflow.fade,
                            style: TextStyle(
                              fontFamily: 'Tinos',
                              fontSize: size,
                              height: 27 / 19,
                              color: s.fg,
                            ),
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(4),
                          child: SizedBox(
                            width: 30,
                            height: 45,
                            child: coverUrl != null && coverUrl!.isNotEmpty
                                ? BookCover(
                                    source: coverUrl!,
                                    width: 30,
                                    height: 45,
                                    radius: 0,
                                  )
                                : ColoredBox(
                                    color: s.fg.withValues(alpha: 0.15),
                                  ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                bookTitle,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontFamily: 'Inter',
                                  fontSize: 12,
                                  height: 15 / 12,
                                  fontWeight: FontWeight.w700,
                                  color: s.fg,
                                ),
                              ),
                              if (author.isNotEmpty)
                                Text(
                                  author,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontFamily: 'Inter',
                                    fontSize: 11,
                                    height: 14 / 11,
                                    color: s.fg.withValues(alpha: 0.7),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Opacity(
                      opacity: 0.75,
                      child: Row(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(4),
                            child: Image.asset(
                              'assets/images/app_icon.png',
                              width: 16,
                              height: 16,
                              cacheWidth: 64,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            brand,
                            style: TextStyle(
                              fontFamily: 'Inter',
                              fontSize: 10,
                              height: 12 / 10,
                              letterSpacing: 0.6,
                              fontWeight: FontWeight.w700,
                              color: s.fg,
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
        ),
      ),
    );
  }
}

class _Swatch extends StatelessWidget {
  const _Swatch({
    required this.color,
    required this.selected,
    required this.bordered,
    required this.onTap,
  });

  final Color color;
  final bool selected;
  final bool bordered;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      button: true,
      selected: selected,
      inMutuallyExclusiveGroup: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(4),
          child: Container(
            width: 32,
            height: 32,
            decoration: BoxDecoration(
              color: color,
              shape: BoxShape.circle,
              border: bordered && !selected
                  ? Border.all(color: c.border)
                  : null,
              boxShadow: selected
                  ? [
                      BoxShadow(color: c.primary, spreadRadius: 4),
                      BoxShadow(color: c.surface, spreadRadius: 2),
                    ]
                  : const [],
            ),
          ),
        ),
      ),
    );
  }
}

class _ShareAction extends StatelessWidget {
  const _ShareAction({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final AppIconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Expanded(
      child: Semantics(
        button: true,
        label: label,
        excludeSemantics: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: onTap,
          child: Column(
            children: [
              Material(
                color: c.surfaceSunken,
                shape: const CircleBorder(),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: onTap,
                  child: SizedBox(
                    width: 52,
                    height: 52,
                    child: Center(child: AppIcon(icon, size: 22, color: c.ink)),
                  ),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 12,
                  height: 16 / 12,
                  fontWeight: FontWeight.w600,
                  color: c.ink,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
