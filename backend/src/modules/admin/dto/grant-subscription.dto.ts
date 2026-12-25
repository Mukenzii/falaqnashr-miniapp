import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/** Admin foydalanuvchiga to'lovsiz obuna biriktirishi uchun kirish. */
export class GrantSubscriptionDto {
  @ApiProperty({ format: 'uuid', description: 'Biriktiriladigan tarif (plan) id' })
  @IsUUID()
  planId: string;
}
