import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationTemplateService } from '@modules/notifications/notification-template.service';
import { CelebrationType } from './celebration.enum';
import { TEMPLATE_BY_CELEBRATION, celebrationVars } from './celebration-notification';

/**
 * Bitta yurishda ko'pi bilan shuncha hodisa.
 *
 * Bu **cheklov emas, bo'lak**: olinmagan qatorlar `notified_at IS
 * NULL` bo'lib qoladi va keyingi yurishda davom etadi.
 */
const BATCH_SIZE = 200;

/** Bir vaqtda shuncha yuborish — har biri ~6 so'rov va bitta HTTP. */
const SEND_CONCURRENCY = 10;

/**
 * Shuncha soatdan oshgan hodisa uchun bildirishnoma yuborilmaydi.
 *
 * Nega kerak: ishchi (deploy yoki Redis uzilishi tufayli) yarim kun
 * turmay qolsa, qaytganda to'plangan hamma yutuq birdan push bo'lib
 * ketardi — foydalanuvchi uchun bu shovqin, mazmuni esa allaqachon
 * eskirgan. Eski qatorlar yuborilmasdan "yuborilgan" deb
 * belgilanadi, ya'ni outbox o'sib ketmaydi.
 */
const MAX_AGE_HOURS = 24;

interface PendingRow {
  id: string;
  user_id: string;
  type: CelebrationType;
  payload: Record<string, unknown>;
}

/**
 * Bayram hodisalaridan bildirishnoma yasovchi skaner
 * (mobil feedback #9, #29.1, D9-6).
 *
 * Ilgari bu umuman yo'q edi: nishon ochilar, daraja ko'tarilar,
 * sovg'a tayyor bo'lar — `notifications` jadvali esa bo'sh qolardi.
 * `BADGE`, `LEVEL_UP`, `GIFT_READY`, `LEADERBOARD_WIN`,
 * `INVITE_QUALIFIED` shablonlari sozlamada **bor edi, lekin ularni
 * hech kim yubormasdi**.
 *
 * Nega markazlashgan skaner, har chaqiruv joyida `send()` emas:
 * hodisa 14 xil joyda, hammasi **tranzaksiya ichida** yoziladi.
 * O'sha yerda yuborish uch narsani buzardi — rollback bo'lsa
 * bo'lmagan yutuq haqida push ketardi, FCM kechikishi o'qish
 * heartbeat'ini sekinlashtirardi, va har yangi chaqiruv joyi
 * bildirishnomani qo'shishni **yana esdan chiqarishi** mumkin edi
 * (#9 aynan shunday paydo bo'lgan). Endi manba bitta:
 * `celebrations` qatori bor — demak bildirishnoma ham bo'ladi.
 *
 * Takrorlanmaslik ikki qatlamda: hodisaning o'zi `idempotencyKey`
 * bilan bir marta yoziladi, qator esa yuborishdan **oldin**
 * band qilinadi (`notified_at = now()`). Ya'ni ikki ishchi parallel
 * ishga tushsa ham bitta push ketadi. Narxi: band qilgandan keyin
 * jarayon yiqilsa o'sha bildirishnoma yo'qoladi — yutuq uchun bu
 * ikki marta push yuborishdan afzal.
 */
@Injectable()
export class CelebrationNotifierService {
  private readonly logger = new Logger(CelebrationNotifierService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly templates: NotificationTemplateService,
  ) {}

  async scan(
    now = new Date(),
  ): Promise<{ claimed: number; sent: number; expired: number; deferred: number }> {
    const cutoff = new Date(now.getTime() - MAX_AGE_HOURS * 60 * 60 * 1000);

    const expired = await this.expire(cutoff, now);
    const rows = await this.claim(cutoff, now);
    const { sent, deferredIds } = await this.sendAll(rows);

    if (rows.length > 0 || expired > 0) {
      this.logger.log(
        `Yutuq bildirishnomalari: ${rows.length} olindi, ${sent} yuborildi` +
          (deferredIds.length > 0 ? `, ${deferredIds.length} kechiktirildi` : '') +
          (expired > 0 ? `, ${expired} eskirgan` : '') +
          (rows.length === BATCH_SIZE ? ' — qolgani keyingi yurishda' : ''),
      );
    }
    return { claimed: rows.length, sent, expired, deferred: deferredIds.length };
  }

  /**
   * Eskirgan qatorlarni yubormasdan yopadi.
   *
   * Chegara `claim` dagisi bilan **bir xil** bo'lishi shart: aks
   * holda ikki shart orasiga tushgan qator na yuborilar, na
   * yopilardi.
   */
  private async expire(cutoff: Date, now: Date): Promise<number> {
    const result = await this.dataSource.query(
      `UPDATE celebrations SET notified_at = $1::timestamptz
        WHERE notified_at IS NULL AND created_at <= $2::timestamptz`,
      [now, cutoff],
    );
    return rowCount(result);
  }

  /**
   * Qatorlarni **yuborishdan oldin** band qiladi.
   *
   * `FOR UPDATE SKIP LOCKED` — parallel yurish bir xil qatorni
   * ikkinchi marta olmasin (reload paytida ikki jarayon bir
   * necha sekund birga ishlaydi).
   */
  private async claim(cutoff: Date, now: Date): Promise<PendingRow[]> {
    // **`[rows, affected]` deb o'qiladi**, `rows` deb emas: TypeORM
    // `UPDATE` uchun ikki elementli massiv qaytaradi va `RETURNING`
    // buni o'zgartirmaydi (`PostgresQueryRunner`: `raw.command`
    // baribir `UPDATE`). To'g'ridan-to'g'ri o'qilsa har yurishda
    // `length === 2` bo'lar, ikkita "qator" shablonsiz o'tib
    // ketar — ya'ni **hech qanday bildirishnoma yuborilmas**, qator
    // esa allaqachon band qilingani uchun abadiy yo'qolardi.
    const [rows] = await this.dataSource.query(
      `UPDATE celebrations SET notified_at = $1::timestamptz
        WHERE id IN (
          SELECT id FROM celebrations
           WHERE notified_at IS NULL AND created_at > $2::timestamptz
           ORDER BY created_at
           LIMIT $3::int
           FOR UPDATE SKIP LOCKED
        )
      RETURNING id, user_id, type, payload`,
      [now, cutoff, BATCH_SIZE],
    );
    return rows as PendingRow[];
  }

  /**
   * Band qilishni bekor qiladi — shablon vaqtincha yo'q bo'lsa.
   *
   * Qator yuborishdan oldin band qilinadi, ya'ni `UNKNOWN_CODE` va
   * `INACTIVE` da u **behuda yoqilib ketardi**: ilova migratsiyadan
   * oldin ko'tarilsa yoki admin shablonni bir soatga o'chirib
   * qo'ysa, o'sha oynadagi hamma yutuq jimgina xabarsiz qolar va
   * shablon qaytganda ham tiklanmasdi. Qaytarilgan qator keyingi
   * yurishda qayta olinadi; abadiy aylanmaydi, chunki
   * `MAX_AGE_HOURS` baribir uni yopadi.
   *
   * `OPTED_OUT` va `DAILY_LIMIT` esa haqiqatan tugal: foydalanuvchi
   * o'zi o'chirgan yoki chegara to'lgan, qayta urinish ularni
   * o'zgartirmaydi.
   */
  private async release(ids: readonly string[]): Promise<void> {
    if (!ids.length) {
      return;
    }
    await this.dataSource.query(
      `UPDATE celebrations SET notified_at = NULL WHERE id = ANY($1::uuid[])`,
      [ids],
    );
  }

  /** Yuborishlar cheklangan parallellik bilan. */
  private async sendAll(rows: readonly PendingRow[]): Promise<SendSummary> {
    const summary: SendSummary = { sent: 0, deferredIds: [], missingCodes: new Set<string>() };
    for (let start = 0; start < rows.length; start += SEND_CONCURRENCY) {
      const batch = rows.slice(start, start + SEND_CONCURRENCY);
      await Promise.all(batch.map((row) => this.sendOne(row, summary)));
    }
    await this.release(summary.deferredIds);
    for (const code of summary.missingCodes) {
      // Bitta yurishda bitta satr: shablon umuman yo'q bo'lsa
      // har bir qator uchun yozilsa jurnal to'lib ketardi.
      this.logger.warn(
        `\`${code}\` shabloni sozlamada yo'q yoki o'chiq — keyinroq urinib ko'riladi.`,
      );
    }
    return summary;
  }

  private async sendOne(row: PendingRow, summary: SendSummary): Promise<void> {
    const code = TEMPLATE_BY_CELEBRATION[row.type];
    if (!code) {
      // Bu yerga tushmasligi kerak (`emit` bunday turni darhol
      // yopadi), lekin xarita o'zgarganda eski qatorlar qolishi
      // mumkin — jimgina o'tib ketiladi.
      return;
    }
    const vars = celebrationVars(row.type, row.payload ?? {});
    const result = await this.templates.send(code, row.user_id, vars);
    if (result.sent) {
      summary.sent += 1;
      return;
    }
    if (result.reason === 'UNKNOWN_CODE' || result.reason === 'INACTIVE') {
      summary.deferredIds.push(row.id);
      summary.missingCodes.add(code);
    }
  }
}

interface SendSummary {
  sent: number;
  /** Shabloni vaqtincha yo'q — band qilish bekor qilinadi. */
  deferredIds: string[];
  missingCodes: Set<string>;
}

/** `UPDATE` natijasidan o'zgargan qatorlar soni. */
function rowCount(result: unknown): number {
  // TypeORM `query()` `UPDATE` uchun `[rows, affected]` qaytaradi.
  if (Array.isArray(result) && typeof result[1] === 'number') {
    return result[1];
  }
  return 0;
}
