import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { PaginationDto } from '@common/dto';
import { FulfillmentKind, FulfillmentSource, FulfillmentStatus } from '../fulfillment.entity';

const STATUSES = Object.values(FulfillmentStatus);

/** `GET /admin/fulfillments` filtrlari (§9.3). */
export class FulfillmentFilterDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Vergul bilan bir nechta: `PENDING_FULFILLMENT,FAILED`',
    example: 'PENDING_FULFILLMENT,FAILED',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((item) => item.trim().toUpperCase())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @IsIn(STATUSES, { each: true })
  status?: FulfillmentStatus[];

  @ApiPropertyOptional({ enum: FulfillmentSource })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(FulfillmentSource)
  source?: FulfillmentSource;

  @ApiPropertyOptional({ enum: FulfillmentKind })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(FulfillmentKind)
  kind?: FulfillmentKind;
}

export class ShippingDto {
  @ApiProperty({ maxLength: 120 })
  @IsString()
  @Length(2, 120)
  fullName: string;

  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @Matches(/^\+998\d{9}$/, { message: 'phone: `+998XXXXXXXXX` ko‘rinishida' })
  phone: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'UZ-SA',
    description:
      'ISO 3166-2:UZ kodi. Ro‘yxat — `regions` sozlamasi (`app-config.regions`). ' +
      'Nomni yuborish shart emas: backend o‘zi snapshot qiladi.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}-[A-Z0-9]{1,3}$/, { message: 'regionCode: `UZ-SA` ko‘rinishida' })
  regionCode?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  district?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Length(0, 500)
  address?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Length(0, 500)
  comment?: string | null;
}

/** `POST /admin/fulfillments/:id/status` (§9.4). */
export class FulfillmentStatusDto {
  @ApiProperty({ enum: STATUSES })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(FulfillmentStatus)
  status: FulfillmentStatus;

  @ApiPropertyOptional({ description: '`CANCELLED` da **majburiy**', minLength: 5 })
  @IsOptional()
  @IsString()
  @Length(5, 500)
  reason?: string;

  @ApiPropertyOptional({ description: 'Tarixga yoziladi' })
  @IsOptional()
  @IsString()
  @Length(1, 500)
  note?: string;

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @Length(1, 64)
  trackingNumber?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  carrier?: string;

  @ApiPropertyOptional({ type: ShippingDto, description: '`PENDING_FULFILLMENT` ga o‘tishda' })
  @IsOptional()
  @ValidateNested()
  @Type(() => ShippingDto)
  shipping?: ShippingDto;
}

/** `PATCH /admin/fulfillments/:id` (§9.5) — holat o'zgarmaydi. */
export class FulfillmentPatchDto {
  @ApiPropertyOptional({ type: ShippingDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ShippingDto)
  shipping?: ShippingDto;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Faqat adminlar ko‘radi' })
  @IsOptional()
  @IsString()
  @Length(0, 1000)
  operatorNote?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Length(0, 64)
  trackingNumber?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Length(0, 120)
  carrier?: string | null;
}

export class FulfillmentDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ enum: FulfillmentKind }) kind: string;
  @ApiProperty({ enum: FulfillmentSource }) source: string;
  @ApiProperty({ example: "Global · Oy · 2026-09 · 1-o'rin" }) sourceLabel: string;
  @ApiProperty({ type: Object }) user: Record<string, unknown>;
  @ApiProperty({ type: Object }) item: Record<string, unknown>;
  @ApiProperty({ enum: STATUSES }) status: string;
  @ApiProperty({ type: Object, nullable: true }) shipping: unknown;
  @ApiProperty({ nullable: true }) trackingNumber: string | null;
  @ApiProperty({ nullable: true }) carrier: string | null;
  @ApiProperty({ nullable: true }) operatorNote: string | null;
  @ApiProperty({ nullable: true }) failureReason: string | null;
  @ApiProperty({ nullable: true }) claimDeadline: Date | null;
  @ApiProperty({ type: [Object] }) history: unknown[];
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}
