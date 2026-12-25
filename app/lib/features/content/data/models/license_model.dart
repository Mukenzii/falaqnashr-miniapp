import 'package:equatable/equatable.dart';

/// Faol litsenziya (MOBILE_FLUTTER doc §8): `GET /licenses/me`
/// → `[{ bookId, deviceId, expiresAt }]`. `expiresAt` (≈30 kun) ichida
/// kitob offline ochiladi.
class LicenseModel extends Equatable {
  final String bookId;
  final String deviceId;
  final DateTime? expiresAt;

  const LicenseModel({
    required this.bookId,
    this.deviceId = '',
    this.expiresAt,
  });

  bool get isExpired => expiresAt != null && DateTime.now().isAfter(expiresAt!);

  factory LicenseModel.fromJson(Map<String, dynamic> json) {
    return LicenseModel(
      bookId: json['bookId'] as String? ?? '',
      deviceId: json['deviceId'] as String? ?? '',
      expiresAt: json['expiresAt'] == null
          ? null
          : DateTime.tryParse(json['expiresAt'] as String),
    );
  }

  @override
  List<Object?> get props => [bookId, deviceId, expiresAt];
}
