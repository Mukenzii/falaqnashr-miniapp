import { NOTIFICATION_TEMPLATES_DEFAULT } from '@modules/settings/defaults/notification-templates.defaults';
import { TEMPLATE_BY_CELEBRATION } from '@modules/gamification/celebration-notification';
import { validateSetting } from '@modules/settings/settings-invariants';
import { NotificationsService } from './notifications.service';
import {
  GLOBAL_TEMPLATE_VARS,
  TEMPLATE_VARS,
  allowedVarsFor,
  placeholdersIn,
} from './template-vars';

/**
 * Shablon matni va server to'ldiradigan o'zgaruvchilar ajralmasin.
 *
 * Nega test: `render` noma'lum kalitni **o'z holicha qoldiradi**,
 * ya'ni matnda `{title}` (to'g'risi `{bookTitle}`) qolsa
 * foydalanuvchi aynan shu qavslarni ko'radi. Admin panel ro'yxatni
 * o'zi tekshirmaydi — manba shu fayl.
 */
describe('shablon o‘zgaruvchilari', () => {
  const templates = NOTIFICATION_TEMPLATES_DEFAULT.templates as Array<Record<string, any>>;

  it("standart matnlarning hammasi ruxsat etilgan o'zgaruvchilarni ishlatadi", () => {
    const errors = validateSetting(
      'notificationTemplates' as never,
      null,
      NOTIFICATION_TEMPLATES_DEFAULT,
    );

    expect(errors).toEqual([]);
  });

  it("standart katalogdagi har bir kod ro'yxatda bor", () => {
    // Yangi shablon qo'shilib, o'zgaruvchilari yozilmasa — admin
    // nimani ishlatishi mumkinligini bilmasdi.
    for (const template of templates) {
      expect(Object.keys(TEMPLATE_VARS)).toContain(template.code);
    }
  });

  it('bayram shablonlarining kodlari katalog bilan mos', () => {
    const codes = Object.values(TEMPLATE_BY_CELEBRATION).filter(
      (code): code is string => code !== null,
    );

    for (const code of codes) {
      expect(Object.keys(TEMPLATE_VARS)).toContain(code);
    }
  });

  it("admin tarqatmasi shablonlarida faqat kitob o'zgaruvchilari", () => {
    // `NEW_BOOK` va `NEW_AUDIO_EDITION` ni avtomatik yuboruvchi
    // yo'q: e'lon admin formasidan ketadi va server biriktirilgan
    // kitobdan `{bookTitle}`/`{bookId}` ni to'ldiradi. `{name}`
    // yo'q — tarqatma til bo'yicha guruhlab yoziladi.
    for (const code of ['NEW_BOOK', 'NEW_AUDIO_EDITION']) {
      expect(allowedVarsFor(code)).toEqual(['bookTitle', 'bookId']);
      expect(allowedVarsFor(code)).not.toContain('name');
    }
  });

  it("`APP_UPDATE` da o'zgaruvchi umuman yo'q", () => {
    // Versiya raqamini server bilmaydi.
    expect(TEMPLATE_VARS.APP_UPDATE).toEqual([]);
    expect(allowedVarsFor('APP_UPDATE')).toEqual([]);
  });

  it('render qilinadigan shablonda `{name}` har doim ruxsat', () => {
    expect(allowedVarsFor('REMINDER_GOAL')).toEqual(
      expect.arrayContaining([...GLOBAL_TEMPLATE_VARS]),
    );
  });

  it('panel xatosi aniq xabar beradi (`{title}` vs `{bookTitle}`)', () => {
    const errors = validateSetting('notificationTemplates' as never, null, {
      templates: [{ code: 'NEW_BOOK', body: { uz: '«{title}» chiqdi' } }],
    });

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('NEW_BOOK');
    expect(errors[0]).toContain('{title}');
  });

  it("noma'lum o'zgaruvchi ro'yxat bilan birga qaytadi", () => {
    const errors = validateSetting('notificationTemplates' as never, null, {
      templates: [{ code: 'GIFT_READY', body: { uz: '{streak} kun uchun «{title}»' } }],
    });

    expect(errors[0]).toContain('{streak}');
    expect(errors[0]).toContain('{title}'); // ruxsat etilganlar ro'yxatida
  });

  it("REMINDER_GOAL da ikki xil matn ham to'g'ri", () => {
    // Hujjatdagi eski namuna (`{bookTitle} — {chapter}`) ham,
    // hozirgi standart (`{minutesToday} / {goalMinutes}`) ham
    // ruxsat etilgan: server ikkalasini ham uzatadi.
    const errors = validateSetting('notificationTemplates' as never, null, {
      templates: [
        {
          code: 'REMINDER_GOAL',
          title: { uz: 'Kunlik maqsadga {left} daqiqa qoldi' },
          body: { uz: '{bookTitle} — {chapter}dan davom eting · {minutesToday}/{goalMinutes}' },
        },
      ],
    });

    expect(errors).toEqual([]);
  });

  it('placeholder ajratuvchisi faqat `{harf_raqam}` ni oladi', () => {
    expect(placeholdersIn('a {b} c {d_1} {e-f} { g }')).toEqual(['b', 'd_1']);
  });

  describe('admin tarqatmasi (`adminSend`)', () => {
    const makeService = (bookExists = true) => {
      const queueAdd = jest.fn().mockResolvedValue({ id: 'j-1' });
      const service = new NotificationsService(
        {} as never,
        {} as never,
        {} as never,
        { query: jest.fn().mockResolvedValue([{ total: 0 }]) } as never,
        { add: queueAdd } as never,
        {} as never,
        { record: jest.fn() } as never,
        { get: jest.fn().mockResolvedValue(null) } as never,
        {
          findOne: jest
            .fn()
            .mockResolvedValue(bookExists ? { id: BOOK, title: { uz: 'X' } } : null),
          exists: jest.fn().mockResolvedValue(bookExists),
        } as never,
      );
      return { service, queueAdd };
    };

    const BOOK = 'b1111111-1111-4111-8111-111111111111';
    const dto = (over: Record<string, unknown> = {}) =>
      ({
        type: 'NEW_BOOK',
        title: { uz: 'Sarlavha' },
        body: { uz: 'Matn' },
        segment: { type: 'ALL' },
        channels: 'IN_APP_ONLY',
        ...over,
      }) as never;

    it("kitob biriktirilgan bo'lsa `{bookTitle}` qabul qilinadi", async () => {
      // Panel savoli: "admin {bookTitle} yozishi kerakmi?" — ha,
      // lekin faqat kitob biriktirilganda.
      const { service, queueAdd } = makeService();

      await service.adminSend(
        dto({ refId: BOOK, body: { uz: '«{bookTitle}» endi audio formatda' } }),
        'admin-1',
      );

      expect(queueAdd).toHaveBeenCalled();
    });

    it('kitob biriktirilmasa rad etiladi', async () => {
      const { service } = makeService();

      await expect(
        service.adminSend(dto({ body: { uz: '«{bookTitle}» chiqdi' } }), 'admin-1'),
      ).rejects.toThrow(/refId/);
    });

    it('kitobsiz tur (`SYSTEM`) `refId` bilan ham rad etiladi', async () => {
      // `bookRefOnly` `BOOKLESS_TYPES` da `refId` ni tashlab
      // yuboradi, ya'ni o'zgaruvchi baribir to'ldirilmasdi.
      const { service } = makeService();

      await expect(
        service.adminSend(
          dto({ type: 'SYSTEM', refId: BOOK, body: { uz: '«{bookTitle}» chiqdi' } }),
          'admin-1',
        ),
      ).rejects.toThrow(/ko'tarmaydi/);
    });

    it("noma'lum o'zgaruvchi kitob bilan ham rad etiladi", async () => {
      const { service } = makeService();

      await expect(
        service.adminSend(dto({ refId: BOOK, title: { uz: '{title} chiqdi' } }), 'admin-1'),
      ).rejects.toThrow(/\{title\}/);
    });

    it("kitob bazada bo'lmasa rad etiladi", async () => {
      // O'chirilgan yoki noto'g'ri `refId` da matn qavslari bilan
      // ketardi — endi admin darhol xato oladi.
      const { service } = makeService(false);

      await expect(
        service.adminSend(dto({ refId: BOOK, body: { uz: '«{bookTitle}» chiqdi' } }), 'admin-1'),
      ).rejects.toThrow(/topilmadi/);
    });

    it("tugma havolasidagi o'zgaruvchi ham tekshiriladi", async () => {
      // `deepLink`, `actions[]` va `meta[]` ham render qilinadi.
      const { service } = makeService();

      await expect(
        service.adminSend(dto({ deepLink: 'falaq://book/{bookld}' }), 'admin-1'),
      ).rejects.toThrow(/bookld/);
    });
  });

  it("`template-vars` endpointi panelga ro'yxatni beradi", async () => {
    const { AdminNotificationsController } = await import('./admin-notifications.controller');
    const controller = new AdminNotificationsController({} as never);

    const result = controller.templateVars();

    expect(result.global).toEqual(['name']);
    const newBook = result.templates.find((t) => t.code === 'NEW_BOOK');
    expect(newBook?.allowed).toEqual(['bookTitle', 'bookId']);
    const giftReady = result.templates.find((t) => t.code === 'GIFT_READY');
    expect(giftReady?.allowed).toEqual(['name', 'title']);
  });

  it('`placeholdersIn` va `render` bir xil shaklni taniydi', async () => {
    // Agar `render` ko'proq belgini qabul qilsa, tekshiruvdan
    // o'tib ketgan o'zgaruvchi baribir o'rniga qo'yilardi (yoki
    // teskarisi — tekshiruv yo'q narsadan shikoyat qilardi).
    const { render } = await import('./notification-template.service');
    const samples = ['{a}', '{A_1}', '{a-b}', '{ a }', '{}', '{a.b}', '{aa}{bb}'];

    for (const text of samples) {
      const found = placeholdersIn(text);
      // `render` topganini almashtiradi: topilganlar almashsa,
      // topilmaganlar o'z holida qolsa — ikkisi mos.
      const vars = Object.fromEntries(found.map((name) => [name, 'X']));
      const rendered = render(text, vars);

      for (const name of found) expect(rendered).not.toContain(`{${name}}`);
      if (!found.length) expect(rendered).toBe(text);
    }
  });
});
