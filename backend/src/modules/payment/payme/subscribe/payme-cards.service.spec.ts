import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { PaymeCard } from './payme-card.entity';
import { CardTokenCipher } from './card-token.cipher';
import { MAX_CARDS_PER_USER, PaymeCardsService } from './payme-cards.service';
import { PaymeCardInfo, PaymeSubscribeClient, PaymeSubscribeError } from './payme-subscribe.client';

const USER = 'foydalanuvchi-1';
const TOKEN = 'tok-maxfiy';

/** PostgreSQL unikallik buzilishi (23505) — baza qaytaradigan ko'rinishda. */
function uniqueViolation(constraint: string): QueryFailedError {
  return new QueryFailedError('INSERT', [], { code: '23505', constraint } as unknown as Error);
}

const VERIFIED: PaymeCardInfo = {
  number: '860006******6311',
  expire: '03/99',
  token: TOKEN,
  recurrent: true,
  verify: true,
};

/** Shifrlashni taqlid qiladi — asl mantiq `card-token.cipher.spec.ts` da. */
function fakeCipher(enabled = true): jest.Mocked<CardTokenCipher> {
  return {
    enabled,
    encrypt: jest.fn((t: string) => `enc(${t})`),
    decrypt: jest.fn((b: string) => b.replace(/^enc\(|\)$/g, '')),
    fingerprint: jest.fn((t: string) => `fp(${t})`),
  } as unknown as jest.Mocked<CardTokenCipher>;
}

function fakeClient(enabled = true): jest.Mocked<PaymeSubscribeClient> {
  return {
    enabled,
    cardsCheck: jest.fn().mockResolvedValue(VERIFIED),
    cardsRemove: jest.fn().mockResolvedValue(true),
    publicConfig: { merchantId: 'kassa-1', apiUrl: 'https://checkout.test.paycom.uz/api' },
  } as unknown as jest.Mocked<PaymeSubscribeClient>;
}

function fakeRepo(): jest.Mocked<Repository<PaymeCard>> {
  return {
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn((input: Partial<PaymeCard>) => ({ ...input }) as PaymeCard),
    save: jest.fn(async (card: PaymeCard) => ({ ...card, id: card.id ?? 'karta-1' })),
    softRemove: jest.fn(),
    restore: jest.fn(),
    update: jest.fn(),
  } as unknown as jest.Mocked<Repository<PaymeCard>>;
}

/** Tranzaksiyani shu repo bilan bajaradi (haqiqiy bazasiz). */
function fakeDataSource(repo: Repository<PaymeCard>): DataSource {
  return {
    transaction: (fn: (m: unknown) => unknown) => fn({ getRepository: () => repo }),
  } as unknown as DataSource;
}

/**
 * Obuna servisi — chaqirilganini tekshirish uchun. Haqiqiy mantiq
 * `payme-cards.e2e.spec.ts` da (bazada) sinaladi.
 */
function fakeSubscriptions() {
  return {
    moveAutoRenewCard: jest.fn().mockResolvedValue(undefined),
    disableAutoRenewForCard: jest.fn().mockResolvedValue(undefined),
  };
}

function build(overrides: { cipher?: CardTokenCipher; client?: PaymeSubscribeClient } = {}) {
  const repo = fakeRepo();
  const cipher = overrides.cipher ?? fakeCipher();
  const client = overrides.client ?? fakeClient();
  const subscriptions = fakeSubscriptions();
  const service = new PaymeCardsService(
    repo,
    cipher,
    client,
    fakeDataSource(repo),
    subscriptions as never,
  );
  return { service, repo, cipher, client, subscriptions };
}

describe('PaymeCardsService', () => {
  describe('register', () => {
    it("kalit yoki kassa sozlanmagan bo'lsa 503", async () => {
      const { service } = build({ cipher: fakeCipher(false) });
      await expect(service.register(USER, TOKEN)).rejects.toThrow(ServiceUnavailableException);

      const other = build({ client: fakeClient(false) });
      await expect(other.service.register(USER, TOKEN)).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it("ilovaning so'ziga ishonmaydi — tokenni Payme'dan tekshiradi", async () => {
      const { service, client } = build();
      await service.register(USER, TOKEN);
      expect(client.cardsCheck).toHaveBeenCalledWith(TOKEN);
    });

    it('tasdiqlanmagan karta saqlanmaydi', async () => {
      const client = fakeClient();
      client.cardsCheck.mockResolvedValue({ ...VERIFIED, verify: false });
      const { service, repo } = build({ client });

      await expect(service.register(USER, TOKEN)).rejects.toThrow('payme.card_not_verified');
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("takroriy to'lovga yopiq karta saqlanmaydi", async () => {
      // Aks holda avto-yangilash paytida to'lov yiqilar va obuna
      // sababsiz uzilib qolardi.
      const client = fakeClient();
      client.cardsCheck.mockResolvedValue({ ...VERIFIED, recurrent: false });
      const { service, repo } = build({ client });

      await expect(service.register(USER, TOKEN)).rejects.toThrow('payme.card_not_recurrent');
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('Payme token haqida xato bersa 400 (503 emas)', async () => {
      const client = fakeClient();
      client.cardsCheck.mockRejectedValue(new PaymeSubscribeError(-1, 'yaroqsiz', 'cards.check'));
      const { service } = build({ client });

      await expect(service.register(USER, TOKEN)).rejects.toThrow(BadRequestException);
    });

    it("Payme javob bermasa 503 o'tib ketadi (400 ga aylanmaydi)", async () => {
      const client = fakeClient();
      client.cardsCheck.mockRejectedValue(new ServiceUnavailableException('payme.unavailable'));
      const { service } = build({ client });

      await expect(service.register(USER, TOKEN)).rejects.toThrow(ServiceUnavailableException);
    });

    it('token shifrlangan holda saqlanadi, ochiq token bazaga tushmaydi', async () => {
      const { service, repo } = build();
      await service.register(USER, TOKEN);

      const saved = repo.save.mock.calls[0][0] as PaymeCard;
      expect(saved.encryptedToken).toBe(`enc(${TOKEN})`);
      expect(JSON.stringify(saved)).not.toContain('"tok-maxfiy"');
      expect(saved.maskedNumber).toBe('860006******6311');
    });

    it("birinchi karta o'zi standart bo'ladi", async () => {
      const { service, repo } = build();
      await service.register(USER, TOKEN);
      expect((repo.save.mock.calls[0][0] as PaymeCard).isDefault).toBe(true);
    });

    it("keyingi karta standart bo'lmaydi", async () => {
      const { service, repo } = build();
      repo.count.mockResolvedValue(2);
      await service.register(USER, TOKEN);
      expect((repo.save.mock.calls[0][0] as PaymeCard).isDefault).toBe(false);
    });

    it('bir xil token ikkinchi marta dubl yaratmaydi', async () => {
      const { service, repo } = build();
      const existing = {
        id: 'karta-1',
        userId: USER,
        tokenFingerprint: `fp(${TOKEN})`,
        isDefault: true,
        deletedAt: null,
      } as PaymeCard;
      repo.findOne.mockResolvedValue(existing);
      repo.count.mockResolvedValue(1);

      await service.register(USER, TOKEN);

      expect(repo.create).not.toHaveBeenCalled();
      const saved = repo.save.mock.calls[0][0] as PaymeCard;
      expect(saved.id).toBe('karta-1');
      // Standartlik saqlanadi — qayta yuborish kartani "pastga tushirmaydi".
      expect(saved.isDefault).toBe(true);
    });

    it("o'chirilgan karta qayta qo'shilsa tiklanadi", async () => {
      const { service, repo } = build();
      repo.findOne.mockResolvedValue({
        id: 'karta-1',
        userId: USER,
        tokenFingerprint: `fp(${TOKEN})`,
        isDefault: true,
        deletedAt: new Date(),
      } as PaymeCard);
      repo.count.mockResolvedValue(1);

      await service.register(USER, TOKEN);

      expect(repo.restore).toHaveBeenCalledWith('karta-1');
      // Boshqa karta standart bo'lib qolgan — tiklangani standart bo'lmaydi
      // (`UQ_payme_cards_default` buzilmasin).
      expect((repo.save.mock.calls[0][0] as PaymeCard).isDefault).toBe(false);
    });

    it("yagona karta tiklansa standart bo'ladi", async () => {
      const { service, repo } = build();
      repo.findOne.mockResolvedValue({
        id: 'karta-1',
        userId: USER,
        tokenFingerprint: `fp(${TOKEN})`,
        isDefault: false,
        deletedAt: new Date(),
      } as PaymeCard);
      repo.count.mockResolvedValue(0);

      await service.register(USER, TOKEN);
      expect((repo.save.mock.calls[0][0] as PaymeCard).isDefault).toBe(true);
    });

    it('kartalar soni chegarasiga yetganda 400', async () => {
      const { service, repo } = build();
      repo.count.mockResolvedValue(MAX_CARDS_PER_USER);
      await expect(service.register(USER, TOKEN)).rejects.toThrow('payme.card_limit_reached');
    });

    it("chegara o'chirilgan kartani tiklashga ham tegishli", async () => {
      // Aks holda o'chirib-qo'shib ro'yxatni cheksiz o'stirish mumkin bo'lardi.
      const { service, repo } = build();
      repo.findOne.mockResolvedValue({
        id: 'karta-1',
        userId: USER,
        deletedAt: new Date(),
      } as PaymeCard);
      repo.count.mockResolvedValue(MAX_CARDS_PER_USER);

      await expect(service.register(USER, TOKEN)).rejects.toThrow('payme.card_limit_reached');
      expect(repo.restore).not.toHaveBeenCalled();
    });

    it("parallel bir xil so'rovda 500 emas, mavjud qator qaytadi", async () => {
      // Ikki so'rov ham `findOne` da "yo'q" deb o'qiydi — idempotentlik
      // `UQ_payme_cards_token` cheklovi bilan kafolatlanadi.
      const { service, repo } = build();
      const winner = { id: 'karta-1', userId: USER } as PaymeCard;
      repo.save.mockRejectedValueOnce(uniqueViolation('UQ_payme_cards_token'));
      repo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(winner);

      await expect(service.register(USER, TOKEN)).resolves.toBe(winner);
    });

    it('parallel birinchi kartada standartlik ziddiyati standartsiz yoziladi', async () => {
      const { service, repo } = build();
      repo.save
        .mockRejectedValueOnce(uniqueViolation('UQ_payme_cards_default'))
        .mockImplementationOnce(async (card: PaymeCard) => ({ ...card, id: 'karta-2' }));

      const result = await service.register(USER, TOKEN);

      expect((repo.save.mock.calls[0][0] as PaymeCard).isDefault).toBe(true);
      expect((repo.save.mock.calls[1][0] as PaymeCard).isDefault).toBe(false);
      expect(result.isDefault).toBe(false);
    });

    it('boshqa baza xatosi yashirilmaydi', async () => {
      const { service, repo } = build();
      repo.save.mockRejectedValue(uniqueViolation('UQ_boshqa_narsa'));
      await expect(service.register(USER, TOKEN)).rejects.toThrow(QueryFailedError);
    });

    it('tiklashda standartlik `restore` dan OLDIN tushiriladi', async () => {
      // Teskari tartibda `UQ_payme_cards_default` aynan `restore`
      // qatorida yiqilardi (ko'rib chiqishda topilgan xato).
      const calls: string[] = [];
      const { service, repo } = build();
      repo.update.mockImplementation(async () => {
        calls.push('update');
        return {} as never;
      });
      repo.restore.mockImplementation(async () => {
        calls.push('restore');
        return {} as never;
      });
      repo.findOne.mockResolvedValue({
        id: 'karta-1',
        userId: USER,
        isDefault: true,
        deletedAt: new Date(),
      } as PaymeCard);
      repo.count.mockResolvedValue(1);

      await service.register(USER, TOKEN);

      expect(calls).toEqual(['update', 'restore']);
      expect(repo.update).toHaveBeenCalledWith({ id: 'karta-1' }, { isDefault: false });
    });

    it("chegara mavjud (o'chirilmagan) kartani yangilashga to'sqinlik qilmaydi", async () => {
      const { service, repo } = build();
      repo.findOne.mockResolvedValue({
        id: 'karta-1',
        userId: USER,
        isDefault: false,
        deletedAt: null,
      } as PaymeCard);
      repo.count.mockResolvedValue(MAX_CARDS_PER_USER);

      await expect(service.register(USER, TOKEN)).resolves.toBeDefined();
    });
  });

  describe('findOwned', () => {
    it('boshqa foydalanuvchining kartasi topilmadi deb qaytadi', async () => {
      const { service, repo } = build();
      repo.findOne.mockResolvedValue(null);
      await expect(service.findOwned(USER, 'karta-1')).rejects.toThrow(NotFoundException);
      // Egalik `where` ning o'zida — "bor-yo'qligi" ham oshkor bo'lmaydi.
      expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'karta-1', userId: USER } });
    });
  });

  describe('remove', () => {
    const card = (over: Partial<PaymeCard> = {}) =>
      ({
        id: 'karta-1',
        userId: USER,
        encryptedToken: `enc(${TOKEN})`,
        isDefault: false,
        ...over,
      }) as PaymeCard;

    /**
     * O'chirish "bu kartadan yechmang" degan ongli signal, shuning
     * uchun avtomatik yangilash **darhol** o'chadi — yangi asosiy
     * kartaga jimgina o'tilmaydi (qaror, 2026-11-06).
     *
     * Ilgari bayroq obuna tugash kunigacha `true` bo'lib turar va
     * ilova "avtomatik uzaytirish yoqilgan" deb ko'rsatardi.
     */
    it("avtomatik yangilashni darhol o'chiradi", async () => {
      const { service, repo, subscriptions } = build();
      repo.findOne.mockResolvedValue(card());

      await service.remove(USER, 'karta-1');

      expect(subscriptions.disableAutoRenewForCard).toHaveBeenCalledWith(
        USER,
        'karta-1',
        expect.anything(),
      );
      // Boshqa kartaga ko'chirish **bo'lmasligi** kerak.
      expect(subscriptions.moveAutoRenewCard).not.toHaveBeenCalled();
    });

    it("Payme tomonida ham o'chiradi", async () => {
      const { service, repo, client } = build();
      repo.findOne.mockResolvedValue(card());

      await service.remove(USER, 'karta-1');

      expect(client.cardsRemove).toHaveBeenCalledWith(TOKEN);
      expect(repo.softRemove).toHaveBeenCalled();
    });

    it("Payme xato bersa ham lokal yozuv o'chiriladi", async () => {
      const client = fakeClient();
      client.cardsRemove.mockRejectedValue(
        new PaymeSubscribeError(-1, 'topilmadi', 'cards.remove'),
      );
      const { service, repo } = build({ client });
      repo.findOne.mockResolvedValue(card());

      await service.remove(USER, 'karta-1');
      expect(repo.softRemove).toHaveBeenCalled();
    });

    it("Payme chaqiruvi lokal o'chirishdan KEYIN bo'ladi", async () => {
      // Teskari tartibda Payme tokenni o'chirib, lokal tranzaksiya
      // yiqilsa — to'lovi ishlamaydigan karta ro'yxatda qolib ketardi.
      const calls: string[] = [];
      const client = fakeClient();
      client.cardsRemove.mockImplementation(async () => {
        calls.push('payme');
        return true;
      });
      const { service, repo } = build({ client });
      repo.softRemove.mockImplementation(async () => {
        calls.push('lokal');
        return {} as never;
      });
      repo.findOne.mockResolvedValue(card());

      await service.remove(USER, 'karta-1');
      expect(calls).toEqual(['lokal', 'payme']);
    });

    it("o'chirilgan qatorda standartlik qolmaydi", async () => {
      const { service, repo } = build();
      repo.findOne.mockResolvedValue(card({ isDefault: true }));

      await service.remove(USER, 'karta-1');
      expect(repo.update).toHaveBeenCalledWith({ id: 'karta-1' }, { isDefault: false });
    });

    it("token ochilmasa ham karta o'chiriladi", async () => {
      // Kalit almashtirilgan bo'lsa ham foydalanuvchi kartani
      // ro'yxatdan olib tashlay olishi kerak.
      const cipher = fakeCipher();
      (cipher.decrypt as jest.Mock).mockImplementation(() => {
        throw new Error('payme.card_token_corrupt');
      });
      const { service, repo, client } = build({ cipher });
      repo.findOne.mockResolvedValue(card());

      await service.remove(USER, 'karta-1');

      expect(repo.softRemove).toHaveBeenCalled();
      expect(client.cardsRemove).not.toHaveBeenCalled();
    });

    it("standart karta o'chsa eng yangisi standart bo'ladi", async () => {
      const { service, repo } = build();
      repo.findOne
        .mockResolvedValueOnce(card({ isDefault: true }))
        .mockResolvedValueOnce(card({ id: 'karta-2' }));

      await service.remove(USER, 'karta-1');

      const promoted = repo.save.mock.calls[0][0] as PaymeCard;
      expect(promoted.id).toBe('karta-2');
      expect(promoted.isDefault).toBe(true);
    });

    it("oddiy karta o'chsa standart almashtirilmaydi", async () => {
      const { service, repo } = build();
      repo.findOne.mockResolvedValue(card({ isDefault: false }));

      await service.remove(USER, 'karta-1');
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('setDefault', () => {
    it('avval eskisini tushiradi, keyin yangisini ko`taradi', async () => {
      const { service, repo } = build();
      repo.findOne.mockResolvedValue({
        id: 'karta-2',
        userId: USER,
        isDefault: false,
      } as PaymeCard);

      const result = await service.setDefault(USER, 'karta-2');

      expect(repo.update).toHaveBeenCalledWith(
        { userId: USER, isDefault: true },
        { isDefault: false },
      );
      expect(result.isDefault).toBe(true);
    });

    /**
     * Avtomatik yangilash ham yangi asosiy kartaga o'tadi (qaror,
     * 2026-11-06): ikkisi ajralib ketsa ilova qaysi kartadan
     * yechilishini aytib bera olmasdi.
     */
    it('avtomatik yangilash kartasini ham ko`chiradi', async () => {
      const { service, repo, subscriptions } = build();
      repo.findOne.mockResolvedValue({
        id: 'karta-2',
        userId: USER,
        isDefault: false,
      } as PaymeCard);

      await service.setDefault(USER, 'karta-2');

      expect(subscriptions.moveAutoRenewCard).toHaveBeenCalledWith(
        USER,
        'karta-2',
        expect.anything(),
      );
    });

    it('allaqachon standart bo`lsa uzaytirish kartasiga ham tegilmaydi', async () => {
      const { service, repo, subscriptions } = build();
      repo.findOne.mockResolvedValue({ id: 'karta-1', userId: USER, isDefault: true } as PaymeCard);

      await service.setDefault(USER, 'karta-1');

      expect(subscriptions.moveAutoRenewCard).not.toHaveBeenCalled();
    });

    it('allaqachon standart bo`lsa hech narsa o`zgarmaydi', async () => {
      const { service, repo } = build();
      repo.findOne.mockResolvedValue({ id: 'karta-1', userId: USER, isDefault: true } as PaymeCard);

      await service.setDefault(USER, 'karta-1');
      expect(repo.update).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('markUsed', () => {
    it('karta obyektini oladi (mijozdan kelgan id emas)', async () => {
      const { service, repo } = build();
      await service.markUsed({ id: 'karta-1' } as PaymeCard);
      expect(repo.update).toHaveBeenCalledWith({ id: 'karta-1' }, { lastUsedAt: expect.any(Date) });
    });
  });

  describe('clientConfig', () => {
    it("kassa id'si va endpointni beradi, kalitni bermaydi", () => {
      const { service } = build();
      expect(service.clientConfig()).toEqual({
        enabled: true,
        merchantId: 'kassa-1',
        apiUrl: 'https://checkout.test.paycom.uz/api',
        maxCards: MAX_CARDS_PER_USER,
      });
    });

    it("kassa sozlanmagan bo'lsa 503", () => {
      const client = fakeClient();
      (client as any).publicConfig = null;
      const { service } = build({ client });
      expect(() => service.clientConfig()).toThrow(ServiceUnavailableException);
    });
  });
});
