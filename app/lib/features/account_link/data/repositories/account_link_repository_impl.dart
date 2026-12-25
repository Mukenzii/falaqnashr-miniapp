import 'package:dartz/dartz.dart';
import 'package:easy_localization/easy_localization.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../domain/repositories/account_link_repository.dart';
import '../datasources/account_link_remote_datasource.dart';

class AccountLinkRepositoryImpl implements AccountLinkRepository {
  final AccountLinkRemoteDataSource remoteDataSource;

  AccountLinkRepositoryImpl({required this.remoteDataSource});

  Future<Either<Failure, Map<String, dynamic>>> _guard(
    Future<Map<String, dynamic>> Function() action,
  ) async {
    try {
      final result = await action();
      return Right(result);
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (e) {
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }

  @override
  Future<Either<Failure, Map<String, dynamic>>> linkPhoneRequest({
    required String phone,
  }) =>
      _guard(() => remoteDataSource.linkPhoneRequest(phone: phone));

  @override
  Future<Either<Failure, Map<String, dynamic>>> linkPhoneVerify({
    required String phone,
    required String code,
  }) =>
      _guard(() => remoteDataSource.linkPhoneVerify(phone: phone, code: code));

  @override
  Future<Either<Failure, Map<String, dynamic>>> linkGoogle({
    required String idToken,
  }) =>
      _guard(() => remoteDataSource.linkGoogle(idToken: idToken));

  @override
  Future<Either<Failure, Map<String, dynamic>>> linkApple({
    required String identityToken,
    String? fullName,
  }) =>
      _guard(() => remoteDataSource.linkApple(
            identityToken: identityToken,
            fullName: fullName,
          ));
}
