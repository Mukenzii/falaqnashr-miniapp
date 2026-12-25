import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';

abstract class AccountLinkRepository {
  Future<Either<Failure, Map<String, dynamic>>> linkPhoneRequest({
    required String phone,
  });

  Future<Either<Failure, Map<String, dynamic>>> linkPhoneVerify({
    required String phone,
    required String code,
  });

  Future<Either<Failure, Map<String, dynamic>>> linkGoogle({
    required String idToken,
  });

  Future<Either<Failure, Map<String, dynamic>>> linkApple({
    required String identityToken,
    String? fullName,
  });
}
