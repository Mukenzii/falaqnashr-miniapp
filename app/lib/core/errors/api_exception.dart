import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:easy_localization/easy_localization.dart';
import '../localization/locale_keys.g.dart';
import '../network/connectivity_interceptor.dart';

class ApiException implements Exception {
  final String message;
  final int? statusCode;
  final String? code;
  final Map<String, dynamic>? data;

  ApiException({required this.message, this.statusCode, this.code, this.data});

  factory ApiException.fromDioError(DioException dioError) {
    String message;
    String? code;
    Map<String, dynamic>? data;

    // Qurilma offline — ConnectivityInterceptor so'rovni tarmoqqa chiqarmagan.
    if (dioError.error is OfflineException) {
      return ApiException(message: LocaleKeys.errors_no_internet.tr());
    }

    if (dioError.type == DioExceptionType.badResponse) {
      var responseData = dioError.response?.data;
      if (responseData is String && responseData.trim().startsWith('{')) {
        try {
          responseData = jsonDecode(responseData);
        } catch (_) {}
      }
      if (responseData is Map) {
        code = responseData['code']?.toString();
        try {
          data = responseData.map((k, v) => MapEntry(k.toString(), v));
        } catch (_) {
          data = null;
        }
      }
      message = _handleError(dioError.response?.statusCode, responseData, code);
    } else {
      switch (dioError.type) {
        case DioExceptionType.cancel:
          message = LocaleKeys.errors_request_canceled.tr();
          break;
        case DioExceptionType.connectionTimeout:
          message = LocaleKeys.errors_connection_timeout.tr();
          break;
        case DioExceptionType.receiveTimeout:
          message = LocaleKeys.errors_receive_timeout.tr();
          break;
        case DioExceptionType.sendTimeout:
          message = LocaleKeys.errors_send_timeout.tr();
          break;
        case DioExceptionType.connectionError:
          message = LocaleKeys.errors_cannot_connect.tr();
          break;
        case DioExceptionType.unknown:
          final raw = dioError.message ?? '';
          if (raw.contains('SocketException') ||
              raw.contains('Connection refused') ||
              raw.contains('Connection errored')) {
            message = LocaleKeys.errors_no_internet.tr();
            break;
          }
          message = LocaleKeys.errors_unexpected.tr();
          break;
        default:
          message = LocaleKeys.errors_something_went_wrong.tr();
          break;
      }
    }

    return ApiException(
      message: message,
      statusCode: dioError.response?.statusCode,
      code: code,
      data: data,
    );
  }

  static String _handleError(int? statusCode, dynamic error, String? code) {
    if (error is Map) {
      final errors = error['errors'];
      if (errors is List && errors.isNotEmpty) {
        return errors.map((e) => _translate(e.toString()) ?? e.toString()).join('\n');
      }

      final msg = error['message']?.toString();
      switch (statusCode) {
        case 400:
          return _translate(msg) ?? LocaleKeys.errors_bad_request.tr();
        case 401:
          return _translate(msg) ?? LocaleKeys.errors_unauthorized.tr();
        case 403:
          if (code == 'ACCOUNT_DELETED') return msg ?? LocaleKeys.errors_account_deleted.tr();
          if (code == 'ACCOUNT_BLOCKED') return msg ?? LocaleKeys.errors_account_blocked.tr();
          return _translate(msg) ?? LocaleKeys.errors_forbidden.tr();
        case 409:
          return _translate(msg) ?? LocaleKeys.errors_conflict.tr();
        case 404:
          return _translate(msg) ?? LocaleKeys.errors_not_found.tr();
        case 413:
          return _translate(msg) ?? LocaleKeys.errors_file_too_large.tr();
        case 500:
          return _translate(msg) ?? LocaleKeys.errors_server_error.tr();
        default:
          return _translate(msg) ?? LocaleKeys.errors_something_went_wrong.tr();
      }
    }
    switch (statusCode) {
      case 400: return LocaleKeys.errors_bad_request.tr();
      case 401: return LocaleKeys.errors_unauthorized.tr();
      case 403: return LocaleKeys.errors_forbidden.tr();
      case 404: return LocaleKeys.errors_not_found.tr();
      case 500: return LocaleKeys.errors_server_error.tr();
      default:  return LocaleKeys.errors_something_went_wrong.tr();
    }
  }

  @override
  String toString() => message;

  static String? _translate(String? msg) {
    if (msg == null) return null;
    switch (msg.trim().toLowerCase()) {
      case 'invalid credentials':
        return LocaleKeys.errors_unauthorized.tr();
      case 'user not found':
        return LocaleKeys.errors_not_found.tr();
      case 'unauthorized':
        return LocaleKeys.errors_unauthorized.tr();
    }
    return msg;
  }
}
