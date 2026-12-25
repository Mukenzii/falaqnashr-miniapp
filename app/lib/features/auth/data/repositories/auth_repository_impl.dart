import 'package:dartz/dartz.dart';
import 'package:easy_localization/easy_localization.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../domain/repositories/auth_repository.dart';
import '../datasources/auth_remote_datasource.dart';

class AuthRepositoryImpl implements AuthRepository {
  final AuthRemoteDataSource remoteDataSource;

  AuthRepositoryImpl({required this.remoteDataSource});

  @override
  Future<Either<Failure, Map<String, dynamic>>> sendOtp({
    required String phone,
    String? fullName,
  }) async {
    try {
      final result = await remoteDataSource.sendOtp(phone: phone, fullName: fullName);
      return Right(result);
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (e) {
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }

  @override
  Future<Either<Failure, Map<String, dynamic>>> verifyOtp({
    required String phone,
    required String code,
    required String deviceId,
  }) async {
    try {
      final result = await remoteDataSource.verifyOtp(
        phone: phone,
        code: code,
        deviceId: deviceId,
      );
      return Right(result);
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (e) {
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }

  @override
  Future<Either<Failure, Map<String, dynamic>>> refreshToken({
    required String refreshToken,
  }) async {
    try {
      final result = await remoteDataSource.refreshToken(
        refreshToken: refreshToken,
      );
      return Right(result);
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (e) {
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }

  @override
  Future<Either<Failure, void>> logout() async {
    try {
      await remoteDataSource.logout();
      return const Right(null);
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (e) {
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }

  @override
  Future<Either<Failure, void>> deleteAccount() async {
    try {
      await remoteDataSource.deleteAccount();
      return const Right(null);
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (e) {
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }

  @override
  Future<Either<Failure, Map<String, dynamic>>> loginWithGoogle({
    required String idToken,
    required String deviceId,
  }) async {
    try {
      final result = await remoteDataSource.loginWithGoogle(
        idToken: idToken,
        deviceId: deviceId,
      );
      return Right(result);
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (e) {
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }

  @override
  Future<Either<Failure, Map<String, dynamic>>> loginWithApple({
    required String identityToken,
    String? fullName,
    required String deviceId,
  }) async {
    try {
      final result = await remoteDataSource.loginWithApple(
        identityToken: identityToken,
        fullName: fullName,
        deviceId: deviceId,
      );
      return Right(result);
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (e) {
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }
}
