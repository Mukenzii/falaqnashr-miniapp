import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';
import '../models/device_model.dart';

/// Device registration (MOBILE_FLUTTER doc §3.6/§6) — Bearer required.
/// `POST /devices` upserts by userId+deviceId.
abstract class DevicesRemoteDataSource {
  Future<DeviceModel> registerDevice({
    required String deviceId,
    String? publicKey,
    String? platform,
    String? fcmToken,
  });
  Future<List<DeviceModel>> getMyDevices();
  Future<void> deleteDevice(String id);
}

class DevicesRemoteDataSourceImpl implements DevicesRemoteDataSource {
  final DioClient dioClient;

  DevicesRemoteDataSourceImpl(this.dioClient);

  @override
  Future<DeviceModel> registerDevice({
    required String deviceId,
    String? publicKey,
    String? platform,
    String? fcmToken,
  }) async {
    try {
      final response = await dioClient.post(
        url: '/api/v1/devices',
        data: {
          'deviceId': deviceId,
          'publicKey': ?publicKey,
          'platform': ?platform,
          'fcmToken': ?fcmToken,
        },
      );
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      if (data is Map<String, dynamic>) return DeviceModel.fromJson(data);
      throw ApiException(message: "Response bo'sh");
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<List<DeviceModel>> getMyDevices() async {
    try {
      final response = await dioClient.get(url: '/api/v1/devices');
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      if (data is List) {
        return data.whereType<Map<String, dynamic>>().map(DeviceModel.fromJson).toList();
      }
      return const [];
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> deleteDevice(String id) async {
    await dioClient.delete(url: '/api/v1/devices/$id');
  }
}
