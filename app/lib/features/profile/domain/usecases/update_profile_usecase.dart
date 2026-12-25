import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/models/user_model.dart';
import '../repositories/profile_repository.dart';

class UpdateProfileUseCase {
  final ProfileRepository repository;

  UpdateProfileUseCase({required this.repository});

  Future<Either<Failure, (UserModel, String)>> call(
    UpdateProfileParams params,
  ) async {
    return await repository.updateProfile(
      fullName: params.fullName,
      email: params.email,
      language: params.language,
    );
  }
}

class UpdateProfileParams {
  final String? fullName;
  final String? email;
  final String? language;

  UpdateProfileParams({this.fullName, this.email, this.language});
}
