import { config as loadEnv } from 'dotenv';
import { ConfigService } from '@nestjs/config';
import configuration from '../config/configuration';
import {
  PaymeSubscribeClient,
  PaymeSubscribeError,
} from '../modules/payment/payme/subscribe/payme-subscribe.client';

/**
 * Payme Subscribe API sozlamasini tekshiradi — **pul harakatisiz**.
 *
 * Nega kerak: kassa id'si va kalit-parol to'g'ri ekanini bilishning
 * yagona ishonchli yo'li — Payme'ning o'ziga murojaat qilish. Buni
 * haqiqiy to'lov bilan sinash qimmat (test kabineti yoqilmagan
 * muhitda pul rostdan ketadi), shuning uchun skript faqat **o'qish**
 * metodlarini chaqiradi:
 *
 * - `cards.check` yaroqsiz token bilan — **kassa id'sini** tekshiradi;
 * - `receipts.check` mavjud bo'lmagan chek bilan — **kalitni**
 *   tekshiradi (bu metod kalit talab qiladi).
 *
 * Ikkisi ham hech narsa yaratmaydi va hech narsani o'zgartirmaydi.
 *
 *   npm run payme:check
 *
 * Skript ilovaning **haqiqiy klientini** ishlatadi, nafaqat xom
 * HTTP: shunda sozlama zanjiri (`.env` → Joi → `configuration` →
 * `PaymeSubscribeClient`) ham tekshirilgan bo'ladi.
 */
loadEnv();

/** Mavjud bo'lmagan, lekin shaklan to'g'ri chek id'si. */
const MISSING_RECEIPT_ID = '000000000000000000000000';

/** Payme xato kodlari — diagnostika uchun. */
const ACCESS_DENIED = -32504;

function clientFromEnv(): PaymeSubscribeClient {
  const values = configuration() as Record<string, any>;
  const get = (path: string): unknown =>
    path.split('.').reduce<any>((node, key) => (node == null ? undefined : node[key]), values);
  return new PaymeSubscribeClient({ get } as unknown as ConfigService);
}

/** Natija satri: ✓ yaxshi, ✗ muammo, · ma'lumot. */
function line(mark: '✓' | '✗' | '·', label: string, detail: string): void {
  console.log(`${mark} ${label.padEnd(26)} ${detail}`);
}

async function checkMerchantId(client: PaymeSubscribeClient): Promise<boolean> {
  try {
    await client.cardsCheck('yaroqsiz-token-tekshiruv');
    // Yaroqsiz token bilan muvaffaqiyat kutilmaydi, lekin kelsa ham
    // kassa id'si ishlayotgani aniq.
    line('✓', 'Kassa id (merchant_id)', 'qabul qilindi');
    return true;
  } catch (err) {
    if (!(err instanceof PaymeSubscribeError)) {
      line('✗', 'Kassa id (merchant_id)', `tekshirib bo'lmadi: ${describe(err)}`);
      return false;
    }
    if (err.code === ACCESS_DENIED) {
      line('✗', 'Kassa id (merchant_id)', `RAD ETILDI (${err.rawMessage}) — id yoki endpoint xato`);
      return false;
    }
    // Boshqa xato (masalan "token formati noto'g'ri") — id o'tgan.
    line('✓', 'Kassa id (merchant_id)', `qabul qilindi (token xatosi: ${err.rawMessage})`);
    return true;
  }
}

async function checkKey(client: PaymeSubscribeClient): Promise<boolean> {
  try {
    await client.receiptsCheck(MISSING_RECEIPT_ID);
    line('✓', 'Kalit-parol (Subscribe)', 'qabul qilindi');
    return true;
  } catch (err) {
    if (!(err instanceof PaymeSubscribeError)) {
      line('✗', 'Kalit-parol (Subscribe)', `tekshirib bo'lmadi: ${describe(err)}`);
      return false;
    }
    if (err.code === ACCESS_DENIED) {
      line('✗', 'Kalit-parol (Subscribe)', `RAD ETILDI (${err.rawMessage})`);
      return false;
    }
    // Chek topilmadi va shu kabi xatolar — kalit o'tgan.
    line('✓', 'Kalit-parol (Subscribe)', `qabul qilindi (chek xatosi: ${err.rawMessage})`);
    return true;
  }
}

function describe(err: unknown): string {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}

async function main(): Promise<void> {
  const client = clientFromEnv();
  const config = client.publicConfig;

  console.log('Payme Subscribe API — sozlama tekshiruvi (pul harakatisiz)\n');

  if (!config) {
    line('✗', 'Kassa id (merchant_id)', "berilmagan (PAYME_MERCHANT_ID bo'sh)");
    process.exit(1);
  }
  line('·', 'Endpoint', config.apiUrl);
  line('·', 'Kassa id', config.merchantId);
  const isProdKassa = !config.apiUrl.includes('test.paycom.uz');
  if (isProdKassa) {
    console.log(
      '\n  DIQQAT: bu HAQIQIY kassa. Bu skript pul harakati qilmaydi,\n' +
        '  lekin to`lov sinovlari haqiqiy kartadan haqiqiy pul yechadi.\n',
    );
  }

  // Tartib muhim: klient **hamma** chaqiruvga `id:kalit` yuboradi,
  // ya'ni kalitsiz holatda Payme'ga umuman chiqilmaydi. Shunda kassa
  // id'si haqida hech narsa deyish mumkin emas — uni "xato" deb
  // ko'rsatish chalg'itardi.
  if (!client.enabled) {
    line('·', 'Kassa id (merchant_id)', 'kalit kelmaguncha tekshirilmaydi');
    line('✗', 'Kalit-parol (Subscribe)', 'BERILMAGAN');
    console.log(
      [
        '',
        'Karta saqlash ham, to`lov ham o`chiq (503).',
        'Kalitni `.env` da `PAYME_KEY` yoki `PAYME_SUBSCRIBE_KEY` ga yozing,',
        'so`ng `pm2 reload` qilib shu buyruqni qaytadan ishga tushiring.',
      ].join('\n'),
    );
    process.exit(1);
  }

  const idOk = await checkMerchantId(client);
  const keyOk = await checkKey(client);

  const limit = (configuration() as any).payme.subscribe.maxChargeSom;
  line(
    limit ? '·' : '✗',
    'To`lov chegarasi',
    limit ? `${limit} so'm (sinov tasmasi)` : 'YO`Q — har qanday summa to`lanadi',
  );

  console.log('');
  if (idOk && keyOk) {
    console.log('Sozlama to`g`ri: Subscribe API ishlashga tayyor.');
    process.exit(0);
  }
  console.log('Sozlamada muammo bor — yuqoridagi ✗ qatorlarga qarang.');
  process.exit(1);
}

main().catch((error) => {
  console.error('Tekshiruv bajarilmadi:', describe(error));
  process.exit(1);
});
