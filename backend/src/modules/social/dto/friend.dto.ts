import { ApiProperty } from '@nestjs/swagger';

/** `GET /me/friends` qatori (§3.13). */
export class FriendDto {
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiProperty({ nullable: true })
  fullName: string | null;

  @ApiProperty({ nullable: true })
  avatarUrl: string | null;

  @ApiProperty({ description: 'Daraja raqami (narvondagi o‘rni)', example: 3 })
  level: number;

  @ApiProperty({ description: 'Joriy seriya (kun)', example: 12 })
  streak: number;

  @ApiProperty({ description: 'Do‘stlik boshlangan vaqt' })
  since: Date;
}
