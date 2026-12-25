import {
  DEFAULT_REFERRAL_RULES,
  parseReferralRules,
  renderTemplate,
  renderTemplateByLocale,
} from './referral-settings';
import { ContentLocale } from '@common/localization';

describe('parseReferralRules', () => {
  it("sozlama yo'q bo'lsa standart qiymatlarni qaytaradi", () => {
    expect(parseReferralRules(undefined)).toEqual(DEFAULT_REFERRAL_RULES);
    expect(parseReferralRules([])).toEqual(DEFAULT_REFERRAL_RULES);
  });

  it("standartdan nusxa qaytaradi — chaqiruvchi uni o'zgartirsa, keyingisi buzilmaydi", () => {
    const first = parseReferralRules(undefined);
    first.shareText.uz = 'buzildi';
    expect(parseReferralRules(undefined).shareText.uz).toBe(DEFAULT_REFERRAL_RULES.shareText.uz);
  });

  it("yaroqsiz havola asosi (http yoki '/' siz) rad etiladi", () => {
    expect(parseReferralRules({ inviteLinkBase: 'http://falaq.uz/i/' }).inviteLinkBase).toBe(
      DEFAULT_REFERRAL_RULES.inviteLinkBase,
    );
    expect(parseReferralRules({ inviteLinkBase: 'https://falaq.uz/i' }).inviteLinkBase).toBe(
      DEFAULT_REFERRAL_RULES.inviteLinkBase,
    );
    expect(parseReferralRules({ inviteLinkBase: 'https://falaq.uz/i/' }).inviteLinkBase).toBe(
      'https://falaq.uz/i/',
    );
  });

  it("bonus butun va manfiy bo'lmasligi, chegaradan oshmasligi kerak", () => {
    expect(parseReferralRules({ inviteeBonusAcorns: -5 }).inviteeBonusAcorns).toBe(0);
    expect(parseReferralRules({ inviteeBonusAcorns: 2.5 }).inviteeBonusAcorns).toBe(0);
    expect(parseReferralRules({ inviteeBonusAcorns: 1_000_000 }).inviteeBonusAcorns).toBe(10_000);
    expect(parseReferralRules({ inviteeBonusAcorns: 25 }).inviteeBonusAcorns).toBe(25);
  });

  it('`uz` siz matn qabul qilinmaydi', () => {
    const rules = parseReferralRules({ shareText: { ru: 'привет' } });
    expect(rules.shareText).toEqual(DEFAULT_REFERRAL_RULES.shareText);
  });
});

describe('renderTemplate', () => {
  it("har tilda alohida to'ldiradi", () => {
    const rendered = renderTemplate(
      { uz: 'Havola: {link}', ru: 'Ссылка: {link}' },
      { link: 'https://falaqnashr.uz/i/ABC123' },
    );
    expect(rendered.uz).toBe('Havola: https://falaqnashr.uz/i/ABC123');
    expect(rendered.ru).toBe('Ссылка: https://falaqnashr.uz/i/ABC123');
  });

  it("noma'lum o'zgaruvchi o'z holicha qoladi", () => {
    expect(renderTemplate({ uz: '+{amount} · {nomalum}' }, { amount: 50 }).uz).toBe(
      '+50 · {nomalum}',
    );
  });
});

describe('renderTemplateByLocale', () => {
  it('har til o‘z qiymatini oladi', () => {
    const rendered = renderTemplateByLocale(
      { uz: '{month} SOVRINI', ru: 'ПРИЗ {month}' },
      (locale: ContentLocale) => ({ month: locale === 'ru' ? 'Октябрь' : 'Oktabr' }),
    );

    expect(rendered).toEqual({ uz: 'Oktabr SOVRINI', ru: 'ПРИЗ Октябрь' });
  });

  it('shablonda yo‘q til chiqmaydi', () => {
    const rendered = renderTemplateByLocale({ uz: '{n}' }, () => ({ n: 1 }));

    expect(Object.keys(rendered)).toEqual(['uz']);
  });
});
