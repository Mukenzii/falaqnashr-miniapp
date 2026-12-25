import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsObject,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { CelebrationDto } from './celebration.dto';
import {
  CreateActivitySessionDto,
  EndActivitySessionDto,
  HeartbeatDto,
} from './activity-session.dto';

/**
 * Bitta so'rovdagi sessiyalar soni.
 *
 * Har sessiya kamida bitta tranzaksiya ochadi va foydalanuvchi
 * qulfini oladi, ya'ni navbat cheksiz bo'lsa bitta so'rov
 * o'sha odamning boshqa qurilmalarini uzoq kutishga majbur
 * qilardi. Ilova navbatni bo'lib yuboradi.
 */
export const MAX_BATCH_SESSIONS = 20;

/** Bitta sessiyadagi heartbeat'lar soni (24 soat / 30 s dan zaxira bilan). */
export const MAX_BATCH_HEARTBEATS_PER_SESSION = 200;

/** Butun so'rovdagi heartbeat'lar soni — tranzaksiyalar jami. */
export const MAX_BATCH_HEARTBEATS = 300;

/** Oflayn navbatdagi bitta sessiya (§4.6). */
export class BatchSessionDto extends CreateActivitySessionDto {
  @ApiProperty({ type: [HeartbeatDto], maxItems: MAX_BATCH_HEARTBEATS_PER_SESSION })
  @IsArray()
  @ArrayMaxSize(MAX_BATCH_HEARTBEATS_PER_SESSION)
  @ValidateNested({ each: true })
  @Type(() => HeartbeatDto)
  heartbeats: HeartbeatDto[];

  @ApiPropertyOptional({
    type: EndActivitySessionDto,
    description: 'Sessiya oflaynda yopilgan bo‘lsa — `end` so‘rovining tanasi',
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EndActivitySessionDto)
  end?: EndActivitySessionDto;

  @ApiPropertyOptional({
    description: '`end` o‘rniga qisqa shakl: faqat yopilish vaqti (ISO-8601)',
  })
  @IsOptional()
  @IsDateString()
  endedAt?: string;
}

export class ActivityBatchDto {
  @ApiProperty({ type: [BatchSessionDto], maxItems: MAX_BATCH_SESSIONS })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BATCH_SESSIONS)
  @ValidateNested({ each: true })
  @Type(() => BatchSessionDto)
  sessions: BatchSessionDto[];
}

/** Sessiyaning qayta o'ynash natijasi. */
export enum BatchSessionStatus {
  /** To'liq qabul qilindi. */
  ACCEPTED = 'ACCEPTED',
  /** Sessiya ochildi, lekin ba'zi heartbeat'lar rad etildi. */
  PARTIAL = 'PARTIAL',
  /**
   * Allaqachon hisoblangan — navbat qayta yuborilgan.
   *
   * Xato emas: javob yo'qolganda ilova navbatni qayta yuboradi.
   * `REJECTED` dan ajratiladi, chunki ma'lumot yo'qolmagan.
   */
  DUPLICATE = 'DUPLICATE',
  /** Sessiya umuman hisoblanmadi (`reason` da sababi). */
  REJECTED = 'REJECTED',
  /**
   * Vaqtinchalik server nosozligi — **navbatdan o'chirilmaydi**.
   *
   * `REJECTED` dan ajratish shart: u "bu ma'lumot hech qachon
   * qabul qilinmaydi" degani va ilova navbatni tozalaydi. Baza
   * bir daqiqaga yiqilganda esa ma'lumot yaroqli — ilova uni
   * keyinroq qayta yuborishi kerak, aks holda foydalanuvchining
   * o'qigan vaqti butunlay yo'qolardi.
   */
  RETRY = 'RETRY',
}

export class BatchSessionResultDto {
  @ApiProperty()
  clientSessionId: string;

  @ApiProperty({ enum: BatchSessionStatus })
  status: BatchSessionStatus;

  @ApiProperty({ description: 'Shu sessiyada qabul qilingan soniyalar' })
  acceptedSeconds: number;

  @ApiPropertyOptional({
    description:
      'Rad etish sababi — **mashina kodi** (masalan `gamification.time_too_old`), ' +
      'foydalanuvchiga ko‘rsatilmaydi. Ilova bu sessiyani navbatdan o‘chiradi.',
  })
  reason?: string;
}

export class ActivityBatchResultDto {
  @ApiProperty({ type: [BatchSessionResultDto] })
  results: BatchSessionResultDto[];

  @ApiProperty({ description: 'Butun navbat bo‘yicha berilgan yong‘oq' })
  acornsEarned: number;

  @ApiProperty({ description: 'Yangi balans' })
  acornsTotal: number;

  @ApiProperty({ type: [CelebrationDto], description: 'Takrorlanmagan bayram hodisalari' })
  celebrations: CelebrationDto[];
}
