import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';

abstract class AuthRepository {
  Future<Either<Failure, Map<String, dynamic>>> sendOtp({
    required String phone,
    String? fullName,
  });

  Future<Either<Failure, Map<String, dynamic>>> verifyOtp({
    required String phone,
    required String code,
    required String deviceId,
  });

  Future<Either<Failure, Map<String, dynamic>>> refreshToken({
    required String refreshToken,
  });

  Future<Either<Failure, void>> logout();

  Future<Either<Failure, void>> deleteAccount();

  Future<Either<Failure, Map<String, dynamic>>> loginWithGoogle({
    required String idToken,
    required String deviceId,
  });

  Future<Either<Failure, Map<String, dynamic>>> loginWithApple({
    required String identityToken,
    String? fullName,
    required String deviceId,
  });
}
