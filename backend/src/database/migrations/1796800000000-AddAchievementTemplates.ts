import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yutuq bildirishnomalari shablonlari (mobil feedback #9, #29.1, D9-6).
 *
 * Shu bosqichda bayram hodisalaridan bildirishnoma yasovchi skaner
 * ishga tushdi (`CelebrationNotifierService`), ya'ni sozlamadagi
 * shablonlar **birinchi marta haqiqatan yuboriladi**. Ularni
 * yuborishdan oldin tuzatish kerak edi:
 *
 * 1. **Olti yangi shablon** — `STREAK_MILESTONE`, `REWARD_UNLOCKED`,
 *    `REVIEW_APPROVED`, `STREAK_RESET`, `FREEZE_USED` (D9-6 dagi
 *    hodisalar) va `INVITE_ACCEPTED` (#29.1). Shablonsiz hodisa
 *    jimgina xabarsiz qolardi.
 * 2. **Beshtasi tuzatildi** — `GIFT_READY` matni `{streak}` ga
 *    tayanardi, u esa `payload` da yo'q (quti daraja ko'tarilganda
 *    ham beriladi); `LEVEL_UP` `{prev}` ga tayanardi, u birinchi
 *    darajada `null`; `LEADERBOARD_WIN` "Oy g'olibi" deb yozilgan,
 *    davr esa haftalik va yillik ham bo'ladi. Uchalasida ham
 *    topilmagan o'zgaruvchi matnda literal `{...}` bo'lib
 *    qoqilardi. Barchasi to'rt tilga to'ldirildi (#24).
 *
 * `seed-settings.ts` mavjud kalitni qayta yozmaydi
 * (`ON CONFLICT DO NOTHING`), shuning uchun staging va prodda
 * saqlangan hujjat shu yerda almashtiriladi.
 *
 * **Admin tahriri saqlanadi:** almashtirish `WHERE` da aynan eski
 * obyekt borligini talab qiladi, qo'shish esa shu `code` hali
 * yo'qligini. Ikkala obyekt ham `notification-templates.defaults.ts`
 * dan **generatsiya qilingan** (eskisi — git tarixidagi holatidan),
 * qo'lda ko'chirilmagan.
 *
 * `configVersion` oshirilmaydi: `notificationTemplates` dan
 * app-config'ga faqat `types` chiqadi, shablon matni serverda
 * qoladi.
 */
export class AddAchievementTemplates1796800000000 implements MigrationInterface {
  name = 'AddAchievementTemplates1796800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const template of CHANGED) {
      await replaceTemplate(queryRunner, template.old, template.new);
    }
    for (const template of ADDED) {
      await appendTemplate(queryRunner, template);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const template of ADDED) {
      await removeTemplate(queryRunner, template);
    }
    for (const template of CHANGED) {
      await replaceTemplate(queryRunner, template.new, template.old);
    }
  }
}

/** Faqat tegilmagan shablonni almashtiradi. */
async function replaceTemplate(queryRunner: QueryRunner, from: string, to: string): Promise<void> {
  await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{templates}', (
              SELECT jsonb_agg(CASE WHEN t = $1::jsonb THEN $2::jsonb ELSE t END)
                FROM jsonb_array_elements(value->'templates') t
            ))
      WHERE key = 'notificationTemplates'
        AND jsonb_typeof(value->'templates') = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value->'templates') t WHERE t = $1::jsonb
            )`,
    [from, to],
  );
}

/**
 * Shablonni oxiriga qo'shadi — shu `code` hali bo'lmasa.
 *
 * Shart `code` bo'yicha, obyekt bo'yicha emas: admin shablonni
 * allaqachon qo'lda qo'shgan bo'lsa, ikkinchi nusxa paydo
 * bo'lmasin (shablonlar `code` bo'yicha o'qiladi, dublikat esa
 * qaysi biri ishlashini tasodifga qoldirardi).
 */
async function appendTemplate(queryRunner: QueryRunner, template: string): Promise<void> {
  await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{templates}', (value->'templates') || $1::jsonb)
      WHERE key = 'notificationTemplates'
        AND jsonb_typeof(value->'templates') = 'array'
        AND NOT EXISTS (
              SELECT 1 FROM jsonb_array_elements(value->'templates') t
               WHERE t->>'code' = $1::jsonb->>'code'
            )`,
    [template],
  );
}

/** Tegilmagan nusxani olib tashlaydi (admin tahrirlagani qoladi). */
async function removeTemplate(queryRunner: QueryRunner, template: string): Promise<void> {
  await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{templates}', COALESCE((
              SELECT jsonb_agg(t) FROM jsonb_array_elements(value->'templates') t
               WHERE t <> $1::jsonb
            ), '[]'::jsonb))
      WHERE key = 'notificationTemplates'
        AND jsonb_typeof(value->'templates') = 'array'`,
    [template],
  );
}

/** Tuzatilgan shablonlar: eski holat → `defaults` dagi yangisi. */
const CHANGED: readonly { code: string; old: string; new: string }[] = [
  {
    code: 'GIFT_READY',
    old: '{"code":"GIFT_READY","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Sovg\'a qutisi tayyor!"},"body":{"uz":"{streak} kunlik seriya uchun sovg\'angizni oching"},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":null}',
    new: '{"code":"GIFT_READY","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Sovg\'a qutisi tayyor!","uz-Cyrl":"Совға қутиси тайёр!","ru":"Подарок готов!","en":"A gift box is waiting!"},"body":{"uz":"«{title}» ochilishini kutmoqda — “Yutuqlar” bo\'limiga o\'ting.","uz-Cyrl":"«{title}» очилишини кутмоқда — “Ютуқлар” бўлимига ўтинг.","ru":"«{title}» ждёт открытия — зайдите в раздел «Достижения».","en":"\\"{title}\\" is ready to open — go to the Achievements tab."},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":null}',
  },
  {
    code: 'LEVEL_UP',
    old: '{"code":"LEVEL_UP","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Yangi daraja: {level}!"},"body":{"uz":"{acorns} yong\'oq to\'pladingiz. {prev}dan {level}ga ko\'tarildingiz!"},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":null}',
    new: '{"code":"LEVEL_UP","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Yangi daraja: {level}!","uz-Cyrl":"Янги даража: {level}!","ru":"Новый уровень: {level}!","en":"New level: {level}!"},"body":{"uz":"{acorns} yong\'oq to\'pladingiz — endi siz {level}!","uz-Cyrl":"{acorns} ёнғоқ тўпладингиз — энди сиз {level}!","ru":"Вы собрали {acorns} орехов — теперь вы {level}!","en":"You\'ve collected {acorns} acorns — you are now {level}!"},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":null}',
  },
  {
    code: 'BADGE',
    old: '{"code":"BADGE","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Yangi nishon: «{badge}»"},"body":{"uz":"Tabriklaymiz! Nishonlaringizni “Yutuqlar” bo\'limida ko\'ring."},"eyebrow":null,"deepLink":"","imageSource":"BADGE_ICON","imageUrl":"","actions":[],"dailyLimit":null}',
    new: '{"code":"BADGE","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Yangi nishon: «{badge}»","uz-Cyrl":"Янги нишон: «{badge}»","ru":"Новый значок: «{badge}»","en":"New badge: \\"{badge}\\""},"body":{"uz":"Tabriklaymiz! Nishonlaringizni “Yutuqlar” bo\'limida ko\'ring.","uz-Cyrl":"Табриклаймиз! Нишонларингизни “Ютуқлар” бўлимида кўринг.","ru":"Поздравляем! Ваши значки — в разделе «Достижения».","en":"Congratulations! Find your badges in the Achievements tab."},"eyebrow":null,"deepLink":"","imageSource":"BADGE_ICON","imageUrl":"","actions":[],"dailyLimit":null}',
  },
  {
    code: 'LEADERBOARD_WIN',
    old: '{"code":"LEADERBOARD_WIN","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Oy g\'olibi — siz!"},"body":{"uz":"{period} reytingida {rank}-o\'rinni egalladingiz. Sovrinni oling!"},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":null}',
    new: '{"code":"LEADERBOARD_WIN","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Reyting g\'olibi — siz!","uz-Cyrl":"Рейтинг ғолиби — сиз!","ru":"Вы — победитель рейтинга!","en":"You won the leaderboard!"},"body":{"uz":"{period} reytingida {rank}-o\'rinni egalladingiz. Sovrinni oling!","uz-Cyrl":"{period} рейтингида {rank}-ўринни эгалладингиз. Совринни олинг!","ru":"{period} рейтинг: вы заняли {rank}-е место. Получите приз!","en":"{period} leaderboard: you finished #{rank}. Claim your prize!"},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":null}',
  },
  {
    code: 'INVITE_QUALIFIED',
    old: '{"code":"INVITE_QUALIFIED","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"{friend} qo\'shildi — +{amount} yong\'oq"},"body":{"uz":"Taklifingiz uchun rahmat! Yong\'oqlar hisobingizga qo\'shildi."},"eyebrow":null,"deepLink":"","imageSource":"AVATAR","imageUrl":"","actions":[],"dailyLimit":null}',
    new: '{"code":"INVITE_QUALIFIED","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"{friend} qo\'shildi — +{amount} yong\'oq","uz-Cyrl":"{friend} қўшилди — +{amount} ёнғоқ","ru":"{friend} — теперь с нами. +{amount} орехов","en":"{friend} joined — +{amount} acorns"},"body":{"uz":"Taklifingiz bilan qo\'shilgan do\'stingiz o\'qishni boshladi. Yong\'oqlar hisobingizga qo\'shildi.","uz-Cyrl":"Таклифингиз билан қўшилган дўстингиз ўқишни бошлади. Ёнғоқлар ҳисобингизга қўшилди.","ru":"Ваш друг по приглашению начал читать. Орехи зачислены на счёт.","en":"Your invited friend started reading. The acorns are in your balance."},"eyebrow":null,"deepLink":"","imageSource":"AVATAR","imageUrl":"","actions":[],"dailyLimit":null}',
  },
];

/** Yangi shablonlar — `notification-templates.defaults.ts` dan. */
const ADDED: readonly string[] = [
  '{"code":"STREAK_MILESTONE","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"{days} kunlik seriya!","uz-Cyrl":"{days} кунлик серия!","ru":"Серия {days} дней!","en":"{days}-day streak!"},"body":{"uz":"To\'xtamang — +{acorns} yong\'oq qo\'shildi.","uz-Cyrl":"Тўхтаманг — +{acorns} ёнғоқ қўшилди.","ru":"Не останавливайтесь — +{acorns} орехов.","en":"Keep it up — +{acorns} acorns."},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":null}',
  '{"code":"REWARD_UNLOCKED","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Yangi sovg\'a: «{title}»","uz-Cyrl":"Янги совға: «{title}»","ru":"Новая награда: «{title}»","en":"New reward: \\"{title}\\""},"body":{"uz":"Sovg\'angiz “Yutuqlar” bo\'limida kutib turadi.","uz-Cyrl":"Совғангиз “Ютуқлар” бўлимида кутиб туради.","ru":"Награда ждёт вас в разделе «Достижения».","en":"Your reward is waiting in the Achievements tab."},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":null}',
  '{"code":"REVIEW_APPROVED","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Sharhingiz tasdiqlandi","uz-Cyrl":"Шарҳингиз тасдиқланди","ru":"Ваш отзыв одобрен","en":"Your review was approved"},"body":{"uz":"Fikringiz uchun rahmat — +{acorns} yong\'oq.","uz-Cyrl":"Фикрингиз учун раҳмат — +{acorns} ёнғоқ.","ru":"Спасибо за отзыв — +{acorns} орехов.","en":"Thanks for your review — +{acorns} acorns."},"eyebrow":null,"deepLink":"falaq://book/{bookId}","imageSource":"BOOK_COVER","imageUrl":"","actions":[],"dailyLimit":null}',
  '{"code":"STREAK_RESET","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Seriya uzildi","uz-Cyrl":"Серия узилди","ru":"Серия прервалась","en":"Your streak ended"},"body":{"uz":"{previous} kunlik seriyangiz to\'xtadi. Eng yaxshi natijangiz — {best} kun. Bugun yangisini boshlang.","uz-Cyrl":"{previous} кунлик сериянгиз тўхтади. Энг яхши натижангиз — {best} кун. Бугун янгисини бошланг.","ru":"Серия из {previous} дней прервалась. Ваш рекорд — {best} дней. Начните новую сегодня.","en":"Your {previous}-day streak ended. Your best is {best} days. Start a new one today."},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":1}',
  '{"code":"FREEZE_USED","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"Muzlatish ishlatildi","uz-Cyrl":"Музлатиш ишлатилди","ru":"Использована заморозка","en":"Freeze used"},"body":{"uz":"Kecha o\'qimadingiz, lekin seriyangiz saqlandi — {streak} kun.","uz-Cyrl":"Кеча ўқимадингиз, лекин сериянгиз сақланди — {streak} кун.","ru":"Вчера вы не читали, но серия сохранилась — {streak} дней.","en":"You didn\'t read yesterday, but your streak is safe — {streak} days."},"eyebrow":null,"deepLink":"","imageSource":"NONE","imageUrl":"","actions":[],"dailyLimit":1}',
  '{"code":"INVITE_ACCEPTED","type":"ACHIEVEMENT","isActive":true,"title":{"uz":"{friend} taklifingizni qabul qildi","uz-Cyrl":"{friend} таклифингизни қабул қилди","ru":"Приглашение принято: {friend}","en":"{friend} accepted your invitation"},"body":{"uz":"Do\'stingiz o\'qishni boshlagach, yong\'oqlar hisobingizga qo\'shiladi.","uz-Cyrl":"Дўстингиз ўқишни бошлагач, ёнғоқлар ҳисобингизга қўшилади.","ru":"Как только друг начнёт читать, орехи поступят на ваш счёт.","en":"Once your friend starts reading, the acorns land in your balance."},"eyebrow":null,"deepLink":"","imageSource":"AVATAR","imageUrl":"","actions":[],"dailyLimit":10}',
];
