import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/models/user_model.dart';

abstract class ProfileRepository {
  Future<Either<Failure, UserModel>> getProfile();
  Future<Either<Failure, (UserModel, String)>> updateProfile({
    String? fullName,
    String? email,
    String? language,
  });
  Future<Either<Failure, UserModel>> uploadAvatar(String filePath);
  Future<Either<Failure, UserModel>> deleteAvatar();
}
