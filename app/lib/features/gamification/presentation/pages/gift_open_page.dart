import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../v2_icons.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';

/// V2Gift (GiftOpen.dc.html) — quti: 1 · yopiq (tebranadi) → bosilganda
/// 2 · ochilmoqda (qopqoq uchadi, nur, 850ms) → 3 · sovg'a (konfetti +
/// natija kartasi). [giftId] berilmasa — birinchi tayyor quti.
class GiftOpenPage extends StatefulWidget {
  const GiftOpenPage({super.key, this.giftId});

  final String? giftId;

  @override
  State<GiftOpenPage> createState() => _GiftOpenPageState();
}

class _GiftOpenPageState extends State<GiftOpenPage>
    with TickerProviderStateMixin {
  final _repo = GamificationRepository.instance;
  GamGift? _gift;
  GamGiftResult? _result;
  int _stage = 0;

  /// Sovg'a ro'yxati o'qildi (yuklanayotganda "sovg'a yo'q" miltillamasin).
  bool _loaded = false;

  late final AnimationController _wiggle = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1600),
  )..repeat();
  late final AnimationController _glow = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 2),
  )..repeat(reverse: true);
  late final AnimationController _open = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  );

  /// Nur shaffofligi — har build'da yangi CurvedAnimation yaratilmasin
  /// (har biri _glow'ga tinglovchi qo'shadi).
  late final CurvedAnimation _glowCurve = CurvedAnimation(
    parent: _glow,
    curve: Curves.easeInOut,
  );
  late final Animation<double> _glowOpacity = Tween<double>(
    begin: .55,
    end: .9,
  ).animate(_glowCurve);

  @override
  void initState() {
    super.initState();
    // Mock'da javob sinxron keladi — initState ichida setState chaqirilmaydi.
    var sync = true;
    _repo
        .fetchGift(widget.giftId)
        .then((g) {
          if (sync) {
            _gift = g;
            _loaded = true;
          } else if (mounted) {
            setState(() {
              _gift = g;
              _loaded = true;
            });
          }
        })
        .catchError((Object e) {
          // Tarmoq xatosi — "sovg'a yo'q" emas, xato xabari.
          if (!mounted) return;
          setState(() => _loaded = true);
          gamShowError(context, e);
        });
    sync = false;
  }

  @override
  void dispose() {
    _glowCurve.dispose();
    _wiggle.dispose();
    _glow.dispose();
    _open.dispose();
    super.dispose();
  }

  Future<void> _tapBox() async {
    final gift = _gift;
    if (_stage != 0 || gift == null) return;
    setState(() => _stage = 1);
    // Quti endi ko'rinmaydi — tebranish tikerini to'xtatamiz.
    _wiggle.stop();
    _open.forward();
    final List<Object?> results;
    try {
      results = await Future.wait([
        _repo.openGift(gift.giftId),
        Future<void>.delayed(const Duration(milliseconds: 850)),
      ]);
    } catch (e) {
      if (!mounted) return;
      gamShowError(context, e);
      // Quti yopiq holatiga qaytadi — qayta urinish mumkin.
      _open.reset();
      _wiggle.repeat();
      setState(() => _stage = 0);
      return;
    }
    if (!mounted) return;
    setState(() {
      _result = results.first as GamGiftResult;
      _stage = 2;
    });
  }

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final sx = size.width / 390;
    // Dizayn kadri 844px: quti markazi ~ 400px.
    final boxTop = gamTop(context, 300).clamp(0.0, size.height - 380);
    final me = GamMe.of(context);
    const ink = Color(0xFFF2F4F7);
    return GamStatusBar(
      lightIcons: true,
      child: Scaffold(
        backgroundColor: const Color(0xFF0B1530),
        body: Stack(
          children: [
            // Oltin nur (glow 2s).
            Positioned(
              left: -60,
              right: -60,
              top: gamTop(context, 150),
              height: 420,
              child: FadeTransition(
                opacity: _glowOpacity,
                child: const DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: RadialGradient(
                      colors: [Color(0x73FBC539), Color(0x00FBC539)],
                    ),
                  ),
                ),
              ),
            ),
            Positioned(
              left: 24,
              right: 24,
              top: gamTop(context, 120),
              child: Column(
                children: [
                  Text(
                    _gift?.eyebrow.of(context) ?? '',
                    textAlign: TextAlign.center,
                    style: gs(
                      12,
                      lh: 16,
                      w: FontWeight.w700,
                      c: const Color(0xFFFBC539),
                      ls: .72,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _gift == null && _stage == 0
                        ? (_loaded ? LocaleKeys.v2gam_gift_none.tr() : '')
                        : _stage == 2
                        ? LocaleKeys.v2gam_gift_title_open.tr(
                            namedArgs: {'name': me.greetingName},
                          )
                        : LocaleKeys.v2gam_gift_title_closed.tr(),
                    textAlign: TextAlign.center,
                    style: gs(26, lh: 32, w: FontWeight.w800, c: ink),
                  ),
                ],
              ),
            ),
            if (_stage == 0 && _gift != null) ...[
              Positioned(
                right: -10,
                bottom: gamBottom(context, 150),
                child: Transform.flip(
                  flipX: true,
                  child: Image.asset(
                    GamAssets.mascotFull,
                    width: 120,
                    height: 140,
                    cacheWidth: gamCacheWidth(
                      context,
                      120,
                      GamAssets.mascotFullWidth,
                    ),
                    fit: BoxFit.contain,
                  ),
                ),
              ),
              Positioned(
                left: 0,
                right: 0,
                bottom: gamBottom(context, 96),
                child: Text(
                  LocaleKeys.v2gam_gift_hint.tr(),
                  textAlign: TextAlign.center,
                  style: gs(15, lh: 22, c: const Color(0xFFB8C2D6)),
                ),
              ),
              Positioned(
                left: (size.width - 200) / 2,
                top: boxTop,
                child: Semantics(
                  button: true,
                  label: LocaleKeys.v2gam_open_gift.tr(),
                  child: GestureDetector(
                    onTap: _tapBox,
                    child: AnimatedBuilder(
                      animation: _wiggle,
                      builder: (context, child) => Transform.rotate(
                        angle: _wiggleAngle(_wiggle.value),
                        alignment: const Alignment(0, .8),
                        child: child,
                      ),
                      // Tebranish faqat transformni o'zgartiradi — SVG qayta
                      // chizilmasin.
                      child: const RepaintBoundary(
                        child: GiftBoxIcon(
                          size: 200,
                          style: GiftBoxStyle.loopsLight,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
            if (_stage == 1) ...[
              Positioned(
                left: (size.width - 300) / 2,
                top: boxTop - 50,
                width: 300,
                height: 300,
                child: AnimatedBuilder(
                  animation: _open,
                  builder: (context, _) {
                    final t = Curves.easeOut.transform(_open.value);
                    final o = t < .5 ? t * 2 : (1 - t) * 2;
                    return Opacity(
                      opacity: o.clamp(0.0, 1.0),
                      child: Transform.scale(
                        scale: .3 + 1.1 * t,
                        child: const DecoratedBox(
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: RadialGradient(
                              colors: [
                                Color(0xE6FFFFFF),
                                Color(0x66FBC539),
                                Color(0x00FBC539),
                              ],
                              stops: [0, .55, 1],
                            ),
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
              Positioned(
                left: (size.width - 200) / 2,
                top: boxTop,
                width: 200,
                height: 200,
                child: _OpeningBox(animation: _open),
              ),
            ],
            if (_stage == 2 && _result != null) ...[
              Positioned(
                left: 0,
                right: 0,
                top: gamTop(context, 150),
                bottom: 0,
                child: ConfettiRain(
                  pixelX: true,
                  period: const Duration(milliseconds: 2400),
                  from: -40,
                  to: 260,
                  rotation: 200,
                  pieces: [
                    for (final p in _giftConfetti)
                      ConfettiPiece(
                        x: p.$1,
                        top: 0,
                        delay: p.$2,
                        width: p.$3,
                        height: p.$3,
                        path: p.$4,
                        color: p.$5,
                      ),
                  ],
                ),
              ),
              Positioned(
                left: 20 * sx,
                right: 20 * sx,
                top: gamTop(context, 230),
                child: PopIn(child: _ResultCard(result: _result!)),
              ),
            ],
            Positioned(
              right: 8,
              top: gamTop(context, 52),
              child: Material(
                color: Colors.white.withValues(alpha: .1),
                shape: const CircleBorder(),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: () => Navigator.of(context).maybePop(),
                  child: SizedBox(
                    width: 44,
                    height: 44,
                    child: Center(
                      child: Semantics(
                        label: LocaleKeys.v2gam_close.tr(),
                        child: const AppIcon(
                          GamIcons.closeSm,
                          size: 20,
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
    );
  }

  /// `wiggle`: 0 → -6° → 6° → -3° → 3° → 0 (ease-in-out).
  static double _wiggleAngle(double t) {
    const keys = [0.0, -6.0, 6.0, -3.0, 3.0, 0.0];
    final seg = (t * 5).clamp(0.0, 4.999);
    final i = seg.floor();
    final local = Curves.easeInOut.transform(seg - i);
    final deg = keys[i] + (keys[i + 1] - keys[i]) * local;
    return deg * math.pi / 180;
  }
}

const _sparkPath =
    'M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z';

/// [x px, kechikish s, o'lcham, shakl, rang] — dizayndagi 8 bo'lak.
const List<(double, double, double, String, Color)> _giftConfetti = [
  (18, 0, 22, kAcornShapePath, Color(0xFFF08C14)),
  (62, .5, 16, _sparkPath, Color(0xFFFBC539)),
  (110, 1.1, 20, kAcornShapePath, Color(0xFFF08C14)),
  (170, .3, 14, _sparkPath, Color(0xFF6E96EA)),
  (230, .8, 22, kAcornShapePath, Color(0xFFF08C14)),
  (280, 1.4, 16, _sparkPath, Color(0xFFFBC539)),
  (320, .2, 20, kAcornShapePath, Color(0xFFF6A23A)),
  (350, 1, 14, _sparkPath, Color(0xFFFFFFFF)),
];

/// Ochilayotgan quti: qopqoq 0.7s da 70 birlik tepaga, -24° (cubic .2,.8,.2,1).
///
/// SVG'lar bir marta yaratiladi; har kadrda faqat qopqoq transformi
/// qayta quriladi.
class _OpeningBox extends StatefulWidget {
  const _OpeningBox({required this.animation});

  final Animation<double> animation;

  @override
  State<_OpeningBox> createState() => _OpeningBoxState();
}

class _OpeningBoxState extends State<_OpeningBox> {
  late final Widget _base = SvgPicture.string(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    '<rect x="10" y="28" width="44" height="30" rx="5" fill="#F08C14"/>'
    '<rect x="29" y="28" width="6" height="30" fill="#3A69CC"/></svg>',
    width: 200,
    height: 200,
  );
  late final Widget _lid = RepaintBoundary(
    child: SvgPicture.string(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
      '<rect x="6" y="18" width="52" height="12" rx="4" fill="#FBC539"/>'
      '<rect x="29" y="18" width="6" height="12" fill="#3A69CC"/></svg>',
      width: 200,
      height: 200,
    ),
  );

  @override
  Widget build(BuildContext context) {
    const s = 200 / 64;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        _base,
        AnimatedBuilder(
          animation: widget.animation,
          child: _lid,
          builder: (context, lid) {
            final t = widget.animation.value;
            final lt = const Cubic(
              .2,
              .8,
              .2,
              1,
            ).transform((t / .78).clamp(0.0, 1.0));
            return Opacity(
              opacity: (1 - lt).clamp(0.0, 1.0),
              child: Transform.translate(
                offset: Offset(0, -70 * s * lt),
                child: Transform.rotate(
                  angle: -24 * math.pi / 180 * lt,
                  origin: Offset(32 * s - 100, 24 * s - 100),
                  child: lid,
                ),
              ),
            );
          },
        ),
      ],
    );
  }
}

/// Natija kartasi (mavzuga qarab yorug'/to'q).
class _ResultCard extends StatelessWidget {
  const _ResultCard({required this.result});

  final GamGiftResult result;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final icon = switch (result.type) {
      GamInventoryType.streakFreeze => AppIcon(
        GamIcons.snowflakeBig,
        size: 52,
        strokeWidth: 1.6,
        color: c.primary,
      ),
      GamInventoryType.subscriptionTrial => const PremiumAcorn(
        width: 60,
        height: 52,
      ),
      _ => const AcornIcon(size: 52),
    };
    return Container(
      padding: const EdgeInsets.fromLTRB(22, 28, 22, 20),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(AppRadius.hero),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 96,
            height: 96,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: result.type == GamInventoryType.streakFreeze
                  ? c.primarySoft
                  : c.accentSoft,
              borderRadius: BorderRadius.circular(28),
            ),
            child: icon,
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
            decoration: BoxDecoration(
              color: c.accentSoft,
              borderRadius: BorderRadius.circular(AppRadius.pill),
            ),
            child: Text(
              LocaleKeys.v2gam_you_won.tr(),
              style: gs(12, w: FontWeight.w800, c: c.accentStrong),
            ),
          ),
          const SizedBox(height: 12),
          Text(
            result.title.of(context),
            textAlign: TextAlign.center,
            style: gs(22, lh: 28, w: FontWeight.w800, c: c.ink),
          ),
          const SizedBox(height: 12),
          Text(
            result.message.of(context),
            textAlign: TextAlign.center,
            style: gs(15, lh: 22, c: c.inkSoft),
          ),
          const SizedBox(height: 12 + 6),
          AppButton(
            label: LocaleKeys.v2gam_awesome.tr(),
            onPressed: () => Navigator.of(context).maybePop(),
          ),
        ],
      ),
    );
  }
}
