import 'package:image_picker/image_picker.dart' show XFile;
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart' show kIsWeb;

import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';
import '../models/user_model.dart';

abstract class ProfileRemoteDataSource {
  Future<UserModel> getProfile();
  Future<(UserModel, String)> updateProfile({
    String? fullName,
    String? email,
    String? language,
  });
  Future<UserModel> uploadAvatar(String filePath);
  Future<UserModel> deleteAvatar();
}

class ProfileRemoteDataSourceImpl implements ProfileRemoteDataSource {
  final DioClient dioClient;

  ProfileRemoteDataSourceImpl(this.dioClient);

  @override
  Future<UserModel> getProfile() async {
    try {
      final response = await dioClient.get(url: "/api/v1/users/me");
      if (response.data != null) {
        final responseData = response.data as Map<String, dynamic>;
        final data =
            responseData['data'] as Map<String, dynamic>? ?? responseData;
        return UserModel.fromJson(data);
      } else {
        throw ApiException(message: "Response bo'sh");
      }
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<(UserModel, String)> updateProfile({
    String? fullName,
    String? email,
    String? language,
  }) async {
    try {
      final Map<String, dynamic> requestData = {};
      if (fullName != null) requestData["fullName"] = fullName;
      if (email != null) requestData["email"] = email;
      if (language != null) requestData["language"] = language;

      final response = await dioClient.patch(
        url: "/api/v1/users/me",
        data: requestData,
      );
      if (response.data != null) {
        final responseData = response.data as Map<String, dynamic>;
        final data =
            responseData['data'] as Map<String, dynamic>? ?? responseData;
        final message = responseData['message'] as String? ?? '';
        return (UserModel.fromJson(data), message);
      } else {
        throw ApiException(message: "Response bo'sh");
      }
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<UserModel> uploadAvatar(String filePath) async {
    try {
      final fileName = filePath.split(RegExp(r'[\\/]')).last;
      final formData = FormData.fromMap({
        // Web build: the picked picture is a blob address, not a file path.
        'file': kIsWeb
            ? MultipartFile.fromBytes(
                await XFile(filePath).readAsBytes(),
                filename: 'avatar.jpg',
                contentType: DioMediaType('image', 'jpeg'),
              )
            : await MultipartFile.fromFile(filePath, filename: fileName),
      });
      final response = await dioClient.post(
        url: "/api/v1/users/me/avatar",
        data: formData,
      );
      if (response.data != null) {
        final responseData = response.data as Map<String, dynamic>;
        final data =
            responseData['data'] as Map<String, dynamic>? ?? responseData;
        return UserModel.fromJson(data);
      } else {
        throw ApiException(message: "Response bo'sh");
      }
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<UserModel> deleteAvatar() async {
    try {
      final response = await dioClient.delete(url: "/api/v1/users/me/avatar");
      if (response.data != null) {
        final responseData = response.data as Map<String, dynamic>;
        final data =
            responseData['data'] as Map<String, dynamic>? ?? responseData;
        return UserModel.fromJson(data);
      } else {
        throw ApiException(message: "Response bo'sh");
      }
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }
}
