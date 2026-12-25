import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Setting } from './entities/setting.entity';
import { ConfigVersion } from './entities/config-version.entity';
import { SettingsService } from './settings.service';
import { SettingsController } from './settings.controller';
import { AdminSettingsController } from './admin-settings.controller';
import { AppConfigService } from './app-config/app-config.service';
import { AppConfigController } from './app-config/app-config.controller';
import { RegionsService } from './regions.service';

@Module({
  imports: [TypeOrmModule.forFeature([Setting, ConfigVersion])],
  providers: [SettingsService, AppConfigService, RegionsService],
  controllers: [SettingsController, AdminSettingsController, AppConfigController],
  exports: [SettingsService, AppConfigService, RegionsService],
})
export class SettingsModule {}
