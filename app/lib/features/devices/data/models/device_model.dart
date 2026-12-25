import 'package:equatable/equatable.dart';

/// `DeviceDto` (MOBILE_FLUTTER doc §6).
class DeviceModel extends Equatable {
  final String id;
  final String deviceId;
  final String? platform; // ANDROID | IOS
  final bool hasPublicKey;
  final DateTime? lastSeenAt;

  const DeviceModel({
    required this.id,
    required this.deviceId,
    this.platform,
    this.hasPublicKey = false,
    this.lastSeenAt,
  });

  factory DeviceModel.fromJson(Map<String, dynamic> json) {
    return DeviceModel(
      id: json['id'] as String? ?? '',
      deviceId: json['deviceId'] as String? ?? '',
      platform: json['platform'] as String?,
      hasPublicKey: json['hasPublicKey'] as bool? ?? false,
      lastSeenAt: json['lastSeenAt'] == null
          ? null
          : DateTime.tryParse(json['lastSeenAt'] as String),
    );
  }

  @override
  List<Object?> get props => [id, deviceId, platform, hasPublicKey, lastSeenAt];
}
