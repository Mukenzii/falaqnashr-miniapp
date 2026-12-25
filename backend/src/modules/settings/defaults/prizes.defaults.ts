/**
 * `prizes` — sovrin jadvallari (`docs/v2/v2-api/social.md` §5).
 *
 * Hujjat **joriy shablon**: har yangi davrga avtomatik
 * qo'llanadi, oylik nusxalash yo'q (qaror §4.3). Sarlavhadagi
 * `{month}` / `{year}` ni backend render qiladi.
 *
 * Uchta jadval yoqilgan: global·oy, global·yil va
 * do'stlar·hafta. Do'stlar jadvali **admin tasdig'isiz**
 * (`requiresReview: false`) — har do'stlar guruhining o'z
 * chempioni bor va ularni qo'lda ko'rib chiqib bo'lmaydi.
 *
 * `PROMO_CODE` turidagi sovrinlar **yo'q**: ilova checkout'da
 * `subscribe.amount` ni ko'rsatmaguncha ular berilmaydi
 * (BACKEND_API §3.11, 2026-10-20 qarori).
 *
 * **Yillik jadval har yili qo'lda yangilanadi.** Sarlavhadagi
 * `{year}` o'z-o'zidan to'ldiriladi, nishon va ramka kodlari esa
 * (`ALLOMA_2026`, `FRAME_ALLOMA_2026`) katalogdagi aniq
 * yozuvlarga ishora qiladi — shuning uchun bosqich sarlavhasida
 * ham yil **so'zma-so'z** yozilgan: aks holda 2027-yilda ilova
 * "Alloma 2027" deb va'da qilib, g'olibga 2026 nishonini
 * berardi. Yangi yil uchun avval katalogga nishon va ramka
 * qo'shiladi, keyin shu jadval yangilanadi.
 */
export const PRIZES_DEFAULT = {
  tables: [
    {
      scope: 'GLOBAL',
      period: 'MONTH',
      isEnabled: true,
      title: { uz: 'Oylik musobaqa · {month}' },
      subtitle: { uz: 'Har oy 1-sanada yangidan boshlanadi' },
      requiresReview: true,
      reviewDeadlineDays: 3,
      tiers: [
        {
          rankFrom: 1,
          rankTo: 1,
          kind: 'GOLD',
          title: { uz: '1 yillik Gold obuna' },
          subtitle: { uz: "+ imzoli kitoblar to'plami (uyga yetkazib beriladi)" },
          rewards: [
            { type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: 365 },
            {
              type: 'PHYSICAL_ITEM',
              title: { uz: "Imzoli kitoblar to'plami" },
              quantity: 1,
              requiresAddress: true,
            },
          ],
        },
        {
          rankFrom: 2,
          rankTo: 2,
          kind: 'GOLD',
          title: { uz: '3 oylik Gold obuna' },
          subtitle: { uz: '+ «Oy kumushi» nishoni' },
          rewards: [
            { type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: 90 },
            { type: 'BADGE', badgeCode: 'MONTH_SILVER' },
          ],
        },
        {
          rankFrom: 3,
          rankTo: 3,
          kind: 'GOLD',
          title: { uz: '1 oylik Gold obuna' },
          subtitle: { uz: '+ «Oy bronzasi» nishoni' },
          rewards: [
            { type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: 30 },
            { type: 'BADGE', badgeCode: 'MONTH_BRONZE' },
          ],
        },
        {
          rankFrom: 4,
          rankTo: 10,
          kind: 'ACORNS',
          title: { uz: "1 000 bonus yong'oq" },
          subtitle: { uz: '+ «Top 10» profil ramkasi' },
          rewards: [
            { type: 'ACORN_BONUS', amount: 1000 },
            { type: 'PROFILE_FRAME', frameId: 'FRAME_TOP10' },
          ],
        },
      ],
    },
    {
      scope: 'GLOBAL',
      period: 'YEAR',
      isEnabled: true,
      title: { uz: 'Yillik · «Yil kitobxoni {year}»' },
      subtitle: { uz: "G'oliblar 1-yanvarda e'lon qilinadi" },
      requiresReview: true,
      reviewDeadlineDays: 3,
      tiers: [
        {
          rankFrom: 1,
          rankTo: 1,
          kind: 'MEETING',
          title: { uz: "Muallif bilan uchrashuv, 1 yillik Gold, nashriyot kitoblari to'plami" },
          subtitle: null,
          rewards: [
            {
              type: 'PHYSICAL_ITEM',
              title: { uz: 'Muallif bilan uchrashuv' },
              quantity: 1,
              requiresAddress: false,
            },
            { type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: 365 },
            {
              type: 'PHYSICAL_ITEM',
              title: { uz: "Nashriyot kitoblari to'plami" },
              quantity: 1,
              requiresAddress: true,
            },
          ],
        },
        {
          rankFrom: 2,
          rankTo: 3,
          kind: 'GOLD',
          title: { uz: '6 oylik Gold + imzoli kitob' },
          subtitle: null,
          rewards: [
            { type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: 180 },
            {
              type: 'PHYSICAL_ITEM',
              title: { uz: 'Imzoli kitob' },
              quantity: 1,
              requiresAddress: true,
            },
          ],
        },
        {
          topN: 100,
          kind: 'BADGE',
          title: { uz: 'Maxsus «Alloma 2026» nishoni va ramka' },
          subtitle: null,
          rewards: [
            { type: 'BADGE', badgeCode: 'ALLOMA_2026' },
            { type: 'PROFILE_FRAME', frameId: 'FRAME_ALLOMA_2026' },
          ],
        },
      ],
    },
    {
      scope: 'FRIENDS',
      period: 'WEEK',
      isEnabled: true,
      title: { uz: "Haftalik · Do'stlar chempioni" },
      subtitle: { uz: 'Har dushanba 03:00 da yangidan boshlanadi' },
      requiresReview: false,
      reviewDeadlineDays: 3,
      autoAward: { minParticipants: 3, minPoints: 50, minMinutes: 10 },
      tiers: [
        {
          rankFrom: 1,
          rankTo: 1,
          kind: 'BADGE',
          title: { uz: "«Do'stlar chempioni» nishoni" },
          subtitle: null,
          rewards: [{ type: 'BADGE', badgeCode: 'FRIENDS_CHAMPION' }],
        },
      ],
    },
  ],
};
