import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/usecases/usecase.dart';
import '../../data/models/app_settings_model.dart';
import '../repositories/settings_repository.dart';

class GetSettingsUseCase implements UseCase<AppSettingsModel, NoParams> {
  final SettingsRepository repository;

  GetSettingsUseCase({required this.repository});

  @override
  Future<Either<Failure, AppSettingsModel>> call(NoParams params) async {
    return await repository.getSettings();
  }
}
