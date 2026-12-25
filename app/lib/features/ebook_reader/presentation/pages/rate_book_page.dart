import 'dart:async';
import 'dart:math' as math;

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/widgets/book_cover.dart';
import '../../../activity/domain/activity_hooks.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../../gamification/data/gamification_repository.dart';
import '../../../gamification/presentation/gamification_celebrations.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../../../market/presentation/pages/review_write_page.dart'
    show ReviewWriteArgs;
import '../v2_icons.dart';
import '../widgets/reader_atoms.dart';
import '../widgets/reader_theme.dart';

/// "Keyingi kitob" kartasi uchun.
@immutable
class RateBookNext {
  const RateBookNext({required this.id, required this.title, this.coverUrl});

  final String id;
  final String title;
  final String? coverUrl;
}

/// V2RateBook — kitob tugatildi (≥95%, backend sharh sharti bilan bir xil):
/// tabrik, +50 yong'oq (mock), baho → sharh yozish, keyingi kitob.
///
/// Natija: "Boshlash" bosilsa — keyingi kitob id'si, aks holda null.
class RateBookPage extends StatefulWidget {
  const RateBookPage({
    super.key,
    required this.palette,
    required this.bookId,
    required this.title,
    required this.author,
    required this.pages,
    required this.shareText,
    this.coverUrl,
    this.userName,
    this.next,
    this.alreadyFinished = false,
  });

  final ReaderPalette palette;
  final String bookId;
  final String title;
  final String author;
  final int pages;
  final String shareText;
  final String? coverUrl;
  final String? userName;
  final RateBookNext? next;

  /// Kitob avval ham tugatilgan (`progress.finishedAt` bor) — server
  /// BOOK_FINISHED ni qayta bermaydi, shuning uchun "+N yong'oq" faqat server
  /// bayrami kelsa ko'rsatiladi.
  final bool alreadyFinished;

  /// BOOK_FINISHED (+50) va REVIEW (+15) — docs/v2/BACKEND_API.md §3.5.
  /// Oxirgi standart: server celebration'i hali kelmagan va app-config'da
  /// `earnRules` yo'q bo'lsa.
  static const int finishReward = 50;
  static const int reviewReward = 15;

  @override
  State<RateBookPage> createState() => _RateBookPageState();
}

class _RateBookPageState extends State<RateBookPage>
    with TickerProviderStateMixin {
  late final AnimationController _pop = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 500),
  );
  late final AnimationController _confetti = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2600),
  );
  // Standart baho — 5 (mahsulot egasi qarori): yulduzlar to'liq tanlangan
  // turadi, foydalanuvchi xohlasa o'zgartiradi.
  int _rating = 5;

  // ── Server BOOK_FINISHED celebration (BACKEND_API §3.10, §4.2) ──────────
  // Kitob oxiridagi navbatdan tashqari heartbeat javobida keladi
  // (ActivityHooks). Kelguncha — app-config `earnRules` / standart qiymatlar.

  StreamSubscription<List<Map<String, dynamic>>>? _celebrationSub;
  static final Set<String> _handledIds = {};
  String? _celebrationId;
  int? _serverAcorns;
  int? _serverReviewAcorns;
  int? _serverPages;

  int get _finishAcorns =>
      _serverAcorns ??
      (widget.alreadyFinished ? 0 : null) ??
      AppConfigService.current.earnRuleAmount('BOOK_FINISHED') ??
      RateBookPage.finishReward;

  int get _reviewAcorns =>
      _serverReviewAcorns ??
      AppConfigService.current.earnRuleAmount('REVIEW') ??
      RateBookPage.reviewReward;

  int get _pages => _serverPages ?? widget.pages;

  void _onCelebrations(List<Map<String, dynamic>> list) {
    if (_celebrationId != null || !mounted) return;
    for (final c in list) {
      if (c['type'] != 'BOOK_FINISHED') continue;
      final raw = c['payload'];
      final payload = raw is Map ? raw : const {};
      final bookId = payload['bookId']?.toString();
      if (bookId != null && bookId != widget.bookId) continue;
      final id = c['id']?.toString();
      // Avvalgi (shu ilova sessiyasida ko'rsatilgan) celebration — eskirgan.
      if (id != null && _handledIds.contains(id)) continue;
      int? n(Object? v) => v is num ? v.toInt() : null;
      setState(() {
        _celebrationId = id ?? '';
        _serverAcorns = n(payload['acorns']);
        _serverReviewAcorns = n(payload['reviewRewardAcorns']);
        final pages = n(payload['pages']);
        if (pages != null && pages > 0) _serverPages = pages;
      });
      // Ko'rsatildi — darhol tasdiqlanadi (§4.2), qayta kelmasin.
      if (id != null && id.isNotEmpty) {
        _handledIds.add(id);
        GamCelebrationPresenter.instance.bookFinishedShown(id);
        unawaited(
          GamificationRepository.instance
              .ackCelebrations([id])
              .catchError(
                (Object e) => debugPrint('[RateBook] ack xatosi: $e'),
              ),
        );
      }
      return;
    }
  }

  @override
  void initState() {
    super.initState();
    // Javob sahifa ochilishidan oldin kelgan bo'lishi mumkin (lastResult),
    // yoki keyinroq (oqim: heartbeat / end / oflayn navbat).
    _celebrationSub = ActivityHooks.celebrations.listen(_onCelebrations);
    ActivityHooks.lastResult.addListener(_onLastResult);
    _onLastResult();
    _pop.forward();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (MediaQuery.of(context).disableAnimations) {
        _confetti.value = 0.5;
      } else {
        _confetti.repeat();
      }
    });
  }

  void _onLastResult() {
    final r = ActivityHooks.lastResult.value;
    if (r != null) _onCelebrations(r.celebrations);
  }

  @override
  void dispose() {
    _celebrationSub?.cancel();
    ActivityHooks.lastResult.removeListener(_onLastResult);
    _rateTimer?.cancel();
    _pop.dispose();
    _confetti.dispose();
    super.dispose();
  }

  /// Sharh oynasi ochiq/ochilmoqda — tez-tez bosilganda ikki marta
  /// push qilinmasin.
  bool _reviewOpening = false;
  Timer? _rateTimer;

  Future<void> _writeReview() async {
    _rateTimer?.cancel();
    if (_reviewOpening) return;
    _reviewOpening = true;
    try {
      await context.push(
        AppRoutes.reviewWrite,
        extra: ReviewWriteArgs(
          bookId: widget.bookId,
          rating: _rating > 0 ? _rating : null,
          title: widget.title,
          author: widget.author,
          coverUrl: widget.coverUrl,
        ),
      );
    } finally {
      _reviewOpening = false;
    }
  }

  void _rate(int value) {
    setState(() => _rating = value);
    // Yulduzlar to'lganini ko'rsin, so'ng sharh oynasi (baho oldindan
    // tanlangan) — matnsiz ham yuborish mumkin. Ketma-ket bosishda faqat
    // oxirgisi ochadi.
    _rateTimer?.cancel();
    _rateTimer = Timer(const Duration(milliseconds: 250), () {
      if (mounted) _writeReview();
    });
  }

  void _share() {
    final box = context.findRenderObject() as RenderBox?;
    SharePlus.instance.share(
      ShareParams(
        text: widget.shareText,
        sharePositionOrigin: box != null
            ? box.localToGlobal(Offset.zero) & box.size
            : null,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ReaderChromeTheme(
      palette: widget.palette,
      child: Builder(builder: _buildPage),
    );
  }

  Widget _buildPage(BuildContext context) {
    final c = context.c;
    final name = (widget.userName ?? '').trim().split(' ').first;
    return Scaffold(
      backgroundColor: c.bg,
      body: Stack(
        children: [
          Positioned.fill(
            // Konfetti cheksiz aylanadi — har kadrda faqat o'z qatlami
            // qayta chiziladi, ostidagi sahifa emas.
            child: IgnorePointer(
              child: RepaintBoundary(child: _Confetti(animation: _confetti)),
            ),
          ),
          SingleChildScrollView(
            padding: EdgeInsets.only(bottom: ReaderInsets.bottom(context, 28)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: EdgeInsets.fromLTRB(
                    8,
                    ReaderInsets.top(context, 54),
                    8,
                    6,
                  ),
                  child: Row(
                    children: [
                      ReaderIconButton(
                        icon: ReaderIcons.close,
                        color: c.ink,
                        tooltip: LocaleKeys.v2reader_close.tr(),
                        onTap: () => Navigator.of(context).pop(),
                      ),
                      const Spacer(),
                      ReaderIconButton(
                        icon: ReaderIcons.shareUp,
                        color: c.ink,
                        tooltip: LocaleKeys.v2reader_share.tr(),
                        onTap: _share,
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24),
                  child: Column(
                    children: [
                      _PoppedCover(animation: _pop, coverUrl: widget.coverUrl),
                      const SizedBox(height: 8 + 14),
                      Text(
                        LocaleKeys.v2reader_book_finished.tr(),
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 11,
                          height: 14 / 11,
                          letterSpacing: 0.55,
                          fontWeight: FontWeight.w700,
                          color: c.successStrong,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        name.isEmpty
                            ? LocaleKeys.v2reader_congrats.tr()
                            : LocaleKeys.v2reader_congrats_name.tr(
                                namedArgs: {'name': name},
                              ),
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 24,
                          height: 30 / 24,
                          fontWeight: FontWeight.w800,
                          color: c.ink,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        LocaleKeys.v2reader_finished_summary.tr(
                          namedArgs: {'pages': '$_pages'},
                        ),
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 15,
                          height: 21 / 15,
                          color: c.inkSoft,
                        ),
                      ),
                      // Qayta o'qishda server `acorns: 0` — qator yashiriladi.
                      if (_finishAcorns > 0) ...[
                        const SizedBox(height: 8),
                        Container(
                          constraints: const BoxConstraints(minHeight: 36),
                          padding: const EdgeInsets.symmetric(horizontal: 14),
                          decoration: BoxDecoration(
                            color: c.accentSoft,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const AcornIcon(size: 18),
                              const SizedBox(width: 6),
                              Text(
                                LocaleKeys.v2reader_acorns_plus.tr(
                                  namedArgs: {'n': '$_finishAcorns'},
                                ),
                                style: TextStyle(
                                  fontFamily: 'Inter',
                                  fontSize: 14,
                                  height: 18 / 14,
                                  fontWeight: FontWeight.w700,
                                  color: c.accentStrong,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                Container(
                  margin: const EdgeInsets.fromLTRB(20, 20, 20, 0),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: c.surfaceSunken,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Column(
                    children: [
                      Text(
                        LocaleKeys.v2reader_rate_book.tr(),
                        style: TextStyle(
                          fontFamily: 'Inter',
                          fontSize: 16,
                          height: 20 / 16,
                          fontWeight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          for (var i = 1; i <= 5; i++) ...[
                            if (i > 1) const SizedBox(width: 6),
                            Semantics(
                              button: true,
                              selected: i <= _rating,
                              label: LocaleKeys.v2reader_rate_value.tr(
                                namedArgs: {'n': '$i'},
                              ),
                              excludeSemantics: true,
                              child: GestureDetector(
                                behavior: HitTestBehavior.opaque,
                                onTap: () => _rate(i),
                                child: AnimatedScale(
                                  duration: AppMotion.fast,
                                  scale: i <= _rating ? 1.08 : 1,
                                  child: AppIcon(
                                    ReaderIcons.star,
                                    size: 36,
                                    color: i <= _rating ? c.gold : c.track,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                      const SizedBox(height: 10),
                      Material(
                        color: Colors.transparent,
                        shape: const StadiumBorder(),
                        clipBehavior: Clip.antiAlias,
                        child: InkWell(
                          onTap: _writeReview,
                          child: Container(
                            constraints: const BoxConstraints(minHeight: 36),
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                AppIcon(
                                  ReaderIcons.edit,
                                  size: 16,
                                  color: c.primary,
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  LocaleKeys.v2reader_write_review.tr(
                                    namedArgs: {'n': '$_reviewAcorns'},
                                  ),
                                  style: TextStyle(
                                    fontFamily: 'Inter',
                                    fontSize: 14,
                                    height: 18 / 14,
                                    fontWeight: FontWeight.w600,
                                    color: c.primary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                if (widget.next != null)
                  _NextBookCard(
                    next: widget.next!,
                    onStart: () => Navigator.of(context).pop(widget.next!.id),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Muqova "pop" animatsiyasi (.7 → 1.05 → 1) va ✓ nishoni.
class _PoppedCover extends StatelessWidget {
  const _PoppedCover({required this.animation, required this.coverUrl});

  final Animation<double> animation;
  final String? coverUrl;

  static final Animatable<double> _scale = TweenSequence<double>([
    TweenSequenceItem(
      tween: Tween(
        begin: 0.7,
        end: 1.05,
      ).chain(CurveTween(curve: const Cubic(.2, .9, .3, 1.2))),
      weight: 70,
    ),
    TweenSequenceItem(
      tween: Tween(
        begin: 1.05,
        end: 1.0,
      ).chain(CurveTween(curve: const Cubic(.2, .9, .3, 1.2))),
      weight: 30,
    ),
  ]);

  static final Animatable<double> _opacity = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: 0.0, end: 1.0), weight: 70),
    TweenSequenceItem(tween: ConstantTween(1.0), weight: 30),
  ]);

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        AnimatedBuilder(
          animation: animation,
          builder: (context, child) => Opacity(
            opacity: _opacity.evaluate(animation).clamp(0.0, 1.0),
            child: Transform.scale(
              scale: _scale.evaluate(animation),
              child: child,
            ),
          ),
          child: Container(
            width: 128,
            height: 192,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              boxShadow: AppShadows.cover(c.isDark),
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: coverUrl != null && coverUrl!.isNotEmpty
                  ? BookCover(
                      source: coverUrl!,
                      width: 128,
                      height: 192,
                      radius: 0,
                    )
                  : ColoredBox(
                      color: c.surfaceSunken,
                      child: Center(
                        child: AppIcon(
                          AppIcons.book,
                          size: 36,
                          color: c.inkSoft,
                        ),
                      ),
                    ),
            ),
          ),
        ),
        Positioned(
          right: -12,
          bottom: -12,
          child: Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: c.successStrong,
              shape: BoxShape.circle,
              border: Border.all(color: c.bg, width: 3),
            ),
            child: Center(
              child: AppIcon(
                AppIcons.check,
                size: 22,
                strokeWidth: 2.6,
                color: c.bg,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _NextBookCard extends StatelessWidget {
  const _NextBookCard({required this.next, required this.onStart});

  final RateBookNext next;
  final VoidCallback onStart;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 16, 20, 0),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: c.outline),
      ),
      child: Row(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: SizedBox(
              width: 52,
              height: 78,
              child: next.coverUrl != null && next.coverUrl!.isNotEmpty
                  ? BookCover(
                      source: next.coverUrl!,
                      width: 52,
                      height: 78,
                      radius: 0,
                    )
                  : ColoredBox(color: c.surfaceSunken),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  LocaleKeys.v2reader_next_book.tr(),
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 11,
                    height: 14 / 11,
                    letterSpacing: 0.55,
                    fontWeight: FontWeight.w700,
                    color: c.primary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  next.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 15,
                    height: 20 / 15,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  LocaleKeys.v2reader_same_author.tr(),
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 12,
                    height: 18 / 12,
                    color: c.inkSoft,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Material(
            color: c.primaryStrong,
            shape: const StadiumBorder(),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: onStart,
              child: Container(
                constraints: const BoxConstraints(minHeight: 40),
                padding: const EdgeInsets.symmetric(horizontal: 14),
                alignment: Alignment.center,
                child: Text(
                  LocaleKeys.v2reader_start.tr(),
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 14,
                    height: 18 / 14,
                    fontWeight: FontWeight.w700,
                    color: c.onPrimary,
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Dizayndagi 7 ta tushayotgan konfetti (pvFall: 2.6s, ease-in, cheksiz).
class _Confetti extends StatelessWidget {
  const _Confetti({required this.animation});

  final Animation<double> animation;

  // (chapdan %, tepadan px, rang, kechikish s)
  static const _pieces = [
    (0.08, 40.0, Color(0xFFF08C14), 0.0),
    (0.22, 10.0, Color(0xFF4D7DDD), 0.6),
    (0.38, 60.0, Color(0xFFFBC539), 1.1),
    (0.55, 20.0, Color(0xFF97CCB5), 0.3),
    (0.70, 50.0, Color(0xFFF08C14), 1.5),
    (0.84, 0.0, Color(0xFF4D7DDD), 0.9),
    (0.93, 70.0, Color(0xFFFBC539), 0.2),
  ];

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, c) => AnimatedBuilder(
        animation: animation,
        builder: (context, _) {
          final elapsed = animation.value * 2.6;
          return Stack(
            children: [for (final p in _pieces) _piece(c.maxWidth, elapsed, p)],
          );
        },
      ),
    );
  }

  Widget _piece(
    double width,
    double elapsed,
    (double, double, Color, double) p,
  ) {
    final (x, y, color, delay) = p;
    final t = ((elapsed - delay) % 2.6) / 2.6;
    final move = Curves.easeIn.transform(t);
    final opacity = t < 0.15
        ? Curves.easeIn.transform(t / 0.15)
        : 1 - Curves.easeIn.transform((t - 0.15) / 0.85);
    return Positioned(
      left: width * x,
      top: y,
      child: Opacity(
        opacity: opacity.clamp(0.0, 1.0),
        child: Transform.translate(
          offset: Offset(0, -30 + 330 * move),
          child: Transform.rotate(
            angle: 220 * math.pi / 180 * move,
            child: Container(
              width: 8,
              height: 12,
              decoration: BoxDecoration(
                color: color,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
