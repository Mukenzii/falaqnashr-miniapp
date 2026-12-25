import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/utils/responsive.dart';
import '../../data/gamification_repository.dart';
import '../../domain/gamification_feed.dart';
import '../widgets/gam_ui.dart';
import 'achievements_page.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// "Nishonlar · Barchasi" — Yutuqlar ekranidagi "Barchasi" havolasi.
/// Dizaynda alohida ekran yo'q: Yutuqlar uslubida (sarlavha + 3 ustunli
/// to'r), ochilgan va qulflangan bo'limlar, har nishon ostida sharti.
class AllBadgesPage extends StatelessWidget {
  const AllBadgesPage({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return GamStatusBar(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(8, gamTop(context, 52), 8, 0),
              child: GamTopBar(
                title: LocaleKeys.v2gam_badges_title.tr(),
                leading: const GamBackButton(),
              ),
            ),
            Expanded(
              child: GamFuture<GamBadgeList>(
                load: GamificationRepository.instance.fetchBadges,
                builder: (context, list) {
                  final open = list.items.where((b) => b.unlocked).toList();
                  final locked = list.items.where((b) => !b.unlocked).toList();
                  Widget section(String title, List<GamBadge> items) => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 20),
                        child: Text.rich(
                          TextSpan(
                            children: [
                              TextSpan(text: title),
                              TextSpan(
                                text: ' ${items.length}',
                                style: gs(15, w: FontWeight.w600, c: c.inkSoft),
                              ),
                            ],
                          ),
                          style: gs(20, lh: 26, w: FontWeight.w700, c: c.ink),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 20),
                        child: BadgeGrid(badges: items, showRule: true),
                      ),
                    ],
                  );
                  return AcornRefresh(
                    onRefresh: GamificationRepository.instance.refresh,
                    edgeOffset: MediaQuery.paddingOf(context).top,
                    child: ListView(
                      physics: const ClampingScrollPhysics(
                        parent: AlwaysScrollableScrollPhysics(),
                      ),
                      padding: EdgeInsets.only(
                        top: 24,
                        bottom: MediaQuery.paddingOf(context).bottom,
                      ),
                      children: [
                        ResponsiveCenter(
                          maxWidth: 560,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 20,
                                ),
                                child: GamBar(
                                  value: list.total == 0
                                      ? 0
                                      : list.unlocked / list.total,
                                  track: c.track,
                                  fill: c.accent,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 20,
                                ),
                                child: Text(
                                  '${list.unlocked} / ${list.total}',
                                  style: gs(
                                    13,
                                    lh: 18,
                                    w: FontWeight.w600,
                                    c: c.inkSoft,
                                  ),
                                ),
                              ),
                              const SizedBox(height: 24),
                              if (open.isNotEmpty)
                                section(
                                  LocaleKeys.v2gam_badges_earned_section.tr(),
                                  open,
                                ),
                              if (open.isNotEmpty && locked.isNotEmpty)
                                const SizedBox(height: 28),
                              if (locked.isNotEmpty)
                                section(
                                  LocaleKeys.v2gam_badges_locked_section.tr(),
                                  locked,
                                ),
                            ],
                          ),
                        ),
                      ],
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
