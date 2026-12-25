import 'package:equatable/equatable.dart';
import '../../../../core/utils/localized_text.dart';

class AuthorModel extends Equatable {
  final String id;
  final LocalizedText name;
  final LocalizedText? bio;
  final String? photoUrl;
  final bool isActive;

  // ── Statistika (BACKEND_API §3.23) — `GET /authors`, `/authors/:id`.
  // Kitob ichidagi muallif obyektida kelmaydi → `null` (noma'lum).
  final int? bookCount;
  final int? audioBookCount;
  final double? avgRating;
  final int? readersCount;
  final int? followersCount;

  /// Tokensiz so'rovda server doim `false` qaytaradi.
  final bool? isFollowedByMe;

  const AuthorModel({
    required this.id,
    required this.name,
    this.bio,
    this.photoUrl,
    this.isActive = true,
    this.bookCount,
    this.audioBookCount,
    this.avgRating,
    this.readersCount,
    this.followersCount,
    this.isFollowedByMe,
  });

  /// Statistika maydonlari serverdan kelganmi (ro'yxat/tafsilot javobi).
  bool get hasStats => followersCount != null || readersCount != null;

  AuthorModel copyWithFollow({
    required bool isFollowedByMe,
    required int? followersCount,
  }) {
    return AuthorModel(
      id: id,
      name: name,
      bio: bio,
      photoUrl: photoUrl,
      isActive: isActive,
      bookCount: bookCount,
      audioBookCount: audioBookCount,
      avgRating: avgRating,
      readersCount: readersCount,
      followersCount: followersCount,
      isFollowedByMe: isFollowedByMe,
    );
  }

  factory AuthorModel.fromJson(Map<String, dynamic> json) {
    double? parseDouble(dynamic raw) {
      if (raw is num) return raw.toDouble();
      if (raw is String) return double.tryParse(raw);
      return null;
    }

    return AuthorModel(
      id: json['id'] as String? ?? '',
      name: LocalizedText.fromJson(json['name']),
      bio: json['bio'] == null ? null : LocalizedText.fromJson(json['bio']),
      photoUrl: json['photoUrl'] as String?,
      isActive: json['isActive'] as bool? ?? true,
      bookCount: (json['bookCount'] as num?)?.toInt(),
      audioBookCount: (json['audioBookCount'] as num?)?.toInt(),
      avgRating: parseDouble(json['avgRating']),
      readersCount: (json['readersCount'] as num?)?.toInt(),
      followersCount: (json['followersCount'] as num?)?.toInt(),
      isFollowedByMe: json['isFollowedByMe'] as bool?,
    );
  }

  @override
  List<Object?> get props => [
    id,
    name,
    bio,
    photoUrl,
    isActive,
    bookCount,
    audioBookCount,
    avgRating,
    readersCount,
    followersCount,
    isFollowedByMe,
  ];
}

/// `POST/DELETE /authors/:id/follow` javobi.
class AuthorFollowModel extends Equatable {
  final int followersCount;
  final bool isFollowedByMe;

  const AuthorFollowModel({
    required this.followersCount,
    required this.isFollowedByMe,
  });

  factory AuthorFollowModel.fromJson(Map<String, dynamic> json) {
    return AuthorFollowModel(
      followersCount: (json['followersCount'] as num?)?.toInt() ?? 0,
      isFollowedByMe: json['isFollowedByMe'] as bool? ?? false,
    );
  }

  @override
  List<Object?> get props => [followersCount, isFollowedByMe];
}
