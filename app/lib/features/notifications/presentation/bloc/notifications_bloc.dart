import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import '../../../../core/storage/bloc_cache.dart';
import '../../data/models/notification_model.dart';
import '../../domain/usecases/notifications_usecases.dart';

// ── Events ────────────────────────────────────────────────────────────────────
abstract class NotificationsEvent extends Equatable {
  const NotificationsEvent();
  @override
  List<Object?> get props => [];
}

class NotificationsLoadRequested extends NotificationsEvent {
  const NotificationsLoadRequested();
}

class NotificationsLoadMoreRequested extends NotificationsEvent {
  const NotificationsLoadMoreRequested();
}

class NotificationMarkReadRequested extends NotificationsEvent {
  final String id;
  const NotificationMarkReadRequested(this.id);
  @override
  List<Object?> get props => [id];
}

class NotificationsMarkAllReadRequested extends NotificationsEvent {
  const NotificationsMarkAllReadRequested();
}

class NotificationsUnreadCountRequested extends NotificationsEvent {
  const NotificationsUnreadCountRequested();
}

/// "Barchasi" ↔ "O'qilmagan" tabi — ro'yxat serverdan `?filter=unread`
/// bilan qayta yuklanadi (faqat birinchi sahifa emas, barcha o'qilmaganlar).
class NotificationsFilterChanged extends NotificationsEvent {
  final bool unreadOnly;
  const NotificationsFilterChanged({required this.unreadOnly});
  @override
  List<Object?> get props => [unreadOnly];
}

// ── State ─────────────────────────────────────────────────────────────────────
enum NotificationsStatus { initial, loading, success, failure, loadingMore }

class NotificationsState extends Equatable {
  final NotificationsStatus status;
  final List<NotificationModel> notifications;
  final int unreadCount;
  final int currentPage;
  final bool hasMore;
  final String? errorMessage;

  /// "O'qilmagan" tabi tanlangan ([notifications] — serverning
  /// `?filter=unread` javobi).
  final bool unreadOnly;

  const NotificationsState({
    this.status = NotificationsStatus.initial,
    this.notifications = const [],
    this.unreadCount = 0,
    this.currentPage = 1,
    this.hasMore = true,
    this.errorMessage,
    this.unreadOnly = false,
  });

  NotificationsState copyWith({
    NotificationsStatus? status,
    List<NotificationModel>? notifications,
    int? unreadCount,
    int? currentPage,
    bool? hasMore,
    String? errorMessage,
    bool? unreadOnly,
  }) =>
      NotificationsState(
        status: status ?? this.status,
        notifications: notifications ?? this.notifications,
        unreadCount: unreadCount ?? this.unreadCount,
        currentPage: currentPage ?? this.currentPage,
        hasMore: hasMore ?? this.hasMore,
        errorMessage: errorMessage,
        unreadOnly: unreadOnly ?? this.unreadOnly,
      );

  @override
  List<Object?> get props =>
      [
        status,
        notifications,
        unreadCount,
        currentPage,
        hasMore,
        errorMessage,
        unreadOnly,
      ];
}

// ── Bloc ──────────────────────────────────────────────────────────────────────
class NotificationsBloc extends Bloc<NotificationsEvent, NotificationsState> {
  final GetNotificationsUseCase getNotifications;
  final GetUnreadCountUseCase getUnreadCount;
  final MarkAsReadUseCase markAsRead;
  final MarkAllAsReadUseCase markAllAsRead;
  final BlocCache blocCache;

  static const int _limit = 20;

  NotificationsBloc({
    required this.getNotifications,
    required this.getUnreadCount,
    required this.markAsRead,
    required this.markAllAsRead,
    required this.blocCache,
  }) : super(
          NotificationsState(
            unreadCount: blocCache.read('notifications_unread_count')?['count'] as int? ?? 0,
            notifications: _readNotifications(blocCache),
          ),
        ) {
    on<NotificationsLoadRequested>(_onLoad);
    on<NotificationsLoadMoreRequested>(_onLoadMore);
    on<NotificationMarkReadRequested>(_onMarkRead);
    on<NotificationsMarkAllReadRequested>(_onMarkAllRead);
    on<NotificationsUnreadCountRequested>(_onUnreadCount);
    on<NotificationsFilterChanged>(_onFilterChanged);
  }

  String? get _filter => state.unreadOnly ? 'unread' : null;

  /// Keshga faqat "Barchasi" ro'yxati yoziladi.
  void _writeListCache(List<NotificationModel> list) {
    if (state.unreadOnly) return;
    blocCache.write('notifications_list', {
      'list': list.map((n) => n.toJson()).toList(),
    });
  }

  Future<void> _onFilterChanged(
    NotificationsFilterChanged event,
    Emitter<NotificationsState> emit,
  ) async {
    if (event.unreadOnly == state.unreadOnly) return;
    // Darhol: "O'qilmagan" — joriy ro'yxatdan; "Barchasi" — keshdan.
    final seed = event.unreadOnly
        ? state.notifications.where((n) => !n.isRead).toList()
        : _readNotifications(blocCache);
    emit(state.copyWith(
      unreadOnly: event.unreadOnly,
      notifications: seed,
      status: seed.isEmpty
          ? NotificationsStatus.loading
          : NotificationsStatus.success,
      currentPage: 1,
      hasMore: true,
    ));
    await _onLoad(const NotificationsLoadRequested(), emit);
  }

  static List<NotificationModel> _readNotifications(BlocCache blocCache) {
    final cached = blocCache.read('notifications_list');
    if (cached != null && cached['list'] is List) {
      try {
        final list = cached['list'] as List;
        return list
            .map((item) => NotificationModel.fromJson(item as Map<String, dynamic>))
            .toList();
      } catch (_) {}
    }
    return const [];
  }

  Future<void> _onLoad(
    NotificationsLoadRequested event,
    Emitter<NotificationsState> emit,
  ) async {
    final isAlreadyLoaded = state.notifications.isNotEmpty;
    emit(state.copyWith(status: isAlreadyLoaded ? NotificationsStatus.success : NotificationsStatus.loading));
    final unreadOnly = state.unreadOnly;
    final result = await getNotifications(
      page: 1,
      limit: _limit,
      filter: _filter,
    );
    // Javob kelguncha tab almashgan bo'lsa — eski javob tashlanadi.
    if (state.unreadOnly != unreadOnly) return;
    result.fold(
      (f) => emit(state.copyWith(
        status: NotificationsStatus.failure,
        errorMessage: f.message,
      )),
      (list) {
        _writeListCache(list);
        emit(state.copyWith(
          status: NotificationsStatus.success,
          notifications: list,
          currentPage: 1,
          hasMore: list.length >= _limit,
          errorMessage: null,
        ));
      },
    );
    // unread count ni ham yangilaymiz
    final countResult = await getUnreadCount();
    countResult.fold((_) {}, (count) {
      blocCache.write('notifications_unread_count', {'count': count});
      emit(state.copyWith(unreadCount: count));
    });
  }

  Future<void> _onLoadMore(
    NotificationsLoadMoreRequested event,
    Emitter<NotificationsState> emit,
  ) async {
    if (!state.hasMore || state.status == NotificationsStatus.loadingMore) return;
    emit(state.copyWith(status: NotificationsStatus.loadingMore));
    final nextPage = state.currentPage + 1;
    final unreadOnly = state.unreadOnly;
    final result = await getNotifications(
      page: nextPage,
      limit: _limit,
      filter: _filter,
    );
    if (state.unreadOnly != unreadOnly) return;
    result.fold(
      (f) => emit(state.copyWith(
        status: NotificationsStatus.failure,
        errorMessage: f.message,
      )),
      (list) => emit(state.copyWith(
        status: NotificationsStatus.success,
        notifications: [...state.notifications, ...list],
        currentPage: nextPage,
        hasMore: list.length >= _limit,
        errorMessage: null,
      )),
    );
  }

  Future<void> _onMarkRead(
    NotificationMarkReadRequested event,
    Emitter<NotificationsState> emit,
  ) async {
    // Optimistic update
    final updated = state.notifications
        .map((n) => n.id == event.id ? n.copyWith(isRead: true) : n)
        .toList();
    final newUnread =
        (state.unreadCount - 1).clamp(0, state.unreadCount);
    blocCache.write('notifications_unread_count', {'count': newUnread});
    _writeListCache(updated);

    emit(state.copyWith(notifications: updated, unreadCount: newUnread));
    await markAsRead(event.id);
  }

  Future<void> _onMarkAllRead(
    NotificationsMarkAllReadRequested event,
    Emitter<NotificationsState> emit,
  ) async {
    blocCache.write('notifications_unread_count', {'count': 0});
    final updated = state.notifications
        .map((n) => n.copyWith(isRead: true))
        .toList();
    _writeListCache(updated);

    emit(state.copyWith(
      notifications: updated,
      unreadCount: 0,
    ));
    await markAllAsRead();
  }

  Future<void> _onUnreadCount(
    NotificationsUnreadCountRequested event,
    Emitter<NotificationsState> emit,
  ) async {
    final result = await getUnreadCount();
    result.fold(
      (_) {},
      (count) {
        blocCache.write('notifications_unread_count', {'count': count});
        emit(state.copyWith(unreadCount: count));
      },
    );
  }
}
