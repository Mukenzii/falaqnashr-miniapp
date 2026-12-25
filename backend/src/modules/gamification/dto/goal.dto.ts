import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

/**
 * `PUT /me/goal` (§3.3).
 *
 * Faqat `minutes` majburiy. Eslatma maydonlari **ixtiyoriy**:
 * berilmasa saqlangan qiymat o'zgarmaydi, hech qachon
 * sozlanmagan bo'lsa `app-config.goal.reminder` standarti amal
 * qiladi.
 *
 * Ilgari uchalasi majburiy edi, shuning uchun ilova faqat
 * maqsadni o'zgartirganda ham eslatma qiymatlarini **o'zidan
 * to'qib** yuborishga majbur bo'lardi — va uning lokal standarti
 * (`false`, `20:30`) serverga yozilib, `app-config.goal.reminder`
 * (`true`, `21:00`) bilan ajralib ketardi (mobil feedback #18).
 */
export class UpdateGoalDto {
  @ApiProperty({
    minimum: 1,
    maximum: 240,
    description: '`app-config.goal.options[].minutes` ichidan bo‘lishi shart',
  })
  @IsInt()
  @Min(1)
  @Max(240)
  minutes: number;

  @ApiPropertyOptional({ description: "Berilmasa saqlangan qiymat o'zgarmaydi" })
  @IsOptional()
  @IsBoolean()
  reminderEnabled?: boolean;

  @ApiPropertyOptional({
    example: '21:00',
    description:
      '`HH:mm`, Toshkent vaqti. `reminderEnabled: false` bo‘lsa ham saqlanadi. ' +
      "Berilmasa saqlangan qiymat o'zgarmaydi",
  })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'reminderTime: `HH:mm` ko‘rinishida' })
  reminderTime?: string;
}

/** §3.3 javobi; maydon nomlari `GET /me/gamification.goalSettings` bilan bir xil. */
export class GoalSettingsDto {
  @ApiProperty({ description: 'Bugungi maqsad' })
  minutes: number;

  @ApiProperty({ nullable: true, description: 'Kutilayotgan maqsad' })
  pendingMinutes: number | null;

  @ApiProperty({ nullable: true, example: '2026-10-15' })
  pendingFrom: string | null;

  @ApiProperty()
  reminderEnabled: boolean;

  @ApiProperty({ example: '21:00' })
  reminderTime: string;
}
