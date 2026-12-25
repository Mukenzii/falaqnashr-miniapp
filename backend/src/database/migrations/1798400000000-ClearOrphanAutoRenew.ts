import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kartasi yo'q `autoRenew = true` qatorlarini tozalaydi.
 *
 * `ClearLegacyAutoRenew1798200000000` faqat `renewCardId IS NULL`
 * holatini oldi. Lekin xavfli holat yana bir ko'rinishda bo'ladi:
 * `renewCardId` **o'chirilgan** kartaga ishora qiladi. Bu
 * 2026-11-06 qarorigacha oddiy yo'l edi — foydalanuvchi uzaytirish
 * kartasini o'chirsa, bayroq obuna tugash kunigacha `true` bo'lib
 * turardi.
 *
 * Nega shunchaki qoldirib bo'lmaydi: `moveAutoRenewCard` endi faqat
 * **jonli** kartaga ishora qiluvchi tanlovni ko'chiradi, ya'ni yangi
 * kod bu qatorlarni qurollantirmaydi. Lekin ular skanerning
 * `findAutoRenewWithoutCard` yo'liga tushib, egasiga "obuna
 * yangilanmadi, avtomatik yangilash o'chirildi" xabarini yuboradi —
 * holbuki odam kartani o'zi o'chirgan va buni allaqachon biladi.
 * Ilova esa `GET /subscriptions/me` da switch'ni "yoqilgan" deb
 * ko'rsatib turadi (mobil hisoboti 2026-11-06 §3.2).
 *
 * Shart ikkala ko'rinishni ham oladi: karta `NULL`, o'chirilgan yoki
 * umuman yo'q. Rostdan yoqilgan va jonli kartasi bor obunaga
 * tegilmaydi.
 *
 * `down()` **bo'sh**: qaysi qatorda bayroq bo'lganini tiklash mumkin
 * emas va kerak emas — kartasiz bayroq ishlamaydigan holat.
 */
export class ClearOrphanAutoRenew1798400000000 implements MigrationInterface {
  name = 'ClearOrphanAutoRenew1798400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const result = await queryRunner.query(
      `UPDATE user_subscriptions s
          SET "autoRenew" = false, "renewAttempts" = 0, "renewCardId" = NULL
        WHERE s."autoRenew" = true
          AND NOT EXISTS (
                SELECT 1 FROM payme_cards c
                 WHERE c.id = s."renewCardId"
                   AND c.deleted_at IS NULL
              )`,
    );
    const cleared = Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
    if (cleared > 0) {
      console.log(`ClearOrphanAutoRenew: ${cleared} qatorda kartasiz bayroq tozalandi`);
    }
  }

  public async down(): Promise<void> {
    // Ataylab bo'sh — yuqoridagi izohga qarang.
  }
}
