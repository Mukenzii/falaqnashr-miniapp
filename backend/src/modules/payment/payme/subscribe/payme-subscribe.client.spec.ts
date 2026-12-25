import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymeSubscribeClient, PaymeSubscribeError } from './payme-subscribe.client';

const CONFIG: Record<string, string> = {
  'payme.subscribe.apiUrl': 'https://checkout.test.paycom.uz/api',
  'payme.merchantId': 'kassa-1',
  'payme.subscribe.key': 'kalit-1',
};

function clientWith(overrides: Record<string, string | undefined> = {}): PaymeSubscribeClient {
  const bag = { ...CONFIG, ...overrides };
  const config = { get: (key: string) => bag[key] };
  return new PaymeSubscribeClient(config as unknown as ConfigService);
}

/** `fetch` ni bitta javob bilan almashtiradi va yuborilgan so'rovni qaytaradi. */
function mockFetch(body: unknown, init: { ok?: boolean; status?: number } = {}): jest.Mock {
  const fn = jest.fn().mockResolvedValue({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => body,
  });
  (global as any).fetch = fn;
  return fn;
}

const CARD = {
  number: '860006******6311',
  expire: '03/99',
  token: 'tok-abc',
  recurrent: true,
  verify: true,
};

describe('PaymeSubscribeClient', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    delete (global as any).fetch;
  });

  it("kalit yo'q bo'lsa o'chiq va chaqiruv 503 beradi", async () => {
    const client = clientWith({ 'payme.subscribe.key': undefined, 'payme.key': undefined });
    expect(client.enabled).toBe(false);
    await expect(client.cardsCheck('tok')).rejects.toThrow(ServiceUnavailableException);
  });

  it('Subscribe kaliti berilmasa Merchant kalitiga tushadi', () => {
    const client = clientWith({ 'payme.subscribe.key': undefined, 'payme.key': 'merchant-kalit' });
    expect(client.enabled).toBe(true);
  });

  it('server metodlari `X-Auth: id:kalit` bilan ketadi', async () => {
    const fetchMock = mockFetch({ result: { card: CARD } });
    await clientWith().cardsCheck('tok-abc');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://checkout.test.paycom.uz/api');
    expect(init.method).toBe('POST');
    expect(init.headers['X-Auth']).toBe('kassa-1:kalit-1');
    expect(JSON.parse(init.body)).toMatchObject({
      method: 'cards.check',
      params: { token: 'tok-abc' },
    });
  });

  it('`publicConfig` kalitni oshkor qilmaydi', () => {
    const config = clientWith().publicConfig;
    expect(config).toEqual({
      merchantId: 'kassa-1',
      apiUrl: 'https://checkout.test.paycom.uz/api',
    });
    expect(JSON.stringify(config)).not.toContain('kalit-1');
  });

  it('JSON-RPC xatosini `PaymeSubscribeError` ga aylantiradi', async () => {
    mockFetch({ error: { code: -31630, message: { uz: 'Karta bloklangan', ru: 'Карта' } } });
    await expect(clientWith().cardsCheck('tok')).rejects.toMatchObject({
      name: 'PaymeSubscribeError',
      code: -31630,
      rawMessage: 'Karta bloklangan',
    });
  });

  it('xato xabari satr bo`lsa ham o`qiladi', async () => {
    mockFetch({ error: { code: -1, message: 'oddiy matn' } });
    await expect(clientWith().cardsCheck('tok')).rejects.toMatchObject({
      rawMessage: 'oddiy matn',
    });
  });

  it('HTTP xatosi 503 ga aylanadi (PaymeSubscribeError emas)', async () => {
    mockFetch({}, { ok: false, status: 502 });
    const err = await clientWith()
      .cardsCheck('tok')
      .catch((e) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableException);
    expect(err).not.toBeInstanceOf(PaymeSubscribeError);
  });

  it('tarmoq xatosi 503 ga aylanadi', async () => {
    (global as any).fetch = jest.fn().mockRejectedValue(new Error('ECONNRESET'));
    await expect(clientWith().cardsCheck('tok')).rejects.toThrow(ServiceUnavailableException);
  });

  it("javobda `result` bo'lmasa 503", async () => {
    mockFetch({ jsonrpc: '2.0', id: 1 });
    await expect(clientWith().cardsCheck('tok')).rejects.toThrow(ServiceUnavailableException);
  });

  it("`result.card` bo'lmasa xato — bo'sh karta qaytmaydi", async () => {
    mockFetch({ result: {} });
    await expect(clientWith().cardsCheck('tok')).rejects.toThrow(PaymeSubscribeError);
  });

  it('token logga yozilmaydi', async () => {
    const client = clientWith();
    const warn = jest.spyOn((client as any).logger, 'warn').mockImplementation(() => undefined);
    mockFetch({ error: { code: -1, message: 'xato' } });
    await client.cardsCheck('JUDA-MAXFIY-TOKEN').catch(() => undefined);

    const logged = warn.mock.calls.flat().join(' ');
    expect(logged).toContain('cards.check');
    expect(logged).not.toContain('JUDA-MAXFIY-TOKEN');
  });

  it("chek yaratishda summa tiyinda va fiskal `detail` qo'shiladi", async () => {
    const fetchMock = mockFetch({ result: { receipt: { _id: 'r1', state: 0 } } });
    await clientWith().receiptsCreate({
      amountTiyin: 4_900_000,
      account: { order_id: 'buyurtma-1', type: 'subscription' },
      description: 'Gold 1 oy',
      items: [
        {
          title: 'Gold 1 oy',
          price: 4_900_000,
          count: 1,
          code: '10305001001000000',
          package_code: '1512345',
          vat_percent: 0,
        },
      ],
    });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body).params).toEqual({
      amount: 4_900_000,
      account: { order_id: 'buyurtma-1', type: 'subscription' },
      description: 'Gold 1 oy',
      detail: {
        receipt_type: 0,
        items: [
          {
            title: 'Gold 1 oy',
            price: 4_900_000,
            count: 1,
            code: '10305001001000000',
            package_code: '1512345',
            vat_percent: 0,
          },
        ],
      },
    });
  });

  it("fiskal ma'lumot bo'lmasa `detail` yuborilmaydi", async () => {
    const fetchMock = mockFetch({ result: { receipt: { _id: 'r1', state: 0 } } });
    await clientWith().receiptsCreate({ amountTiyin: 1000, account: { order_id: 'a' } });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).params.detail).toBeUndefined();
  });

  it('`receipts.pay` chek id va tokenni yuboradi', async () => {
    const fetchMock = mockFetch({ result: { receipt: { _id: 'r1', state: 4 } } });
    const receipt = await clientWith().receiptsPay('r1', 'tok', { phone: '998901234567' });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      method: 'receipts.pay',
      params: { id: 'r1', token: 'tok', payer: { phone: '998901234567' } },
    });
    expect(receipt.state).toBe(4);
  });

  it("bo'sh `payer` yuborilmaydi", async () => {
    const fetchMock = mockFetch({ result: { receipt: { _id: 'r1', state: 4 } } });
    await clientWith().receiptsPay('r1', 'tok', {});
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).params.payer).toBeUndefined();
  });

  it('`receipts.check` faqat holatni qaytaradi', async () => {
    mockFetch({ result: { state: 2 } });
    await expect(clientWith().receiptsCheck('r1')).resolves.toBe(2);
  });

  it("`receipts.check` javobida holat bo'lmasa xato", async () => {
    mockFetch({ result: {} });
    await expect(clientWith().receiptsCheck('r1')).rejects.toThrow(PaymeSubscribeError);
  });

  it('`cards.remove` natijasini qaytaradi', async () => {
    mockFetch({ result: { success: true } });
    await expect(clientWith().cardsRemove('tok')).resolves.toBe(true);
  });
});
