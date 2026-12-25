import { randomBytes } from 'crypto';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { RedisService } from '@redis';

/**
 * Qulf muddati qisqa va ish davomida uzaytiriladi: ilova o'chib qolsa
 * (deploy'dagi reload, yiqilish) osilib qolgan qulf kutish vaqti ichida
 * o'zi ochiladi — kutayotgan so'rov 503 olmaydi.
 */
const LOCK_TTL_MS = 5_000;
const LOCK_WAIT_MS = 10_000;
const LOCK_RETRY_MS = 50;
/** Ish davom etayotganda muddat shu oraliqda yangilanadi (TTL ning uchdan biri). */
const LOCK_RENEW_MS = LOCK_TTL_MS / 3;
/** Faqat o'z qulfini bo'shatadi (muddati o'tib boshqasi olgan bo'lsa tegmaydi). */
const RELEASE_LOCK_LUA =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
/** Faqat o'z qulfining muddatini uzaytiradi. */
const RENEW_LOCK_LUA =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], ARGV[2]) else return 0 end";

const lockKey = (userId: string) => `auth:user-lock:${userId}`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Bitta foydalanuvchining sessiyalarini o'zgartiradigan amallarni navbatga
 * qo'yadi: login, refresh (rotatsiya), chiqish va "Qurilmalar soni to'ldi"
 * oynasidagi chiqarish (B9).
 *
 * Nega kerak: ular bir vaqtda ketsa, refresh yangi sessiya qatorini
 * chiqarish **tugagandan keyin** yozib qo'yadi — chiqarilgan qurilma faol
 * token bilan qoladi va limit chetlab o'tiladi; ikki parallel login esa
 * ikkalasi ham "1 qurilma bor" deb ko'radi.
 *
 * Qulf **Redis'da**, bazada emas. Postgres advisory qulfi tranzaksiya
 * davomida bitta ulanishni band qilib turardi, ichidagi so'rovlar esa
 * hovuzdan boshqa ulanish olardi — hovuz hajmicha parallel login bo'lsa,
 * butun ilova qotib qolardi (40 ta parallel login bilan tasdiqlangan).
 *
 * Ish 5 soniyadan cho'zilsa (baza sekin), muddat ish tugaguncha
 * uzaytirib turiladi — aks holda qulf ochilib, ikki login birga o'tardi.
 *
 * **Redis ishlamasa** amal qulfsiz bajariladi (ogohlantirish bilan): login
 * va refresh to'xtab qolgandan ko'ra, qisqa vaqt limit qat'iy bo'lmagani
 * ma'qul. Qulf faqat parallel so'rovlar poygasidan himoya qiladi.
 *
 * **Qayta kiriladigan emas:** qulf ichida yana `run` chaqirilsa, o'zini
 * kutib 503 bilan tugaydi. Qulf ostidagi kod faqat qulfsiz metodlarni
 * chaqiradi.
 */
@Injectable()
export class UserLockService {
  private readonly logger = new Logger(UserLockService.name);

  constructor(private readonly redis: RedisService) {}

  /**
   * @param failOpen qulf 10 soniyada olinmasa — 503 o'rniga qulfsiz bajarish.
   *   Sessiyalarni **bekor qiluvchi** amallar uchun (bloklash, parol, o'chirish):
   *   ular idempotent va to'xtab qolsa, bloklangan odam ishlayverardi.
   */
  /**
   * `SET NX`. Javob yo'qolib, ioredis qayta ulanishda buyruqni qayta
   * yuborsa, ikkinchisi `null` qaytaradi — qulf esa allaqachon bizniki.
   * Shuning uchun kalit qiymati ham tekshiriladi.
   */
  private async acquire(key: string, token: string): Promise<boolean> {
    if ((await this.redis.client.set(key, token, 'PX', LOCK_TTL_MS, 'NX')) === 'OK') return true;
    return (await this.redis.client.get(key)) === token;
  }

  async run<T>(userId: string, fn: () => Promise<T>, failOpen = false): Promise<T> {
    const key = lockKey(userId);
    const token = randomBytes(16).toString('hex');
    const deadline = Date.now() + LOCK_WAIT_MS;

    try {
      while (!(await this.acquire(key, token))) {
        if (Date.now() >= deadline) {
          this.logger.warn(`Foydalanuvchi qulfini kutib bo'lmadi (user=${userId})`);
          if (failOpen) return fn();
          throw new ServiceUnavailableException('auth.login_busy');
        }
        await sleep(LOCK_RETRY_MS);
      }
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.logger.warn(
        `Redis ishlamayapti — qulfsiz davom etiladi (user=${userId}): ${(error as Error).message}`,
      );
      return fn();
    }

    const renew = setInterval(() => {
      this.redis.client
        .eval(RENEW_LOCK_LUA, 1, key, token, LOCK_TTL_MS)
        .catch((error: Error) =>
          this.logger.warn(`Qulf muddati uzaytirilmadi (user=${userId}): ${error.message}`),
        );
    }, LOCK_RENEW_MS);
    renew.unref();

    try {
      return await fn();
    } finally {
      clearInterval(renew);
      await this.redis.client.eval(RELEASE_LOCK_LUA, 1, key, token).catch((error: Error) => {
        // Bo'shatilmasa ham TTL tugagach o'zi ochiladi.
        this.logger.error(`Foydalanuvchi qulfi bo'shatilmadi (user=${userId})`, error);
      });
    }
  }
}
