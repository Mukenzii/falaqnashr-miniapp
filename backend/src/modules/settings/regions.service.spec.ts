import { RegionsService } from './regions.service';

/**
 * Kesh xatti-harakati.
 *
 * Nega test: admin viloyat qo'shganda uni **darhol** profilga
 * qo'yish mumkin bo'lishi kerak. Kesh tozalanmasa yoki tozalash
 * bekor bo'lsa, kod 60 soniya davomida "ro'yxatdan tanlanishi
 * kerak" deb rad etilardi.
 */
describe('RegionsService keshi', () => {
  const region = (code: string) => ({ code, name: { uz: code }, sortOrder: 1, isActive: true });

  function make(values: unknown[]) {
    let call = 0;
    const settings = {
      get: jest.fn(async () => {
        const value = values[Math.min(call, values.length - 1)];
        call += 1;
        return value;
      }),
    };
    return { service: new RegionsService(settings as never), settings };
  }

  it('ikkinchi chaqiruvda bazaga qaytmaydi', async () => {
    const { service, settings } = make([[region('UZ-SA')]]);

    await service.all();
    await service.all();

    expect(settings.get).toHaveBeenCalledTimes(1);
  });

  it('tozalangandan keyin qaytadan o‘qiydi', async () => {
    const { service, settings } = make([[region('UZ-SA')], [region('UZ-SA'), region('UZ-TK')]]);

    await service.all();
    service.invalidate();
    const after = await service.all();

    expect(settings.get).toHaveBeenCalledTimes(2);
    expect(after.map((r) => r.code)).toEqual(['UZ-SA', 'UZ-TK']);
  });

  it('o‘qish davomidagi tozalash eski qiymatni keshlab qo‘ymaydi', async () => {
    // Poyga: foydalanuvchi so'rovi bazadan ESKI qiymatni o'qiyotganda
    // admin saqlaydi va keshni tozalaydi. Eski o'qish qaytib kelib
    // keshga yozsa, tozalash bekor bo'lardi va yangi viloyat yana
    // 60 soniya rad etilardi.
    let resolveFirst: (value: unknown) => void = () => undefined;
    const settings = {
      get: jest
        .fn()
        .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
        .mockImplementation(async () => [region('UZ-SA'), region('UZ-TK')]),
    };
    const service = new RegionsService(settings as never);

    const inFlight = service.all();
    service.invalidate();
    resolveFirst([region('UZ-SA')]);
    await inFlight;

    // Keyingi chaqiruv keshdan emas, bazadan olishi kerak.
    const fresh = await service.all();
    expect(fresh.map((r) => r.code)).toEqual(['UZ-SA', 'UZ-TK']);
    expect(settings.get).toHaveBeenCalledTimes(2);
  });
});
