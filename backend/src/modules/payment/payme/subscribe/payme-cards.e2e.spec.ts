import { randomBytes } from 'crypto';
import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { ConfigService } from '@nestjs/config';
import { CardTokenCipher } from './card-token.cipher';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { PaymeCard } from './payme-card.entity';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { PaymeCardsService } from './payme-cards.service';
import { PaymeCardInfo, PaymeSubscribeClient } from './payme-subscribe.client';

loadEnv();

/**
 * Saqlangan kartalar — **haqiqiy bazada**.
 *
 * Nega mock yetmaydi: butunlik ikki **partial unique** indeksga tayanadi
 * (`UQ_payme_cards_token`, `UQ_payme_cards_default`), ular esa faqat
 * PostgreSQL'da bor. Mock'li repo "bitta standart karta" qoidasini ham,
 * o'chirilgan kartani tiklashda indeks **qachon** tekshirilishini ham
 * sinamaydi — aynan shu yerda `restore()` dan oldin `isDefault` ni
 * tushirmaslik 500 beradigan xato bo'lgan.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USERS = {
  main: '00000000-0000-4000-8000-0000001797a1',
  other: '00000000-0000-4000-8000-0000001797a2',
};
const IDS = Object.values(USERS);

const PLAN_ID = '00000000-0000-4000-8000-0000001797b1';

const KEK = randomBytes(32).toString('base64');

/** Payme tomonidan tasdiqlangan karta javobi. */
function cardInfo(token: string, over: Partial<PaymeCardInfo> = {}): PaymeCardInfo {
  return {
    number: '860006******6311',
    expire: '03/99',
    token,
    recurrent: true,
    verify: true,
    ...over,
  };
}

/**
 * `PaymeCardsService` uchun obuna servisi — **haqiqiy metodlar**,
 * prototipdan olinadi va `dataSource` bilan bog'lanadi.
 *
 * Shunday qilingani: karta o'chirilganda/asosiysi almashganda
 * `autoRenew` bayrog'i bilan nima bo'lishi aynan shu metodlarda
 * yozilgan, mock esa ularni sinamasdi. Butun `SubscriptionsService`
 * ni qurish uchun esa o'nlab bog'liqlik kerak bo'lardi.
 */
function autoRenewOps(dataSource: DataSource): SubscriptionsService {
  return {
    dataSource,
    moveAutoRenewCard: SubscriptionsService.prototype.moveAutoRenewCard,
    disableAutoRenewForCard: SubscriptionsService.prototype.disableAutoRenewForCard,
  } as unknown as SubscriptionsService;
}

describe('Saqlangan Payme kartalari (baza bilan)', () => {
  let dataSource: DataSource;
  let service: PaymeCardsService;
  let cipher: CardTokenCipher;
  let client: jest.Mocked<PaymeSubscribeClient>;
  let available = true;

  beforeAll(async () => {
    if (process.env.ALLOW_DB_SPEC !== '1' || process.env.NODE_ENV === 'production') {
      available = false;
      return;
    }

    dataSource = new DataSource({
      type: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT ?? 5432),
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      entities: ['src/**/*.entity.ts'],
      synchronize: false,
    });

    try {
      await dataSource.initialize();
    } catch (error) {
      console.error('Bazaga ulanib bo‘lmadi — test o‘tkazib yuborildi:', error);
      available = false;
      return;
    }

    for (const [index, id] of IDS.entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT (id) DO NOTHING`,
        [id, `+99800001797${index}`, `Karta sinov ${index}`],
      );
    }

    // Avtomatik yangilash bayrog'i obuna qatorida yashaydi, qator esa
    // tarifga FK bilan bog'langan.
    await dataSource.query(
      `INSERT INTO subscription_plans
         (id, name, price, "periodDays", tier, "isActive", formats, created_at, updated_at)
       VALUES ($1, $2, 20000, 30, 'SILVER', true, '["AUDIO","EBOOK"]', now(), now())
       ON CONFLICT (id) DO NOTHING`,
      [PLAN_ID, JSON.stringify({ uz: 'Karta sinov Silver' })],
    );

    cipher = new CardTokenCipher({
      get: (key: string) => (key === 'payme.subscribe.cardKek' ? KEK : undefined),
    } as unknown as ConfigService);

    client = {
      enabled: true,
      cardsCheck: jest.fn(),
      cardsRemove: jest.fn().mockResolvedValue(true),
      publicConfig: { merchantId: 'kassa', apiUrl: 'https://checkout.test.paycom.uz/api' },
    } as unknown as jest.Mocked<PaymeSubscribeClient>;

    service = new PaymeCardsService(
      dataSource.getRepository(PaymeCard),
      cipher,
      client,
      dataSource,
      autoRenewOps(dataSource),
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM subscription_plans WHERE id = $1', [PLAN_ID]);
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [IDS]);
    await dataSource.destroy();
  });

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    client.cardsCheck.mockImplementation(async (token: string) => cardInfo(token));
    client.cardsRemove.mockResolvedValue(true);
  });

  async function cleanup(): Promise<void> {
    // Obunalar **oldin**: `renewCardId` kartaga FK bilan bog'langan.
    await dataSource.query('DELETE FROM user_subscriptions WHERE "userId" = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM payme_cards WHERE "userId" = ANY($1)', [IDS]);
  }

  /**
   * Avtomatik yangilash yoqilgan faol obuna.
   *
   * Repozitoriy orqali — xom SQL ustun nomlarini qo'lda takrorlar va
   * entity o'zgarganda jimgina eskirardi.
   */
  async function autoSub(userId: string, cardId: string | null): Promise<string> {
    const repo = dataSource.getRepository(UserSubscription);
    const sub = await repo.save(
      repo.create({
        userId,
        planId: PLAN_ID,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
        autoRenew: true,
        renewCardId: cardId,
        renewAttempts: 0,
        amount: 20_000,
      }),
    );
    return sub.id;
  }

  /** Obunaning bayroq holati — bazadan. */
  async function renewState(
    subId: string,
  ): Promise<{ autoRenew: boolean; renewCardId: string | null }> {
    const rows = await dataSource.query(
      'SELECT "autoRenew", "renewCardId" FROM user_subscriptions WHERE id = $1',
      [subId],
    );
    return rows[0];
  }

  /** Testni baza yo'q bo'lsa o'tkazib yuboradi. */
  const dbIt = (name: string, fn: () => Promise<void>) =>
    it(name, async () => {
      if (!available) return;
      await fn();
    });

  dbIt('tokenni shifrlangan holda saqlaydi — bazada ochiq token yo`q', async () => {
    const card = await service.register(USERS.main, 'tok-maxfiy-1');

    const [row] = await dataSource.query(
      'SELECT "encryptedToken", "tokenFingerprint", "maskedNumber" FROM payme_cards WHERE id = $1',
      [card.id],
    );
    expect(row.encryptedToken).not.toContain('tok-maxfiy-1');
    expect(row.tokenFingerprint).not.toContain('tok-maxfiy-1');
    expect(row.maskedNumber).toBe('860006******6311');
    // Ochish ishlaydi — to'lov uchun token qaytarib olinadi.
    expect(cipher.decrypt(row.encryptedToken)).toBe('tok-maxfiy-1');
  });

  dbIt('bir xil token ikki marta yuborilsa bitta qator qoladi', async () => {
    const first = await service.register(USERS.main, 'tok-1');
    const second = await service.register(USERS.main, 'tok-1');

    expect(second.id).toBe(first.id);
    expect(await service.list(USERS.main)).toHaveLength(1);
  });

  dbIt('birinchi karta standart, keyingisi emas', async () => {
    const first = await service.register(USERS.main, 'tok-1');
    const second = await service.register(USERS.main, 'tok-2');

    expect(first.isDefault).toBe(true);
    expect(second.isDefault).toBe(false);
    expect(await countDefaults(USERS.main)).toBe(1);
  });

  dbIt('standart kartani almashtirish bittaligini buzmaydi', async () => {
    await service.register(USERS.main, 'tok-1');
    const second = await service.register(USERS.main, 'tok-2');

    await service.setDefault(USERS.main, second.id);

    expect(await countDefaults(USERS.main)).toBe(1);
    expect((await service.findDefault(USERS.main))?.id).toBe(second.id);
  });

  dbIt('baza ikkinchi standart kartani yozishga yo`l bermaydi', async () => {
    // `UQ_payme_cards_default` — tezlik uchun emas, butunlik uchun:
    // avto-yangilash qaysi kartadan yechishini bir ma'noda bilishi kerak.
    await service.register(USERS.main, 'tok-1');
    const second = await service.register(USERS.main, 'tok-2');

    await expect(
      dataSource.query('UPDATE payme_cards SET "isDefault" = true WHERE id = $1', [second.id]),
    ).rejects.toThrow(/UQ_payme_cards_default/);
  });

  dbIt('standart kartani o`chirgach eng yangisi standart bo`ladi', async () => {
    const first = await service.register(USERS.main, 'tok-1');
    const second = await service.register(USERS.main, 'tok-2');

    await service.remove(USERS.main, first.id);

    expect((await service.findDefault(USERS.main))?.id).toBe(second.id);
    expect(await countDefaults(USERS.main)).toBe(1);
  });

  dbIt('o`chirilgan standart kartani qayta qo`shish ishlaydi', async () => {
    // Ko'rib chiqishda topilgan xato: `restore()` `deleted_at` ni tozalaydi,
    // `isDefault` esa hali eski `true` — indeks aynan shu qatorda yiqilardi.
    const first = await service.register(USERS.main, 'tok-1');
    await service.register(USERS.main, 'tok-2');
    await service.remove(USERS.main, first.id);

    const restored = await service.register(USERS.main, 'tok-1');

    expect(restored.id).toBe(first.id);
    expect(restored.isDefault).toBe(false);
    expect(await service.list(USERS.main)).toHaveLength(2);
    expect(await countDefaults(USERS.main)).toBe(1);
  });

  dbIt('yagona karta o`chirilib qayta qo`shilsa standart bo`ladi', async () => {
    const card = await service.register(USERS.main, 'tok-1');
    await service.remove(USERS.main, card.id);

    const restored = await service.register(USERS.main, 'tok-1');

    expect(restored.isDefault).toBe(true);
    expect(await countDefaults(USERS.main)).toBe(1);
  });

  dbIt('o`chirilgan karta token yo`lini band qilmaydi', async () => {
    const card = await service.register(USERS.main, 'tok-1');
    await service.remove(USERS.main, card.id);

    // Yangi token bilan yangi karta — eski qator (soft-delete) to'sqinlik
    // qilmasligi kerak (`UQ_payme_cards_token` partial).
    await expect(service.register(USERS.main, 'tok-2')).resolves.toBeDefined();
  });

  dbIt('ikki foydalanuvchi bir-biriga xalaqit bermaydi', async () => {
    const mine = await service.register(USERS.main, 'tok-1');
    const theirs = await service.register(USERS.other, 'tok-2');

    expect(await service.list(USERS.main)).toHaveLength(1);
    expect(mine.isDefault).toBe(true);
    expect(theirs.isDefault).toBe(true);
    // Boshqasining kartasiga tegib bo'lmaydi.
    await expect(service.findOwned(USERS.main, theirs.id)).rejects.toThrow('payme.card_not_found');
    await expect(service.remove(USERS.main, theirs.id)).rejects.toThrow('payme.card_not_found');
  });

  dbIt('chegaradan oshiq karta saqlanmaydi', async () => {
    for (let i = 0; i < 5; i += 1) {
      await service.register(USERS.main, `tok-${i}`);
    }
    await expect(service.register(USERS.main, 'tok-ortiqcha')).rejects.toThrow(
      'payme.card_limit_reached',
    );
    expect(await service.list(USERS.main)).toHaveLength(5);
  });

  dbIt('tasdiqlanmagan karta bazaga yozilmaydi', async () => {
    client.cardsCheck.mockResolvedValue(cardInfo('tok-1', { verify: false }));
    await expect(service.register(USERS.main, 'tok-1')).rejects.toThrow('payme.card_not_verified');
    expect(await service.list(USERS.main)).toHaveLength(0);
  });

  /**
   * Avtomatik yangilash kartasi — **bazaga qarshi**.
   *
   * Mock'li testlar faqat "obuna servisi chaqirildimi" ni tekshiradi;
   * bu yerda `UPDATE` shartlari rost qatorlarga nima qilishini
   * ko'ramiz. Mantiq pul harakatiga tegadi: noto'g'ri qurollangan
   * bayroq skanerga "shu kartadan yech" deb aytadi.
   */
  describe('avtomatik yangilash bayrog`i', () => {
    dbIt('uzaytirish kartasi o`chirilsa bayroq darhol o`chadi', async () => {
      const card = await service.register(USERS.main, 'tok-1');
      const sub = await autoSub(USERS.main, card.id);

      await service.remove(USERS.main, card.id);

      expect(await renewState(sub)).toEqual({ autoRenew: false, renewCardId: null });
    });

    dbIt('boshqa kartani o`chirish bayroqqa tegmaydi', async () => {
      const keep = await service.register(USERS.main, 'tok-1');
      const other = await service.register(USERS.main, 'tok-2');
      const sub = await autoSub(USERS.main, keep.id);

      await service.remove(USERS.main, other.id);

      expect(await renewState(sub)).toEqual({ autoRenew: true, renewCardId: keep.id });
    });

    dbIt('asosiy karta almashsa uzaytirish kartasi ham ko`chadi', async () => {
      const first = await service.register(USERS.main, 'tok-1');
      const second = await service.register(USERS.main, 'tok-2');
      const sub = await autoSub(USERS.main, first.id);

      await service.setDefault(USERS.main, second.id);

      expect(await renewState(sub)).toEqual({ autoRenew: true, renewCardId: second.id });
    });

    /**
     * **Regressiya (ko'rib chiqish, 2026-11-06).** Kartasiz bayroqli
     * qator yangi kartani olmasligi kerak: foydalanuvchi kartani
     * o'chirgan — ya'ni "bu kartadan yechmang" degan — keyin boshqa
     * karta qo'shib uni asosiy qilsa, bayroq jimgina qayta
     * qurollanar va skaner pul yechib ketardi.
     */
    dbIt('kartasiz bayroqli qator yangi kartani olmaydi', async () => {
      // Birinchi karta **avtomatik** standart bo'ladi, shuning uchun
      // ikkinchisi kerak: aks holda `setDefault` erta chiqib ketar va
      // test tekshirmoqchi bo'lgan kod umuman ishlamasdi.
      await service.register(USERS.main, 'tok-1');
      const fresh = await service.register(USERS.main, 'tok-2');
      const sub = await autoSub(USERS.main, null);

      await service.setDefault(USERS.main, fresh.id);

      expect(await renewState(sub)).toEqual({ autoRenew: true, renewCardId: null });
    });

    /** O'chirilgan kartaga ishora qiluvchi bayroq ham qurollanmaydi. */
    dbIt('o`chirilgan kartaga bog`langan bayroq ham qurollanmaydi', async () => {
      await service.register(USERS.main, 'tok-1');
      const gone = await service.register(USERS.main, 'tok-2');
      const fresh = await service.register(USERS.main, 'tok-3');
      const sub = await autoSub(USERS.main, gone.id);
      // Bayroqni ataylab qoldirib, faqat kartani o'chiramiz — bu
      // 2026-11-06 qaroridan oldingi holat (`1798400000000` uni
      // bazada tozalaydi, lekin kod ham qurollantirmasligi kerak).
      await dataSource.query('UPDATE payme_cards SET deleted_at = now() WHERE id = $1', [gone.id]);

      await service.setDefault(USERS.main, fresh.id);

      expect(await renewState(sub)).toEqual({ autoRenew: true, renewCardId: gone.id });
    });

    dbIt('boshqa foydalanuvchining bayrog`iga tegilmaydi', async () => {
      const mine = await service.register(USERS.main, 'tok-1');
      const theirs = await service.register(USERS.other, 'tok-2');
      const theirSub = await autoSub(USERS.other, theirs.id);

      await service.remove(USERS.main, mine.id);

      expect(await renewState(theirSub)).toEqual({ autoRenew: true, renewCardId: theirs.id });
    });
  });

  /** Foydalanuvchining standart (o'chirilmagan) kartalari soni. */
  async function countDefaults(userId: string): Promise<number> {
    const [row] = await dataSource.query(
      `SELECT COUNT(*)::int AS n FROM payme_cards
        WHERE "userId" = $1 AND "isDefault" = true AND deleted_at IS NULL`,
      [userId],
    );
    return row.n;
  }
});
