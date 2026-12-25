import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/usecases/usecase.dart';
import '../repositories/auth_repository.dart';

class VerifyOtpUseCase implements UseCase<Map<String, dynamic>, VerifyOtpParams> {
  final AuthRepository repository;

  VerifyOtpUseCase({required this.repository});

  @override
  Future<Either<Failure, Map<String, dynamic>>> call(VerifyOtpParams params) async {
    return await repository.verifyOtp(
      phone: params.phone,
      code: params.code,
      deviceId: params.deviceId,
    );
  }
}

class VerifyOtpParams {
  final String phone;
  final String code;
  final String deviceId;

  VerifyOtpParams({
    required this.phone,
    required this.code,
    required this.deviceId,
  });
}
