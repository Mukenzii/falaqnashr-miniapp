import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Marshrut ochiq qoladigan yagona muhitlar. Boshqa hamma narsa — yopiq. */
const DEV_ENVS = ['development', 'test'];

/**
 * Endpoint'ni dev/CI dan tashqarida butunlay yopadi — go'yo u mavjud emas (404).
 *
 * Faqat dev uchun mo'ljallangan, lekin oddiy JWT bilan ochiq qoladigan
 * marshrutlar uchun. Aynan shu holat: mock to'lovni tasdiqlash
 * (`POST /subscriptions/:id/confirm`, `POST /purchases/:id/confirm`) —
 * `MockPaymentProvider` har doim muvaffaqiyat qaytargani uchun ular ochiq
 * qolsa tekin obuna va tekin kitob degani bo'lardi.
 *
 * **Shart ataylab "ruxsat berish" tomonidan yozilgan, "taqiqlash" tomonidan
 * emas** (`env !== 'production'` emas, `DEV_ENVS.includes(env)`). Aks holda
 * himoya fail-open bo'lardi: `NODE_ENV` berilmasa yoki noto'g'ri bo'lsa
 * marshrut jimgina ochilib ketardi. Endi noma'lum qiymat — yopiq.
 *
 * 403 emas, 404: endpoint borligini ham oshkor qilmaydi.
 */
@Injectable()
export class NonProductionGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(): boolean {
    if (!DEV_ENVS.includes(this.config.get<string>('app.env') ?? '')) {
      throw new NotFoundException();
    }
    return true;
  }
}
