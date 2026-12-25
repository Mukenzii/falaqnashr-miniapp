import {
  autoReason,
  parseReviewModeration,
  screenReview,
  visibleStatuses,
} from './review-moderation';
import { ReviewAutoFlag, ReviewStatus } from './review-status.enum';

const ON = {
  isEnabled: true,
  bannedWords: [] as string[],
  hideLinks: true,
  hidePhoneNumbers: true,
};

describe('parseReviewModeration', () => {
  it("bo'sh sozlama standartga qaytadi", () => {
    const rules = parseReviewModeration(undefined);

    // Standart `POST` — spetsifikatsiyadagi qiymat
    // (`moderation.md` §7.3); 2026-11-05 da u asossiz ravishda
    // `PRE` ga o'zgartirilgan edi, 2026-11-13 da qaytarildi.
    expect(rules.mode).toBe('POST');
    expect(rules.auto.isEnabled).toBe(false);
    expect(rules.auto.bannedWords).toEqual([]);
  });

  it("noma'lum rejim standart `POST` ga qaytadi", () => {
    // Buzuq yoki yo'q sozlama rejimni **almashtirib
    // yubormasligi** kerak: standart — spetsifikatsiyadagi
    // `POST`. `PRE` ni faqat ataylab yozilgan qiymat yoqadi,
    // chunki u navbatni kuzatadigan odamni talab qiladi — aks
    // holda sharhlar jimgina to'planib, hech kimga ko'rinmay
    // qolardi.
    expect(parseReviewModeration({ moderationMode: 'HAMMASI' }).mode).toBe('POST');
    expect(parseReviewModeration({ moderationMode: 'POST' }).mode).toBe('POST');
    expect(parseReviewModeration({ moderationMode: 'PRE' }).mode).toBe('PRE');
  });

  it("rejim nomida registr va bo'shliq hisobga olinmaydi", () => {
    // Sozlama sxemasiz JSONB: admin `"pre"` deb yozsa panel xato
    // bermaydi. Qat'iy solishtirishda bu jimgina `POST` ga tushar
    // va moderatsiya navbati hech qachon yoqilmay qolardi — ya'ni
    // yozuv xatosi aynan xavfli tomonga ketardi.
    for (const value of ['pre', 'Pre', ' PRE ', 'pRe\n']) {
      expect(parseReviewModeration({ moderationMode: value }).mode).toBe('PRE');
    }
    expect(parseReviewModeration({ moderationMode: ' post ' }).mode).toBe('POST');
    // Satr bo'lmagan qiymat baribir standartga tushadi.
    expect(parseReviewModeration({ moderationMode: ['PRE'] }).mode).toBe('POST');
    expect(parseReviewModeration({ moderationMode: 1 }).mode).toBe('POST');
  });

  it("so'zlar normallashtiriladi va takrorlanmaydi", () => {
    const rules = parseReviewModeration({
      autoModeration: {
        enabled: true,
        bannedWords: ['SPAM', ' spam ', '', 'x', 'x'.repeat(51), 'reklama'],
      },
    });

    // Katta harf va bo'shliq farqi yo'q, takrori tashlanadi,
    // bo'sh, bir belgili va 50 belgidan uzun so'z qabul
    // qilinmaydi (bir belgili so'z har qanday matnga mos kelardi).
    expect(rules.auto.bannedWords).toEqual(['spam', 'reklama']);
  });

  it("kirill so'z lotinga o'giriladi", () => {
    const rules = parseReviewModeration({
      autoModeration: { enabled: true, bannedWords: ['Спам'] },
    });

    expect(rules.auto.bannedWords).toEqual(['spam']);
  });

  it("500 tadan ko'p so'z qabul qilinmaydi", () => {
    const words = Array.from({ length: 600 }, (_, i) => `so'z${i}`);
    const rules = parseReviewModeration({ autoModeration: { enabled: true, bannedWords: words } });

    expect(rules.auto.bannedWords).toHaveLength(500);
  });
});

describe('screenReview', () => {
  it("o'chiq bo'lsa hech narsa tekshirilmaydi", () => {
    expect(screenReview('https://spam.uz +998901234567', { ...ON, isEnabled: false })).toEqual([]);
  });

  it('havolani ushlaydi', () => {
    expect(screenReview('Mana: https://spam.uz', ON)).toEqual([ReviewAutoFlag.LINK]);
    expect(screenReview('www.spam.uz', ON)).toEqual([ReviewAutoFlag.LINK]);
    expect(screenReview('spam.uz/arzon-kitoblar', ON)).toEqual([ReviewAutoFlag.LINK]);
  });

  it("nuqtadan keyin bo'shliq qo'yilmagan gap havola deb hisoblanmaydi", () => {
    // "kitob.biz" TLD bilan mos keladi, lekin bu oddiy gap.
    // Foydalanuvchiga sababi aytilmaydi, shuning uchun noto'g'ri
    // ushlash o'tkazib yuborishdan qimmatroq.
    expect(screenReview("Zo'r kitob.Biz oilamiz bilan o'qidik", ON)).toEqual([]);
    expect(screenReview('Yaxshi.Ustozga rahmat', ON)).toEqual([]);
  });

  it('telefon raqamini ushlaydi', () => {
    expect(screenReview('Qo‘ng‘iroq: +998 90 123 45 67', ON)).toEqual([ReviewAutoFlag.PHONE]);
    expect(screenReview('901234567', ON)).toEqual([ReviewAutoFlag.PHONE]);
  });

  it('oddiy sonlar telefon deb hisoblanmaydi', () => {
    expect(screenReview('2026 yilda 250-betda tugatdim', ON)).toEqual([]);
    // Yil oralig'i — sakkiz raqam, ajratuvchi bilan.
    expect(screenReview('Muallif (1991-2026) haqida', ON)).toEqual([]);
    expect(screenReview('Reja: 2024-2025 yillar', ON)).toEqual([]);
    // Nuqta ajratuvchi emas, aks holda bu ham telefon bo'lardi.
    expect(screenReview('3.14159265 soni haqida', ON)).toEqual([]);
  });

  it("taqiqlangan so'zni yozuvdan qat'i nazar topadi", () => {
    const rules = { ...ON, bannedWords: ['spam'] };

    expect(screenReview('Bu SPAM', rules)).toEqual([ReviewAutoFlag.BANNED_WORD]);
    // Kirillda yozilgani ham: solishtirish bitta yozuvga keltiriladi.
    expect(screenReview('Бу спам', rules)).toEqual([ReviewAutoFlag.BANNED_WORD]);
  });

  it("toza matn — signal yo'q", () => {
    expect(screenReview("Juda ta'sirli kitob, hammaga tavsiya qilaman", ON)).toEqual([]);
  });

  it("bo'sh matn tekshirilmaydi", () => {
    expect(screenReview(null, ON)).toEqual([]);
    expect(screenReview('   ', ON)).toEqual([]);
  });

  it('bir nechta signal birgalikda qaytadi', () => {
    const flags = screenReview('https://spam.uz, tel: 90 123 45 67', { ...ON, bannedWords: [] });

    expect(flags).toEqual([ReviewAutoFlag.LINK, ReviewAutoFlag.PHONE]);
  });
});

describe('autoReason', () => {
  it('signallardan sabab yasaydi', () => {
    expect(autoReason([ReviewAutoFlag.LINK])).toBe('AUTO: LINK');
    expect(autoReason([ReviewAutoFlag.LINK, ReviewAutoFlag.PHONE])).toBe('AUTO: LINK, PHONE');
    expect(autoReason([])).toBeNull();
  });
});

describe('visibleStatuses', () => {
  it('`POST` da tasdiqlanmagan sharh ham ko‘rinadi', () => {
    expect(visibleStatuses('POST')).toEqual([ReviewStatus.PENDING, ReviewStatus.APPROVED]);
  });

  it('`PRE` da faqat tasdiqlangani ko‘rinadi', () => {
    expect(visibleStatuses('PRE')).toEqual([ReviewStatus.APPROVED]);
  });
});
