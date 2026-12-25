import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/usecases/usecase.dart';
import '../repositories/account_link_repository.dart';

class LinkPhoneRequestUseCase
    implements UseCase<Map<String, dynamic>, String> {
  final AccountLinkRepository repository;
  LinkPhoneRequestUseCase({required this.repository});

  @override
  Future<Either<Failure, Map<String, dynamic>>> call(String phone) {
    return repository.linkPhoneRequest(phone: phone);
  }
}

class LinkPhoneVerifyParams {
  final String phone;
  final String code;
  LinkPhoneVerifyParams({required this.phone, required this.code});
}

class LinkPhoneVerifyUseCase
    implements UseCase<Map<String, dynamic>, LinkPhoneVerifyParams> {
  final AccountLinkRepository repository;
  LinkPhoneVerifyUseCase({required this.repository});

  @override
  Future<Either<Failure, Map<String, dynamic>>> call(
      LinkPhoneVerifyParams params) {
    return repository.linkPhoneVerify(phone: params.phone, code: params.code);
  }
}

class LinkGoogleUseCase implements UseCase<Map<String, dynamic>, String> {
  final AccountLinkRepository repository;
  LinkGoogleUseCase({required this.repository});

  @override
  Future<Either<Failure, Map<String, dynamic>>> call(String idToken) {
    return repository.linkGoogle(idToken: idToken);
  }
}

class LinkAppleParams {
  final String identityToken;
  final String? fullName;
  LinkAppleParams({required this.identityToken, this.fullName});
}

class LinkAppleUseCase
    implements UseCase<Map<String, dynamic>, LinkAppleParams> {
  final AccountLinkRepository repository;
  LinkAppleUseCase({required this.repository});

  @override
  Future<Either<Failure, Map<String, dynamic>>> call(LinkAppleParams params) {
    return repository.linkApple(
      identityToken: params.identityToken,
      fullName: params.fullName,
    );
  }
}
