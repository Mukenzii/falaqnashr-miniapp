import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../app_config/domain/app_config_service.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../../domain/subscription_catalog.dart';
import '../sub_format.dart';
import '../v2_icons.dart';
import 'premium_icon.dart';
import 'sub_ui.dart';

/// Haqiqiy to'lovdan keyingi yong'oq bonusi (BACKEND_API §3.31: ledger
/// `SUBSCRIPTION_PURCHASED`). Konfiguratsiyada qoida bo'lmasa — standart.
const int kSubscriptionAcornBonus = 100;

/// `app-config.gamification.earnRules[SUBSCRIPTION_PURCHASED].amount`;
/// qoida o'chirilgan bo'lsa `0` (qator yashiriladi), yo'q bo'lsa — 100.
int subscriptionAcornBonus() =>
    AppConfigService.current.earnRuleAmount('SUBSCRIPTION_PURCHASED') ??
    kSubscriptionAcornBonus;

/// V2PaySuccess: "Gold faollashdi!" — konfetti, belgi, imkoniyatlar ro'yxati,
/// "Tinglashni boshlash" / "Chekni ko'rish".
class PaySuccessView extends StatefulWidget {
  const PaySuccessView({
    super.key,
    required this.tier,
    required this.until,
    required this.onStart,
    required this.onReceipt,
    this.acornBonus,
  });

  final SubTier? tier;
  final DateTime? until;

  /// `null` — [subscriptionAcornBonus] (app-config).
  final int? acornBonus;
  final VoidCallback onStart;
  final VoidCallback? onReceipt;

  @override
  State<PaySuccessView> createState() => _PaySuccessViewState();
}

class _PaySuccessViewState extends State<PaySuccessView>
    with TickerProviderStateMixin {
  late final AnimationController _pop = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 500),
  )..forward();

  late final Ticker _ticker;
  final ValueNotifier<double> _elapsed = ValueNotifier(0);

  @override
  void initState() {
    super.initState();
    _ticker = createTicker((d) => _elapsed.value = d.inMicroseconds / 1e6)
      ..start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    _elapsed.dispose();
    _pop.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final gold = widget.tier == SubTier.gold;
    final until = widget.until;
    final acornBonus = widget.acornBonus ?? subscriptionAcornBonus();

    final title = widget.tier == null
        ? LocaleKeys.v2pay_success_title_plain.tr()
        : LocaleKeys.v2pay_success_title.tr(args: [tierName(widget.tier!)]);
    final String subtitle;
    if (until != null) {
      final date = formatDatePattern(
        context,
        until,
        LocaleKeys.v2pay_success_date_format.tr(),
      );
      subtitle = gold
          ? LocaleKeys.v2pay_success_until_gold.tr(args: [date])
          : LocaleKeys.v2pay_success_until_silver.tr(args: [date]);
    } else {
      subtitle = gold
          ? LocaleKeys.v2pay_success_open_gold.tr()
          : LocaleKeys.v2pay_success_open_silver.tr();
    }

    final rows = <(Widget, String)>[
      (
        AppIcon(AppIcons.openBook, size: 20, color: c.ink),
        LocaleKeys.v2pay_success_ebooks.tr(),
      ),
      if (gold)
        (
          AppIcon(SubIcons.headphones, size: 20, color: c.ink),
          LocaleKeys.v2pay_success_audio.tr(),
        ),
      if (acornBonus > 0)
        (
          const AcornIcon(size: 20),
          LocaleKeys.v2pay_success_bonus.tr(args: ['$acornBonus']),
        ),
    ];

    return SubScaffold(
      body: Stack(
        children: [
          Positioned.fill(
            child: IgnorePointer(
              child: RepaintBoundary(
                child: CustomPaint(painter: _ConfettiPainter(_elapsed)),
              ),
            ),
          ),
          Column(
            children: [
              Expanded(
                child: SingleChildScrollView(
                  padding: EdgeInsets.fromLTRB(
                    24,
                    subTopPadding(context, 130),
                    24,
                    24,
                  ),
                  child: SubMaxWidth(
                    child: Column(
                      children: [
                        _PopBadge(animation: _pop, tier: widget.tier),
                        // gap 10 + margin-top 22.
                        const SizedBox(height: 32),
                        Text(
                          title,
                          textAlign: TextAlign.center,
                          style: subText(
                            28,
                            height: 34,
                            weight: FontWeight.w800,
                            color: c.ink,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          subtitle,
                          textAlign: TextAlign.center,
                          style: subText(15, height: 21, color: c.inkSoft),
                        ),
                        // gap 10 + margin-top 12.
                        const SizedBox(height: 22),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 6,
                          ),
                          decoration: BoxDecoration(
                            color: c.surfaceSunken,
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              for (final (i, (icon, label)) in rows.indexed)
                                Container(
                                  constraints: const BoxConstraints(
                                    minHeight: 44,
                                  ),
                                  decoration: i == 0
                                      ? null
                                      : BoxDecoration(
                                          border: Border(
                                            top: BorderSide(color: c.outline),
                                          ),
                                        ),
                                  child: Row(
                                    children: [
                                      icon,
                                      const SizedBox(width: 10),
                                      Expanded(
                                        child: Text(
                                          label,
                                          style: subText(15, color: c.ink),
                                        ),
                                      ),
                                    ],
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
              Padding(
                padding: EdgeInsets.fromLTRB(
                  20,
                  8,
                  20,
                  subBottomPadding(context, 30),
                ),
                child: SubMaxWidth(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      SubPillButton(
                        label: gold
                            ? LocaleKeys.v2pay_success_listen.tr()
                            : LocaleKeys.v2pay_success_read.tr(),
                        icon: gold ? SubIcons.play : AppIcons.book,
                        iconSize: 18,
                        onPressed: widget.onStart,
                      ),
                      if (widget.onReceipt != null) ...[
                        const SizedBox(height: 8),
                        AppButton.ghost(
                          label: LocaleKeys.v2pay_success_receipt.tr(),
                          onPressed: widget.onReceipt,
                          expand: true,
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// 148px doira + yong'oq + yashil belgi; `pvPop` animatsiyasi
/// (.5s cubic-bezier(.2,.9,.3,1.2): 0.7 → 1.05 → 1, shaffoflik 0 → 1).
class _PopBadge extends StatelessWidget {
  const _PopBadge({required this.animation, required this.tier});

  final Animation<double> animation;
  final SubTier? tier;

  static const Curve _curve = Cubic(0.2, 0.9, 0.3, 1.2);

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final badge = Container(
      width: 148,
      height: 148,
      decoration: BoxDecoration(
        color: c.accentSoft,
        shape: BoxShape.circle,
        boxShadow: [
          // box-shadow: 0 0 0 12px color-mix(accentSoft 50%, transparent).
          BoxShadow(
            color: c.accentSoft.withValues(alpha: 0.5),
            spreadRadius: 12,
          ),
        ],
      ),
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Center(child: PremiumIcon(tier: tier, width: 96, height: 83)),
          Positioned(
            right: 6,
            bottom: 6,
            // content-box: 44 + 2 × 4px chegara.
            child: Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                color: c.successStrong,
                shape: BoxShape.circle,
                border: Border.all(color: c.bg, width: 4),
              ),
              alignment: Alignment.center,
              child: AppIcon(
                AppIcons.check,
                size: 22,
                strokeWidth: 2.8,
                color: c.bg,
              ),
            ),
          ),
        ],
      ),
    );

    return AnimatedBuilder(
      animation: animation,
      child: badge,
      builder: (context, child) {
        final t = animation.value;
        double scale;
        double opacity;
        if (t <= 0.7) {
          final u = _curve.transform((t / 0.7).clamp(0.0, 1.0));
          scale = 0.7 + 0.35 * u;
          opacity = u.clamp(0.0, 1.0);
        } else {
          final u = _curve.transform(((t - 0.7) / 0.3).clamp(0.0, 1.0));
          scale = 1.05 - 0.05 * u;
          opacity = 1;
        }
        return Opacity(
          opacity: opacity,
          child: Transform.scale(scale: scale, child: child),
        );
      },
    );
  }
}

/// `pvFall` konfettisi: 7 bo'lak, 2.6s ease-in, cheksiz.
class _ConfettiPainter extends CustomPainter {
  _ConfettiPainter(this.elapsed) : super(repaint: elapsed);

  final ValueNotifier<double> elapsed;

  static const double _duration = 2.6;

  // (left %, top px, rang, kechikish s) — dizayndan.
  static const List<(double, double, Color, double)> _pieces = [
    (0.06, 80, Color(0xFFF08C14), 0),
    (0.18, 30, Color(0xFFBACDF2), 0.6),
    (0.30, 120, Color(0xFFFBC539), 1.1),
    (0.48, 40, Color(0xFF97CCB5), 0.3),
    (0.62, 100, Color(0xFFF08C14), 1.5),
    (0.76, 20, Color(0xFFBACDF2), 0.9),
    (0.90, 90, Color(0xFFFBC539), 0.2),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final now = elapsed.value;
    final paint = Paint();
    for (final (left, top, color, delay) in _pieces) {
      final local = now - delay;
      if (local < 0) continue;
      final p = (local % _duration) / _duration;
      // transform: 0% → 100% (ease-in): translateY(-30 → 300), rotate(0 → 220°).
      final e = Curves.easeIn.transform(p);
      final dy = -30 + 330 * e;
      final angle = 220 * e * 3.141592653589793 / 180;
      // opacity: 0% → 15%: 0 → 1; 15% → 100%: 1 → 0 (har bo'lak ease-in).
      final opacity = p < 0.15
          ? Curves.easeIn.transform(p / 0.15)
          : 1 - Curves.easeIn.transform((p - 0.15) / 0.85);
      if (opacity <= 0) continue;
      paint.color = color.withValues(alpha: opacity.clamp(0.0, 1.0));
      final cx = left * size.width + 4;
      final cy = top + 6 + dy;
      canvas
        ..save()
        ..translate(cx, cy)
        ..rotate(angle)
        ..drawRRect(
          RRect.fromRectAndRadius(
            const Rect.fromLTWH(-4, -6, 8, 12),
            const Radius.circular(2),
          ),
          paint,
        )
        ..restore();
    }
  }

  @override
  bool shouldRepaint(_ConfettiPainter old) => false;
}
