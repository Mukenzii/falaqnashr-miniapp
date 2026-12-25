import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Repository } from 'typeorm';
import { Celebration } from './celebration.entity';
import { TEMPLATE_BY_CELEBRATION } from './celebration-notification';
import {
  CELEBRATION_DISPLAY,
  CelebrationDisplay,
  CelebrationType,
  DEFAULT_MODAL_ORDER,
} from './celebration.enum';

/**
 * Ilovaga chiqadigan ko'rinish (§3.10).
 *
 * Loyihada serializatsiya qatlami yo'q, shuning uchun entity
 * to'g'ridan-to'g'ri qaytarilmaydi: `userId` va `idempotencyKey`
 * ichki maydonlar va javobga tushmasligi kerak.
 */
export interface CelebrationView {
  id: string;
  type: CelebrationType;
  display: CelebrationDisplay;
  payload: Record<string, unknown>;
  priority: number;
  createdAt: Date;
}

export function toCelebrationView(row: Celebration): CelebrationView {
  return {
    id: row.id,
    type: row.type,
    display: row.display,
    payload: row.payload,
    priority: row.priority,
    createdAt: row.createdAt,
  };
}

/** Yaroqli UUID shakli — `ack` da yaroqsiz id larni filtrlash uchun. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Bir javobda qaytariladigan ko'rsatilmagan hodisalar chegarasi. */
const MAX_PENDING = 50;

/** Bitta bayram hodisasini yozish so'rovi. */
export interface EmitCelebration {
  userId: string;
  type: CelebrationType;
  /**
   * Takrorlanmas kalit, masalan `GOAL:{userId}:{dayKey}`.
   *
   * Hodisa bir marta ko'rsatilishi kerak: parallel heartbeat'lar
   * bir vaqtda maqsadni "birinchi marta bajarilgan" deb ko'rsa,
   * foydalanuvchi ikkita bir xil oynani ko'rardi.
   */
  idempotencyKey: string;
  payload?: Record<string, unknown>;
}

@Injectable()
export class CelebrationsService {
  constructor(
    @InjectRepository(Celebration)
    private readonly repo: Repository<Celebration>,
  ) {}

  /**
   * Hodisani yozadi; kalit band bo'lsa hech narsa qilmaydi.
   *
   * `null` qaytsa hodisa allaqachon mavjud — chaqiruvchi uni
   * javobga qo'shmaydi, ya'ni ikki marta ko'rsatilmaydi.
   */
  async emit(em: EntityManager, input: EmitCelebration): Promise<Celebration | null> {
    const inserted = await em
      .createQueryBuilder()
      .insert()
      .into(Celebration)
      .values({
        userId: input.userId,
        type: input.type,
        display: CELEBRATION_DISPLAY[input.type],
        priority: modalPriority(input.type),
        idempotencyKey: input.idempotencyKey,
        payload: (input.payload ?? {}) as never,
        // Outbox belgisi (#9, D9-6): bildirishnoma kerak bo'lgan
        // turlar `NULL` bilan qoladi va skaner ularni oladi,
        // qolganlari darhol "yuborilgan" deb belgilanadi — aks
        // holda ular skaner indeksida abadiy yotardi.
        notifiedAt: TEMPLATE_BY_CELEBRATION[input.type] === null ? new Date() : null,
      })
      .orIgnore()
      .returning('*')
      .execute();

    // Konflikt **`raw`** bo'yicha aniqlanadi: `.orIgnore()` da
    // Postgres hech qanday qator qaytarmaydi, lekin TypeORM
    // `generatedMaps` ga bo'sh obyekt (`{}`) qo'yadi — u truthy,
    // ya'ni `?? null` hech qachon ishlamaydi. Natijada javobga
    // `id: undefined` li bayram tushib, ilova uni na chiza, na ack
    // qila olardi. Haqiqiy bazada tekshirildi.
    const rows = inserted.raw as unknown[];
    if (!Array.isArray(rows) || rows.length === 0) {
      return null;
    }
    return inserted.generatedMaps[0] as Celebration;
  }

  /**
   * Ko'rsatilmagan hodisalar — ilova ochilganda shundan oladi.
   *
   * Soni cheklangan: ack qilmaydigan klient (eski ilova yoki
   * foydalanuvchi ko'rmagan banner) yig'ilib qolsa, har `end`
   * javobi butun tarixni ko'tarib yurardi.
   */
  async pending(userId: string): Promise<CelebrationView[]> {
    const rows = await this.repo.find({
      where: { userId, ackedAt: IsNull() },
      order: { priority: 'ASC', createdAt: 'ASC' },
      take: MAX_PENDING,
    });
    return rows.map(toCelebrationView);
  }

  /**
   * Ko'rsatilmaganlar soni (`GET /me/gamification.pendingCelebrations`).
   *
   * `MAX_PENDING` bilan chegaralanadi — ilova baribir shuncha
   * oladi, ya'ni "52 ta kutmoqda" deb yozib 50 tasini ko'rsatish
   * noto'g'ri bo'lardi.
   */
  async pendingCount(userId: string): Promise<number> {
    const total = await this.repo.count({ where: { userId, ackedAt: IsNull() } });
    return Math.min(total, MAX_PENDING);
  }

  /**
   * Ko'rsatilgan deb belgilaydi (§3.10).
   *
   * `userId` shartda: boshqa odamning hodisasini ack qilib
   * yashirib qo'yish mumkin bo'lmasin. Allaqachon ack qilingani
   * qayta yozilmaydi — ko'rsatilgan vaqt saqlanadi.
   */
  async ack(userId: string, ids: string[]): Promise<number> {
    // **Faqat yaroqli UUID lar** (mobil feedback #21): ilgari bitta
    // buzuq id butun so'rovni `400` qilardi va ilova qolgan to'g'ri
    // hodisalarni ack qila olmasdi — ular abadiy "ko'rsatilmagan"
    // bo'lib qolardi. Filtr DB darajasida ham zarur: yaroqsiz satr
    // `uuid` ustuniga solishtirilsa Postgres xato beradi.
    const valid = ids.filter((id) => UUID_RE.test(id));
    if (!valid.length) {
      return 0;
    }
    const result = await this.repo.update(
      { userId, id: In(valid), ackedAt: IsNull() },
      { ackedAt: new Date() },
    );
    return result.affected ?? 0;
  }
}

/**
 * MODAL tartibidagi o'rni; modal bo'lmagan turlar uchun 0.
 *
 * Ro'yxatda yo'q modal (kelajakda qo'shilgani) oxiriga tushadi —
 * tasodifan birinchi bo'lib chiqib ketmasin.
 */
function modalPriority(type: CelebrationType): number {
  const index = DEFAULT_MODAL_ORDER.indexOf(type);
  if (index >= 0) {
    return index + 1;
  }
  return CELEBRATION_DISPLAY[type] === 'MODAL' ? DEFAULT_MODAL_ORDER.length + 1 : 0;
}
