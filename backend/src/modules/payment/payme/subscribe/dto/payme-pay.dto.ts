import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { parseQueryBool } from '@common/dto/query-bool';
import { PaymeOrderType } from '../../payme-order-type.enum';

/**
 * Saqlangan karta bilan to'lov.
 *
 * Summa so'ralmaydi — u **serverda** buyurtmadan olinadi. Aks holda
 * mijoz o'z narxini yuborib, arzon to'lab qo'yardi.
 */
export class PayWithCardDto {
  @ApiProperty({ enum: PaymeOrderType, description: 'Buyurtma turi' })
  @IsEnum(PaymeOrderType)
  type: PaymeOrderType;

  @ApiProperty({ format: 'uuid', description: "Buyurtma id'si (xarid yoki obuna)" })
  @IsUUID()
  orderId: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: "Karta id'si. Berilmasa standart karta ishlatiladi.",
  })
  @IsOptional()
  @IsUUID()
  cardId?: string;

  /**
   * To'lov o'tgach avtomatik yangilashni ham yoqish (mobil taklifi
   * 2026-11-07 §2a).
   *
   * **Nega kerak.** Ilgari ilova ikki qadam qilardi: `pay`, keyin
   * to'lov tasdiqlangach `PATCH /subscriptions/me/auto-renew`.
   * To'lov `isPending` bo'lib qolsa (pul yechilayotgan, natija hali
   * noma'lum) va foydalanuvchi ekrandan chiqib ketsa, ikkinchi
   * qadam **bajarilmasdan** qolardi: pul yechiladi, avtomatik
   * yangilash esa yoqilmaydi va buni hech kim sezmaydi.
   *
   * Bayroq buyurtma faollashtirilganda qo'yiladi — ya'ni chekni fon
   * ishi yakunlagan holatda ham. Pul yechiladigan karta — shu
   * to'lovda ishlatilgani, boshqasi emas.
   *
   * Faqat `type = subscription` bilan: kitob xaridida yangilanadigan
   * narsa yo'q, shuning uchun `true` yuborilsa 400 qaytadi
   * (jimgina e'tiborsiz qoldirilsa ilova "yoqildi" deb o'ylardi).
   */
  @ApiPropertyOptional({
    description: "To'lov o'tgach avtomatik yangilash yoqilsin (faqat `subscription`)",
  })
  // **Xom qiymatdan o'qiladi.** `ValidationPipe`
  // `enableImplicitConversion: true` bilan ishlaydi, ya'ni
  // class-transformer maydonning turi (`boolean`) bo'yicha qiymatni
  // `Boolean(value)` bilan o'giradi: `"false"` → `true`. Ya'ni
  // tugmachani **o'chirib** qo'ygan klient `"false"` yuborsa,
  // avtomatik yangilash **yoqilib** ketardi va keyin pul yechilardi.
  // `parseQueryBool` xom obyektdan o'qib buni aylanib o'tadi
  // (`query-bool.ts` da batafsil, jonli serverda tekshirilgan).
  @Transform(({ obj }) => parseQueryBool((obj as Record<string, unknown>).autoRenew))
  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;
}

/**
 * To'lov natijasi.
 *
 * `isPending: true` — pul yechilayotgan bo'lishi mumkin, lekin natija
 * hali ma'lum emas. Ilova **muvaffaqiyat ham, xato ham ko'rsatmasligi**
 * kerak: `GET /payments/payme/orders/:type/:orderId/status` ni polling
 * qiladi (checkout yo'lidagi bilan aynan bir xil endpoint).
 */
export class PaymePayResultDto {
  @ApiProperty({ description: "Payme chek id'si" })
  receiptId: string;

  @ApiProperty({ description: 'Chek holati (0 yaratildi, 4 to`landi, 50 bekor)' })
  state: number;

  @ApiProperty({ description: "To'lov tasdiqlandi va buyurtma faollashtirildi" })
  isPaid: boolean;

  @ApiProperty({
    description:
      'Natija hali ma`lum emas — holatni polling qiling. Chek to`langan, lekin ' +
      'buyurtma hali faollashmagan holatda ham `true` bo`ladi.',
  })
  isPending: boolean;
}
