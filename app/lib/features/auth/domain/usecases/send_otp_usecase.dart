import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/usecases/usecase.dart';
import '../repositories/auth_repository.dart';

class SendOtpUseCase implements UseCase<Map<String, dynamic>, SendOtpParams> {
  final AuthRepository repository;

  SendOtpUseCase({required this.repository});

  @override
  Future<Either<Failure, Map<String, dynamic>>> call(SendOtpParams params) async {
    return await repository.sendOtp(
      phone: params.phone,
      fullName: params.fullName,
    );
  }
}

class SendOtpParams {
  final String phone;
  final String? fullName;

  SendOtpParams({required this.phone, this.fullName});
}
