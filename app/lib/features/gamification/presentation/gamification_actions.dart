/// Gamification — boshqa ekranlar uchun ochiq API (bitta import).
///
/// ```dart
/// import 'package:falaq_nashr/features/gamification/presentation/gamification_actions.dart';
///
/// showGoalSheet(context);                       // V2Goal
/// showGoalReachedCelebration(context);          // V2Celebration
/// showLevelUp(context, level);                  // V2LevelUp
/// showBadgeUnlocked(context, badge);            // V2Badge
/// showBadgeUnlockedByCode(context, 'NIGHT_READER');
/// openRewards(context);                         // V2Rewards
/// openGiftBox(context);                         // V2Gift
/// openWrapped(context);                         // V2Wrapped
/// openLeaderboard(context);                     // V2LeaderFriends/Month/Year
/// openLeaderboardPrizes(context);               // V2LeaderPrizes
/// showLeaderboardWin(context);                  // V2LeaderWin
/// ```
///
/// Barcha bayram oynalari root navigator'da (pastki menyu ustida) ochiladi.
library;

import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import '../../../core/router/app_routes.dart';
import '../../app_config/domain/app_config_service.dart';
import '../data/gamification_repository.dart';
import '../domain/gamification_feed.dart';
import 'overlays/badge_sheet.dart';

export '../domain/gamification_feed.dart'
    show GamBadge, GoalReachedPayload, LbScope, LbPeriod, GamLeaderboardAward;
export '../domain/gamification_models.dart' show GamLevel;
export 'overlays/badge_sheet.dart' show showBadgeUnlocked, showBadgeDetails;
export 'overlays/goal_celebration.dart' show showGoalReachedCelebration;
export 'overlays/goal_sheet.dart' show showGoalSheet;
export 'overlays/level_up_overlay.dart' show showLevelUp;
export 'gamification_celebrations.dart' show installGamificationCelebrations;

// ── Admin feature flag'lari (`app-config.featureFlags`) ─────────────────
// Server yubormasa — [AppConfig.defaultFlags] (bugungi xulq o'zgarmaydi).

/// "Sovg'alar" (V2Rewards / sovg'a qutisi) kirish nuqtalari.
bool get gamRewardsEnabled => AppConfigService.flag('gamification.rewards');

/// "Yil yakuni" (V2Wrapped) kirish nuqtasi. Standart flag `false` ("hali
/// tayyor emas"), lekin ulashish tugmasi bugun ko'rinadi (sahifa o'zi
/// "… dan ochiladi" deydi) — shuning uchun faqat server aniq `false`
/// yuborsa yashiriladi.
bool get gamWrappedEnabled =>
    AppConfigService.flag('gamification.wrapped', fallback: true);

/// Reyting sovrinlari (sovrin banneri, ⓘ "Sovrinlar va qoidalar").
bool get gamPrizesEnabled => AppConfigService.flag('social.prizes');

/// Nishon kodi bo'yicha V2Badge (`BADGE_UNLOCKED.badge.code`).
Future<void> showBadgeUnlockedByCode(BuildContext context, String code) async {
  final list = await GamificationRepository.instance.fetchBadges();
  final badge = list.byCode(code);
  if (badge == null || !context.mounted) return;
  await showBadgeUnlocked(context, badge);
}

/// V2Rewards — "Sovg'alar" (Profil menyusi, "Sovg'a qutisi tayyor" push'i).
Future<void> openRewards(BuildContext context) async {
  if (!gamRewardsEnabled) return;
  await context.push(AppRoutes.gamRewards);
}

/// V2Gift — sovg'a qutisini ochish ([giftId] berilmasa — birinchi tayyori).
Future<void> openGiftBox(BuildContext context, {String? giftId}) =>
    context.push(AppRoutes.gamGift, extra: giftId);

/// V2Wrapped — "Yil yakuni".
Future<void> openWrapped(BuildContext context) async {
  if (!gamWrappedEnabled) return;
  await context.push(AppRoutes.gamWrapped);
}

/// Reyting (Yutuqlar tabi ichida, pastki menyu bilan).
Future<void> openLeaderboard(
  BuildContext context, {
  LbScope scope = LbScope.friends,
  LbPeriod period = LbPeriod.week,
}) => context.push(
  '${AppRoutes.achievementsLeaderboard}?scope=${scope.name}&period=${period.name}',
);

/// V2LeaderPrizes — "Sovrinlar va qoidalar".
Future<void> openLeaderboardPrizes(
  BuildContext context, {
  LbPeriod period = LbPeriod.month,
}) async {
  if (!gamPrizesEnabled) return;
  await context.push(AppRoutes.gamLeaderPrizes, extra: period);
}

/// V2LeaderWin — `LEADERBOARD_WIN` celebration. [award] berilmasa —
/// olinmagan sovrin repository'dan olinadi.
Future<void> showLeaderboardWin(
  BuildContext context, {
  GamLeaderboardAward? award,
}) => context.push(AppRoutes.gamLeaderWin, extra: award);
