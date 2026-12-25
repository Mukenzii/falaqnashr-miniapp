import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettingsModule } from '@modules/settings/settings.module';
import { UserGamification } from '@modules/gamification/user-gamification.entity';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { SurveyService } from './survey/survey.service';

@Module({
  // `UserGamification` — faqat reyting ko'rinishi uchun
  // (`setLeaderboardVisibility`): `GamificationModule` ni import
  // qilish aylanma bog'liqlik yasardi.
  // `SettingsModule` — viloyat kodini `regions` ro'yxatiga qarab
  // tekshirish uchun (`RegionsService`).
  imports: [SettingsModule, TypeOrmModule.forFeature([User, UserGamification])],
  controllers: [UsersController],
  providers: [UsersService, SurveyService],
  exports: [UsersService],
})
export class UsersModule {}
