import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseResponseDto } from '@common/swagger';
import { LocalizedTextDto } from '@common/localization';

export class CollectionDto extends BaseResponseDto {
  @ApiProperty({ type: LocalizedTextDto })
  name: LocalizedTextDto;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true })
  description: LocalizedTextDto | null;

  @ApiPropertyOptional({ nullable: true })
  coverUrl: string | null;

  @ApiProperty({ example: 0 })
  sortOrder: number;

  @ApiProperty({ example: false })
  isExclusive: boolean;

  @ApiProperty({ example: true })
  isActive: boolean;
}
