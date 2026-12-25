import { LocalizedText } from '@common/localization';

/**
 * Bayram matnlari, modal navbati va maskot
 * (`gamification-core.md` §9).
 *
 * Kalit app-config'da **uchga** bo'linadi
 * (`app-config.projection.ts` → `textsBlock`):
 * `events` → `texts.celebrations`, `modalOrder` → `texts.modalOrder`,
 * `mascot` → alohida yuqori darajadagi blok.
 *
 * Matndagi `{x}` o'zgaruvchilarini **ilova** almashtiradi; server
 * celebration payload'ida faqat qiymatlarni beradi (BACKEND_API
 * §3.10). Shuning uchun har bir tilda o'zgaruvchilar to'plami bir
 * xil bo'lishi shart — aks holda ruscha matnda `{streak}` qoqilib
 * qolardi.
 */

interface CelebrationText {
  readonly title: LocalizedText;
  readonly subtitle?: LocalizedText;
  readonly body?: LocalizedText;
  readonly bodyGoalDone?: LocalizedText;
  readonly titleWeek?: LocalizedText;
  readonly titleYear?: LocalizedText;
  readonly titlePlace?: LocalizedText;
  readonly bodyPlace?: LocalizedText;
}

export interface CelebrationsSettings {
  readonly events: Readonly<Record<string, CelebrationText>>;
  readonly modalOrder: readonly string[];
  readonly mascot: { readonly sleepyAfterTime: string };
}

export const CELEBRATIONS_DEFAULT: CelebrationsSettings = {
  events: {
    GOAL_REACHED: {
      title: {
        uz: 'Kunlik maqsad bajarildi!',
        'uz-Cyrl': 'Кунлик мақсад бажарилди!',
        ru: 'Дневная цель выполнена!',
        en: 'Daily goal reached!',
      },
      body: {
        uz: "Bugun {minutes} daqiqa o'qidingiz. Seriyangiz {streak} kunga yetdi — ofarin, {name}!",
        'uz-Cyrl':
          'Бугун {minutes} дақиқа ўқидингиз. Сериянгиз {streak} кунга етди — офарин, {name}!',
        ru: 'Сегодня вы читали {minutes} мин. Ваша серия — {streak} дн. Браво, {name}!',
        en: 'You read {minutes} minutes today. Your streak is now {streak} days — well done, {name}!',
      },
    },
    LEVEL_UP: {
      title: { uz: 'YANGI DARAJA', 'uz-Cyrl': 'ЯНГИ ДАРАЖА', ru: 'НОВЫЙ УРОВЕНЬ', en: 'NEW LEVEL' },
      body: {
        uz: "{acorns} yong'oq to'pladingiz. {prev}dan {level}ga ko'tarildingiz!",
        'uz-Cyrl': '{acorns} ёнғоқ тўпладингиз. {prev}дан {level}га кўтарилдингиз!',
        ru: 'Вы собрали {acorns} орешков и поднялись с уровня {prev} до {level}!',
        en: "You've collected {acorns} acorns and moved up from {prev} to {level}!",
      },
    },
    BADGE_UNLOCKED: {
      title: { uz: 'YANGI NISHON', 'uz-Cyrl': 'ЯНГИ НИШОН', ru: 'НОВЫЙ ЗНАЧОК', en: 'NEW BADGE' },
      body: {
        uz: "O'quvchilarning atigi {rarity}% ida bor.",
        'uz-Cyrl': 'Ўқувчиларнинг атиги {rarity}% ида бор.',
        ru: 'Есть лишь у {rarity}% читателей.',
        en: 'Only {rarity}% of readers have it.',
      },
    },
    BOOK_FINISHED: {
      title: {
        uz: 'KITOB TUGATILDI',
        'uz-Cyrl': 'КИТОБ ТУГАТИЛДИ',
        ru: 'КНИГА ПРОЧИТАНА',
        en: 'BOOK FINISHED',
      },
      subtitle: {
        uz: 'Tabriklaymiz, {name}!',
        'uz-Cyrl': 'Табриклаймиз, {name}!',
        ru: 'Поздравляем, {name}!',
        en: 'Congratulations, {name}!',
      },
      body: {
        uz: 'Bu yil tugatgan {n}-kitobingiz. {pages} bet · {days} kun.',
        'uz-Cyrl': 'Бу йил тугатган {n}-китобингиз. {pages} бет · {days} кун.',
        ru: 'Ваша {n}-я книга в этом году. {pages} стр. · {days} дн.',
        en: 'Your book #{n} this year. {pages} pages · {days} days.',
      },
    },
    SESSION_END: {
      title: {
        uz: "Zo'r o'qidingiz!",
        'uz-Cyrl': 'Зўр ўқидингиз!',
        ru: 'Отличное чтение!',
        en: 'Great reading!',
      },
      body: {
        uz: "Bugungi maqsadga atigi {left} daqiqa qoldi. Yana bir bet o'qiysizmi?",
        'uz-Cyrl': 'Бугунги мақсадга атиги {left} дақиқа қолди. Яна бир бет ўқийсизми?',
        ru: 'До цели на сегодня осталось всего {left} мин. Прочитаете ещё страницу?',
        en: "Only {left} min left to today's goal. Read one more page?",
      },
      bodyGoalDone: {
        uz: 'Bugungi maqsad bajarildi! Ertaga ham shu ruhda davom eting.',
        'uz-Cyrl': 'Бугунги мақсад бажарилди! Эртага ҳам шу руҳда давом этинг.',
        ru: 'Цель на сегодня выполнена! Продолжайте в том же духе завтра.',
        en: "Today's goal is done! Keep it up tomorrow.",
      },
    },
    LEADERBOARD_WIN: {
      title: {
        uz: "Oy g'olibi — siz!",
        'uz-Cyrl': 'Ой ғолиби — сиз!',
        ru: 'Победитель месяца — вы!',
        en: 'Winner of the month — you!',
      },
      titleWeek: {
        uz: "Hafta g'olibi — siz!",
        'uz-Cyrl': 'Ҳафта ғолиби — сиз!',
        ru: 'Победитель недели — вы!',
        en: 'Winner of the week — you!',
      },
      titleYear: {
        uz: 'Yil kitobxoni — siz!',
        'uz-Cyrl': 'Йил китобхони — сиз!',
        ru: 'Читатель года — вы!',
        en: 'Reader of the year — you!',
      },
      titlePlace: {
        uz: "{rank}-o'rin — tabriklaymiz!",
        'uz-Cyrl': '{rank}-ўрин — табриклаймиз!',
        ru: '{rank}-е место — поздравляем!',
        en: 'Place {rank} — congratulations!',
      },
      body: {
        uz: "{points} yong'oq bilan {participants} kitobxon orasida birinchi bo'ldingiz. Tabriklaymiz, {name}!",
        'uz-Cyrl':
          '{points} ёнғоқ билан {participants} китобхон орасида биринчи бўлдингиз. Табриклаймиз, {name}!',
        ru: 'С {points} орешками вы стали первым среди {participants} читателей. Поздравляем, {name}!',
        en: 'With {points} acorns you came first among {participants} readers. Congratulations, {name}!',
      },
      bodyPlace: {
        uz: "{points} yong'oq bilan {participants} kitobxon orasida {rank}-o'rinni egalladingiz. Tabriklaymiz, {name}!",
        'uz-Cyrl':
          '{points} ёнғоқ билан {participants} китобхон орасида {rank}-ўринни эгалладингиз. Табриклаймиз, {name}!',
        ru: 'С {points} орешками вы заняли {rank}-е место среди {participants} читателей. Поздравляем, {name}!',
        en: 'With {points} acorns you took place {rank} among {participants} readers. Congratulations, {name}!',
      },
    },
    GIFT_OPENED: {
      title: { uz: 'SIZ YUTDINGIZ', 'uz-Cyrl': 'СИЗ ЮТДИНГИЗ', ru: 'ВЫ ВЫИГРАЛИ', en: 'YOU WON' },
    },
  },

  /**
   * Modal oynalar ketma-ketligi (D6) — ilovadagi tartib.
   * `BOOK_FINISHED` bu navbatda emas (o'z ekrani bor),
   * `SESSION_END` va `GIFT_OPENED` esa modal emas.
   */
  modalOrder: ['GOAL_REACHED', 'BADGE_UNLOCKED', 'LEVEL_UP', 'LEADERBOARD_WIN'],

  mascot: { sleepyAfterTime: '20:00' },
};
