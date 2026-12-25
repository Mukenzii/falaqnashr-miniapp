import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/constants/share_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../v2_icons.dart';
import '../widgets/gam_ui.dart';
import '../widgets/gamification_atoms.dart';

/// V2LeaderWin — "Oy g'olibi — siz!". [award] berilmasa — repository'dagi
/// olinmagan sovrin.
class LeaderWinPage extends StatelessWidget {
  const LeaderWinPage({super.key, this.award});

  final GamLeaderboardAward? award;

  static const _ink = Color(0xFFF2F4F7);
  static const _soft = Color(0xFFC9D3E6);

  @override
  Widget build(BuildContext context) {
    return GamStatusBar(
      lightIcons: true,
      child: Scaffold(
        backgroundColor: const Color(0xFF0B1530),
        body: Stack(
          children: [
            const Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: RadialGradient(
                    center: Alignment(0, -.6),
                    radius: 1.2,
                    colors: [
                      Color(0xFF2C55AA),
                      Color(0xFF13264F),
                      Color(0xFF0B1530),
                    ],
                    stops: [0, .6, 1],
                  ),
                ),
              ),
            ),
            const Positioned.fill(child: ConfettiRain(pieces: kRibbonConfetti)),
            award != null
                ? _body(context, award!)
                : GamFuture<GamLeaderboardAward?>(
                    placeholderHeight: 0,
                    load: GamificationRepository.instance.fetchPendingAward,
                    builder: (context, a) =>
                        a == null ? const SizedBox.shrink() : _body(context, a),
                  ),
            Positioned(
              right: 12,
              top: gamTop(context, 54),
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
      ),
    );
  }

  Widget _body(BuildContext context, GamLeaderboardAward a) {
    final me = GamMe.of(context);
    final period = a.periodLabel.of(context);
    final title = a.rank > 1
        ? LocaleKeys.v2gam_win_title_place.tr(namedArgs: {'n': '${a.rank}'})
        : switch (a.period) {
            LbPeriod.week => LocaleKeys.v2gam_win_title_week,
            LbPeriod.month => LocaleKeys.v2gam_win_title_month,
            LbPeriod.year => LocaleKeys.v2gam_win_title_year,
          }.tr();
    final body =
        (a.rank == 1
                ? LocaleKeys.v2gam_win_body_first
                : LocaleKeys.v2gam_win_body_place)
            .tr(
              namedArgs: {
                'points': formatThousands(a.points),
                'participants': formatThousands(a.participants),
                'rank': '${a.rank}',
                'name': me.greetingName,
              },
            );
    return Column(
      children: [
        Expanded(
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(20, gamTop(context, 110), 20, 16),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 400),
                child: Column(
                  children: [
                    const SizedBox(height: 26),
                    PopIn(
                      child: _Avatar(image: me.avatar, rank: a.rank),
                    ),
                    const SizedBox(height: 10 + 22),
                    Text(
                      (a.scope == LbScope.global
                              ? LocaleKeys.v2gam_win_overline_global
                              : LocaleKeys.v2gam_win_overline_friends)
                          .tr(namedArgs: {'period': period}),
                      textAlign: TextAlign.center,
                      style: gsOver(const Color(0xFFFBC539)),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      title,
                      textAlign: TextAlign.center,
                      style: gs(30, lh: 36, w: FontWeight.w800, c: _ink),
                    ),
                    const SizedBox(height: 10),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 310),
                      child: Text(
                        body,
                        textAlign: TextAlign.center,
                        style: gs(15, lh: 21, c: _soft),
                      ),
                    ),
                    const SizedBox(height: 10 + 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: .08),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Column(
                        children: [
                          for (var i = 0; i < a.rewards.length; i++)
                            Container(
                              constraints: const BoxConstraints(minHeight: 56),
                              decoration: BoxDecoration(
                                border: i == 0
                                    ? null
                                    : Border(
                                        top: BorderSide(
                                          color: Colors.white.withValues(
                                            alpha: .1,
                                          ),
                                        ),
                                      ),
                              ),
                              child: Row(
                                children: [
                                  SizedBox(
                                    width: 34,
                                    child: Center(
                                      child: switch (a.rewards[i].kind) {
                                        PrizeKind.gold => const PremiumAcorn(
                                          width: 34,
                                          height: 30,
                                        ),
                                        PrizeKind.acorns => const AcornIcon(
                                          size: 30,
                                        ),
                                        _ => const GiftBoxIcon(
                                          size: 32,
                                          style: GiftBoxStyle.ribbon,
                                        ),
                                      },
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Text(
                                          a.rewards[i].title.of(context),
                                          style: gs(
                                            15,
                                            w: FontWeight.w700,
                                            c: _ink,
                                          ),
                                        ),
                                        if (a.rewards[i].subtitle != null)
                                          Text(
                                            a.rewards[i].subtitle!.of(context),
                                            style: gs(
                                              12,
                                              c: _ink.withValues(alpha: .75),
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
                  ],
                ),
              ),
            ),
          ),
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(20, 8, 20, gamBottom(context, 30)),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 400),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                _ClaimButton(award: a),
                const SizedBox(height: 8),
                Builder(
                  builder: (ctx) => GamPillButton(
                    label: LocaleKeys.v2gam_share.tr(),
                    icon: GamIcons.shareAlt,
                    iconSize: 18,
                    height: 44,
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                    background: Colors.transparent,
                    foreground: _soft,
                    onPressed: () => gamShare(
                      ctx,
                      LocaleKeys.v2gam_share_win_text.tr(
                        namedArgs: {
                          'rank': '${a.rank}',
                          'link': ShareLinks.webBase,
                        },
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _Avatar extends StatelessWidget {
  const _Avatar({required this.image, required this.rank});

  final ImageProvider image;
  final int rank;

  @override
  Widget build(BuildContext context) => Stack(
    clipBehavior: Clip.none,
    alignment: Alignment.center,
    children: [
      Container(
        width: 120,
        height: 120,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: const Color(0xFFFFF4E2),
          image: DecorationImage(image: image, fit: BoxFit.cover),
          boxShadow: const [
            BoxShadow(color: Color(0xFFFBC539), spreadRadius: 5),
            BoxShadow(color: Color(0x8CFBC539), blurRadius: 60),
          ],
        ),
      ),
      if (rank == 1) const Positioned(top: -40, child: CrownIcon(size: 52)),
      Positioned(
        bottom: -14,
        child: Container(
          height: 32,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: const Color(0xFFFBC539),
            borderRadius: BorderRadius.circular(AppRadius.pill),
            border: Border.all(color: const Color(0xFF13264F), width: 3),
          ),
          child: Text(
            LocaleKeys.v2gam_place_chip.tr(namedArgs: {'n': '$rank'}),
            style: gs(14, w: FontWeight.w800, c: const Color(0xFF5A2E04)),
          ),
        ),
      ),
    ],
  );
}

/// "Sovg'ani olish" — `POST /me/leaderboard-awards/:id/claim`. So'rov
/// ketayotganda qayta bosish e'tiborsiz (ikki marta so'rov / xato toast yo'q).
class _ClaimButton extends StatefulWidget {
  const _ClaimButton({required this.award});

  final GamLeaderboardAward award;

  @override
  State<_ClaimButton> createState() => _ClaimButtonState();
}

class _ClaimButtonState extends State<_ClaimButton> {
  bool _busy = false;

  Future<void> _claim() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await GamificationRepository.instance.claimAward(widget.award.id);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        gamShowError(context, e);
      }
      return;
    }
    if (!mounted) return;
    // Sahifa yopiladi — toast ildiz navigator context'i bilan (pastdagi
    // sahifa context'ida ko'rinmay qoladi).
    final rootCtx = Navigator.of(context, rootNavigator: true).context;
    await Navigator.of(context).maybePop();
    if (!rootCtx.mounted) return;
    AppToast.showSuccess(rootCtx, message: LocaleKeys.v2gam_claimed_toast.tr());
  }

  @override
  Widget build(BuildContext context) {
    final claimed = widget.award.claimed;
    return GamPillButton(
      label: claimed
          ? LocaleKeys.v2gam_tag_claimed.tr()
          : LocaleKeys.v2gam_claim.tr(),
      background: Colors.white.withValues(alpha: _busy ? .7 : 1),
      foreground: const Color(0xFF13264F),
      onPressed: claimed || _busy ? null : _claim,
    );
  }
}
