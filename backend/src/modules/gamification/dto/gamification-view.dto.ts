import { ApiProperty } from '@nestjs/swagger';
import { LocalizedText } from '@common/localization';
import { GoalSettingsDto } from './goal.dto';

/** Swagger uchun javob shakli — `GET /me/gamification` (§3.2). */
class AcornsDto {
  @ApiProperty({ description: "Yong'oq yig'indisi (ledger keshi)" }) total: number;
}

class NextLevelDto {
  @ApiProperty() number: number;
  @ApiProperty() code: string;
  @ApiProperty({ type: Object }) name: LocalizedText;
  @ApiProperty() minAcorns: number;
}

class LevelDto {
  @ApiProperty() number: number;
  @ApiProperty() code: string;
  @ApiProperty({ type: Object }) name: LocalizedText;
  @ApiProperty() minAcorns: number;
  @ApiProperty({ type: NextLevelDto, nullable: true }) nextLevel: NextLevelDto | null;
  @ApiProperty({ nullable: true, description: 'Oxirgi darajada `null`' })
  acornsToNext: number | null;
  @ApiProperty({ description: '`acornsTotal / nextLevel.minAcorns`, `0..1`' }) progress: number;
}

class TodayDto {
  @ApiProperty({ example: '2026-10-14' }) dayKey: string;
  @ApiProperty() minutes: number;
  @ApiProperty() goalMinutes: number;
  @ApiProperty() goalReached: boolean;
  @ApiProperty() remainingMinutes: number;
  @ApiProperty({ description: "Maqsad bajarilganda beriladigan yong'oq" })
  goalRewardAcorns: number;
  @ApiProperty({ description: '`0..1`' }) progress: number;
}

class WeekDayDto {
  @ApiProperty({ example: '2026-10-14' }) dayKey: string;
  @ApiProperty({ example: 'Du' }) weekday: string;
  @ApiProperty({ enum: ['DONE', 'FROZEN', 'MISSED', 'TODAY', 'FUTURE'] }) state: string;
}

class StreakDto {
  @ApiProperty() current: number;
  @ApiProperty() best: number;
  @ApiProperty() freezesAvailable: number;
  @ApiProperty() freezesMax: number;
  @ApiProperty({ type: WeekDayDto, isArray: true, description: "So'nggi 7 o'qish kuni" })
  last7Days: WeekDayDto[];
}

class TotalsDto {
  @ApiProperty() booksFinished: number;
  @ApiProperty({ description: "O'qilgan va tinglangan jami soat" })
  listenedAndReadHours: number;
  @ApiProperty({ description: '5e bosqichiga qadar `0`' }) badgesUnlocked: number;
  @ApiProperty({ description: '5e bosqichiga qadar `0`' }) badgesTotal: number;
}

class NextRewardDto {
  @ApiProperty({ type: Object }) title: LocalizedText;
  @ApiProperty() atAcorns: number;
}

class RewardsDto {
  @ApiProperty({ description: '5e bosqichiga qadar `0`' }) readyToOpen: number;
  @ApiProperty({ type: NextRewardDto, nullable: true, description: '5e bosqichiga qadar `null`' })
  nextReward: NextRewardDto | null;
}

export class GamificationViewDto {
  @ApiProperty({ type: AcornsDto }) acorns: AcornsDto;
  @ApiProperty({ type: LevelDto }) level: LevelDto;
  @ApiProperty({ type: TodayDto }) today: TodayDto;
  @ApiProperty({ type: StreakDto }) streak: StreakDto;
  @ApiProperty({ type: TotalsDto }) totals: TotalsDto;
  @ApiProperty({ type: RewardsDto }) rewards: RewardsDto;
  @ApiProperty({ type: GoalSettingsDto }) goalSettings: GoalSettingsDto;
  @ApiProperty({ description: "Ko'rsatilmagan bayram hodisalari soni" })
  pendingCelebrations: number;
}
