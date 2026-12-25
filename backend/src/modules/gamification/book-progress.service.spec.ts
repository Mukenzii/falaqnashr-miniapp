import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { DEFAULT_ANTI_CHEAT } from './anti-cheat';
import { BookProgressService } from './book-progress.service';

/**
 * Kutilgan vaqt manbalarining tartibi (§4.3).
 *
 * `check()` orqali tekshiriladi: `expectedSeconds` xususiy, va uni
 * tashqariga chiqarish faqat test uchun bo'lardi. `consumedSeconds`
 * ni `em.query` beradi, shuning uchun har testda kerakli vaqtni
 * qo'yib, `finished` va `expectedSeconds` ni birga ko'ramiz.
 */
describe('BookProgressService.check — kutilgan vaqt', () => {
  let service: BookProgressService;
  let em: any;

  beforeEach(() => {
    service = new BookProgressService();
    em = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      query: jest.fn().mockResolvedValue([{ seconds: 0 }]),
    };
  });

  /** `consumedSeconds` — kitobga sarflangan vaqt. */
  const consumed = (seconds: number) => em.query.mockResolvedValue([{ seconds }]);

  const meta = (ebookReadingMinutes: number | null) =>
    em.findOne.mockResolvedValue({ bookId: 'book-1', ebookReadingMinutes });

  const editions = (
    list: Array<
      Partial<{ format: BookFormat; durationSeconds: number | null; pageCount: number | null }>
    >,
  ) => em.find.mockResolvedValue(list);

  const check = (format = BookFormat.EBOOK) =>
    service.check(em, {
      userId: 'user-1',
      bookId: 'book-1',
      format,
      currentPercent: 100,
      thresholdPercent: 95,
      rules: DEFAULT_ANTI_CHEAT,
    });

  it('adminning `ebookReadingMinutes` qiymati boshqa hech narsa bilan solishtirilmaydi', async () => {
    meta(60);
    // Audio 15 soat bo'lsa ham admin qiymati qattiqlashtirilmaydi.
    editions([{ format: BookFormat.AUDIO, durationSeconds: 54_000 }]);
    consumed(3600 * DEFAULT_ANTI_CHEAT.minFinishShare);

    const result = await check();

    expect(result.expectedSeconds).toBe(3600);
    expect(result.finished).toBe(true);
    expect(em.find).not.toHaveBeenCalled();
  });

  it("admin qiymati yo'q bo'lsa sahifalardan hisoblanadi", async () => {
    meta(null);
    editions([{ format: BookFormat.EBOOK, pageCount: 100 }]);
    // 100 × 72 = 7200; minFinishShare 0.3 → 2160 kerak.
    consumed(2160);

    const result = await check();

    expect(result.expectedSeconds).toBe(7200);
    expect(result.finished).toBe(true);
  });

  it('ikki o‘lchov bo‘lsa qattiqrog‘i olinadi', async () => {
    meta(null);
    editions([
      { format: BookFormat.AUDIO, durationSeconds: 54_000 },
      { format: BookFormat.EBOOK, pageCount: 280 },
    ]);
    consumed(20_160);

    // Sahifalardan 280 × 72 = 20 160, audio 54 000 → kattasi.
    expect((await check()).expectedSeconds).toBe(54_000);
  });

  it('qisqa namuna audio sahifalar o‘lchovini pasaytirmaydi', async () => {
    // Audio nashri butun kitobni qoplashi kafolatlanmagan:
    // 24 soniyalik namuna yolg'iz o'lchov bo'lsa, 100 betli kitob
    // 7 soniyada "tugatilgan" bo'lardi.
    meta(null);
    editions([
      { format: BookFormat.AUDIO, durationSeconds: 24 },
      { format: BookFormat.EBOOK, pageCount: 100 },
    ]);
    consumed(100);

    const result = await check();

    expect(result.expectedSeconds).toBe(7200);
    expect(result.finished).toBe(false);
  });

  it("sahifalar yo'q bo'lsa audio davomiyligi ishlatiladi", async () => {
    meta(null);
    editions([
      { format: BookFormat.AUDIO, durationSeconds: 1800 },
      { format: BookFormat.EBOOK, pageCount: null },
    ]);
    consumed(540);

    const result = await check();

    expect(result.expectedSeconds).toBe(1800);
    expect(result.finished).toBe(true);
  });

  it("o'lchov sessiya formatiga bog'liq emas", async () => {
    // Bir xil kitob, bir xil ma'lumot — AUDIO sessiyasidan kelgan
    // tugatish ham EBOOK bilan bir xil chegarani oladi. Aks holda
    // foydalanuvchi arzon formatni tanlab yuborardi.
    const setup = () => {
      meta(null);
      editions([
        { format: BookFormat.AUDIO, durationSeconds: 18_000 },
        { format: BookFormat.EBOOK, pageCount: 120 },
      ]);
      consumed(5400);
    };

    setup();
    const asEbook = await check(BookFormat.EBOOK);
    setup();
    const asAudio = await check(BookFormat.AUDIO);

    expect(asEbook.expectedSeconds).toBe(18_000);
    expect(asAudio.expectedSeconds).toBe(asEbook.expectedSeconds);
    expect(asAudio.finished).toBe(asEbook.finished);
  });

  it("AUDIO: davomiylik yo'q bo'lsa admin qiymati ishlatiladi", async () => {
    meta(120);
    editions([{ format: BookFormat.AUDIO, durationSeconds: null }]);
    consumed(7200 * DEFAULT_ANTI_CHEAT.minFinishShare);

    const result = await check(BookFormat.AUDIO);

    expect(result.expectedSeconds).toBe(7200);
    expect(result.finished).toBe(true);
  });

  it('sahifalardan hisoblanganda ham vaqt ulushi talab qilinadi', async () => {
    meta(null);
    editions([{ format: BookFormat.EBOOK, pageCount: 100 }]);
    consumed(2159);

    const result = await check();

    expect(result.finished).toBe(false);
    expect(result.reason).toBe('NOT_ENOUGH_TIME');
  });

  it("hech qanday o'lchov bo'lmasa tugatish tasdiqlanmaydi", async () => {
    meta(null);
    editions([{ format: BookFormat.EBOOK, pageCount: null }]);
    consumed(100_000);

    const result = await check();

    expect(result.expectedSeconds).toBeNull();
    expect(result.finished).toBe(false);
    expect(result.reason).toBe('NO_MEASURE');
  });

  it('`pageCount: 0` va `durationSeconds: 0` yaroqsiz', async () => {
    meta(null);
    editions([
      { format: BookFormat.EBOOK, pageCount: 0 },
      { format: BookFormat.AUDIO, durationSeconds: 0 },
    ]);
    consumed(100_000);

    expect((await check()).reason).toBe('NO_MEASURE');
  });

  it('foiz chegaraga yetmasa o‘lchov umuman so‘ralmaydi', async () => {
    const result = await service.check(em, {
      userId: 'user-1',
      bookId: 'book-1',
      format: BookFormat.EBOOK,
      currentPercent: 94,
      thresholdPercent: 95,
      rules: DEFAULT_ANTI_CHEAT,
    });

    expect(result.reason).toBe('NOT_REACHED');
    expect(em.find).not.toHaveBeenCalled();
    expect(em.query).not.toHaveBeenCalled();
  });
});
