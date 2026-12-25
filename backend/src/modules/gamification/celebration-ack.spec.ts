import { CelebrationsService } from './celebrations.service';

/**
 * Mobil feedback #21: ilgari ro'yxatdagi bitta buzuq id butun
 * so'rovni `400` qilardi (`@IsUUID({ each: true })`), ya'ni ilova
 * qolgan to'g'ri hodisalarni ack qila olmasdi va ular abadiy
 * "ko'rsatilmagan" bo'lib qolardi.
 */
describe('CelebrationsService.ack — qisman qabul', () => {
  const UUID_A = '11111111-1111-4111-8111-111111111111';
  const UUID_B = '22222222-2222-4222-8222-222222222222';

  let update: jest.Mock;
  let service: CelebrationsService;

  beforeEach(() => {
    update = jest.fn().mockResolvedValue({ affected: 1 });
    service = new CelebrationsService({ update } as never);
  });

  const idsSent = () => update.mock.calls[0][0].id._value;

  it("to'g'ri id lar tasdiqlanadi, buzuqlari e'tiborsiz qoladi", async () => {
    await service.ack('u-1', [UUID_A, 'buzuq', UUID_B, '']);

    expect(idsSent()).toEqual([UUID_A, UUID_B]);
  });

  /** Yaroqsiz satr `uuid` ustuniga solishtirilsa Postgres xato beradi. */
  it('hammasi buzuq bo‘lsa bazaga umuman borilmaydi', async () => {
    const affected = await service.ack('u-1', ['buzuq', '123']);

    expect(affected).toBe(0);
    expect(update).not.toHaveBeenCalled();
  });

  it("bo'sh ro'yxatda ham bazaga borilmaydi", async () => {
    expect(await service.ack('u-1', [])).toBe(0);
    expect(update).not.toHaveBeenCalled();
  });

  it('boshqa odamning hodisasiga tegmaydi', async () => {
    await service.ack('u-1', [UUID_A]);

    expect(update.mock.calls[0][0]).toMatchObject({ userId: 'u-1' });
  });

  it('allaqachon ack qilingani qayta yozilmaydi', async () => {
    await service.ack('u-1', [UUID_A]);

    // `ackedAt: IsNull()` sharti — ko'rsatilgan vaqt saqlanadi.
    expect(update.mock.calls[0][0].ackedAt).toBeDefined();
  });
});
