import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';

abstract class AuthRemoteDataSource {
  Future<Map<String, dynamic>> sendOtp({
    required String phone,
    String? fullName,
  });

  Future<Map<String, dynamic>> verifyOtp({
    required String phone,
    required String code,
    required String deviceId,
  });

  Future<Map<String, dynamic>> refreshToken({
    required String refreshToken,
  });

  Future<void> logout();

  Future<void> deleteAccount();

  Future<Map<String, dynamic>> loginWithGoogle({
    required String idToken,
    required String deviceId,
  });

  Future<Map<String, dynamic>> loginWithApple({
    required String identityToken,
    String? fullName,
    required String deviceId,
  });
}

class AuthRemoteDataSourceImpl implements AuthRemoteDataSource {
  final DioClient dioClient;

  AuthRemoteDataSourceImpl(this.dioClient);

  @override
  Future<Map<String, dynamic>> sendOtp({
    required String phone,
    String? fullName,
  }) async {
    try {
      final response = await dioClient.post(
        url: "/api/v1/auth/otp/request",
        data: {
          "phone": phone,
          if (fullName != null && fullName.isNotEmpty) "fullName": fullName,
        },
      );
      if (response.data != null) {
        return response.data as Map<String, dynamic>;
      } else {
        throw ApiException(message: "Response bo'sh");
      }
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<Map<String, dynamic>> verifyOtp({
    required String phone,
    required String code,
    required String deviceId,
  }) async {
    try {
      final response = await dioClient.post(
        url: "/api/v1/auth/otp/verify",
        data: {
          "phone": phone,
          "code": code,
          "deviceId": deviceId,
        },
      );
      if (response.data != null) {
        return response.data as Map<String, dynamic>;
      } else {
        throw ApiException(message: "Response bo'sh");
      }
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<Map<String, dynamic>> refreshToken({
    required String refreshToken,
  }) async {
    try {
      final response = await dioClient.post(
        url: "/api/v1/auth/refresh",
        data: {
          "refreshToken": refreshToken,
        },
      );
      if (response.data != null) {
        return response.data as Map<String, dynamic>;
      } else {
        throw ApiException(message: "Response bo'sh");
      }
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> logout() async {
    try {
      await dioClient.post(url: "/api/v1/auth/logout");
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> deleteAccount() async {
    try {
      // doc §3.5a: DELETE /auth/account — soft-delete + barcha sessiyalar bekor.
      await dioClient.delete(url: "/api/v1/auth/account");
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<Map<String, dynamic>> loginWithGoogle({
    required String idToken,
    required String deviceId,
  }) async {
    try {
      final response = await dioClient.post(
        url: "/api/v1/auth/google",
        data: {
          "idToken": idToken,
          "deviceId": deviceId,
        },
      );
      if (response.data != null) {
        return response.data as Map<String, dynamic>;
      } else {
        throw ApiException(message: "Response bo'sh");
      }
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<Map<String, dynamic>> loginWithApple({
    required String identityToken,
    String? fullName,
    required String deviceId,
  }) async {
    try {
      final response = await dioClient.post(
        url: "/api/v1/auth/apple",
        data: {
          "identityToken": identityToken,
          "fullName": ?fullName,
          "deviceId": deviceId,
        },
      );
      if (response.data != null) {
        return response.data as Map<String, dynamic>;
      } else {
        throw ApiException(message: "Response bo'sh");
      }
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }
}
