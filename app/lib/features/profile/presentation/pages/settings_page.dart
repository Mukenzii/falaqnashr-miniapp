import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/constants/legal_links.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../injection_container.dart';
import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../library/data/models/library_models.dart';
import '../../../gamification/presentation/gamification_actions.dart';
import '../profile_gamification.dart';
import '../v2_icons.dart';
import '../widgets/v2_kit.dart';

/// "Sozlamalar" (profil menyusidan). V2 da alohida dizayn yo'q — profil
/// menyusi uslubida: eslatmalar, kunlik maqsad, yuklab olinganlar, hujjatlar,
/// hisobni o'chirish.
class SettingsPage extends StatelessWidget {
  const SettingsPage({super.key});

  Future<void> _openLegal(BuildContext context, String url) async {
    final ok = await LegalLinks.open(url);
    if (!ok && context.mounted) {
      AppToast.showError(
        context,
        message: LocaleKeys.profile_link_open_error.tr(),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    context.watch<AuthBloc>();
    // Kunlik maqsad qatori sheet'dan keyin darhol yangilanishi uchun.
    return ListenableBuilder(
      listenable: ProfileGam.listenable,
      builder: (context, _) => _content(context),
    );
  }

  Widget _content(BuildContext context) {
    final c = context.c;
    final isAuthenticated =
        sl<AuthHiveService>().getAccessToken()?.isNotEmpty == true;
    final side = context.pageHorizontalPadding(0);
    final summary = ProfileGam.current().summary;
    final pending = summary.pendingGoalMinutes;
    final goalText = pending != null && pending != summary.goalMinutes
        ? LocaleKeys.v2profile_goal_pending.tr(
            args: ['${summary.goalMinutes}', '$pending'],
          )
        : LocaleKeys.v2profile_goal_minutes.tr(
            args: ['${summary.goalMinutes}'],
          );

    final groups = <List<ProfileMenuItem>>[
      if (isAuthenticated)
        [
          ProfileMenuItem(
            title: LocaleKeys.v2profile_settings_notifications.tr(),
            icon: ProfileIcons.bell,
            iconBg: c.accentSoft,
            iconFg: c.accent,
            onTap: () => context.push(AppRoutes.notificationSettings),
          ),
          ProfileMenuItem(
            title: LocaleKeys.v2profile_settings_goal.tr(),
            subtitle: goalText,
            icon: ProfileIcons.target,
            iconBg: c.accentSoft,
            iconFg: c.accent,
            // V2Goal sheet: maqsad istalgan vaqtda o'zgaradi, yangi qiymat
            // ertadan kuchga kiradi (GamificationRepository.setGoal).
            onTap: () => showGoalSheet(context),
          ),
          ProfileMenuItem(
            title: LocaleKeys.v2profile_settings_downloads.tr(),
            icon: AppIcons.download,
            iconBg: c.primarySoft,
            iconFg: c.primary,
            onTap: () => context.go(
              '${AppRoutes.library}?tab=${LibraryTab.downloaded.index}',
            ),
          ),
        ],
      [
        ProfileMenuItem(
          title: LocaleKeys.profile_terms_of_use.tr(),
          icon: ProfileIcons.document,
          onTap: () => _openLegal(context, LegalLinks.termsOfService),
        ),
        ProfileMenuItem(
          title: LocaleKeys.profile_privacy_policy.tr(),
          icon: ProfileIcons.shield,
          onTap: () => _openLegal(context, LegalLinks.privacyPolicy),
        ),
        ProfileMenuItem(
          title: LocaleKeys.profile_public_offer.tr(),
          icon: ProfileIcons.document,
          onTap: () => _openLegal(context, LegalLinks.publicOffer),
        ),
      ],
      if (isAuthenticated)
        [
          ProfileMenuItem(
            title: LocaleKeys.v2profile_delete_account.tr(),
            icon: AppIcons.trash,
            iconBg: c.errorSoft,
            iconFg: c.errorStrong,
            titleColor: c.errorStrong,
            onTap: () => context.push(AppRoutes.deleteAccount),
          ),
        ],
    ];

    return ProfileStatusBarStyle(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            ProfilePageHeader(title: LocaleKeys.v2profile_settings.tr()),
            Expanded(
              child: ListView.separated(
                padding: EdgeInsets.fromLTRB(
                  side.left + 20,
                  20,
                  side.right + 20,
                  20 + MediaQuery.viewPaddingOf(context).bottom,
                ),
                itemCount: groups.length,
                separatorBuilder: (_, _) => const SizedBox(height: 20),
                itemBuilder: (_, i) => ProfileMenuGroup(items: groups[i]),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
