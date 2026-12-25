import 'package:equatable/equatable.dart';

enum NotificationType {
  newBook,
  promo,
  reminder,
  licenseExpiry,
  reviewReply, // sharhga nashriyot javob berdi (refId = bookId)
  achievement, // seriya, daraja, nishon, sovg'a qutisi (refId = null)
  subscriptionExpiry, // obuna tugashiga oz qoldi (deepLink)
  system, // ilova yangilanishi — sozlamada o'chirib bo'lmaydi
  unknown,
}

extension NotificationTypeX on NotificationType {
  static NotificationType fromString(String? s) {
    switch (s?.toUpperCase()) {
      case 'NEW_BOOK': return NotificationType.newBook;
      case 'PROMO': return NotificationType.promo;
      case 'REMINDER': return NotificationType.reminder;
      case 'LICENSE_EXPIRY': return NotificationType.licenseExpiry;
      case 'REVIEW_REPLY': return NotificationType.reviewReply;
      case 'ACHIEVEMENT': return NotificationType.achievement;
      case 'SUBSCRIPTION_EXPIRY': return NotificationType.subscriptionExpiry;
      case 'SYSTEM': return NotificationType.system;
      default: return NotificationType.unknown;
    }
  }

  String toApiString() {
    switch (this) {
      case NotificationType.newBook: return 'NEW_BOOK';
      case NotificationType.promo: return 'PROMO';
      case NotificationType.reminder: return 'REMINDER';
      case NotificationType.licenseExpiry: return 'LICENSE_EXPIRY';
      case NotificationType.reviewReply: return 'REVIEW_REPLY';
      case NotificationType.achievement: return 'ACHIEVEMENT';
      case NotificationType.subscriptionExpiry: return 'SUBSCRIPTION_EXPIRY';
      case NotificationType.system: return 'SYSTEM';
      case NotificationType.unknown: return 'UNKNOWN';
    }
  }
}

/// Matn maydoni: shartnomada oddiy satr (server foydalanuvchi tilida
/// saqlaydi); ehtiyot uchun i18n obyekt kelsa ham `uz` (yoki birinchisi).
String? _text(Object? v) {
  String? s;
  if (v is String) {
    s = v;
  } else if (v is Map && v.isNotEmpty) {
    s = (v['uz'] ?? v.values.first)?.toString();
  }
  s = s?.trim();
  return s == null || s.isEmpty ? null : s;
}

/// Bildirishnoma tugmasi (`actions[]`): `{ label, deepLink }`.
class NotificationAction extends Equatable {
  final String label;
  final String deepLink;

  const NotificationAction({required this.label, required this.deepLink});

  static NotificationAction? tryParse(Object? raw) {
    if (raw is! Map) return null;
    final label = _text(raw['label']);
    final link = _text(raw['deepLink']);
    if (label == null || link == null) return null;
    return NotificationAction(label: label, deepLink: link);
  }

  Map<String, dynamic> toJson() => {'label': label, 'deepLink': deepLink};

  @override
  List<Object?> get props => [label, deepLink];
}

/// `GET /notifications/me` elementi (BACKEND_API §3.25, swagger
/// `NotificationDto`): `{ id, type, title, body, isRead, refId, createdAt,
/// category, subtype, eyebrow, imageUrl, meta[], actions[], deepLink,
/// sender }`. v2 maydonlari bo'lmasa (eski yozuvlar) UI turdan hisoblaydi.
class NotificationModel extends Equatable {
  final String id;
  final NotificationType type;
  final String title;
  final String body;
  final bool isRead;
  final String? refId; // bog'liq kitob id (chuqur havola)
  final DateTime createdAt;

  /// Muqova/rasm (`imageUrl`).
  final String? imageUrl;

  /// `NEWS` | `ACHIEVEMENTS` | `SYSTEM`.
  final String? category;

  /// `NEW_BOOK` kichik turi: `NEW_AUDIO_EDITION` | `AUTHOR_NEW_RELEASE` |
  /// `BOOK_REQUEST_FULFILLED`.
  final String? subtype;

  /// Detail kartasidagi ustki yozuv ("YANGI AUDIOKITOB").
  final String? eyebrow;

  /// Chiplar ("6 s 20 d", "16 bob").
  final List<String> meta;

  /// Tugmalar ("Tinglash" → `falaq://book/:id/listen`).
  final List<NotificationAction> actions;

  /// Bosilganda ochiladigan manzil (kitobga bog'liq bo'lmagan turlarda).
  final String? deepLink;

  /// Yuboruvchi ("Falaq Nashr").
  final String? sender;

  const NotificationModel({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.isRead,
    this.refId,
    required this.createdAt,
    this.imageUrl,
    this.category,
    this.subtype,
    this.eyebrow,
    this.meta = const [],
    this.actions = const [],
    this.deepLink,
    this.sender,
  });

  factory NotificationModel.fromJson(Map<String, dynamic> json) {
    final meta = json['meta'];
    final actions = json['actions'];
    return NotificationModel(
      id: json['id']?.toString() ?? '',
      type: NotificationTypeX.fromString(json['type']?.toString()),
      title: _text(json['title']) ?? '',
      body: _text(json['body']) ?? '',
      isRead: json['isRead'] as bool? ?? false,
      refId: _text(json['refId']),
      createdAt: json['createdAt'] == null
          ? DateTime.now()
          : DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now(),
      imageUrl: _text(json['imageUrl']),
      category: _text(json['category'])?.toUpperCase(),
      subtype: _text(json['subtype'])?.toUpperCase(),
      eyebrow: _text(json['eyebrow']),
      meta: meta is List
          ? meta.map(_text).whereType<String>().toList()
          : const [],
      actions: actions is List
          ? actions
                .map(NotificationAction.tryParse)
                .whereType<NotificationAction>()
                .toList()
          : const [],
      deepLink: _text(json['deepLink']),
      sender: _text(json['sender']),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'type': type.toApiString(),
        'title': title,
        'body': body,
        'isRead': isRead,
        'refId': refId,
        'createdAt': createdAt.toIso8601String(),
        'imageUrl': imageUrl,
        'category': category,
        'subtype': subtype,
        'eyebrow': eyebrow,
        'meta': meta,
        'actions': actions.map((a) => a.toJson()).toList(),
        'deepLink': deepLink,
        'sender': sender,
      };

  NotificationModel copyWith({bool? isRead}) => NotificationModel(
        id: id,
        type: type,
        title: title,
        body: body,
        isRead: isRead ?? this.isRead,
        refId: refId,
        createdAt: createdAt,
        imageUrl: imageUrl,
        category: category,
        subtype: subtype,
        eyebrow: eyebrow,
        meta: meta,
        actions: actions,
        deepLink: deepLink,
        sender: sender,
      );

  @override
  List<Object?> get props => [
        id,
        type,
        title,
        body,
        isRead,
        refId,
        createdAt,
        imageUrl,
        category,
        subtype,
        eyebrow,
        meta,
        actions,
        deepLink,
        sender,
      ];
}

class NotificationPreferences extends Equatable {
  /// Global on/off (doc §10): `false` bo'lsa foydalanuvchi HECH QANDAY
  /// bildirishnoma olmaydi (push ham, in-app ham). Sozlamalardagi asosiy toggle.
  final bool enabled;

  /// `enabled: true` bo'lganda alohida o'chirilgan turlar (NEW_BOOK, PROMO, ...).
  final List<String> disabledTypes;

  /// Eslatma vaqti ("21:00") — faqat o'qish uchun. Yagona manba
  /// `PUT /me/goal`; `PUT /notifications/preferences` uni qabul qilmaydi
  /// (shuning uchun [toJson] ga kirmaydi). Server bermasa — `null`.
  final String? reminderTime;

  const NotificationPreferences({
    this.enabled = true,
    this.disabledTypes = const [],
    this.reminderTime,
  });

  /// Tur global yoqilgan VA alohida o'chirilmagan bo'lsa faol.
  bool isEnabled(NotificationType type) =>
      enabled && !disabledTypes.contains(type.toApiString());

  NotificationPreferences copyWith({
    bool? enabled,
    List<String>? disabledTypes,
  }) =>
      NotificationPreferences(
        enabled: enabled ?? this.enabled,
        disabledTypes: disabledTypes ?? this.disabledTypes,
        reminderTime: reminderTime,
      );

  factory NotificationPreferences.fromJson(Map<String, dynamic> json) {
    final raw = json['disabledTypes'];
    return NotificationPreferences(
      enabled: json['enabled'] as bool? ?? true,
      disabledTypes: raw is List ? raw.map((e) => e.toString()).toList() : [],
      reminderTime: _text(json['reminderTime']),
    );
  }

  /// Faqat server qabul qiladigan maydonlar (`forbidNonWhitelisted`):
  /// `enabled`, `disabledTypes`. `reminderTime` yuborilmaydi (400 bo'lardi).
  Map<String, dynamic> toJson() => {
        'enabled': enabled,
        'disabledTypes': disabledTypes,
      };

  @override
  List<Object?> get props => [enabled, disabledTypes, reminderTime];
}
