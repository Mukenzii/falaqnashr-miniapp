import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { PaymeCard } from '../payme-card.entity';

/**
 * Tasdiqlangan karta tokenini ro'yxatdan o'tkazish.
 *
 * Ilova `cards.create` → `cards.get_verify_code` → `cards.verify` zanjirini
 * **Payme bilan to'g'ridan** bajaradi (karta raqami bizga tushmaydi) va
 * natijadagi tokenni shu endpointga yuboradi. Server tokenni `cards.check`
 * bilan **o'zi qayta tekshiradi** — ilovaning "tasdiqlandi" degan so'ziga
 * ishonilmaydi.
 */
export class RegisterCardDto {
  @ApiProperty({
    description: 'Payme karta tokeni (`cards.verify` dan keyingi qiymat)',
    minLength: 16,
    maxLength: 2048,
  })
  @IsString()
  @Length(16, 2048)
  token: string;
}

/** Saqlangan karta — ilovaga ko'rinadigan ko'rinishi. Token chiqmaydi. */
export class PaymeCardDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: '860006******6311', description: 'Maskalangan karta raqami' })
  maskedNumber: string;

  @ApiProperty({ example: '03/99' })
  expire: string;

  @ApiProperty({ description: 'Standart karta — avto-yangilash shundan yechadi' })
  isDefault: boolean;

  @ApiProperty({
    description: "Keyingi to'lovlarga ruxsat. `false` bo'lsa avto-yangilash ishlamaydi",
  })
  isRecurrent: boolean;

  @ApiProperty({ nullable: true, description: "Oxirgi muvaffaqiyatli to'lov vaqti" })
  lastUsedAt: Date | null;

  @ApiProperty()
  createdAt: Date;

  /** Entity → DTO. Token va barmoq izi javobga **hech qachon** chiqmaydi. */
  static from(card: PaymeCard): PaymeCardDto {
    const dto = new PaymeCardDto();
    dto.id = card.id;
    dto.maskedNumber = card.maskedNumber;
    dto.expire = card.expire;
    dto.isDefault = card.isDefault;
    dto.isRecurrent = card.isRecurrent;
    dto.lastUsedAt = card.lastUsedAt;
    dto.createdAt = card.createdAt;
    return dto;
  }
}

/** Kartalar ro'yxati. */
export class PaymeCardListDto {
  @ApiProperty({ type: [PaymeCardDto] })
  items: PaymeCardDto[];
}

/**
 * Ilovaga karta qo'shish ekrani uchun sozlama.
 *
 * Ilova `cards.create` → `cards.get_verify_code` → `cards.verify` ni
 * **Payme bilan to'g'ridan** bajaradi, shuning uchun unga kassa id'si va
 * endpoint kerak. Kassa **kaliti** bu javobda yo'q va kerak ham emas.
 */
export class PaymeCardConfigDto {
  @ApiProperty({ description: 'Karta saqlash yoqilganmi (kalit sozlanganmi)' })
  enabled: boolean;

  @ApiProperty({ example: '100fe486b33784292111b7dc', description: "Kassa (merchant) id'si" })
  merchantId: string;

  @ApiProperty({
    example: 'https://checkout.paycom.uz/api',
    description: 'Subscribe API endpointi',
  })
  apiUrl: string;

  @ApiProperty({ example: 5, description: 'Bitta foydalanuvchi saqlashi mumkin bo`lgan kartalar' })
  maxCards: number;
}
