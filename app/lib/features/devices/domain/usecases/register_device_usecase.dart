import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:io' show Platform;

import 'package:dartz/dartz.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

import '../../../../core/errors/failures.dart';
import '../../../../core/services/device_crypto_service.dart';
import '../../../../core/storage/auth_hive_service.dart';
import '../../data/models/device_model.dart';
import '../repositories/devices_repository.dart';

/// Registers this device after login (doc §3.6): stable deviceId + RSA public
/// key (generated on first run). Offline encryption and push depend on it.
class RegisterDeviceUseCase {
  final DevicesRepository repository;
  final DeviceCryptoService cryptoService;
  final AuthHiveService authHiveService;

  RegisterDeviceUseCase({
    required this.repository,
    required this.cryptoService,
    required this.authHiveService,
  });

  Future<Either<Failure, DeviceModel>> call({String? fcmToken}) async {
    final deviceId = authHiveService.getDeviceId();

    String? token = fcmToken;
    if (token == null) {
      try {
        token = await FirebaseMessaging.instance.getToken();
      } catch (_) {}
    }

    String? publicKey;
    try {
      publicKey = await cryptoService.ensurePublicKeyPem();
    } catch (e) {
      // Kalit yaratilmasa ham registratsiya davom etadi (publicKey'siz)
      debugPrint('RSA kalit yaratishda xato: $e');
    }

    // The web build is the Telegram Mini App.
    String? platform = kIsWeb ? 'TELEGRAM' : null;
    if (!kIsWeb) {
      if (platIsAndroid) platform = 'ANDROID';
      if (platIsIOS) platform = 'IOS';
    }

    return repository.registerDevice(
      deviceId: deviceId,
      publicKey: publicKey,
      platform: platform,
      fcmToken: token,
    );
  }
}
