import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';

/// Super-akkaunt: kirgan foydalanuvchi (access-token) o'z akkauntiga
/// Telefon / Google / Apple usullarini bog'lash yoki telefon raqamini
/// yangilash uchun endpointlar.
///
/// Barcha endpointlar Bearer token talab qiladi (DioClient avtomatik qo'shadi).
/// Bog'lanmoqchi bo'lgan usul boshqa akkauntга tegishli bo'lsa → 409 Conflict.
abstract class AccountLinkRemoteDataSource {
  /// POST /api/v1/auth/link/phone/request — yangi raqamga OTP so'raydi.
  Future<Map<String, dynamic>> linkPhoneRequest({required String phone});

  /// POST /api/v1/auth/link/phone/verify — kodni tasdiqlab raqamni bog'laydi.
  Future<Map<String, dynamic>> linkPhoneVerify({
    required String phone,
    required String code,
  });

  /// POST /api/v1/auth/link/google
  Future<Map<String, dynamic>> linkGoogle({required String idToken});

  /// POST /api/v1/auth/link/apple
  Future<Map<String, dynamic>> linkApple({
    required String identityToken,
    String? fullName,
  });
}

class AccountLinkRemoteDataSourceImpl implements AccountLinkRemoteDataSource {
  final DioClient dioClient;

  AccountLinkRemoteDataSourceImpl(this.dioClient);

  Future<Map<String, dynamic>> _post(String url, Map<String, dynamic> data) async {
    try {
      final response = await dioClient.post(url: url, data: data);
      if (response.data is Map) {
        return (response.data as Map)
            .map((k, v) => MapEntry(k.toString(), v));
      }
      return <String, dynamic>{};
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<Map<String, dynamic>> linkPhoneRequest({required String phone}) {
    return _post("/api/v1/auth/link/phone/request", {"phone": phone});
  }

  @override
  Future<Map<String, dynamic>> linkPhoneVerify({
    required String phone,
    required String code,
  }) {
    return _post("/api/v1/auth/link/phone/verify", {
      "phone": phone,
      "code": code,
    });
  }

  @override
  Future<Map<String, dynamic>> linkGoogle({required String idToken}) {
    return _post("/api/v1/auth/link/google", {"idToken": idToken});
  }

  @override
  Future<Map<String, dynamic>> linkApple({
    required String identityToken,
    String? fullName,
  }) {
    return _post("/api/v1/auth/link/apple", {
      "identityToken": identityToken,
      if (fullName != null && fullName.isNotEmpty) "fullName": fullName,
    });
  }
}
