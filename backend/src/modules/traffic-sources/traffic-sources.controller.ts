import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { PromoCode } from '@modules/promo-codes/promo-code.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { normalizeSourceCode } from './traffic-source.rules';
import { TrafficSourcesService } from './traffic-sources.service';

/** Havola ochilganda ilova so'raydigan ma'lumot. */
export class TrafficSourceLandingDto {
  /** Normalizatsiya qilingan kod — ilova ro'yxatdan o'tishda shuni yuboradi. */
  code: string;
  /** Kampaniyaga ulangan promokod (bo'lmasa `null`). */
  promoCode: string | null;
}

/**
 * Kampaniya havolasi (`commerce-notifications-support.md` §11).
 *
 * `@Public()`: ilova bu ma'lumotni **ro'yxatdan o'tishdan oldin**
 * so'raydi — foydalanuvchi "promokod qo'llanadi" deganini kirishdan
 * avval ko'rishi kerak. Javobda faqat kampaniya havolasida allaqachon
 * ulashilgan ma'lumot bor.
 */
@ApiTags('promo-codes')
@Controller('traffic-sources')
export class TrafficSourcesController {
  constructor(
    private readonly sources: TrafficSourcesService,
    @InjectRepository(PromoCode)
    private readonly promos: Repository<PromoCode>,
  ) {}

  @ApiOperation({
    summary: 'Kampaniya havolasi ma’lumoti',
    description:
      'Kod noma’lum yoki kampaniya o‘chirilgan bo‘lsa `promoCode: null` qaytadi — ' +
      'bu xato emas, manba baribir ro‘yxatdan o‘tishda yoziladi.',
  })
  @ApiOkData(TrafficSourceLandingDto)
  @Public()
  @Get(':code')
  async landing(@Param('code') rawCode: string): Promise<TrafficSourceLandingDto> {
    const code = normalizeSourceCode(rawCode);
    if (!code) {
      return { code: '', promoCode: null };
    }

    const source = await this.sources.activeByCode(code);
    if (!source?.promoCodeId) {
      return { code, promoCode: null };
    }

    const promo = await this.promos.findOne({
      where: { id: source.promoCodeId, isActive: true },
    });
    // Amal muddatidan tashqaridagi kodni taklif qilish foydalanuvchini
    // aldaydi: ilova "chegirma bor" deydi, to'lovda esa `400` chiqadi.
    //
    // Limit (`maxRedemptions`) bu yerda tekshirilmaydi — u band
    // qilishlarni sanashni talab qiladi va promokod servisining ichki
    // qoidasi. Limit tugagan kod to'lovda aniq xato bilan rad etiladi.
    if (!promo || !isWithinValidity(promo, new Date())) {
      return { code, promoCode: null };
    }
    return { code, promoCode: promo.code };
  }
}

/** Kod hozir amal qiladimi — `validFrom` kelgan va `validUntil` o'tmagan. */
function isWithinValidity(promo: Pick<PromoCode, 'validFrom' | 'validUntil'>, now: Date): boolean {
  if (promo.validFrom && promo.validFrom.getTime() > now.getTime()) return false;
  if (promo.validUntil && promo.validUntil.getTime() <= now.getTime()) return false;
  return true;
}
