import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';

/**
 * DI grafini tekshiradi: ilova umuman ko'tariladimi.
 *
 * Nega alohida skript: modul `imports` ida servis yetishmasligini
 * unit testlar **umuman ko'rmaydi** — ular service'ni qo'lda
 * `new` qiladi va Nest konteyneri ishga tushmaydi. Natijada
 * "Nest can't resolve dependencies" xatosi faqat deploydan
 * keyin, ilovani ishga tushirganda bilinadi.
 *
 * Jest testi qilib bo'lmadi: `jose` (Apple/Google ID token
 * tekshiruvi) faqat ESM va jest uni o'qiy olmaydi. `ts-node`
 * esa muammosiz ishlaydi.
 *
 * `npm run smoke:boot` — bazaga va Redis'ga ulanadi, hech narsa
 * yozmaydi. Yangi modul qo'shganda yoki servis inject qilganda
 * shuni ishga tushiring.
 */
async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  await app.init();
  await app.close();
  console.log('Ilova ko‘tarildi — DI grafi butun.');
  // `exit` majburiy: BullMQ worker'lari va Redis ulanishi
  // `close()` dan keyin ham event loop'ni ushlab turadi va
  // skript tugamay qolardi.
  process.exit(0);
}

main().catch((error) => {
  console.error('Ilova ko‘tarilmadi:', error instanceof Error ? error.message : error);
  process.exit(1);
});
