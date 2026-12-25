import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/usecases/usecase.dart';
import '../repositories/auth_repository.dart';

class LoginWithGoogleUseCase implements UseCase<Map<String, dynamic>, LoginWithGoogleParams> {
  final AuthRepository repository;

  LoginWithGoogleUseCase({required this.repository});

  @override
  Future<Either<Failure, Map<String, dynamic>>> call(LoginWithGoogleParams params) async {
    return await repository.loginWithGoogle(
      idToken: params.idToken,
      deviceId: params.deviceId,
    );
  }
}

class LoginWithGoogleParams {
  final String idToken;
  final String deviceId;

  LoginWithGoogleParams({required this.idToken, required this.deviceId});
}
