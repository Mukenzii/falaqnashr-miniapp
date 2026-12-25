import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dublikat qurilma yozuvlarini bir martalik tozalash
 * (`PUSH-DUPLICATE-FIX.md` §5.5).
 *
 * Nega kerak: ilovadagi `deviceId` barqaror bo'lmagan paytda har
 * qayta o'rnatishda yangi qator yaratilgan va bitta telefonga
 * tegishli bir nechta yozuv to'planib qolgan. Yuborishda tokenlar
 * `Set` bilan takrorlanmaydi (§5.1), ya'ni **dublikat push
 * allaqachon yo'q**, lekin o'lik qatorlar bazada qolgan va har
 * yuborishda behuda o'qiladi.
 *
 * Uch qadam: (1) bir xil `(userId, fcmToken)` juftligidan eng
 * yangisi qoladi, (2) bitta token bir necha akkauntda qolgan
 * bo'lsa (telefonda akkaunt almashtirilgan) eng yangisidan
 * boshqalarining tokeni bo'shatiladi, (3) tokensiz va 90
 * kundan beri ko'rinmagan yozuv olib tashlanadi.
 *
 * Qaytarib bo'lmaydi (`down` bo'sh): o'chirilgan qurilma yozuvi —
 * faqat kesh, ilova keyingi kirishda uni qaytadan yaratadi. Shu
 * sababli migratsiya **xavfsiz**: foydalanuvchi ma'lumoti emas.
 */
export class CleanupDuplicateDevices1795300000000 implements MigrationInterface {
  name = 'CleanupDuplicateDevices1795300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Tenglikda `id` hal qiladi: faqat `updated_at` ga qarasak,
    // bir xil vaqtli ikki qator ikkalasi ham qolib ketardi.
    //
    // **Kaliti bor qator hech qachon o'chirilmaydi.** Qatorda
    // qurilmaning RSA ochiq kaliti bo'lishi mumkin va litsenziya
    // `deviceId` bo'yicha shunga tayanadi (`licensing.service`).
    // Eng yangi qator kalitsiz bo'lsa-yu, eskisi kalitli
    // bo'lsa, o'chirish foydalanuvchini yuklab olingan
    // kitobidan ayirardi. Shuning uchun yutqazgan qatorlardan
    // faqat **kalitsizlari** o'chiriladi, kalitlilarining esa
    // tokeni bo'shatiladi.
    const duplicates = await queryRunner.query(
      `
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY "userId", "fcmToken"
                 ORDER BY updated_at DESC, id DESC
               ) AS rn
          FROM devices
         WHERE "fcmToken" IS NOT NULL
      )
      DELETE FROM devices d
       USING ranked r
       WHERE d.id = r.id AND r.rn > 1 AND d."publicKey" IS NULL
      RETURNING 1
    `,
    );

    // Yutqazgan, lekin kaliti bor qatorlar: o'chirilmaydi,
    // tokeni bo'shatiladi — shunda bitta tokenga bitta qator
    // qoladi va litsenziya kaliti ham saqlanadi.
    await queryRunner.query(`
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY "userId", "fcmToken"
                 ORDER BY updated_at DESC, id DESC
               ) AS rn
          FROM devices
         WHERE "fcmToken" IS NOT NULL
      )
      UPDATE devices d
         SET "fcmToken" = NULL
        FROM ranked r
       WHERE d.id = r.id AND r.rn > 1
    `);

    // Akkauntlararo qolgan token: bitta telefonda akkaunt
    // almashtirilganda eski egasining qatori tokeni bilan
    // qolib ketgan. `POST /devices` buni endi o'zi tozalaydi
    // (§5.2), lekin faqat yangi ro'yxatdan o'tishda — eski
    // holat bazada turibdi va u yerda A ning bildirishnomasi
    // B ishlatayotgan telefonga tushardi.
    //
    // Qator **o'chirilmaydi**, faqat token bo'shatiladi:
    // qatorda boshqa foydalanuvchining RSA ochiq kaliti bor va
    // uning litsenziyasi shunga tayanadi.
    const crossAccount = await queryRunner.query(
      `
      WITH ranked AS (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY "fcmToken"
                 ORDER BY updated_at DESC, id DESC
               ) AS rn
          FROM devices
         WHERE "fcmToken" IS NOT NULL
      )
      UPDATE devices d
         SET "fcmToken" = NULL
        FROM ranked r
       WHERE d.id = r.id AND r.rn > 1
      RETURNING 1
    `,
    );

    // `lastSeenAt` to'ldirilmagan eski yozuvlar uchun — yaratilgan
    // vaqti. `NULL < now() - 90 days` hech qachon rost bo'lmaydi,
    // ya'ni ularsiz eng eski qatorlar aynan qolib ketardi.
    //
    // Kaliti bor qator bu yerda ham qoladi: 2-qadam tokenni
    // ataylab bo'shatgan edi, bu qadam esa o'sha qatorlarni
    // o'chirib, qilingan ishni bekor qilardi.
    const stale = await queryRunner.query(`
      DELETE FROM devices
       WHERE "fcmToken" IS NULL
         AND "publicKey" IS NULL
         AND COALESCE("lastSeenAt", created_at) < now() - INTERVAL '90 days'
      RETURNING 1
    `);

    console.log(
      `Qurilmalar tozalandi: ${count(duplicates)} ta dublikat, ` +
        `${count(crossAccount)} ta begona token bo'shatildi, ` +
        `${count(stale)} ta eski yozuv.`,
    );
  }

  public async down(): Promise<void> {
    // Tozalash qaytarilmaydi: o'chirilgani keshlangan qurilma
    // yozuvi, ilova uni keyingi kirishda qaytadan yaratadi.
  }
}

/** `RETURNING` natijasidagi qatorlar soni. */
function count(rows: unknown): number {
  return Array.isArray(rows) ? rows.length : 0;
}
