import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityTracker } from './activity-tracker.service';
import { UserActivityDay } from './user-activity-day.entity';

/** Faollik belgilari (B14). Boshqa modullarga bog'lanmaydi — aylanma import yo'q. */
@Module({
  imports: [TypeOrmModule.forFeature([UserActivityDay])],
  providers: [ActivityTracker],
  exports: [ActivityTracker],
})
export class AnalyticsModule {}
