import { Injectable } from '@nestjs/common';
import { Book } from '@modules/catalog/books/book.entity';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookAccessType } from '@modules/catalog/books/book-access-type.enum';
import { PurchaseService } from '@modules/purchase/purchase.service';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { UsersService } from '@modules/users/users.service';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { ConfigService } from '@nestjs/config';

/** Kirish rad etilish sababi (klientga aniq xabar berish uchun). */
export type AccessDenyReason = 'FORMAT_NOT_COVERED';

/** Kirish natijasi — ruxsat va (obuna uchun) kirish muddati. */
export interface AccessResult {
  allowed: boolean;
  /**
   * Kirish qachongacha amal qiladi (SUBSCRIPTION uchun obuna tugashi).
   * `null` — muddatsiz (FREE/PURCHASE), litsenziya default 30 kun bilan cheklanadi.
   */
  accessExpiresAt: Date | null;
  /**
   * Nima uchun rad etilgani (faqat `allowed=false` bo'lganda). Hozir bitta holat:
   * foydalanuvchining obunasi bor, lekin so'ralgan formatni qamramaydi.
   */
  reason?: AccessDenyReason;
  /**
   * Kirish nimaga asoslangan (faqat `allowed=true` da). Oflayn qoidasi
   * (B8) shundan foydalanadi: bepul kitob — hammaga, lekin audioni
   * yuklab olish faqat obunachiga.
   */
  grantedBy?: AccessGrant;
}

/**
 * Oflayn huquqi: `allowed=false` — faqat onlayn (qisqa litsenziya).
 * `expiresAt` — oflayn qachongacha (`null` — muddatsiz, `LICENSE_DAYS` cheklaydi).
 */
export interface OfflineGrant {
  allowed: boolean;
  expiresAt: Date | null;
}

/** Kirish manbai. `TEST` — `TEST_PHONES` istisnosi. */
export type AccessGrant = 'FREE' | 'PURCHASE' | 'SUBSCRIPTION' | 'TEST';

/**
 * Kitobga kirish qoidasini hal qiladi (FREE / PURCHASE / SUBSCRIPTION).
 * Litsenziya/delivery shu yerga tayanadi. Preview (bepul namuna) bunga
 * bog'liq emas — u alohida, hammaga ochiq.
 */
@Injectable()
export class AccessService {
  private readonly testPhones: string[];

  constructor(
    private readonly purchases: PurchaseService,
    private readonly subscriptions: SubscriptionsService,
    private readonly users: UsersService,
    private readonly config: ConfigService,
  ) {
    this.testPhones = config.get<string[]>('auth.testPhones') ?? [];
  }

  /**
   * Foydalanuvchi kitobni ocha oladimi (oddiy boolean).
   * `format` berilsa — obuna shu formatni qamrashi ham tekshiriladi.
   */
  async canAccess(userId: string, book: Book, format?: BookFormat): Promise<boolean> {
    return (await this.resolveAccess(userId, book, format)).allowed;
  }

  /**
   * Kirish + muddatini hal qiladi (litsenziya muddatini hisoblash uchun).
   *
   * `format` berilsa, SUBSCRIPTION kitoblarida obuna aynan shu formatni
   * qamrashi tekshiriladi (audio tarif e-kitobni ochmaydi). Berilmasa —
   * eski xatti-harakat: faol obuna bo'lsa yetarli.
   */
  async resolveAccess(userId: string, book: Book, format?: BookFormat): Promise<AccessResult> {
    if (book.status !== BookStatus.PUBLISHED) {
      return { allowed: false, accessExpiresAt: null };
    }

    if (this.testPhones.length > 0) {
      const user = await this.users.findById(userId).catch(() => null);
      if (user?.phone && this.testPhones.includes(user.phone)) {
        const expiresAt = new Date();
        expiresAt.setFullYear(expiresAt.getFullYear() + 1);
        return { allowed: true, accessExpiresAt: expiresAt, grantedBy: 'TEST' };
      }
    }

    switch (book.accessType) {
      case BookAccessType.FREE:
        return { allowed: true, accessExpiresAt: null, grantedBy: 'FREE' };

      case BookAccessType.PURCHASE: {
        // Format bo'yicha (B5): elektron xarid audioni ochmaydi.
        const paid = await this.purchases.hasPaid(userId, book.id, format);
        return paid
          ? { allowed: true, accessExpiresAt: null, grantedBy: 'PURCHASE' }
          : { allowed: false, accessExpiresAt: null };
      }

      case BookAccessType.SUBSCRIPTION: {
        // Obunaga o'tgan eksklyuziv kitob (B6) yoki admin keyin turini
        // almashtirgan kitob: sotib olganlar huquqi **muddatsiz**
        // saqlanadi — odamdan pul olingan.
        if (await this.purchases.hasPaid(userId, book.id, format)) {
          return { allowed: true, accessExpiresAt: null, grantedBy: 'PURCHASE' };
        }

        // Format berilmagan (umumiy tekshiruv) — avvalgidek: faol obuna yetarli.
        if (!format) {
          const sub = await this.subscriptions.getActive(userId);
          return sub
            ? { allowed: true, accessExpiresAt: sub.expiresAt, grantedBy: 'SUBSCRIPTION' }
            : { allowed: false, accessExpiresAt: null };
        }

        // Formatni qamraydigan obunaning eng kech tugash vaqti.
        const expiresAt = await this.subscriptions.getActiveExpiryForFormat(userId, format);
        if (expiresAt) {
          return { allowed: true, accessExpiresAt: expiresAt, grantedBy: 'SUBSCRIPTION' };
        }

        // Obunasi bor, lekin bu formatni qamramaydi — klient "obunani
        // kengaytiring" taklifini ko'rsatishi uchun sababni ajratamiz.
        const hasAnySubscription = (await this.subscriptions.getActive(userId)) !== null;
        return {
          allowed: false,
          accessExpiresAt: null,
          ...(hasAnySubscription ? { reason: 'FORMAT_NOT_COVERED' as const } : {}),
        };
      }

      default:
        return { allowed: false, accessExpiresAt: null };
    }
  }

  /**
   * Oflayn huquqi (B8, taqdimot 3.3): kontentni qurilmada uzoq muddat
   * saqlash mumkinmi va qachongacha.
   *
   * Bepul audiokitobni hamma onlayn tinglaydi, lekin oflayn — obuna
   * imtiyozi ("Obuna bilan oflayn tinglang"). Istisnolar:
   * - sotib olgan yoki obuna orqali ochgan — u kitob uchun to'lagan;
   * - bepulga o'tkazilgan kitobning audio xaridori (B6 tamoyili: pul
   *   to'langan huquq kitob turi o'zgarsa ham saqlanadi);
   * - e-kitob cheklanmaydi (qaror faqat audio haqida).
   *
   * Obuna **audioni qamrashi** shart (faqat e-kitobli eski tarif
   * yetmaydi) va oflayn muddat obuna tugashidan oshmaydi.
   *
   * `access` — shu so'rovdagi `resolveAccess` natijasi (qayta hisoblamaslik uchun).
   */
  async resolveOfflineGrant(
    userId: string,
    bookId: string,
    format: BookFormat,
    access: AccessResult,
  ): Promise<OfflineGrant> {
    if (!access.allowed) return { allowed: false, expiresAt: null };
    if (format !== BookFormat.AUDIO || access.grantedBy !== 'FREE') {
      return { allowed: true, expiresAt: access.accessExpiresAt };
    }
    if (await this.purchases.hasPaid(userId, bookId, BookFormat.AUDIO)) {
      return { allowed: true, expiresAt: null };
    }
    const expiresAt = await this.subscriptions.getActiveExpiryForFormat(userId, BookFormat.AUDIO);
    return expiresAt ? { allowed: true, expiresAt } : { allowed: false, expiresAt: null };
  }
}
