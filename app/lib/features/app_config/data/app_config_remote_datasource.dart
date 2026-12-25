import 'package:dio/dio.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/network/dio_client.dart';
import 'app_config_data_source.dart';

export 'app_config_data_source.dart';

class AppConfigRemoteDataSourceImpl implements AppConfigRemoteDataSource {
  AppConfigRemoteDataSourceImpl(this.dioClient);

  final DioClient dioClient;

  static const String path = '/api/v1/app-config';

  @override
  Future<AppConfigFetch> fetch({String? etag}) async {
    final response = await dioClient.get(
      url: path,
      options: Options(
        headers: {
          if (etag != null && etag.isNotEmpty) 'If-None-Match': etag,
        },
        // 304 — xato emas.
        validateStatus: (s) => s != null && ((s >= 200 && s < 300) || s == 304),
      ),
    );
    if (response.statusCode == 304) return const AppConfigFetch.notModified();

    final body = response.data;
    final data = body is Map ? body['data'] : null;
    if (data is! Map) {
      throw ApiException(
        message: 'app-config: kutilmagan javob',
        statusCode: response.statusCode,
      );
    }
    return AppConfigFetch.fresh(
      data: data.map((k, v) => MapEntry(k.toString(), v)),
      etag: response.headers.value('etag'),
    );
  }
}
