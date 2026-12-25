import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';

/** Tarixda ko'rsatiladigan seriyalar soni. */
const HISTORY_LIMIT_DEFAULT = 5;
const HISTORY_LIMIT_MAX = 50;

export class StreakCalendarQueryDto {
  @ApiPropertyOptional({
    example: '2026-10',
    description: 'So‘ralgan oy (`YYYY-MM`). Berilmasa — joriy o‘qish oyi',
  })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'month: `YYYY-MM` ko‘rinishida' })
  month?: string;
}

export class StreakHistoryQueryDto {
  @ApiPropertyOptional({ default: HISTORY_LIMIT_DEFAULT, minimum: 1, maximum: HISTORY_LIMIT_MAX })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(HISTORY_LIMIT_MAX)
  limit?: number = HISTORY_LIMIT_DEFAULT;
}

class CalendarDayDto {
  @ApiProperty({ example: '2026-10-01', description: "O'qish kuni (`dayKey`, 03:00 chegarasi)" })
  date: string;
  @ApiProperty({ enum: ['GOAL_MET', 'FREEZE', 'READ', 'MISSED'] }) status: string;
  @ApiProperty() minutes: number;
}

/** `GET /me/streak/calendar` javobi (§3.4). */
export class StreakCalendarDto {
  @ApiProperty({ example: '2026-10' }) month: string;
  @ApiProperty({
    example: '2025-11',
    description: 'Eng qadimgi so‘ralishi mumkin bo‘lgan oy — **har doim** yuboriladi',
  })
  firstMonth: string;
  @ApiProperty({ type: CalendarDayDto, isArray: true, description: "Faqat o'tgan kunlar va bugun" })
  days: CalendarDayDto[];
  @ApiProperty() current: number;
  @ApiProperty() longest: number;
  @ApiProperty({ description: "Butun tarix bo'yicha `GOAL_MET + READ` kunlar" })
  totalReadDays: number;
  @ApiProperty({ description: 'Hozir bor muzlatgichlar' }) freezes: number;
}

/** `GET /me/streak/history` javobining bir bandi (§3.4). */
export class StreakSpanDto {
  @ApiProperty({ example: '2026-08-01' }) startDate: string;
  @ApiProperty({ example: '2026-08-21' }) endDate: string;
  @ApiProperty({ description: 'Seriyaning yakuniy qiymati' }) days: number;
  @ApiProperty({ description: "`days == streak.best` bo'lgan bitta yozuvda `true`" })
  isLongest: boolean;
}

/** `GET /me/challenges/yearly?year=` */
export class YearlyChallengeQueryDto {
  @ApiPropertyOptional({
    example: 2026,
    description: 'Berilmasa — sozlamadagi joriy marafon yili',
  })
  @IsOptional()
  @IsInt()
  @Min(2000)
  @Max(2200)
  year?: number;
}
