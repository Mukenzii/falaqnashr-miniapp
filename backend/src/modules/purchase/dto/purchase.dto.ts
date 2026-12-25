import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PurchaseFormat } from '@modules/catalog/books/purchase-format.enum';
import { Transform } from 'class-transformer';
import { PurchaseStatus } from '../purchase-status.enum';
import { Purchase } from '../purchase.entity';

/** Kitob sotib olishni boshlash. */
export class CreatePurchaseDto {
  @ApiProperty({ description: 'Sotib olinadigan kitob id' })
  @IsUUID()
  bookId: string;

  @ApiPropertyOptional({
    enum: PurchaseFormat,
    default: PurchaseFormat.BOTH,
    description:
      'Qaysi format (B5). Berilmasa `BOTH` — kitob narxi (`price`), v1 xatti-harakati. ' +
      '`EBOOK`/`AUDIO` narxi kitobning `ebookPrice`/`audioPrice` maydonidan; `null` bo‘lsa ' +
      '`400 purchase.format_not_sold`. Bitta format olingan kitobda `BOTH` — ' +
      '`400 purchase.buy_missing_format` (yetishmayotganini alohida oling).',
  })
  @IsOptional()
  @IsEnum(PurchaseFormat)
  format?: PurchaseFormat;

  /**
   * Promokod (ixtiyoriy). Chegirma **serverda** hisoblanadi va
   * buyurtmaga biriktiriladi — ilova yakuniy narxni o'zi yubormaydi.
   * Kod yaroqsiz bo'lsa buyurtma umuman yaratilmaydi (`400`), ya'ni
   * foydalanuvchi to'liq narxga jimgina o'tib ketmaydi.
   *
   * **Bo'sh qator — "kod yo'q".** Chiqib ketgan ilovalar kiritilmagan
   * maydonni `""` qilib yuborishi mumkin, ularni `400` bilan to'lovdan
   * mahrum qilib bo'lmaydi. Ilova yuborgan kod qo'llanganini javobdagi
   * yechiladigan summa (`amount`) bilan tekshiradi.
   */
  @ApiPropertyOptional({
    example: 'FALAQ10',
    description: "Promokod — ixtiyoriy. Bo'sh qator — promokodsiz buyurtma",
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || undefined : value,
  )
  @IsString()
  @MaxLength(32)
  promoCode?: string;
}

/** Xarid ko'rinishi (javob). */
export class PurchaseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  bookId: string;

  @ApiProperty({ description: 'Summa, UZS' })
  amount: number;

  @ApiProperty({ enum: PurchaseStatus })
  status: PurchaseStatus;

  @ApiPropertyOptional()
  paidAt: Date | null;

  @ApiPropertyOptional({
    enum: PurchaseFormat,
    nullable: true,
    description: 'Sotib olingan format (B5). `null` — eski xarid, ikkala formatni ochadi',
  })
  format: PurchaseFormat | null;

  static from(p: Purchase): PurchaseDto {
    const dto = new PurchaseDto();
    dto.id = p.id;
    dto.bookId = p.bookId;
    dto.amount = p.amount;
    dto.status = p.status;
    dto.paidAt = p.paidAt;
    dto.format = p.format ?? null;
    return dto;
  }
}
