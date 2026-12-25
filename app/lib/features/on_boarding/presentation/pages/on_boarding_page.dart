import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../injection_container.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../../../main/presentation/widgets/v2_kit.dart';

/// Birinchi ochilish — v2 uslubida 3 ta slayd.
///
/// Har slayd: rangli "hero" karta (maskot + ilovadagi haqiqiy UI bo'laklari)
/// va chapga tekislangan sarlavha. Harakat faqat barmoq bilan boshqariladi
/// (PageView ofseti) — taymer yo'q, istalgan payt to'xtatib/qaytarish mumkin.
class OnBoardingPage extends StatefulWidget {
  const OnBoardingPage({super.key});

  @override
  State<OnBoardingPage> createState() => _OnBoardingPageState();
}

enum _Tone { primary, accent, success }

enum _Props { search, formats, goal }

class _Slide {
  const _Slide({
    required this.title,
    required this.subtitle,
    required this.image,
    required this.tone,
    required this.props,
  });

  final String title;
  final String subtitle;
  final String image;
  final _Tone tone;
  final _Props props;
}

const List<_Slide> _slides = [
  _Slide(
    title: LocaleKeys.onBoarding_title_1,
    subtitle: LocaleKeys.onBoarding_subtitle_1,
    image: 'assets/images/v2/mascot_full.png',
    tone: _Tone.primary,
    props: _Props.search,
  ),
  _Slide(
    title: LocaleKeys.onBoarding_title_2,
    subtitle: LocaleKeys.onBoarding_subtitle_2,
    image: 'assets/images/mascots/mascot3.png',
    tone: _Tone.accent,
    props: _Props.formats,
  ),
  _Slide(
    title: LocaleKeys.onBoarding_title_3,
    subtitle: LocaleKeys.onBoarding_subtitle_3,
    image: 'assets/images/mascots/mascot4.png',
    tone: _Tone.success,
    props: _Props.goal,
  ),
];

/// iOS uslubidagi "drawer" egri chizig'i — tez boshlanib, yumshoq to'xtaydi.
const Curve _kEase = Cubic(0.32, 0.72, 0, 1);

class _OnBoardingPageState extends State<OnBoardingPage> {
  final PageController _pageController = PageController();

  /// Joriy sahifa — o'zgarganda faqat nuqtalar, tugma va "o'tkazib yuborish"
  /// qayta quriladi.
  final ValueNotifier<int> _index = ValueNotifier(0);

  bool _leaving = false;

  bool get _isLast => _index.value == _slides.length - 1;

  @override
  void dispose() {
    _index.dispose();
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _finish() async {
    if (_leaving) return;
    _leaving = true;
    await sl<AuthHiveService>().saveOnboardingSeen();
    if (mounted) context.go(AppRoutes.signUp);
  }

  void _next() {
    if (_isLast) {
      _finish();
      return;
    }
    final reduce = MediaQuery.disableAnimationsOf(context);
    if (reduce) {
      _pageController.jumpToPage(_index.value + 1);
    } else {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 420),
        curve: _kEase,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: c.isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: c.bg,
        body: SafeArea(
          child: ResponsiveCenter(
            maxWidth: 520,
            child: Column(
              children: [
                _TopBar(index: _index, onSkip: _finish),
                Expanded(
                  child: PageView.builder(
                    controller: _pageController,
                    onPageChanged: (i) => _index.value = i,
                    itemCount: _slides.length,
                    itemBuilder: (context, i) => _SlideView(
                      slide: _slides[i],
                      index: i,
                      controller: _pageController,
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                  child: ValueListenableBuilder<int>(
                    valueListenable: _index,
                    builder: (context, i, _) => Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        _Dots(count: _slides.length, index: i),
                        const SizedBox(height: 20),
                        AppButton(
                          label: i == _slides.length - 1
                              ? LocaleKeys.onBoarding_get_started_btn.tr()
                              : LocaleKeys.onBoarding_continue_btn.tr(),
                          onPressed: _next,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ── Yuqori panel: brend + "O'tkazib yuborish" ──────────────────────────────

class _TopBar extends StatelessWidget {
  const _TopBar({required this.index, required this.onSkip});

  final ValueListenable<int> index;
  final VoidCallback onSkip;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return SizedBox(
      height: 60,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 8, 0),
        child: Row(
          children: [
            ExcludeSemantics(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(9),
                child: Image.asset(
                  'assets/images/v2/app_logo.png',
                  width: 32,
                  height: 32,
                  cacheWidth: 96,
                ),
              ),
            ),
            const SizedBox(width: 10),
            // Tor ekranda (≈320) nom va "O'tkazib yuborish" sig'maydi —
            // logotip yetarli, nom so'nib qisqaradi.
            Expanded(
              child: Text(
                'Falaq Nashr',
                maxLines: 1,
                softWrap: false,
                overflow: TextOverflow.fade,
                style: v2Text(17, 22, weight: FontWeight.w800, color: c.ink),
              ),
            ),
            // Oxirgi slaydda "O'tkazib yuborish" kerak emas — asosiy tugma
            // o'zi "Boshlash". Joy saqlanadi, sarlavha sakramaydi.
            ValueListenableBuilder<int>(
              valueListenable: index,
              builder: (context, i, child) {
                final last = i == _slides.length - 1;
                return IgnorePointer(
                  ignoring: last,
                  child: AnimatedOpacity(
                    opacity: last ? 0 : 1,
                    duration: const Duration(milliseconds: 160),
                    curve: Curves.easeOut,
                    child: ExcludeSemantics(excluding: last, child: child),
                  ),
                );
              },
              child: AppButton.ghost(
                label: LocaleKeys.onBoarding_skip.tr(),
                onPressed: onSkip,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Sahifa nuqtalari ───────────────────────────────────────────────────────

class _Dots extends StatelessWidget {
  const _Dots({required this.count, required this.index});

  final int count;
  final int index;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      label: '${index + 1} / $count',
      child: ExcludeSemantics(
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            for (var i = 0; i < count; i++)
              AnimatedContainer(
                duration: const Duration(milliseconds: 220),
                curve: Curves.easeOut,
                width: i == index ? 24 : 8,
                height: 8,
                margin: const EdgeInsets.symmetric(horizontal: 3),
                decoration: BoxDecoration(
                  color: i == index ? c.primary : c.track,
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

// ── Bitta slayd ────────────────────────────────────────────────────────────

class _SlideView extends StatelessWidget {
  const _SlideView({
    required this.slide,
    required this.index,
    required this.controller,
  });

  final _Slide slide;
  final int index;
  final PageController controller;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          slide.title.tr(),
          style: v2Text(
            28,
            34,
            weight: FontWeight.w800,
            letterSpacing: -0.56,
            color: c.ink,
          ),
        ),
        const SizedBox(height: 10),
        Text(
          slide.subtitle.tr(),
          style: v2Text(16, 24, color: c.inkSoft),
        ),
      ],
    );

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: LayoutBuilder(
        builder: (context, box) {
          // Past ekran (gorizontal telefon, katta shrift) — rasmsiz, faqat
          // matn; aks holda karta matnni siqib, overflow beradi.
          if (box.maxHeight < 340) {
            return SingleChildScrollView(
              padding: const EdgeInsets.only(top: 8),
              child: Align(alignment: Alignment.topLeft, child: text),
            );
          }
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: _Hero(slide: slide, index: index, controller: controller),
              ),
              const SizedBox(height: 24),
              // Matn bloki bir xil balandlikdan boshlanadi — slaydlar orasida
              // karta o'lchami sakramaydi.
              ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 128),
                child: Align(alignment: Alignment.topLeft, child: text),
              ),
              const SizedBox(height: 16),
            ],
          );
        },
      ),
    );
  }
}

class _Hero extends StatelessWidget {
  const _Hero({
    required this.slide,
    required this.index,
    required this.controller,
  });

  final _Slide slide;
  final int index;
  final PageController controller;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final (bg, glow) = switch (slide.tone) {
      _Tone.primary => (c.primarySoft, c.primaryMuted),
      _Tone.accent => (c.accentSoft, c.gold),
      _Tone.success => (c.successSoft, c.success),
    };
    final reduce = MediaQuery.disableAnimationsOf(context);

    return LayoutBuilder(
      builder: (context, box) {
        final w = box.maxWidth;
        final h = box.maxHeight;
        final disc = math.min(w * 0.82, h * 0.86);

        return AnimatedBuilder(
          animation: controller,
          builder: (context, _) {
            // Bu slayd joriy holatdan qancha uzoqda: 0 — markazda, ±1 — chetda.
            var delta = 0.0;
            if (!reduce &&
                controller.hasClients &&
                controller.position.hasContentDimensions) {
              delta = ((controller.page ?? 0) - index).clamp(-1.0, 1.0);
            }
            final away = delta.abs();

            return ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.hero),
              child: ColoredBox(
                color: bg,
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    // Orqadagi yumshoq doira — maskotni ajratib turadi.
                    Positioned(
                      left: (w - disc) / 2,
                      top: h - disc * 0.92,
                      width: disc,
                      height: disc,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: glow.withValues(alpha: c.isDark ? 0.22 : 0.45),
                        ),
                      ),
                    ),
                    // Maskot sahifadan sekinroq suriladi (parallaks) — chuqurlik.
                    // Kichik ekranda ham qidiruv chipi (16+44) boshni yopmasin.
                    Positioned.fill(
                      top: slide.props == _Props.search
                          ? math.max(h * 0.16, 76)
                          : h * 0.16,
                      left: 24,
                      right: 24,
                      child: Transform.translate(
                        offset: Offset(delta * w * 0.28, 0),
                        child: Align(
                          alignment: Alignment.bottomCenter,
                          child: Image.asset(
                            slide.image,
                            fit: BoxFit.contain,
                            cacheHeight:
                                (h * MediaQuery.devicePixelRatioOf(context))
                                    .round(),
                            excludeFromSemantics: true,
                          ),
                        ),
                      ),
                    ),
                    // Ilovadagi haqiqiy UI bo'laklari: markazga kelganda
                    // ko'tarilib paydo bo'ladi, chetga ketganda so'nadi.
                    ..._props(context, w, h, away),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  List<Widget> _props(BuildContext context, double w, double h, double away) {
    Widget float(Widget child, {double lag = 0}) {
      final t = (1 - (away * 1.6 + lag * away)).clamp(0.0, 1.0);
      return Opacity(
        opacity: t,
        child: Transform.translate(
          offset: Offset(0, (1 - t) * 14),
          child: child,
        ),
      );
    }

    switch (slide.props) {
      case _Props.search:
        return [
          Positioned(
            left: 16,
            right: 16,
            top: 16,
            child: float(
              _Pill(
                icon: AppIcons.search,
                label: LocaleKeys.v2home_search_hint.tr(),
                muted: true,
              ),
            ),
          ),
        ];
      case _Props.formats:
        return [
          Positioned(
            left: 16,
            top: 16,
            child: float(
              _Pill(
                icon: AppIcons.book,
                label: LocaleKeys.v2home_tab_books.tr(),
              ),
            ),
          ),
          Positioned(
            right: 16,
            top: 66,
            child: float(
              _Pill(
                icon: AppIcons.headphones,
                label: LocaleKeys.v2home_tab_audio.tr(),
                selected: true,
              ),
              lag: 0.6,
            ),
          ),
        ];
      case _Props.goal:
        return [
          Positioned(
            left: 16,
            top: 16,
            child: float(
              _Pill(
                icon: AppIcons.flame,
                iconColor: context.c.accent,
                label: LocaleKeys.v2home_streak_days.tr(args: ['7']),
              ),
            ),
          ),
          Positioned(
            right: 16,
            top: 66,
            child: float(
              const _Pill(leading: AcornIcon(size: 18), label: '+10'),
              lag: 0.6,
            ),
          ),
        ];
    }
  }
}

/// Hero ustidagi suzuvchi "chip" — ilovadagi pill'larning nusxasi.
class _Pill extends StatelessWidget {
  const _Pill({
    required this.label,
    this.icon,
    this.leading,
    this.iconColor,
    this.selected = false,
    this.muted = false,
  });

  final String label;
  final AppIconData? icon;
  final Widget? leading;
  final Color? iconColor;
  final bool selected;
  final bool muted;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = selected ? c.onPrimary : (muted ? c.inkMuted : c.ink);
    return ExcludeSemantics(
      child: Container(
        height: 44,
        padding: const EdgeInsets.symmetric(horizontal: 14),
        decoration: BoxDecoration(
          color: selected ? c.primaryStrong : c.surface,
          borderRadius: BorderRadius.circular(AppRadius.pill),
          border: c.isDark ? Border.all(color: c.outline) : null,
          boxShadow: AppShadows.float(c.isDark),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (leading != null)
              leading!
            else if (icon != null)
              AppIcon(
                icon!,
                size: 18,
                color: selected ? c.onPrimary : (iconColor ?? c.inkSoft),
              ),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: v2Text(
                  14,
                  18,
                  weight: muted ? FontWeight.w500 : FontWeight.w700,
                  color: fg,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
