import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/usecases/usecase.dart';
import '../../data/models/user_model.dart';
import '../repositories/profile_repository.dart';

class DeleteAvatarUseCase implements UseCase<UserModel, NoParams> {
  final ProfileRepository repository;

  DeleteAvatarUseCase({required this.repository});

  @override
  Future<Either<Failure, UserModel>> call(NoParams params) async {
    return await repository.deleteAvatar();
  }
}
