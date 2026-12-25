import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/usecases/usecase.dart';
import '../../data/models/user_model.dart';
import '../repositories/profile_repository.dart';

class UploadAvatarUseCase implements UseCase<UserModel, String> {
  final ProfileRepository repository;

  UploadAvatarUseCase({required this.repository});

  @override
  Future<Either<Failure, UserModel>> call(String filePath) async {
    return await repository.uploadAvatar(filePath);
  }
}
