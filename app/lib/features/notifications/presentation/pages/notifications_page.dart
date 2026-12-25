import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/http_cache.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_button.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/responsive.dart';
import '../../../../injection_container.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../../data/models/notification_model.dart';
import '../bloc/notifications_bloc.dart';
import '../v2_icons.dart';
import '../widgets/v2_notif_kit.dart';
import '../../../../core/ui/acorn_refresh.dart';

/// V2Notifs (+ V2NotifEmpty) — bildirishnomalar ro'yxati.
class NotificationsPage extends StatelessWidget {
  const NotificationsPage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (_) =>
          sl<NotificationsBloc>()..add(const NotificationsLoadRequested()),
      child: const _NotificationsView(),
    );
  }
}

class _NotificationsView extends StatefulWidget {
  const _NotificationsView();

  @override
  State<_NotificationsView> createState() => _NotificationsViewState();
}

class _NotificationsViewState extends State<_NotificationsView> {
  final _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
  }

  void _onScroll() {
    if (!_scrollController.hasClients) return;
    final pos = _scrollController.position;
    if (pos.pixels >= pos.maxScrollExtent - 200) {
      context.read<NotificationsBloc>().add(
        const NotificationsLoadMoreRequested(),
      );
    }
  }

  /// Tortib yangilash — keshni chetlab, backenddan yangi ro'yxat.
  Future<void> _refresh() async {
    await sl<HttpCache>().invalidatePrefixes(['/api/v1/notifications/me']);
    if (!mounted) return;
    final bloc = context.read<NotificationsBloc>();
    bloc.add(const NotificationsLoadRequested());
    await Future.wait([
      Future<void>.delayed(const Duration(milliseconds: 600)),
      bloc.stream
          .firstWhere(
            (s) =>
                s.status == NotificationsStatus.success ||
                s.status == NotificationsStatus.failure,
          )
          .timeout(const Duration(seconds: 6), onTimeout: () => bloc.state),
    ]);
  }

  /// Ikki marta bosilganda detail sahifasi ikki marta ochilmasin.
  bool _opening = false;

  void _open(NotificationModel n) {
    if (_opening) return;
    _opening = true;
    if (!n.isRead) {
      context.read<NotificationsBloc>().add(
        NotificationMarkReadRequested(n.id),
      );
    }
    // Detail sahifasi (V2NotifDetail): refId bo'lsa kitob kartasi va
    // "Kitob sahifasi" tugmasi bilan.
    context
        .push(AppRoutes.notificationDetail, extra: n.copyWith(isRead: true))
        .whenComplete(() => _opening = false);
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return NotifStatusBarStyle(
      child: Scaffold(
        backgroundColor: c.bg,
        // Sarlavha holatga bog'liq emas — BlocBuilder'dan tashqarida.
        body: Column(
          children: [
            NotifHeader(
              title: LocaleKeys.v2notif_title.tr(),
              trailing: AppIconButton(
                icon: NotifIcons.sliders,
                iconSize: 22,
                tooltip: LocaleKeys.v2notif_settings_a11y.tr(),
                color: c.ink,
                onPressed: () => context.push(AppRoutes.notificationSettings),
              ),
            ),
            Expanded(
              child: BlocBuilder<NotificationsBloc, NotificationsState>(
                builder: (context, state) {
                  final side = context.pageHorizontalPadding(0);
                  final loading =
                      state.status == NotificationsStatus.loading &&
                      state.notifications.isEmpty;
                  final failed =
                      state.status == NotificationsStatus.failure &&
                      state.notifications.isEmpty;
                  // "O'qilmagan" ro'yxati serverdan (`?filter=unread`);
                  // o'qilgani darhol yashirinsin — lokal filtr ham.
                  final items = state.unreadOnly
                      ? state.notifications.where((n) => !n.isRead).toList()
                      : state.notifications;

                  Widget body;
                  if (loading) {
                    body = Center(
                      child: CircularProgressIndicator(color: c.primary),
                    );
                  } else if (failed) {
                    body = _ErrorView(
                      message: state.errorMessage,
                      onRetry: () => context.read<NotificationsBloc>().add(
                        const NotificationsLoadRequested(),
                      ),
                    );
                  } else if (items.isEmpty) {
                    body = AcornRefresh(
                      onRefresh: _refresh,
                      child: ListView(
                        physics: const ClampingScrollPhysics(
                          parent: AlwaysScrollableScrollPhysics(),
                        ),
                        padding: EdgeInsets.fromLTRB(
                          side.left + 32,
                          80,
                          side.right + 32,
                          24 + MediaQuery.viewPaddingOf(context).bottom,
                        ),
                        children: const [_EmptyView()],
                      ),
                    );
                  } else {
                    body = AcornRefresh(
                      onRefresh: _refresh,
                      child: _GroupedList(
                        controller: _scrollController,
                        items: items,
                        padding: EdgeInsets.fromLTRB(
                          side.left,
                          14,
                          side.right,
                          24 + MediaQuery.viewPaddingOf(context).bottom,
                        ),
                        loadingMore:
                            state.status == NotificationsStatus.loadingMore,
                        onTap: _open,
                      ),
                    );
                  }

                  return Column(
                    children: [
                      if (!loading && !failed) ...[
                        const SizedBox(height: 8),
                        Padding(
                          padding: EdgeInsets.fromLTRB(
                            side.left + 20,
                            0,
                            side.right + 12,
                            0,
                          ),
                          child: _FilterRow(
                            unreadOnly: state.unreadOnly,
                            unreadCount: state.unreadCount,
                            onChanged: (v) => context
                                .read<NotificationsBloc>()
                                .add(NotificationsFilterChanged(unreadOnly: v)),
                            onMarkAll: () => context
                                .read<NotificationsBloc>()
                                .add(const NotificationsMarkAllReadRequested()),
                          ),
                        ),
                      ],
                      Expanded(child: body),
                    ],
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

class _FilterRow extends StatelessWidget {
  const _FilterRow({
    required this.unreadOnly,
    required this.unreadCount,
    required this.onChanged,
    required this.onMarkAll,
  });

  final bool unreadOnly;
  final int unreadCount;
  final ValueChanged<bool> onChanged;
  final VoidCallback onMarkAll;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final unreadLabel = unreadCount > 0
        ? LocaleKeys.v2notif_filter_unread_count.tr(args: ['$unreadCount'])
        : LocaleKeys.v2notif_filter_unread.tr();
    return SizedBox(
      height: 44,
      child: Row(
        children: [
          // Chiplar bo'sh joyning hammasini oladi. Avval `Flexible` + `Spacer`
          // joyni teng bo'lishardi va "O'qilmagan · 1" yonida joy bo'la turib
          // "O'qil…" bo'lib kesilardi; endi faqat haqiqatan tor ekranda.
          Expanded(
            child: Row(
              children: [
                _Tab(
                  label: LocaleKeys.v2notif_filter_all.tr(),
                  selected: !unreadOnly,
                  onTap: () => onChanged(false),
                ),
                const SizedBox(width: 6),
                Flexible(
                  child: _Tab(
                    label: unreadLabel,
                    selected: unreadOnly,
                    onTap: () => onChanged(true),
                  ),
                ),
              ],
            ),
          ),
          if (unreadCount > 0)
            InkWell(
              borderRadius: BorderRadius.circular(999),
              onTap: onMarkAll,
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 44),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Align(
                    widthFactor: 1,
                    child: Text(
                      LocaleKeys.v2notif_mark_all_read.tr(),
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: c.primary,
                      ),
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

class _Tab extends StatelessWidget {
  const _Tab({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected ? c.ink : c.surfaceSunken,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Container(
            constraints: const BoxConstraints(minHeight: 36),
            padding: const EdgeInsets.symmetric(horizontal: 14),
            alignment: Alignment.center,
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: selected ? c.bg : c.ink,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Kunlarga guruhlangan ro'yxat ("BUGUN", "25 SENTABR 2026").
class _GroupedList extends StatelessWidget {
  const _GroupedList({
    required this.controller,
    required this.items,
    required this.padding,
    required this.loadingMore,
    required this.onTap,
  });

  final ScrollController controller;
  final List<NotificationModel> items;
  final EdgeInsets padding;
  final bool loadingMore;
  final ValueChanged<NotificationModel> onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    // [String sarlavha | NotificationModel] aralash ro'yxat.
    final rows = <Object>[];
    String? last;
    for (final n in items) {
      final label = notifDayLabel(context, n.createdAt);
      if (label != last) {
        rows.add(label);
        last = label;
      }
      rows.add(n);
    }
    return ListView.builder(
      controller: controller,
      physics: const ClampingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      padding: padding,
      itemCount: rows.length + (loadingMore ? 1 : 0),
      itemBuilder: (context, i) {
        if (i == rows.length) {
          return Padding(
            padding: const EdgeInsets.all(16),
            child: Center(child: CircularProgressIndicator(color: c.primary)),
          );
        }
        final row = rows[i];
        if (row is String) {
          return Padding(
            // Guruhlar orasida 14, sarlavha ostida 4+4.
            padding: EdgeInsets.fromLTRB(20, i == 0 ? 0 : 14, 20, 8),
            child: Semantics(
              header: true,
              child: Text(
                row.toUpperCase(),
                style: TextStyle(
                  fontSize: 13,
                  height: 18 / 13,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.52,
                  color: c.inkSoft,
                ),
              ),
            ),
          );
        }
        final n = row as NotificationModel;
        return _NotificationTile(notification: n, onTap: () => onTap(n));
      },
    );
  }
}

class _NotificationTile extends StatelessWidget {
  const _NotificationTile({required this.notification, required this.onTap});

  final NotificationModel notification;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final n = notification;
    final unread = !n.isRead;
    final visual = NotifVisual.of(n.type, c);
    final image = n.imageUrl;
    final iconWidget = AppIcon(visual.icon, size: 22, color: visual.fg);

    return Material(
      color: unread ? c.primarySoft : Colors.transparent,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 44,
                height: 44,
                alignment: Alignment.center,
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(
                  color: image != null && image.isNotEmpty
                      ? c.surfaceSunken
                      : visual.bg,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: image != null && image.isNotEmpty
                    ? NotifNetworkImage(
                        url: image,
                        width: 44,
                        height: 44,
                        fallback: Center(child: iconWidget),
                      )
                    : iconWidget,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.baseline,
                      textBaseline: TextBaseline.alphabetic,
                      children: [
                        Expanded(
                          child: Text(
                            n.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 15,
                              height: 20 / 15,
                              fontWeight: unread
                                  ? FontWeight.w700
                                  : FontWeight.w600,
                              color: c.ink,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          notifTime(n.createdAt),
                          style: TextStyle(fontSize: 12, color: c.inkSoft),
                        ),
                      ],
                    ),
                    if (n.body.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        n.body,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 13,
                          height: 18 / 13,
                          color: c.inkSoft,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (unread) ...[
                const SizedBox(width: 12),
                Semantics(
                  label: LocaleKeys.v2notif_unread_a11y.tr(),
                  child: Container(
                    width: 9,
                    height: 9,
                    margin: const EdgeInsets.only(top: 6),
                    decoration: BoxDecoration(
                      color: c.primary,
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// V2NotifEmpty: 132px doira, qo'ng'iroq + yong'oq nishoni.
class _EmptyView extends StatelessWidget {
  const _EmptyView();

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Column(
      children: [
        SizedBox(
          width: 132,
          height: 132,
          child: Stack(
            children: [
              Container(
                width: 132,
                height: 132,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: c.primarySoft,
                  shape: BoxShape.circle,
                ),
                child: AppIcon(
                  NotifIcons.bellEmpty,
                  size: 56,
                  color: c.primary,
                ),
              ),
              Positioned(
                right: 18,
                top: 20,
                child: Container(
                  width: 28,
                  height: 28,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: c.accentSoft,
                    shape: BoxShape.circle,
                    border: Border.all(color: c.bg, width: 3),
                  ),
                  child: const AcornIcon(size: 16),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),
        Text(
          LocaleKeys.v2notif_empty_title.tr(),
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 22,
            height: 28 / 22,
            fontWeight: FontWeight.w700,
            color: c.ink,
          ),
        ),
        const SizedBox(height: 10),
        Text(
          LocaleKeys.v2notif_empty_body.tr(),
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 15, height: 21 / 15, color: c.inkSoft),
        ),
        const SizedBox(height: 20),
        AppButton.soft(
          label: LocaleKeys.v2notif_empty_action.tr(),
          icon: NotifIcons.gear,
          expand: false,
          onPressed: () => context.push(AppRoutes.notificationSettings),
        ),
      ],
    );
  }
}

class _ErrorView extends StatelessWidget {
  const _ErrorView({required this.message, required this.onRetry});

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
              message ?? LocaleKeys.v2notif_load_error.tr(),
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
