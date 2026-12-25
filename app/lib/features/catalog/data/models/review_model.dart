import 'package:equatable/equatable.dart';

/// Sharhga nashriyot (admin) javobi — sharh ostida "Admin javobi" bo'lib chiqadi.
/// Backend: `adminReply: { text, authorName, createdAt } | null`.
class AdminReplyModel extends Equatable {
  final String text;
  final String authorName;
  final DateTime? createdAt;

  const AdminReplyModel({
    required this.text,
    this.authorName = '',
    this.createdAt,
  });

  /// `null` / noto'g'ri tur / bo'sh matn → javob yo'q.
  static AdminReplyModel? tryParse(Object? json) {
    if (json is! Map<String, dynamic>) return null;
    final text = (json['text'] as String?)?.trim() ?? '';
    if (text.isEmpty) return null;
    return AdminReplyModel(
      text: text,
      authorName: json['authorName'] as String? ?? '',
      createdAt: json['createdAt'] == null
          ? null
          : DateTime.tryParse(json['createdAt'].toString()),
    );
  }

  @override
  List<Object?> get props => [text, authorName, createdAt];
}

/// Book review (MOBILE_FLUTTER doc §10):
/// `{ id, userName, rating, text, createdAt, adminReply }`.
class ReviewModel extends Equatable {
  final String id;
  final String bookId;
  final String userName;
  final double rating; // 1..5
  final String? text;
  final DateTime? createdAt;
  final bool isMyReview;
  final AdminReplyModel? adminReply; // nashriyot javobi (bo'lmasa null)

  /// `PENDING | APPROVED | REJECTED` — faqat sharh egasiga keladi
  /// (boshqalarniki `null`).
  final String? status;

  /// Rad etish sababi (`moderationReason`) — faqat o'z sharhida.
  final String? moderationReason;

  const ReviewModel({
    required this.id,
    this.bookId = '',
    required this.userName,
    required this.rating,
    this.text,
    this.createdAt,
    this.isMyReview = false,
    this.adminReply,
    this.status,
    this.moderationReason,
  });

  bool get isPending => status?.toUpperCase() == 'PENDING';
  bool get isRejected => status?.toUpperCase() == 'REJECTED';

  factory ReviewModel.fromJson(Map<String, dynamic> json) {
    return ReviewModel(
      id: json['id'] as String? ?? '',
      bookId: json['bookId'] as String? ?? '',
      userName: json['userName'] as String? ?? '',
      rating: (json['rating'] as num?)?.toDouble() ?? 0,
      text: json['text'] as String?,
      createdAt: json['createdAt'] == null
          ? null
          : DateTime.tryParse(json['createdAt'] as String),
      isMyReview: json['isMyReview'] as bool? ?? false,
      adminReply: AdminReplyModel.tryParse(json['adminReply']),
      status: json['status'] as String?,
      moderationReason: (json['moderationReason'] as String?)?.trim(),
    );
  }

  @override
  List<Object?> get props => [
    id,
    bookId,
    userName,
    rating,
    text,
    createdAt,
    isMyReview,
    adminReply,
    status,
    moderationReason,
  ];
}
