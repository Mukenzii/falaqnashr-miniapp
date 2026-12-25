import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/banner_model.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../catalog/domain/usecases/books_usecases.dart';
import '../v2_icons.dart';
import 'v2_kit.dart';

/// V2Banner karuseli: 326×164 kartalar (gap 12, keyingisi chetdan ko'rinadi)
/// + nuqtalar. `GET /banners`: overline — `eyebrow` (bo'lmasa `subtitle`),
/// CTA matni — `ctaLabel` (bo'lmasa kitob formatidan), fon —
/// `backgroundColor`; BOOK / BOOK_LISTEN bannerda muqova va CTA kitobning
/// o'zidan (`GET /books/:id`) olinadi.
class PromoBannerCarousel extends StatefulWidget {
  const PromoBannerCarousel({
    super.key,
    required this.banners,
    required this.onTap,
  });

  final List<BannerModel> banners;
  final ValueChanged<BannerModel> onTap;

  @override
  State<PromoBannerCarousel> createState() => _PromoBannerCarouselState();
}

class _PromoBannerCarouselState extends State<PromoBannerCarousel> {
  static const double _cardWidth = 326;
  static const double _gap = 12;
  static const double _height = 164;

  PageController? _controller;
  double? _fraction;
  /// Joriy sahifa — faqat nuqtalar tinglaydi (surilganda karusel va
  /// kartalar qayta qurilmaydi).
  final ValueNotifier<int> _index = ValueNotifier(0);

  @override
  void dispose() {
    _controller?.dispose();
    _index.dispose();
    super.dispose();
  }

  PageController _controllerFor(double viewport) {
    final f = math.min(1.0, (_cardWidth + _gap) / viewport);
    if (_controller == null || _fraction != f) {
      final old = _controller;
      _controller = PageController(viewportFraction: f, initialPage: _index.value);
      _fraction = f;
      if (old != null) {
        WidgetsBinding.instance.addPostFrameCallback((_) => old.dispose());
      }
    }
    return _controller!;
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final banners = widget.banners;
    return Semantics(
      container: true,
      label: LocaleKeys.v2home_promos_a11y.tr(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          LayoutBuilder(
            builder: (context, cons) {
              final viewport = cons.maxWidth - 20;
              final controller = _controllerFor(viewport);
              return Padding(
                padding: const EdgeInsets.only(left: 20),
                child: SizedBox(
                  height: _height,
                  child: PageView.builder(
                    controller: controller,
                    padEnds: false,
                    clipBehavior: Clip.none,
                    itemCount: banners.length,
                    onPageChanged: (i) => _index.value = i,
                    itemBuilder: (context, i) => Padding(
                      padding: const EdgeInsets.only(right: _gap),
                      child: _BannerCard(
                        banner: banners[i],
                        onTap: () => widget.onTap(banners[i]),
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
          if (banners.length > 1) ...[
            const SizedBox(height: 12),
            ExcludeSemantics(
              child: ValueListenableBuilder<int>(
                valueListenable: _index,
                builder: (context, index, _) => Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    for (var i = 0; i < banners.length; i++) ...[
                      if (i > 0) const SizedBox(width: 6),
                      AnimatedContainer(
                        duration: AppMotion.base,
                        curve: Curves.easeOutCubic,
                        width: i == index ? 20 : 6,
                        height: 6,
                        decoration: BoxDecoration(
                          color: i == index ? c.primary : c.divider,
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _BannerCard extends StatefulWidget {
  const _BannerCard({required this.banner, required this.onTap});

  final BannerModel banner;
  final VoidCallback onTap;

  @override
  State<_BannerCard> createState() => _BannerCardState();
}

class _BannerCardState extends State<_BannerCard> {
  CatalogBookModel? _book;

  bool get _isBook => widget.banner.isBookTarget;

  /// `#RRGGBB` → rang (noto'g'ri qiymat — `null`).
  static Color? _parseHex(String? hex) {
    final h = hex?.trim().replaceFirst('#', '') ?? '';
    if (h.length != 6) return null;
    final v = int.tryParse(h, radix: 16);
    return v == null ? null : Color(0xFF000000 | v);
  }

  @override
  void initState() {
    super.initState();
    _resolveBook();
  }

  @override
  void didUpdateWidget(covariant _BannerCard old) {
    super.didUpdateWidget(old);
    if (old.banner.targetBookId != widget.banner.targetBookId) {
      _book = null;
      _resolveBook();
    }
  }

  Future<void> _resolveBook() async {
    if (!_isBook) return;
    final res = await sl<GetBookUseCase>()(widget.banner.targetBookId!);
    if (!mounted) return;
    res.fold((_) {}, (book) => setState(() => _book = book));
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final lang = apiLangFromLocale(context.locale);
    final b = widget.banner;
    final isBook = _isBook;

    // Admin fon rangi (PLAN_PROMO va b.) — matn rangi yorqinlikka qarab.
    final custom = _parseHex(b.backgroundColor);
    final dark = custom == null
        ? isBook
        : ThemeData.estimateBrightnessForColor(custom) == Brightness.dark;
    final bg = custom ?? (isBook ? c.hero : c.accentSoft);
    final overColor = custom == null
        ? (isBook ? V2Literal.heroAccent : c.accentStrong)
        : (dark ? V2Literal.heroAccent : c.accentStrong);
    final titleColor = dark ? V2Literal.heroInk : c.ink;

    final over = (b.eyebrow ?? b.subtitle)?.localize(lang).trim() ?? '';
    final title = b.title.localize(lang).trim();
    final cover = (_book?.coverUrl?.isNotEmpty ?? false)
        ? _book!.coverUrl
        : b.imageUrl;
    final hasImage = cover != null && cover.isNotEmpty;

    // CTA faqat kitob banneri uchun: audio bo'lsa "Tinglash", e-kitob —
    // "O'qish", aniqlanmaguncha — "Ko'rish".
    final book = _book;
    final listen = b.targetType == BannerTargetType.bookListen;
    var (String ctaLabel, AppIconData? ctaIcon) = book == null
        ? (listen
              ? (LocaleKeys.v2home_banner_cta_listen.tr(), HomeIcons.playAlt)
              : (LocaleKeys.v2home_banner_cta_view.tr(), null))
        : (listen || book.hasAudio)
        ? (LocaleKeys.v2home_banner_cta_listen.tr(), HomeIcons.playAlt)
        : (LocaleKeys.v2home_banner_cta_read.tr(), AppIcons.book);
    final customCta = b.ctaLabel?.localize(lang).trim() ?? '';
    if (customCta.isNotEmpty) ctaLabel = customCta;

    return Material(
      color: bg,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: widget.onTap,
        child: Stack(
          children: [
            if (hasImage)
              Positioned(
                right: 20,
                top: 22,
                child: Transform.rotate(
                  angle: 6 * math.pi / 180,
                  child: Container(
                    width: 96,
                    height: 144,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(8),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x59000000),
                          blurRadius: 24,
                          offset: Offset(0, 12),
                        ),
                      ],
                    ),
                    child: V2Cover(
                      url: cover,
                      width: 96,
                      height: 144,
                      radius: 8,
                      shadow: false,
                    ),
                  ),
                ),
              ),
            Positioned.fill(
              child: Padding(
                padding: EdgeInsets.fromLTRB(18, 18, hasImage ? 140 : 18, 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (over.isNotEmpty) ...[
                      Text(
                        over.toUpperCase(),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: v2Text(
                          11,
                          14,
                          weight: FontWeight.w700,
                          letterSpacing: .55,
                          color: overColor,
                        ),
                      ),
                      const SizedBox(height: 6),
                    ],
                    Text(
                      title,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: v2Text(
                        18,
                        23,
                        weight: FontWeight.w700,
                        color: titleColor,
                      ),
                    ),
                    if (isBook) ...[
                      const Spacer(),
                      IgnorePointer(
                        child: V2PillButton(
                          label: ctaLabel,
                          icon: ctaIcon,
                          iconSize: 14,
                          onTap: () {},
                          minHeight: 36,
                          background: Colors.white,
                          foreground: V2Literal.heroIcon,
                          textStyle: v2Text(
                            14,
                            v2Normal(14),
                            weight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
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
