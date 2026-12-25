import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/models/app_settings_model.dart';

abstract class SettingsRepository {
  Future<Either<Failure, AppSettingsModel>> getSettings();
}
