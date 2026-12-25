import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { LocalizedText } from '@common/localization';
import { InviteStatus } from '../invite.enum';

/** `POST /invites/redeem` — kod havoladan yoki qo'lda kiritiladi. */
export class RedeemInviteDto {
  @ApiProperty({ example: 'ALI7K2', maxLength: 16 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  code: string;
}

/** Obunaga bog'langan referal dasturi hisoblagichi (B11). */
export class SubscriptionReferralProgressDto {
  @ApiProperty({ description: 'Dastur yoqilganmi; `false` — blok yashiriladi' })
  enabled: boolean;

  @ApiProperty({ description: 'Taklif bilan kelib pulli obuna olgan do‘stlar', example: 2 })
  paidFriends: number;

  @ApiProperty({ example: 5 })
  friendsPerReward: number;

  @ApiProperty({ description: 'Mukofotgacha yig‘ilgan do‘stlar (0..friendsPerReward)', example: 2 })
  progress: number;

  @ApiProperty({ example: 0 })
  rewardsEarned: number;

  @ApiProperty({ description: 'Mukofot (bir martalik) olingan — hisoblagich 5/5 da qoladi' })
  completed: boolean;

  @ApiProperty({ example: 90 })
  inviterRewardDays: number;

  @ApiProperty({ example: 3 })
  inviteeTrialDays: number;
}

/** `POST /me/invites` javobi (§3.13). */
export class MyInviteDto {
  @ApiProperty({ example: 'ALI7K2' })
  code: string;

  @ApiProperty({ example: 'https://falaqnashr.uz/i/ALI7K2' })
  link: string;

  @ApiProperty({
    description: '`referral.shareText` dan render qilingan matn (`{link}`, `{code}`, `{amount}`)',
  })
  shareText: LocalizedText;

  @ApiProperty({ description: 'Qoida nofaol bo‘lsa 0', example: 50 })
  rewardAcorns: number;

  @ApiProperty({ type: SubscriptionReferralProgressDto })
  subscriptionProgram: SubscriptionReferralProgressDto;
}

/** `GET /me/invites` qatori. */
export class MyInviteRowDto {
  @ApiProperty({ nullable: true })
  inviteeName: string | null;

  @ApiProperty({ enum: InviteStatus })
  status: InviteStatus;

  @ApiProperty({ nullable: true, description: 'Berilgan yong‘oq; `null` — hali berilmagan' })
  rewardAcorns: number | null;

  @ApiProperty()
  createdAt: Date;
}

/** `POST /invites/redeem` javobi. */
export class RedeemResultDto {
  @ApiProperty({ type: Object, description: 'Taklif qilgan foydalanuvchi' })
  inviter: { fullName: string | null; avatarUrl: string | null };

  @ApiPropertyOptional({ description: 'Do‘stlik shu so‘rovda yaratildimi' })
  friendshipCreated: boolean;

  @ApiProperty({
    type: Object,
    nullable: true,
    description: 'Do‘stga berilgan sinov obunasi `{ days, expiresAt }`; berilmagan bo‘lsa `null`',
    example: { days: 3, expiresAt: '2026-12-18T10:00:00.000Z' },
  })
  trial: { days: number; expiresAt: Date } | null;
}
