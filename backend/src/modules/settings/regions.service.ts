import { Injectable } from '@nestjs/common';
import { LocalizedText, currentLang, localize } from '@common/localization';
import { SettingsService } from './settings.service';
import { Region, findRegion, parseRegions, selectableRegions } from './regions';

/**
 * Keshlash muddati (ms) — boshqa sozlama o'quvchilari bilan bir
 * xil: admin saqlagandan keyin bir daqiqa ichida kuchga kiradi.
 */
const CACHE_TTL_MS = 60_000;

/**
 * Viloyatlar (Qaror Q6).
 *
 * Alohida servis, chunki ro'yxat **ikki modulga** kerak:
 * yetkazib berish manzili (`social`) va foydalanuvchi profili
 * (`users`). Nusxa ko'chirilsa, ikkisi turli vaqtda keshdan
 * chiqib, bir xil kod uchun turli nom snapshot qilinardi.
 */
@Injectable()
export class RegionsService {
  private cache?: { regions: Region[]; expiresAt: number };
  /**
   * Har tozalashda oshadi. Keshni yozishdan oldin tekshiriladi:
   * aks holda bazadan **eski** qiymatni o'qib turgan so'rov admin
   * saqlagandan keyin kelib, o'sha eskisini yana 60 soniyaga
   * keshlab qo'yardi — ya'ni tozalash bekor bo'lardi.
   */
  private epoch = 0;

  constructor(private readonly settings: SettingsService) {}

  /**
   * Keshni tozalaydi — admin sozlamani saqlagan zahoti.
   *
   * Aks holda yangi qo'shilgan viloyat 60 soniya davomida
   * `PATCH /users/me` va yetkazib berish tekshiruvida rad etilardi,
   * holbuki `GET /app-config` uni allaqachon ko'rsatib turardi.
   */
  invalidate(): void {
    this.cache = undefined;
    this.epoch += 1;
  }

  /** To'liq ro'yxat (faol bo'lmaganlari ham). */
  async all(): Promise<Region[]> {
    const now = Date.now();
    if (this.cache && this.cache.expiresAt > now) return this.cache.regions;

    const epoch = this.epoch;
    const regions = parseRegions(await this.settings.get('regions'));

    // O'qish davomida tozalash bo'lgan bo'lsa — keshlamaymiz.
    if (epoch === this.epoch) {
      this.cache = { regions, expiresAt: Date.now() + CACHE_TTL_MS };
    }
    return regions;
  }

  /** Tanlash uchun: faqat faol, `sortOrder` bo'yicha. */
  async selectable(): Promise<Region[]> {
    return selectableRegions(await this.all());
  }

  /**
   * Kod bo'yicha topadi; noma'lum bo'lsa `null`.
   *
   * Faol bo'lmagan viloyat ham topiladi — eski yozuvdagi kodni
   * ko'rsatish kerak.
   */
  async find(code: string | null | undefined): Promise<Region | null> {
    return findRegion(await this.all(), code);
  }

  /**
   * Yangi yozuv uchun kodni tekshiradi: faqat **faol** viloyat
   * tanlanadi. Noma'lum yoki o'chirilgan kod → `null`.
   */
  async findSelectable(code: string | null | undefined): Promise<Region | null> {
    const region = await this.find(code);
    return region?.isActive ? region : null;
  }

  /**
   * Snapshot nom: yozuvga **o'sha paytdagi** nom saqlanadi.
   * Ro'yxatdagi nom keyin o'zgarsa, eski yozuv o'zgarmaydi.
   */
  snapshotName(region: Region, lang?: string): string {
    // Til berilmasa **so'rov tili** olinadi: ilgari har doim `uz`
    // qaytardi va `?lang=ru` da "Samarqand" chiqardi.
    // `localize` topa olmasa bo'sh satr qaytaradi — kod ko'rsatish
    // bo'sh maydondan foydaliroq.
    return localize(region.name as LocalizedText, lang ?? currentLang()) || region.code;
  }
}
