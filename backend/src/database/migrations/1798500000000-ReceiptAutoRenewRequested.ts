import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `payme_receipts.autoRenewRequested` — to'lov bilan birga
 * avtomatik yangilash ham so'ralganini belgilaydi (mobil taklifi
 * 2026-11-07 §2a).
 *
 * Niyat **chekda** saqlanadi, chunki buyurtmani faollashtirish
 * so'rovdan keyin ham bo'lishi mumkin: `receipts.pay` javobi
 * yo'qolsa yoki foydalanuvchi ekrandan chiqib ketsa, chekni fon
 * ishi (`settleByReceiptId`) yakunlaydi. Niyat so'rov doirasida
 * qolsa, aynan shu holatda bayroq qo'yilmasdan qolardi.
 *
 * Eski cheklarda `false` — ular yaratilganda bunday so'rov
 * mavjud emas edi va bayroqni **keyin** qo'yish xavfli bo'lardi:
 * ustun qo'shilgan paytda yurib turgan chek to'langanda
 * foydalanuvchi so'ramagan avto-yangilash yoqilib qolardi.
 */
export class ReceiptAutoRenewRequested1798500000000 implements MigrationInterface {
  name = 'ReceiptAutoRenewRequested1798500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE payme_receipts
         ADD COLUMN IF NOT EXISTS "autoRenewRequested" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE payme_receipts DROP COLUMN IF EXISTS "autoRenewRequested"`,
    );
  }
}
