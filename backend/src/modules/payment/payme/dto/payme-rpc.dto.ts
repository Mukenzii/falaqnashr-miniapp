import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsUUID } from 'class-validator';
import { PaymeOrderType } from '../payme-order-type.enum';

/** Payme JSON-RPC so'rov konverti (webhook tanasi). */
export interface PaymeRpcRequest {
  jsonrpc?: string;
  id?: number | string | null;
  method?: string;
  params?: Record<string, unknown>;
}

/** Payme account maydonlari (`ac.*`). */
export interface PaymeAccount {
  order_id?: string;
  type?: string;
}

/** CheckPerform/Create params. */
export interface PaymeCheckOrCreateParams {
  id?: string;
  time?: number;
  amount?: number;
  account?: PaymeAccount;
}

/** Perform/Check/Cancel params. */
export interface PaymeIdParams {
  id?: string;
  reason?: number;
}

/** GetStatement params. */
export interface PaymeStatementParams {
  from?: number;
  to?: number;
}

/** Checkout URL so'rovi (mijoz → bizning API). */
export class CheckoutDto {
  @ApiProperty({ enum: PaymeOrderType, description: 'Buyurtma turi' })
  @IsEnum(PaymeOrderType)
  type: PaymeOrderType;

  @ApiProperty({ description: 'Buyurtma id (Purchase yoki UserSubscription id)' })
  @IsUUID()
  orderId: string;
}

/** Checkout javobi. */
export class CheckoutResponseDto {
  @ApiProperty({ description: "Payme checkout to'lov sahifasi URL" })
  checkoutUrl: string;
}

/** Buyurtma holati javobi (polling). */
export class OrderStatusResponseDto {
  @ApiProperty({ description: 'Buyurtma holati (PENDING/PAID/ACTIVE/...)' })
  status: string;

  @ApiProperty({ description: "To'langan (kirish ochilgan) bo'lsa true" })
  isPaid: boolean;

  @ApiProperty({
    example: 100,
    description:
      "Obuna xaridi uchun berilgan yong'oq (§6). Miqdor " +
      '`earnRules.SUBSCRIPTION_PURCHASED` dan va admin uni o‘zgartiradi — ' +
      "ilova shu sonni ko'rsatsin, o'zida yozib qo'ymasin. Mukofot navbat " +
      "orqali beriladi, shuning uchun to'lovdan keyingi birinchi so'rovda " +
      'hali `0` bo‘lishi mumkin (ilova polling qiladi). Kitob xaridida doim `0`.',
  })
  acornsAwarded: number;
}
