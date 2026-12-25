import 'package:dartz/dartz.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../domain/repositories/profile_repository.dart';
import '../datasources/profile_remote_datasource.dart';
import '../models/user_model.dart';

class ProfileRepositoryImpl implements ProfileRepository {
  final ProfileRemoteDataSource remoteDataSource;

  ProfileRepositoryImpl({required this.remoteDataSource});

  @override
  Future<Either<Failure, UserModel>> getProfile() async {
    try {
      final result = await remoteDataSource.getProfile();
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
      return Left(const ServerFailure(message: 'Kutilmagan xatolik yuz berdi'));
    }
  }

  @override
  Future<Either<Failure, (UserModel, String)>> updateProfile({
    String? fullName,
    String? email,
    String? language,
  }) async {
    try {
      final result = await remoteDataSource.updateProfile(
        fullName: fullName,
        email: email,
        language: language,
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
      return Left(const ServerFailure(message: 'Kutilmagan xatolik yuz berdi'));
    }
  }

  @override
  Future<Either<Failure, UserModel>> uploadAvatar(String filePath) async {
    try {
      final result = await remoteDataSource.uploadAvatar(filePath);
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
      return Left(const ServerFailure(message: 'Kutilmagan xatolik yuz berdi'));
    }
  }

  @override
  Future<Either<Failure, UserModel>> deleteAvatar() async {
    try {
      final result = await remoteDataSource.deleteAvatar();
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
      return Left(const ServerFailure(message: 'Kutilmagan xatolik yuz berdi'));
    }
  }
}
