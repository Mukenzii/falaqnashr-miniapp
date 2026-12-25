import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { randomInt, timingSafeEqual } from 'crypto';
import { RedisService } from '@redis';

/**
 * Bir martalik kodlarni (OTP) Redis'da TTL bilan boshqaradi: yaratish,
 * qayta yuborishni cheklash, urinishlar sonini nazorat qilish va tekshirish.
 * Kodlar Redis'da bcrypt hash ko'rinishida saqlanadi (plaintext emas).
 */
@Injectable()
export class OtpService {
  private readonly length: number;
  private readonly ttl: number;
  private readonly resendTtl: number;
  private readonly maxAttempts: number;
  private readonly testPhones: string[];
  private readonly testCode?: string;

  constructor(
    private readonly redis: RedisService,
    config: ConfigService,
  ) {
    // Standart 5 (prod qarori): bu yerda 6 yozilgan edi, ya'ni
    // konfiguratsiya bilan ikki xil standart bo'lib turardi.
    this.length = config.get<number>('otp.length') ?? 5;
    this.ttl = config.get<number>('otp.ttl') ?? 300;
    this.resendTtl = config.get<number>('otp.resendTtl') ?? 60;
    this.maxAttempts = config.get<number>('otp.maxAttempts') ?? 5;
    this.testPhones = config.get<string[]>('auth.testPhones') ?? [];
    this.testCode = config.get<string>('auth.testCode') || undefined;
  }

  /**
   * Play/AppStore review akkauntimi? Faqat ikkala env (TEST_PHONE, TEST_CODE)
   * berilgan va raqam aynan moslashganda. Bunday raqamga real SMS yuborilmaydi
   * va kod doim `testCode`ga teng (Redis/cooldown ishlatilmaydi).
   */
  isTestPhone(phone: string): boolean {
    return this.testPhones.length > 0 && !!this.testCode && this.testPhones.includes(phone);
  }

  /**
   * Yangi kod yaratadi va saqlaydi. Qayta yuborish oralig'i o'tmagan bo'lsa
   * xato tashlaydi. Yaratilgan kodni (SMS yuborish + demo uchun) qaytaradi.
   */
  async issue(phone: string): Promise<string> {
    // Review akkaunti: kod fixed, Redis/cooldown yo'q (SMS ham yuborilmaydi).
    if (this.isTestPhone(phone)) {
      return this.testCode!;
    }

    const cooldown = await this.redis.ttl(this.cooldownKey(phone));
    if (cooldown > 0) {
      throw new BadRequestException('auth.otp_resend_too_soon');
    }

    const hourlyKey = `otp:hourly:${phone}`;
    const hourlyCount = await this.redis.client.incr(hourlyKey);
    if (hourlyCount === 1) {
      await this.redis.client.expire(hourlyKey, 3600);
    }
    if (hourlyCount > 5) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'OTP_LIMIT_EXCEEDED',
        message: "Siz soatiga eng ko'pi bilan 5 marta SMS so'rashingiz mumkin",
      });
    }

    const code = this.generateCode();
    const hash = await bcrypt.hash(code, 8);

    await this.redis.set(this.codeKey(phone), hash, this.ttl);
    await this.redis.del(this.attemptsKey(phone));
    await this.redis.set(this.cooldownKey(phone), '1', this.resendTtl);

    return code;
  }

  /**
   * Kodni tekshiradi. Noto'g'ri bo'lsa urinishlar sanog'ini oshiradi va
   * chegaradan oshsa kodni bekor qiladi. Muvaffaqiyatda kodni o'chiradi.
   */
  async verify(phone: string, code: string): Promise<void> {
    // Review akkaunti: faqat fixed kod qabul qilinadi, Redis tekshirilmaydi.
    if (this.isTestPhone(phone)) {
      if (!this.constantTimeEqual(code, this.testCode!)) {
        throw new UnauthorizedException('auth.otp_invalid');
      }
      return;
    }

    const hash = await this.redis.get(this.codeKey(phone));
    if (!hash) {
      throw new BadRequestException('auth.otp_expired');
    }

    const matches = await bcrypt.compare(code, hash);
    if (matches) {
      await this.redis.del(this.codeKey(phone), this.attemptsKey(phone), this.cooldownKey(phone));
      return;
    }

    const attempts = await this.redis.client.incr(this.attemptsKey(phone));
    if (attempts === 1) {
      await this.redis.client.expire(this.attemptsKey(phone), this.ttl);
    }

    if (attempts >= this.maxAttempts) {
      await this.redis.del(this.codeKey(phone), this.attemptsKey(phone));
      throw new UnauthorizedException('auth.otp_too_many_attempts');
    }

    throw new UnauthorizedException('auth.otp_invalid');
  }

  /**
   * Maxfiy qiymatlarni doimiy vaqtda (timing-attack'siz) taqqoslaydi. Uzunlik
   * farq qilsa darrov false (uzunlik maxfiy emas — kod uzunligi sobit).
   */
  private constantTimeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) {
      return false;
    }
    return timingSafeEqual(bufA, bufB);
  }

  private generateCode(): string {
    const code = randomInt(0, 10 ** this.length);
    return code.toString().padStart(this.length, '0');
  }

  private codeKey(phone: string): string {
    return `otp:code:${phone}`;
  }

  private attemptsKey(phone: string): string {
    return `otp:attempts:${phone}`;
  }

  private cooldownKey(phone: string): string {
    return `otp:cooldown:${phone}`;
  }
}
