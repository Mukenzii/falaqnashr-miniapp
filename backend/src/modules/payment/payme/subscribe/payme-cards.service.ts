import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { PaymeCard } from './payme-card.entity';
import { CardTokenCipher } from './card-token.cipher';
import { PaymeCardInfo, PaymeSubscribeClient, PaymeSubscribeError } from './payme-subscribe.client';
import { isUniqueViolation } from './unique-violation';

/**
 * Bitta foydalanuvchi saqlashi mumkin bo'lgan kartalar soni.
 *
 * Cheklov butunlik uchun emas, tartib uchun: ro'yxat cheksiz o'smasin va
 * har qo'shishda Payme'ga `cards.check` chaqiruvi ketadi.
 */
export const MAX_CARDS_PER_USER = 5;

/**
 * Saqlangan kartalar seyfi.
 *
 * Yagona javobgarligi — **tokenni egasi bilan bog'lab, shifrlangan holda
 * saqlash**. To'lov qilish bu yerda emas (`PaymeSubscribePayService`).
 */
@Injectable()
export class PaymeCardsService {
  private readonly logger = new Logger(PaymeCardsService.name);

  constructor(
    @InjectRepository(PaymeCard)
    private readonly cards: Repository<PaymeCard>,
    private readonly cipher: CardTokenCipher,
    private readonly client: PaymeSubscribeClient,
    private readonly dataSource: DataSource,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  /** Karta saqlash umuman yoqilganmi (kalit + kassa sozlangan). */
  get enabled(): boolean {
    return this.cipher.enabled && this.client.enabled;
  }

  /**
   * Ilovadan kelgan tokenni ro'yxatdan o'tkazadi.
   *
   * **Ishonchsiz kirish:** token ilovadan keladi, shuning uchun avval
   * `cards.check` bilan Payme'ning o'zidan tasdiqlanadi — tasdiqlanmagan
   * (`verify: false`) yoki qayta ishlatilmaydigan (`recurrent: false`)
   * token saqlanmaydi. Aks holda to'lov vaqtida xato chiqib, foydalanuvchi
   * "karta qo'shildi" degan ekranni ko'rib turgan bo'lardi.
   *
   * Idempotent: bir xil token ikkinchi marta yuborilsa mavjud yozuv
   * qaytadi (ilova so'rovni qayta yuborsa karta ikkilanmaydi).
   */
  async register(userId: string, token: string): Promise<PaymeCard> {
    this.assertEnabled();

    const info = await this.checkWithPayme(token);
    if (!info.verify) {
      throw new BadRequestException('payme.card_not_verified');
    }
    if (!info.recurrent) {
      throw new BadRequestException('payme.card_not_recurrent');
    }

    const fingerprint = this.cipher.fingerprint(token);
    const existing = await this.cards.findOne({
      where: { userId, tokenFingerprint: fingerprint },
      withDeleted: true,
    });

    // Cheklov o'chirilgan kartani tiklashga ham tegishli: aks holda
    // o'chirib-qo'shib ro'yxatni cheksiz o'stirish mumkin bo'lardi.
    const activeCount = await this.cards.count({ where: { userId } });
    const isNewSlot = !existing || existing.deletedAt !== null;
    if (isNewSlot && activeCount >= MAX_CARDS_PER_USER) {
      throw new BadRequestException('payme.card_limit_reached');
    }

    if (existing) {
      if (existing.deletedAt !== null) {
        const isDefault = activeCount === 0;
        // Standartlikni `restore()` dan **oldin** to'g'rilaymiz: qator
        // o'chirilgan holatda partial indeks unga qaramaydi, tiklangandan
        // keyin esa qaraydi — teskari tartibda `UQ_payme_cards_default`
        // aynan `restore` qatorida yiqilardi.
        await this.cards.update({ id: existing.id }, { isDefault });
        await this.cards.restore(existing.id);
        existing.deletedAt = null;
        existing.isDefault = isDefault;
      }
      existing.encryptedToken = this.cipher.encrypt(token);
      existing.maskedNumber = info.number;
      existing.expire = info.expire;
      existing.isRecurrent = info.recurrent;
      return this.cards.save(existing);
    }

    return this.insertCard(
      userId,
      {
        encryptedToken: this.cipher.encrypt(token),
        tokenFingerprint: fingerprint,
        maskedNumber: info.number,
        expire: info.expire,
        isRecurrent: info.recurrent,
      },
      // Birinchi karta o'zi standart bo'ladi — foydalanuvchi alohida
      // tanlashi shart emas.
      activeCount === 0,
    );
  }

  /**
   * Yangi qatorni yozadi va ikki poygani **baza cheklovlari bilan** hal
   * qiladi — `findOne`/`count` tekshiruvlari bilan emas, chunki parallel
   * ikki so'rov (ilova tugmani ikki marta bossa) ikkisi ham "yo'q" deb
   * o'qiy oladi:
   * - bir xil token (`UQ_payme_cards_token`) → mavjud qator qaytadi,
   *   ya'ni idempotentlik **shu yerda** kafolatlanadi, 500 emas;
   * - ikkinchi standart karta (`UQ_payme_cards_default`) → standartsiz
   *   qayta yoziladi.
   */
  private async insertCard(
    userId: string,
    fields: Omit<Partial<PaymeCard>, 'userId' | 'isDefault'> & { tokenFingerprint: string },
    wantDefault: boolean,
  ): Promise<PaymeCard> {
    const attempt = (isDefault: boolean): Promise<PaymeCard> =>
      this.cards.save(this.cards.create({ ...fields, userId, isDefault }));

    try {
      return await attempt(wantDefault);
    } catch (err) {
      if (wantDefault && isUniqueViolation(err, 'UQ_payme_cards_default')) {
        try {
          return await attempt(false);
        } catch (retryErr) {
          return this.existingOrThrow(userId, fields.tokenFingerprint, retryErr);
        }
      }
      return this.existingOrThrow(userId, fields.tokenFingerprint, err);
    }
  }

  /** Token bo'yicha ziddiyat bo'lsa mavjud qatorni qaytaradi, aks holda xatoni uzatadi. */
  private async existingOrThrow(
    userId: string,
    fingerprint: string,
    err: unknown,
  ): Promise<PaymeCard> {
    if (isUniqueViolation(err, 'UQ_payme_cards_token')) {
      const existing = await this.cards.findOne({
        where: { userId, tokenFingerprint: fingerprint },
      });
      if (existing) {
        return existing;
      }
    }
    throw err;
  }

  /**
   * Ilova `cards.create`/`verify` ni o'zi chaqirishi uchun kerakli sozlama.
   * Kassa kaliti chiqmaydi — front-end metodlariga u kerak emas.
   */
  clientConfig(): { enabled: boolean; merchantId: string; apiUrl: string; maxCards: number } {
    const config = this.client.publicConfig;
    if (!config) {
      throw new ServiceUnavailableException('payme.not_configured');
    }
    return { enabled: this.enabled, ...config, maxCards: MAX_CARDS_PER_USER };
  }

  /** Foydalanuvchining kartalari: standart birinchi, keyin yangiligi bo'yicha. */
  list(userId: string): Promise<PaymeCard[]> {
    return this.cards.find({
      where: { userId },
      order: { isDefault: 'DESC', createdAt: 'DESC' },
    });
  }

  /** Egasiga tegishli kartani topadi. Topilmasa yoki boshqasining bo'lsa 404. */
  async findOwned(userId: string, cardId: string): Promise<PaymeCard> {
    const card = await this.cards.findOne({ where: { id: cardId, userId } });
    if (!card) {
      throw new NotFoundException('payme.card_not_found');
    }
    return card;
  }

  /** Standart karta (avto-yangilash uchun). Yo'q bo'lsa `null`. */
  findDefault(userId: string): Promise<PaymeCard | null> {
    return this.cards.findOne({
      where: { userId, isDefault: true },
    });
  }

  /**
   * Kartani o'chiradi: avval **bizda**, keyin Payme tomonida.
   *
   * Tartib ataylab shunday. Teskarisida Payme tokenni o'chirib, lokal
   * tranzaksiya yiqilsa — ro'yxatda tanlanadigan, lekin to'lovi
   * ishlamaydigan karta qolib ketardi. Payme chaqiruvi yiqilsa esa
   * faqat Payme tomonida egasiz token qoladi; biz uni hech qachon
   * ishlatmaymiz, chunki yozuv o'chirilgan.
   */
  async remove(userId: string, cardId: string): Promise<void> {
    const card = await this.findOwned(userId, cardId);
    const wasDefault = card.isDefault;
    const token = this.tokenOrNull(card);

    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(PaymeCard);
      if (wasDefault) {
        // Standartlik o'chirilgan qatorda **qolmasligi** kerak: keyin
        // u tiklansa `UQ_payme_cards_default` buzilardi.
        await repo.update({ id: card.id }, { isDefault: false });
        card.isDefault = false;
      }
      // Avtomatik yangilash aynan shu kartada bo'lsa — **darhol**
      // o'chadi. O'chirish "bu kartadan yechmang" degan ongli signal,
      // shuning uchun yangi asosiy kartaga jimgina o'tilmaydi (qaror,
      // 2026-11-06). Ilgari bayroq obuna tugash kunigacha `true` bo'lib
      // turar va ilova yolg'on holat ko'rsatardi.
      await this.subscriptions.disableAutoRenewForCard(userId, card.id, manager);
      await repo.softRemove(card);
      if (wasDefault) {
        // Standart karta ketdi — eng yangisi standart bo'ladi, shunda
        // ilovada "asosiy karta" bo'sh ko'rinmaydi va keyingi to'lov
        // uchun tanlangan karta bo'ladi.
        //
        // `renewCardId` esa **ko'chmaydi**: avtomatik yangilash
        // yuqorida allaqachon o'chirilgan. Yangi standart kartaga
        // ko'chirish o'chirish signalini bekor qilardi.
        const next = await repo.findOne({
          where: { userId },
          order: { createdAt: 'DESC' },
        });
        if (next) {
          next.isDefault = true;
          await repo.save(next);
        }
      }
    });

    if (!token) {
      return;
    }
    try {
      await this.client.cardsRemove(token);
    } catch (err) {
      const reason = err instanceof PaymeSubscribeError ? err.message : 'tashqi xato';
      this.logger.warn(`cards.remove Payme tomonida amalga oshmadi (yozuv o'chirildi): ${reason}`);
    }
  }

  /** Standart kartani almashtiradi (bitta foydalanuvchida bittasi standart). */
  async setDefault(userId: string, cardId: string): Promise<PaymeCard> {
    const card = await this.findOwned(userId, cardId);
    if (card.isDefault) {
      return card;
    }
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(PaymeCard);
      await repo.update({ userId, isDefault: true }, { isDefault: false });
      card.isDefault = true;
      const saved = await repo.save(card);
      // Avtomatik yangilash ham yangi asosiy kartaga o'tadi (qaror,
      // 2026-11-06) — bitta tranzaksiyada, aks holda `renewCardId`
      // eski kartada qolib, ilova yolg'on karta ko'rsatardi.
      await this.subscriptions.moveAutoRenewCard(userId, card.id, manager);
      return saved;
    });
  }

  /**
   * Oxirgi ishlatilgan vaqtni belgilaydi (to'lov muvaffaqiyatli bo'lganda).
   *
   * Argument **karta obyekti**, id emas: shunda chaqiruvchi uni
   * `findOwned` orqali olgan bo'ladi va mijozdan kelgan id bilan
   * boshqasining kartasiga tegib bo'lmaydi.
   */
  async markUsed(card: PaymeCard): Promise<void> {
    await this.cards.update({ id: card.id }, { lastUsedAt: new Date() });
  }

  /**
   * Kartaning Payme tokenini ochadi — faqat server ichida, to'lov uchun.
   * Natija hech qachon javobga yoki logga chiqmaydi.
   */
  token(card: PaymeCard): string {
    return this.cipher.decrypt(card.encryptedToken);
  }

  /**
   * Tokenni ochadi, ochilmasa `null`.
   *
   * Kalit almashtirilgan yoki yozuv buzilgan bo'lsa ham foydalanuvchi
   * kartani **o'chira olishi** kerak — shuning uchun bu yerda xato
   * tashlanmaydi, Payme chaqiruvi esa o'tkazib yuboriladi.
   */
  private tokenOrNull(card: PaymeCard): string | null {
    try {
      return this.token(card);
    } catch {
      this.logger.warn(`Karta tokeni ochilmadi (id=${card.id}) — faqat lokal o'chirish`);
      return null;
    }
  }

  /** `cards.check` — Payme xatosini foydalanuvchi tiliga tushunarli xatoga aylantiradi. */
  private async checkWithPayme(token: string): Promise<PaymeCardInfo> {
    try {
      return await this.client.cardsCheck(token);
    } catch (err) {
      if (err instanceof PaymeSubscribeError) {
        // Payme xato kodlari hujjatda ro'yxatlanmagan, shuning uchun hammasi
        // "token yaroqsiz" deb qaraladi — kod logda qoladi.
        throw new BadRequestException('payme.card_token_invalid');
      }
      throw err;
    }
  }

  private assertEnabled(): void {
    if (!this.enabled) {
      throw new ServiceUnavailableException('payme.not_configured');
    }
  }
}
