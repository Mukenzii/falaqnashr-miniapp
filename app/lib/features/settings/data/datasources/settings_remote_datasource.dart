import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';
import '../models/app_settings_model.dart';

abstract class SettingsRemoteDataSource {
  /// GET /api/v1/settings — ochiq API (tokensiz ham ishlaydi).
  Future<AppSettingsModel> getSettings();
}

class SettingsRemoteDataSourceImpl implements SettingsRemoteDataSource {
  final DioClient dioClient;

  SettingsRemoteDataSourceImpl(this.dioClient);

  @override
  Future<AppSettingsModel> getSettings() async {
    try {
      final response = await dioClient.get(url: "/api/v1/settings");
      final body = response.data;
      if (body is Map) {
        final data = body['data'];
        if (data is Map) {
          return AppSettingsModel.fromJson(
            data.map((k, v) => MapEntry(k.toString(), v)),
          );
        }
      }
      throw ApiException(message: "Response bo'sh");
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }
}
