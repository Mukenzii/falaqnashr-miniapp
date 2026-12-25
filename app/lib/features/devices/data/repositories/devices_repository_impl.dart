import 'package:dartz/dartz.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../domain/repositories/devices_repository.dart';
import '../datasources/devices_remote_datasource.dart';
import '../models/device_model.dart';

class DevicesRepositoryImpl implements DevicesRepository {
  final DevicesRemoteDataSource remoteDataSource;

  DevicesRepositoryImpl({required this.remoteDataSource});

  Future<Either<Failure, T>> _guard<T>(Future<T> Function() action) async {
    try {
      return Right(await action());
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (_) {
      return const Left(ServerFailure(message: 'Kutilmagan xatolik yuz berdi'));
    }
  }

  @override
  Future<Either<Failure, DeviceModel>> registerDevice({
    required String deviceId,
    String? publicKey,
    String? platform,
    String? fcmToken,
  }) =>
      _guard(() => remoteDataSource.registerDevice(
            deviceId: deviceId,
            publicKey: publicKey,
            platform: platform,
            fcmToken: fcmToken,
          ));

  @override
  Future<Either<Failure, List<DeviceModel>>> getMyDevices() =>
      _guard(() => remoteDataSource.getMyDevices());

  @override
  Future<Either<Failure, void>> deleteDevice(String id) =>
      _guard(() => remoteDataSource.deleteDevice(id));
}
