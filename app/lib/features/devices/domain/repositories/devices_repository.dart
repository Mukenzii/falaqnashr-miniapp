import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/models/device_model.dart';

abstract class DevicesRepository {
  Future<Either<Failure, DeviceModel>> registerDevice({
    required String deviceId,
    String? publicKey,
    String? platform,
    String? fcmToken,
  });
  Future<Either<Failure, List<DeviceModel>>> getMyDevices();
  Future<Either<Failure, void>> deleteDevice(String id);
}
