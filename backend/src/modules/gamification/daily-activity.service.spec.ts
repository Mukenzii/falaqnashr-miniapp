import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { DailyActivityService } from './daily-activity.service';

describe('DailyActivityService.applyTime', () => {
  let service: DailyActivityService;
  let em: any;
  let inserted: any;

  beforeEach(() => {
    service = new DailyActivityService();
    inserted = null;
    em = {
      findOne: jest.fn().mockResolvedValue(null),
      createQueryBuilder: jest.fn(() => ({
        insert: jest.fn().mockReturnThis(),
        into: jest.fn().mockReturnThis(),
        values: jest.fn((row: any) => {
          inserted = row;
          return {
            orUpdate: jest.fn().mockReturnThis(),
            execute: jest.fn().mockResolvedValue(undefined),
          };
        }),
      })),
    };
  });

  const input = {
    userId: 'user-1',
    dayKey: '2026-10-14',
    format: BookFormat.EBOOK,
    seconds: 600,
    pages: 10,
    goalMinutes: 20,
    maxDailyMinutes: 960,
  };

  it("bo'sh kundan boshlaydi", async () => {
    const result = await service.applyTime(em, input);

    expect(result.minutesBefore).toBe(0);
    expect(result.minutesAfter).toBe(10);
    expect(result.goalMinutes).toBe(20);
    expect(result.goalJustMet).toBe(false);
    expect(inserted.readingSeconds).toBe(600);
    expect(inserted.listeningSeconds).toBe(0);
    expect(inserted.pages).toBe(10);
  });

  it('audio vaqti alohida ustunga yoziladi', async () => {
    await service.applyTime(em, { ...input, format: BookFormat.AUDIO });

    expect(inserted.readingSeconds).toBe(0);
    expect(inserted.listeningSeconds).toBe(600);
  });

  it('mavjud kunga qo‘shadi va daqiqa o‘sishini qaytaradi', async () => {
    em.findOne.mockResolvedValue({
      readingSeconds: 300,
      listeningSeconds: 0,
      validMinutes: 5,
      pages: 3,
      goalMinutesSnapshot: 20,
      goalMet: false,
      firstGoalAt: null,
    });

    const result = await service.applyTime(em, input);

    expect(result.minutesBefore).toBe(5);
    expect(result.minutesAfter).toBe(15);
    expect(inserted.pages).toBe(13);
  });

  it('maqsad birinchi marta bajarilganini aytadi', async () => {
    em.findOne.mockResolvedValue({
      readingSeconds: 600,
      listeningSeconds: 0,
      validMinutes: 10,
      pages: 0,
      goalMinutesSnapshot: 20,
      goalMet: false,
      firstGoalAt: null,
    });

    const result = await service.applyTime(em, input);

    expect(result.minutesAfter).toBe(20);
    expect(result.goalJustMet).toBe(true);
    expect(inserted.goalMet).toBe(true);
    expect(inserted.firstGoalAt).toEqual(expect.any(Date));
  });

  it("allaqachon bajarilgan kun ikkinchi marta 'birinchi' bo'lmaydi", async () => {
    const firstGoalAt = new Date('2026-10-14T10:00:00Z');
    em.findOne.mockResolvedValue({
      readingSeconds: 1800,
      listeningSeconds: 0,
      validMinutes: 30,
      pages: 0,
      goalMinutesSnapshot: 20,
      goalMet: true,
      firstGoalAt,
    });

    const result = await service.applyTime(em, input);

    expect(result.goalJustMet).toBe(false);
    expect(inserted.firstGoalAt).toBe(firstGoalAt);
  });

  it("kun ichida maqsad ko'tarilsa surat o'zgarmaydi", async () => {
    // Bugun bajarilgan kun qayta "bajarilmagan" bo'lib qolmasin.
    em.findOne.mockResolvedValue({
      readingSeconds: 1200,
      listeningSeconds: 0,
      validMinutes: 20,
      pages: 0,
      goalMinutesSnapshot: 20,
      goalMet: true,
      firstGoalAt: new Date(),
    });

    const result = await service.applyTime(em, { ...input, goalMinutes: 30 });

    expect(result.goalMinutes).toBe(20);
    expect(inserted.goalMinutesSnapshot).toBe(20);
  });

  it('kunlik chegaradan oshmaydi', async () => {
    em.findOne.mockResolvedValue({
      readingSeconds: 3540,
      listeningSeconds: 0,
      validMinutes: 59,
      pages: 0,
      goalMinutesSnapshot: 20,
      goalMet: true,
      firstGoalAt: new Date(),
    });

    const result = await service.applyTime(em, { ...input, maxDailyMinutes: 60 });

    expect(result.minutesAfter).toBe(60);
    expect(inserted.validMinutes).toBe(60);
  });

  it("surati yo'q kun 'birinchi marta bajarildi' deb hisoblanmaydi", async () => {
    // Dvigateldan oldin yozilgan qator: maqsad qachon bajarilgani
    // ma'lum emas, shuning uchun yong'oq, seriya va bayram qayta
    // berilmaydi.
    em.findOne.mockResolvedValue({
      readingSeconds: 1800,
      listeningSeconds: 0,
      validMinutes: 30,
      pages: 0,
      goalMinutesSnapshot: null,
      goalMet: false,
      firstGoalAt: null,
    });

    const result = await service.applyTime(em, input);

    expect(result.minutesAfter).toBe(40);
    expect(result.goalJustMet).toBe(false);
    // Surat baribir yoziladi — keyingi heartbeat'da holat aniq bo'ladi.
    expect(inserted.goalMinutesSnapshot).toBe(20);
    expect(inserted.goalMet).toBe(true);
  });

  it('muzlatgich belgisi qo‘yilgan bo‘sh kun kechikkan ma‘lumotni qabul qiladi', async () => {
    // `markFrozen` yaratgan qatorda surat ataylab yo'q, lekin
    // daqiqasi ham yo'q — bu "dvigateldan oldingi yozuv" emas.
    // Oflayn navbat (§4.6) o'sha kunni bajarilgan qila olishi kerak.
    em.findOne.mockResolvedValue({
      readingSeconds: 0,
      listeningSeconds: 0,
      validMinutes: 0,
      pages: 0,
      goalMinutesSnapshot: null,
      goalMet: false,
      frozen: true,
      firstGoalAt: null,
    });

    const result = await service.applyTime(em, { ...input, seconds: 1200 });

    expect(result.minutesAfter).toBe(20);
    expect(result.goalJustMet).toBe(true);
    expect(inserted.goalMinutesSnapshot).toBe(20);
  });

  it("maqsad noma'lum (0) bo'lsa kun bajarilgan bo'lmaydi", async () => {
    const result = await service.applyTime(em, { ...input, goalMinutes: 0 });

    expect(inserted.goalMet).toBe(false);
    expect(result.goalJustMet).toBe(false);
  });
});
