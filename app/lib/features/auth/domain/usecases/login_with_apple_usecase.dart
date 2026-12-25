import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/usecases/usecase.dart';
import '../repositories/auth_repository.dart';

class LoginWithAppleUseCase implements UseCase<Map<String, dynamic>, LoginWithAppleParams> {
  final AuthRepository repository;

  LoginWithAppleUseCase({required this.repository});

  @override
  Future<Either<Failure, Map<String, dynamic>>> call(LoginWithAppleParams params) async {
    return await repository.loginWithApple(
      identityToken: params.identityToken,
      fullName: params.fullName,
      deviceId: params.deviceId,
    );
  }
}

class LoginWithAppleParams {
  final String identityToken;
  final String? fullName;
  final String deviceId;

  LoginWithAppleParams({required this.identityToken, this.fullName, required this.deviceId});
}
