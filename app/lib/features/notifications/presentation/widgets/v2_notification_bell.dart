import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../injection_container.dart';
import '../bloc/notifications_bloc.dart';

/// v2 qo'ng'iroq tugmasi (V2Profile sarlavhasi): 44px surfaceSunken doira,
/// 22px ikonka, o'qilmagan bo'lsa 9px accent nuqta. Faqat `unread-count`
/// so'raladi; ro'yxatdan qaytgach son yangilanadi.
class V2NotificationBell extends StatelessWidget {
  const V2NotificationBell({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (_) =>
          sl<NotificationsBloc>()..add(const NotificationsUnreadCountRequested()),
      child: const _BellView(),
    );
  }
}

class _BellView extends StatelessWidget {
  const _BellView();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return BlocBuilder<NotificationsBloc, NotificationsState>(
      buildWhen: (p, n) => p.unreadCount != n.unreadCount,
      builder: (context, state) {
        final count = state.unreadCount;
        final label = count > 0
            ? LocaleKeys.v2notif_bell_new_a11y.tr(args: ['$count'])
            : LocaleKeys.v2notif_bell_a11y.tr();
        return Semantics(
          button: true,
          label: label,
          excludeSemantics: true,
          child: Material(
            color: c.surfaceSunken,
            shape: const CircleBorder(),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () async {
                await context.push(AppRoutes.notifications);
                if (context.mounted) {
                  context.read<NotificationsBloc>().add(
                    const NotificationsUnreadCountRequested(),
                  );
                }
              },
              child: SizedBox(
                width: 44,
                height: 44,
                child: Stack(
                  children: [
                    Center(child: AppIcon(AppIcons.bell, size: 22, color: c.ink)),
                    if (count > 0)
                      Positioned(
                        right: 10,
                        top: 10,
                        child: Container(
                          width: 9,
                          height: 9,
                          decoration: BoxDecoration(
                            color: c.accent,
                            shape: BoxShape.circle,
                            boxShadow: [
                              BoxShadow(color: c.surfaceSunken, spreadRadius: 2),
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
      },
    );
  }
}
