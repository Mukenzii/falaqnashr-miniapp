import { ApiProperty } from '@nestjs/swagger';

/** `GET /me/challenges/yearly` javobi (§3.9). */
export class YearlyChallengeDto {
  @ApiProperty({ example: 2026 }) year: number;
  @ApiProperty({ description: 'Maqsad — hammaga bir xil (Q10)' }) targetBooks: number;
  @ApiProperty() finishedBooks: number;
  @ApiProperty({ description: '`floor(target × kun / yildagi kunlar)`' })
  expectedByToday: number;
  @ApiProperty({ description: 'Manfiy — rejadan ortda' }) aheadBy: number;
  @ApiProperty() completed: boolean;
  @ApiProperty({ description: 'Q10: maqsad o‘zgartirilmaydi, doim `false`' })
  isCustomTarget: boolean;
}
