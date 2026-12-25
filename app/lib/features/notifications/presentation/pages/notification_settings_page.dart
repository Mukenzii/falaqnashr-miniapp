import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/services/notification_permission_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../core/utils/toast_helper.dart';
import '../../../../injection_container.dart';
import '../../data/models/notification_model.dart';
import '../bloc/notification_preferences_bloc.dart';
import '../v2_icons.dart';
import '../widgets/v2_notif_kit.dart';

/// V2NotifSettings — `GET/PUT /notifications/preferences`: global `enabled`
/// + alohida turlar (`disabledTypes`, dizayn tartibida; `SYSTEM` — o'chirib
/// bo'lmaydi, ro'yxatda yo'q). Eslatma vaqti faqat o'qiladi (server
/// `reminderTime` bersa ko'rsatiladi; manbasi `PUT /me/goal`).
class NotificationSettingsPage extends StatelessWidget {
  const NotificationSettingsPage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (_) =>
          sl<NotificationPreferencesBloc>()
            ..add(const NotificationPreferencesLoadRequested()),
      child: const _NotificationSettingsView(),
    );
  }
}

class _TypeRow {
  const _TypeRow(this.type, this.titleKey, this.icon, {this.accent = false});

  final NotificationType type;
  final String titleKey;
  final AppIconData icon;
  final bool accent;
}

class _NotificationSettingsView extends StatefulWidget {
  const _NotificationSettingsView();

  @override
  State<_NotificationSettingsView> createState() =>
      _NotificationSettingsViewState();
}

class _NotificationSettingsViewState extends State<_NotificationSettingsView> {
  static const List<_TypeRow> _types = [
    _TypeRow(
      NotificationType.newBook,
      LocaleKeys.v2notif_type_new_book,
      AppIcons.book,
    ),
    _TypeRow(
      NotificationType.reminder,
      LocaleKeys.v2notif_type_reminder,
      AppIcons.bell,
      accent: true,
    ),
    _TypeRow(
      NotificationType.achievement,
      LocaleKeys.v2notif_type_achievement,
      NotifIcons.gift,
      accent: true,
    ),
    _TypeRow(
      NotificationType.promo,
      LocaleKeys.v2notif_type_promo,
      NotifIcons.tag,
    ),
    _TypeRow(
      NotificationType.subscriptionExpiry,
      LocaleKeys.v2notif_type_subscription_expiry,
      NotifIcons.calendar,
    ),
    _TypeRow(
      NotificationType.licenseExpiry,
      LocaleKeys.v2notif_type_license,
      NotifIcons.calendar,
    ),
    _TypeRow(
      NotificationType.reviewReply,
      LocaleKeys.v2notif_type_review_reply,
      NotifIcons.message,
    ),
  ];

  @override
  void initState() {
    super.initState();
    // OT ruxsatini qayta o'qiymiz — banner va togllar to'g'ri ko'rinsin.
    NotificationPermissionService.instance.refresh();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return NotifStatusBarStyle(
      child: Scaffold(
        backgroundColor: c.bg,
        body: Column(
          children: [
            NotifHeader(title: LocaleKeys.v2notif_settings_title.tr()),
            Expanded(
              child:
                  BlocConsumer<
                    NotificationPreferencesBloc,
                    NotificationPreferencesState
                  >(
                    listenWhen: (p, n) =>
                        n.errorMessage != null &&
                        p.errorMessage != n.errorMessage,
                    listener: (context, state) => AppToast.showError(
                      context,
                      message:
                          state.errorMessage ??
                          LocaleKeys.v2notif_save_error.tr(),
                    ),
                    // Builder faqat status/prefs (va xato ekranida xabar)
                    // ni o'qiydi — qolgan emit'larda qayta qurilmaydi.
                    buildWhen: (p, n) =>
                        p.status != n.status ||
                        p.prefs != n.prefs ||
                        (n.status == NotifPrefsStatus.failure &&
                            p.errorMessage != n.errorMessage),
                    builder: (context, state) {
                      if (state.status == NotifPrefsStatus.loading) {
                        return Center(
                          child: CircularProgressIndicator(color: c.primary),
                        );
                      }
                      if (state.status == NotifPrefsStatus.failure &&
                          state.prefs == const NotificationPreferences()) {
                        return _Error(
                          message: state.errorMessage,
                          onRetry: () =>
                              context.read<NotificationPreferencesBloc>().add(
                                const NotificationPreferencesLoadRequested(),
                              ),
                        );
                      }
                      return ValueListenableBuilder<bool>(
                        valueListenable:
                            NotificationPermissionService.instance.isGranted,
                        builder: (context, osOn, _) =>
                            _content(context, state.prefs, osOn),
                      );
                    },
                  ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _content(
    BuildContext context,
    NotificationPreferences prefs,
    bool osOn,
  ) {
    final c = context.c;
    final bloc = context.read<NotificationPreferencesBloc>();
    final side = context.pageHorizontalPadding(0);
    final typesEnabled = osOn && prefs.enabled;

    return ListView(
      padding: EdgeInsets.fromLTRB(
        side.left + 20,
        14,
        side.right + 20,
        24 + MediaQuery.viewPaddingOf(context).bottom,
      ),
      children: [
        // OT ruxsati o'chiq bo'lsa — "Yoqish" eslatmasi (tizim sozlamalari).
        if (!osOn) ...[const _PermissionBanner(), const SizedBox(height: 14)],
        _Card(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          child: Opacity(
            opacity: osOn ? 1 : .5,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 72),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          LocaleKeys.v2notif_all_label.tr(),
                          style: TextStyle(
                            fontSize: 16,
                            height: 22 / 16,
                            fontWeight: FontWeight.w700,
                            color: c.ink,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          LocaleKeys.v2notif_all_desc.tr(),
                          style: TextStyle(
                            fontSize: 13,
                            height: 18 / 13,
                            color: c.inkSoft,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  V2Switch(
                    value: prefs.enabled,
                    label: LocaleKeys.v2notif_all_label.tr(),
                    onChanged: osOn
                        ? (v) => bloc.add(NotificationPreferencesEnabledToggled(v))
                        : null,
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 20),
        Semantics(
          header: true,
          child: Text(
            LocaleKeys.v2notif_types.tr().toUpperCase(),
            style: TextStyle(
              fontSize: 13,
              height: 18 / 13,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.52,
              color: c.inkSoft,
            ),
          ),
        ),
        const SizedBox(height: 14),
        _Card(
          child: Opacity(
            opacity: typesEnabled ? 1 : .5,
            child: Column(
              children: [
                for (var i = 0; i < _types.length; i++)
                  _TypeTile(
                    row: _types[i],
                    first: i == 0,
                    subtitle:
                        _types[i].type == NotificationType.reminder &&
                            prefs.reminderTime != null
                        ? LocaleKeys.v2notif_reminder_daily.tr(
                            args: [prefs.reminderTime!],
                          )
                        : null,
                    value: !prefs.disabledTypes.contains(
                      _types[i].type.toApiString(),
                    ),
                    onChanged: typesEnabled
                        ? (v) => bloc.add(
                            NotificationPreferencesTypeToggled(
                              _types[i].type,
                              v,
                            ),
                          )
                        : null,
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// r20 karta: surface, outline, shadowCard.
class _Card extends StatelessWidget {
  const _Card({required this.child, this.padding = EdgeInsets.zero});

  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      padding: padding,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: c.outline),
        boxShadow: AppShadows.card(c.isDark),
      ),
      child: child,
    );
  }
}

class _TypeTile extends StatelessWidget {
  const _TypeTile({
    required this.row,
    required this.first,
    required this.value,
    required this.onChanged,
    this.subtitle,
  });

  final _TypeRow row;
  final bool first;

  /// Ixtiyoriy izoh ("Har kuni 21:00") — faqat o'qish uchun.
  final String? subtitle;
  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final title = row.titleKey.tr();
    return Container(
      constraints: const BoxConstraints(minHeight: 60),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      decoration: BoxDecoration(
        border: first ? null : Border(top: BorderSide(color: c.outline)),
      ),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: row.accent ? c.accentSoft : c.primarySoft,
              borderRadius: BorderRadius.circular(11),
            ),
            child: AppIcon(
              row.icon,
              size: 20,
              color: row.accent ? c.accent : c.primary,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 15,
                    height: 20 / 15,
                    fontWeight: FontWeight.w600,
                    color: c.ink,
                  ),
                ),
                if (subtitle != null)
                  Text(
                    subtitle!,
                    style: TextStyle(
                      fontSize: 13,
                      height: 18 / 13,
                      color: c.inkSoft,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          V2Switch(value: value, label: title, onChanged: onChanged),
        ],
      ),
    );
  }
}

/// OT (Android/iOS) ruxsati o'chiq — doimiy eslatma; bosilsa tizim
/// sozlamalari ochiladi (`NotificationPermissionService`).
class _PermissionBanner extends StatelessWidget {
  const _PermissionBanner();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final service = NotificationPermissionService.instance;
    return Material(
      color: c.primarySoft,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: service.openSystemSettings,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: c.surface,
                  shape: BoxShape.circle,
                ),
                child: AppIcon(NotifIcons.bellOff, size: 22, color: c.primary),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      LocaleKeys.notification_permission_off_title.tr(),
                      style: TextStyle(
                        fontSize: 14,
                        height: 20 / 14,
                        fontWeight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      LocaleKeys.notification_permission_off_desc.tr(),
                      style: TextStyle(
                        fontSize: 12,
                        height: 16 / 12,
                        color: c.inkSoft,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: c.primaryStrong,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  LocaleKeys.notification_permission_off_action.tr(),
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: c.onPrimary,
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

class _Error extends StatelessWidget {
  const _Error({required this.message, required this.onRetry});

  final String? message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              message ?? LocaleKeys.v2notif_save_error.tr(),
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 15, height: 21 / 15, color: c.inkSoft),
            ),
            const SizedBox(height: 16),
            AppButton.soft(
              label: LocaleKeys.v2notif_retry.tr(),
              expand: false,
              onPressed: onRetry,
            ),
          ],
        ),
      ),
    );
  }
}
