import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/form_status.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../injection_container.dart';
import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../auth/presentation/bloc/auth_event.dart';
import '../../../auth/presentation/bloc/auth_state.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../../../subscriptions/presentation/widgets/premium_icon.dart';
import '../active_subscription.dart';
import '../profile_gamification.dart';
import '../v2_icons.dart';
import '../widgets/v2_kit.dart';

/// V2Delete — "Hisobni o'chirish" (`DELETE /auth/account`). Tasdiq belgisi
/// qo'yilmaguncha tugma nofaol. Muvaffaqiyatda AuthBloc `unauthenticated`
/// beradi va ilova o'zi ro'yxatdan o'tish sahifasiga o'tadi.
class DeleteAccountPage extends StatefulWidget {
  const DeleteAccountPage({super.key});

  @override
  State<DeleteAccountPage> createState() => _DeleteAccountPageState();
}

class _DeleteAccountPageState extends State<DeleteAccountPage> {
  bool _confirmed = false;
  bool _deleting = false;
  ActiveSubInfo? _sub;

  @override
  void initState() {
    super.initState();
    if (!sl<ReviewModeService>().isPaymentHidden) {
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        final sub = await ActiveSubInfo.load(apiLangFromLocale(context.locale));
        if (mounted) setState(() => _sub = sub);
      });
    }
  }

  void _delete() {
    if (_deleting) return; // ikki marta bosish — ikkinchi DELETE ketmasin
    setState(() => _deleting = true);
    context.read<AuthBloc>().add(const AuthDeleteAccountRequested());
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final side = context.pageHorizontalPadding(0);
    return BlocListener<AuthBloc, AuthState>(
      listenWhen: (prev, curr) => _deleting && prev.status != curr.status,
      listener: (context, state) {
        if (state.status == FormStatus.failure) {
          setState(() => _deleting = false);
          if (state.errorMessage != null) {
            AppToast.showError(context, message: state.errorMessage!);
          }
        }
      },
      child: ProfileStatusBarStyle(
        child: Scaffold(
          backgroundColor: c.bg,
          body: Column(
            children: [
              ProfilePageHeader(
                title: LocaleKeys.v2profile_delete_account.tr(),
                designTop: 54,
                bottom: 6,
                gap: 4,
                backIcon: ProfileIcons.backBold,
              ),
              Expanded(
                child: SingleChildScrollView(
                  padding: EdgeInsets.fromLTRB(
                    side.left + 20,
                    10,
                    side.right + 20,
                    24,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 56,
                        height: 56,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: c.errorSoft,
                          borderRadius: BorderRadius.circular(AppRadius.lg),
                        ),
                        child: AppIcon(
                          ProfileIcons.trashLines,
                          size: 28,
                          color: c.errorStrong,
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        LocaleKeys.v2profile_delete_heading.tr(),
                        style: TextStyle(
                          fontSize: 24,
                          height: 30 / 24,
                          fontWeight: FontWeight.w800,
                          color: c.ink,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        LocaleKeys.v2profile_delete_lead.tr(),
                        style: TextStyle(
                          fontSize: 15,
                          height: 21 / 15,
                          color: c.inkSoft,
                        ),
                      ),
                      const SizedBox(height: 10),
                      _LossList(sub: _sub),
                      const SizedBox(height: 18),
                      _ConfirmCheck(
                        value: _confirmed,
                        onChanged: _deleting
                            ? null
                            : (v) => setState(() => _confirmed = v),
                      ),
                    ],
                  ),
                ),
              ),
              ProfileBottomBar(
                designBottom: 30,
                color: c.surface,
                child: ResponsiveCenter(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      ProfileDangerButton(
                        label: LocaleKeys.v2profile_delete_account.tr(),
                        loading: _deleting,
                        onPressed: _confirmed ? _delete : null,
                      ),
                      const SizedBox(height: 8),
                      AppButton.ghost(
                        label: LocaleKeys.v2profile_cancel.tr(),
                        expand: true,
                        onPressed: _deleting
                            ? null
                            : () => Navigator.of(context).maybePop(),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Yo'qotiladiganlar ro'yxati (outline kartada, r18).
class _LossList extends StatelessWidget {
  const _LossList({required this.sub});

  final ActiveSubInfo? sub;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final gam = ProfileGam.current();
    final plan = sub?.planName;
    final rows = <(Widget, String)>[
      (
        const AcornIcon(size: 20),
        LocaleKeys.v2profile_delete_acorns.tr(
          namedArgs: {
            'acorns': formatThousands(gam.summary.acorns),
            'level': '${gam.level.index}',
          },
        ),
      ),
      (
        AppIcon(ProfileIcons.bookmark, size: 20, color: c.inkSoft),
        LocaleKeys.v2profile_delete_library.tr(),
      ),
      if (plan != null && plan.isNotEmpty)
        (
          PremiumIcon(tier: sub?.tier, width: 22, height: 19),
          LocaleKeys.v2profile_delete_subscription.tr(args: [plan]),
        ),
      (
        // Dizaynda olov rangi qat'iy #F08C14 (light accent).
        const AppIcon(AppIcons.flame, size: 20, color: Color(0xFFF08C14)),
        LocaleKeys.v2profile_delete_streak.tr(
          namedArgs: {
            'days': '${gam.summary.streakDays}',
            'badges': '${gam.summary.badgesUnlocked}',
          },
        ),
      ),
    ];
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: c.outline),
      ),
      child: Column(
        children: [
          for (final (icon, text) in rows)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 10),
              child: Row(
                children: [
                  Container(
                    width: 36,
                    height: 36,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: c.surfaceSunken,
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                    ),
                    child: icon,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      text,
                      style: TextStyle(
                        fontSize: 15,
                        height: 20 / 15,
                        color: c.ink,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _ConfirmCheck extends StatelessWidget {
  const _ConfirmCheck({required this.value, required this.onChanged});

  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      checked: value,
      enabled: onChanged != null,
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onChanged == null ? null : () => onChanged!(!value),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AnimatedContainer(
              duration: AppMotion.fast,
              width: 24,
              height: 24,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: value ? c.error : Colors.transparent,
                borderRadius: BorderRadius.circular(6),
                border: value ? null : Border.all(color: c.divider, width: 2),
              ),
              child: value
                  ? const AppIcon(
                      AppIcons.check,
                      size: 16,
                      strokeWidth: 3,
                      color: Colors.white,
                    )
                  : null,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                LocaleKeys.v2profile_delete_confirm_check.tr(),
                style: TextStyle(fontSize: 15, height: 21 / 15, color: c.ink),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
