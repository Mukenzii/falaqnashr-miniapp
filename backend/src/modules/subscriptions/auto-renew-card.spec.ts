import { DataSource, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@modules/payment/payment-provider.interface';
import { StorageService } from '@storage';
import { SettingsService } from '@modules/settings/settings.service';
import { PaymeCard } from '@modules/payment/payme/subscribe/payme-card.entity';
import { SubscriptionPlan } from './subscription-plan.entity';
import { UserSubscription } from './user-subscription.entity';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionDto } from './dto/subscription.dto';
import { SubscriptionStatus } from './subscription-status.enum';
import { SubscriptionSource } from './subscription-source.enum';

/** Promokod xizmati — bu testlarda ishlatilmaydi (chegirmasiz oqim). */
const promoStub = () =>
  ({
    reserve: jest.fn(),
    markPaid: jest.fn(),
    markFailed: jest.fn(),
    markRefunded: jest.fn(),
  }) as never;

const USER = '00000000-0000-4000-8000-0000000000a1';
const CARD = '00000000-0000-4000-8000-0000000000c1';
const OTHER_CARD = '00000000-0000-4000-8000-0000000000c2';

/**
 * Avtomatik yangilash kartasi: bayroq qaysi kartaga bog'langani va u
 * qachon uzilishi (qaror + mobil so'rovi, 2026-11-06).
 *
 * Nega alohida fayl: mantiq uch joyda yashaydi — `SubscriptionsService`
 * dagi ikki yangilash, `PaymeCardsService` dagi chaqiruvlar va
 * `SubscriptionDto` dagi ko'rsatish. Ular bir-biriga mos bo'lmasa
 * ilova "yechiladi" deb yolg'on yozadi.
 */
function buildService(
  update: jest.Mock,
  liveCards: Array<{ id: string }> = [{ id: CARD }],
  over: {
    /** `enableAutoRenewAfterPayment` uchun: jonli karta qatori. */
    card?: Partial<PaymeCard> | null;
    /** Foydalanuvchida allaqachon bayroqli qator bormi. */
    chosen?: { id: string } | null;
  } = {},
) {
  const subRepo = {
    update,
    findOne: jest.fn().mockResolvedValue(over.chosen ?? null),
    save: jest.fn(async (row: unknown) => row),
  } as unknown as Repository<UserSubscription>;
  const cardRepo = {
    find: jest.fn().mockResolvedValue(liveCards),
    findOne: jest
      .fn()
      .mockResolvedValue(over.card === undefined ? { id: CARD, isRecurrent: true } : over.card),
  };
  const dataSource = {
    manager: {
      // `PaymeCard` va `UserSubscription` repozitoriylari ajratiladi:
      // `moveAutoRenewCard` avval jonli kartalarni o'qiydi.
      getRepository: (entity: unknown) => (entity === PaymeCard ? cardRepo : subRepo),
    },
  } as unknown as DataSource;

  return new SubscriptionsService(
    {} as Repository<SubscriptionPlan>,
    subRepo,
    {} as PaymentProvider,
    dataSource,
    { get: () => [] } as unknown as ConfigService,
    {} as StorageService,
    { get: jest.fn() } as unknown as SettingsService,
    { add: jest.fn() } as never,
    promoStub(),
  );
}

describe('moveAutoRenewCard — asosiy karta almashganda', () => {
  it('bayroqli qatorlarning kartasi yangisiga ko‘chadi', async () => {
    const update = jest.fn().mockResolvedValue({ affected: 1 });
    await buildService(update).moveAutoRenewCard(USER, OTHER_CARD);

    const [criteria, payload] = update.mock.calls[0];
    expect(criteria).toMatchObject({ userId: USER, autoRenew: true });
    expect(payload).toEqual({ renewCardId: OTHER_CARD });
  });

  /**
   * **Eng muhim test.** Shart `renewCardId` ning **jonli** kartaga
   * ishora qilishini talab qiladi, aks holda metod tanlovni
   * ko'chirmasdan, tanlov bo'lmagan qatorga yangi karta
   * **biriktirardi** — ya'ni bayroqni qayta qurollantirardi va
   * skaner pul yechib ketardi.
   *
   * Bunday qator real: kartasi o'chirilgan eski obunalar
   * (`1798400000000` ularni tozalaydi) va karta qatori butunlay
   * o'chirilgan holat (FK `ON DELETE SET NULL`).
   */
  it('faqat jonli kartaga bog‘langan tanlov ko‘chadi', async () => {
    const update = jest.fn().mockResolvedValue({ affected: 0 });
    await buildService(update, [{ id: CARD }, { id: OTHER_CARD }]).moveAutoRenewCard(
      USER,
      OTHER_CARD,
    );

    const [criteria] = update.mock.calls[0];
    expect(criteria).toMatchObject({ userId: USER, autoRenew: true });
    // `renewCardId` sharti bo'lishi **shart**: u bo'lmasa kartasiz
    // bayroqli qator ham yangi kartani olardi.
    expect(criteria.renewCardId).toBeDefined();
    expect(criteria.renewCardId._value ?? criteria.renewCardId.value).toEqual([CARD, OTHER_CARD]);
  });

  // Jonli karta umuman bo'lmasa so'rov ham yuborilmaydi (o'chirilgan
  // kartaga bog'langan bayroq qurollanmaydi).
  it('jonli karta yo‘q bo‘lsa hech narsa yangilanmaydi', async () => {
    const update = jest.fn();
    await buildService(update, []).moveAutoRenewCard(USER, OTHER_CARD);

    expect(update).not.toHaveBeenCalled();
  });

  // O'chirilgan obuna qatorlari qurollanmaydi: bayroqni **yoqadigan**
  // yo'l iloji boricha tor bo'lishi kerak.
  it('o‘chirilgan obuna qatorlariga tegilmaydi', async () => {
    const update = jest.fn().mockResolvedValue({ affected: 0 });
    await buildService(update).moveAutoRenewCard(USER, OTHER_CARD);

    const [criteria] = update.mock.calls[0];
    expect(criteria.deletedAt).toBeDefined();
  });
});

describe('disableAutoRenewForCard — karta o‘chirilganda', () => {
  /**
   * Eng muhimi: bayroq **darhol** o'chadi. Ilgari u obuna tugash
   * kunigacha `true` bo'lib turar, ilova esa "avtomatik uzaytirish
   * yoqilgan" deb ko'rsatardi — yechib olinadigan karta yo'q bo'lsa ham.
   */
  it('bayroq, karta va hisoblagich tozalanadi', async () => {
    const update = jest.fn().mockResolvedValue({ affected: 1 });
    await buildService(update).disableAutoRenewForCard(USER, CARD);

    expect(update).toHaveBeenCalledWith(
      { userId: USER, autoRenew: true, renewCardId: CARD },
      { autoRenew: false, renewCardId: null, renewAttempts: 0 },
    );
  });

  /**
   * Bu yerda shart **ataylab keng**: o'chirilgan obuna qatorlari ham
   * tegadi. Bayroqni o'chiradigan yo'lning kengligi xavfsiz tomonga
   * xato qiladi, `moveAutoRenewCard` dagi kenglik esa pul
   * yechilishiga olib keladi.
   */
  it('o‘chirilgan obuna qatorlari ham tozalanadi', async () => {
    const update = jest.fn().mockResolvedValue({ affected: 0 });
    await buildService(update).disableAutoRenewForCard(USER, CARD);

    const [criteria] = update.mock.calls[0];
    expect(criteria.deletedAt).toBeUndefined();
  });
});

describe('SubscriptionDto.renewCard', () => {
  const sub = (over: Partial<UserSubscription> = {}): UserSubscription =>
    ({
      id: 'sub-1',
      planId: 'plan-1',
      status: SubscriptionStatus.ACTIVE,
      startsAt: new Date('2026-11-01'),
      expiresAt: new Date('2026-12-01'),
      createdAt: new Date('2026-11-01'),
      autoRenew: false,
      formats: null,
      source: SubscriptionSource.PAYMENT,
      renewCardId: null,
      ...over,
    }) as unknown as UserSubscription;

  const card = { id: CARD, maskedNumber: '860006******6311' } as PaymeCard;

  it('karta berilsa id va maskalangan raqam chiqadi', () => {
    const dto = SubscriptionDto.from(sub({ autoRenew: true, renewCardId: CARD }), null, card);

    expect(dto.renewCard).toEqual({ id: CARD, maskedNumber: '860006******6311' });
  });

  it('karta yo‘q bo‘lsa null', () => {
    const dto = SubscriptionDto.from(sub({ autoRenew: true, renewCardId: CARD }), null, null);

    expect(dto.renewCard).toBeNull();
  });

  /**
   * Bayroq o'chiq bo'lsa karta **ko'rsatilmaydi**, chaqiruvchi uni
   * uzatib qo'ygan bo'lsa ham: aks holda "20-dekabr kuni yechiladi"
   * degan yozuv o'chirilgan obunada ham chiqardi.
   */
  it('autoRenew o‘chiq bo‘lsa karta ko‘rsatilmaydi', () => {
    const dto = SubscriptionDto.from(sub({ autoRenew: false, renewCardId: CARD }), null, card);

    expect(dto.autoRenew).toBe(false);
    expect(dto.renewCard).toBeNull();
  });

  // Token hech qachon javobga tushmasligi kerak.
  it('javobda token yo‘q', () => {
    const withToken = { ...card, tokenEncrypted: 'v1.x.y.z' } as unknown as PaymeCard;
    const dto = SubscriptionDto.from(sub({ autoRenew: true, renewCardId: CARD }), null, withToken);

    expect(JSON.stringify(dto)).not.toContain('v1.x.y.z');
    expect(Object.keys(dto.renewCard ?? {}).sort()).toEqual(['id', 'maskedNumber']);
  });
});

/**
 * `enableAutoRenewAfterPayment` — to'lov o'tgach bayroqni yoqish
 * (mobil taklifi 2026-11-07 §2a).
 *
 * Bu yo'lni foydalanuvchi emas, **to'lov oqimi** boshlaydi va
 * niyat bildirilganidan keyin daqiqalar o'tishi mumkin (chekni
 * fon ishi yakunlaydi). Shuning uchun ikki qo'shimcha shart bor va
 * ikkisi ham **rozilik** haqida.
 */
describe('enableAutoRenewAfterPayment', () => {
  const setAutoRenew = () => jest.spyOn(SubscriptionsService.prototype, 'setAutoRenew');

  afterEach(() => jest.restoreAllMocks());

  it('karta jonli va bayroq o‘chiq bo‘lsa yoqiladi', async () => {
    const spy = setAutoRenew().mockResolvedValue({} as never);
    const service = buildService(jest.fn());

    await expect(service.enableAutoRenewAfterPayment(USER, CARD)).resolves.toBe(true);
    expect(spy).toHaveBeenCalledWith(USER, true, CARD);
  });

  /**
   * **Eng muhim test.** Kartalar `softRemove` bilan o'chiriladi,
   * ya'ni `payme_receipts.cardId` dagi FK `ON DELETE SET NULL`
   * **hech qachon ishlamaydi** va chek o'chirilgan kartaga ishora
   * qilib turaveradi. Tekshiruvsiz, to'lovdan keyin kartasini
   * o'chirgan foydalanuvchiga ilova "o'chirilgan kartadan
   * yechiladi" deb ko'rsatardi — 2026-11-06 §3.2 qarori bartaraf
   * etgan yolg'on holat.
   */
  it('karta o‘chirilgan bo‘lsa yoqilmaydi', async () => {
    const spy = setAutoRenew();
    const service = buildService(jest.fn(), [], { card: null });

    await expect(service.enableAutoRenewAfterPayment(USER, CARD)).resolves.toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  /** Qo'l bilan yoqish yo'li ham `isRecurrent` ni talab qiladi. */
  it('karta rekurrent bo‘lmasa yoqilmaydi', async () => {
    const spy = setAutoRenew();
    const service = buildService(jest.fn(), [], { card: { id: CARD, isRecurrent: false } });

    await expect(service.enableAutoRenewAfterPayment(USER, CARD)).resolves.toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  /**
   * **Oxirgi ongli tanlov ustun.** `setAutoRenew` avval
   * foydalanuvchining barcha bayroqli qatorlarini tozalaydi, keyin
   * bittasini qo'yadi. To'lov kutilayotganda odam sozlamalarga
   * kirib boshqa kartani tanlasa, fon ishi keyinroq kelib uning
   * tanlovini o'chirib, pulni **boshqa** kartadan yechadigan qilib
   * qo'yardi.
   */
  it('foydalanuvchi allaqachon tanlagan bo‘lsa tegilmaydi', async () => {
    const spy = setAutoRenew();
    const service = buildService(jest.fn(), [{ id: CARD }], { chosen: { id: 'sub-9' } });

    await expect(service.enableAutoRenewAfterPayment(USER, OTHER_CARD)).resolves.toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  /** Shu qoida operatsiyani idempotent qiladi: ish qayta urinsa hech narsa o'zgarmaydi. */
  it('qayta chaqirilsa ikkinchi marta yoqmaydi', async () => {
    const spy = setAutoRenew().mockResolvedValue({} as never);
    const service = buildService(jest.fn(), [{ id: CARD }], { chosen: { id: 'sub-9' } });

    await service.enableAutoRenewAfterPayment(USER, CARD);
    await service.enableAutoRenewAfterPayment(USER, CARD);

    expect(spy).not.toHaveBeenCalled();
  });
});
