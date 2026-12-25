import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { PaginationDto } from '@common/dto';
import { FlagKind, FlagSeverity } from '@modules/gamification/anti-cheat-flags';
import { InviteStatus } from '../invite.enum';

/** `GET /admin/invites` filtrlari (social.md §10.1). */
export class AdminInviteFilterDto extends PaginationDto {
  @ApiPropertyOptional({ enum: InviteStatus })
  @IsOptional()
  @IsEnum(InviteStatus)
  status?: InviteStatus;

  @ApiPropertyOptional({ description: 'Faqat signalli takliflar' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  flagged?: boolean;
}

/** `POST /admin/invites/:id/reject` — sabab majburiy (balansga ta'sir qiladi). */
export class RejectInviteDto {
  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason: string;
}

export class InviteFlagDto {
  @ApiProperty({ example: 'SAME_DEVICE' })
  code: string;

  @ApiProperty({ example: 'Taklif qiluvchi bilan bir qurilma' })
  label: string;

  @ApiProperty({ enum: ['LOW', 'MEDIUM', 'HIGH'] })
  severity: FlagSeverity;

  @ApiProperty({
    enum: ['SIGNAL', 'REASON'],
    description: '`SIGNAL` — shubha belgisi; `REASON` — vaqt kesilishining hisob sababi',
  })
  kind: FlagKind;
}

export class InvitePartyDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ nullable: true })
  fullName: string | null;

  @ApiProperty({ nullable: true })
  phone: string | null;

  @ApiPropertyOptional({ description: 'Faqat taklif qilinganda: ro‘yxatdan o‘tgan vaqt' })
  registeredAt?: Date;
}

/** `GET /admin/invites` qatori (§10.1). */
export class AdminInviteDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'SHAK7' })
  code: string;

  @ApiProperty({ type: InvitePartyDto })
  inviter: InvitePartyDto;

  @ApiProperty({ type: InvitePartyDto })
  invitee: InvitePartyDto;

  @ApiProperty({ enum: InviteStatus })
  status: InviteStatus;

  @ApiProperty({ description: 'Do‘stning taklifdan keyingi valid daqiqasi' })
  inviteeMinutes: number;

  @ApiProperty({ nullable: true, description: 'Berilgan (yoki qaytarilgan) miqdor' })
  rewardAcorns: number | null;

  @ApiProperty({ type: [InviteFlagDto] })
  flags: InviteFlagDto[];

  @ApiProperty({ nullable: true })
  reason: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ nullable: true })
  qualifiedAt: Date | null;

  @ApiProperty({ nullable: true })
  rewardedAt: Date | null;

  @ApiProperty({ nullable: true })
  rejectedAt: Date | null;
}
