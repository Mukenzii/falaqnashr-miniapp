import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookAccessType } from '@modules/catalog/books/book-access-type.enum';
import { PAYMENT_PROVIDER, PaymentProvider } from '@modules/payment/payment-provider.interface';
import { PaymentInfo } from '@modules/payment/payment-info.interface';
import { PaymeOrderType } from '@modules/payment/payme/payme-order-type.enum';
import { recordMockPayment } from '@modules/payment/payme/mock-transaction';
import { localize } from '@common/localization';
import { Purchase } from './purchase.entity';
import { PurchaseStatus } from './purchase-status.enum';
import { CreatePurchaseDto, PurchaseDto } from './dto/purchase.dto';
import { PromoCodesService } from '@modules/promo-codes/promo-codes.service';
import { PromoRedemptionKind } from '@modules/promo-codes/promo-code.enum';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { PurchaseFormat } from '@modules/catalog/books/purchase-format.enum';
import { activeFormats, priceForFormat, purchaseCovers } from '@modules/catalog/books/book-pricing';

/** Chekdagi nom qo'shimchasi — qaysi format sotilgani soliq chekida ham ko'rinsin. */
const RECEIPT_FORMAT_SUFFIX: Record<PurchaseFormat, string> = {
  [PurchaseFormat.EBOOK]: ' (elektron kitob)',
  [PurchaseFormat.AUDIO]: ' (audiokitob)',
  [PurchaseFormat.BOTH]: '',
};

@Injectable()
export class PurchaseService {
  constructor(
    @InjectRepository(Purchase)
    private readonly repo: Repository<Purchase>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @Inject(PAYMENT_PROVIDER)
    private readonly payment: PaymentProvider,
    private readonly dataSource: DataSource,
    private readonly promos: PromoCodesService,
  ) {}

  /**
   * Foydalanuvchi kitobni sotib olganmi (abadiy egalik).
   *
   * `format` berilsa — xarid aynan shu formatni ochishi kerak (B5):
   * elektron variantni olgan odam audioni ochmaydi. Eski (formatsiz)
   * xarid ikkalasini ochadi.
   */
  async hasPaid(userId: string, bookId: string, format?: BookFormat): Promise<boolean> {
    const formats = await this.paidFormats(userId, bookId);
    return formats.some((purchased) => purchaseCovers(purchased, format));
  }

  /** Shu kitobning to'langan xaridlari qamrovi (`null` — eski, hammasi). */
  private async paidFormats(userId: string, bookId: string): Promise<(PurchaseFormat | null)[]> {
    const rows = await this.repo.find({
      where: { userId, bookId, status: PurchaseStatus.PAID },
      select: { id: true, format: true },
    });
    return rows.map((row) => row.format);
  }

  /**
   * So'ralgan qamrovni allaqachon egallaganmi.
   *
   * - Hammasi ochiq bo'lsa — `already_owned`.
   * - `BOTH` so'ralgan, lekin bitta format allaqachon olingan —
   *   `buy_missing_format`: aks holda o'sha format uchun ikkinchi
   *   marta pul olinardi; ilova yetishmayotgan formatni taklif qiladi.
   */
  private async assertNotOwned(
    userId: string,
    bookId: string,
    format: PurchaseFormat,
    bookFormats: BookFormat[],
  ): Promise<void> {
    const owned = await this.paidFormats(userId, bookId);
    if (!owned.length) return;

    const wanted = format === PurchaseFormat.BOTH ? bookFormats : [format as unknown as BookFormat];
    const covered = wanted.filter((f) => owned.some((purchased) => purchaseCovers(purchased, f)));
    if (covered.length === wanted.length) {
      throw new BadRequestException('purchase.already_owned');
    }
    if (covered.length > 0) {
      throw new BadRequestException('purchase.buy_missing_format');
    }
  }

  /** Xaridni boshlaydi (PENDING) — keyin `confirm` bilan to'lanadi. */
  async create(userId: string, dto: CreatePurchaseDto): Promise<PurchaseDto> {
    const book = await this.bookRepo.findOne({
      where: { id: dto.bookId },
      relations: { editions: true },
    });
    if (!book || book.status !== BookStatus.PUBLISHED) {
      throw new NotFoundException('purchase.book_not_found');
    }
    if (book.accessType !== BookAccessType.PURCHASE) {
      throw new BadRequestException('purchase.not_purchasable');
    }
    // v1 ilova formatsiz yuboradi — u kitobni butunligicha sotib olardi.
    const format = dto.format ?? PurchaseFormat.BOTH;
    // Faqat formatlar bo'yicha narxlangan kitob ham bo'lishi mumkin
    // (`price` bo'sh) — shuning uchun narx har doim format bo'yicha.
    const price = priceForFormat(book, format);
    if (price === null) {
      throw new BadRequestException(
        format === PurchaseFormat.BOTH ? 'purchase.price_missing' : 'purchase.format_not_sold',
      );
    }
    await this.assertNotOwned(userId, dto.bookId, format, activeFormats(book));

    // Buyurtma va promokod **bitta tranzaksiyada**: kod band
    // qilinmasa buyurtma ham yaratilmaydi.
    const purchase = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(Purchase, {
          userId,
          bookId: dto.bookId,
          amount: price,
          format,
          status: PurchaseStatus.PENDING,
        }),
      );
      if (!dto.promoCode) {
        return created;
      }

      const reservation = await this.promos.reserve(
        userId,
        {
          code: dto.promoCode,
          kind: PromoRedemptionKind.BOOK,
          targetId: dto.bookId,
          orderId: created.id,
          format,
        },
        manager,
      );
      // Xarid qatori narxni o'zi saqlaydi (`getPaymentInfo` shundan
      // o'qiydi), shuning uchun obunadagi `chargeAmount` kabi
      // alohida ustun kerak emas.
      created.amount = reservation.finalAmount;
      created.promoCodeId = reservation.promoCodeId;
      return manager.save(created);
    });
    return PurchaseDto.from(purchase);
  }

  /**
   * Xaridni to'laydi (mock provider). Idempotent va **double-charge'dan
   * himoyalangan**: qator pessimistic_write qulf bilan o'qiladi — bir vaqtda
   * kelgan ikkita confirm ketma-ket bajariladi (ikkinchisi PAID'ni ko'rib
   * qaytadi), shuning uchun to'lov ikki marta amalga oshmaydi.
   */
  async confirm(userId: string, purchaseId: string): Promise<PurchaseDto> {
    const { dto, failed } = await this.dataSource.transaction(async (manager) => {
      const purchase = await manager.findOne(Purchase, {
        where: { id: purchaseId, userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!purchase) {
        throw new NotFoundException('purchase.not_found');
      }
      if (purchase.status === PurchaseStatus.PAID) {
        return { dto: PurchaseDto.from(purchase), failed: false };
      }
      if (purchase.status !== PurchaseStatus.PENDING) {
        throw new BadRequestException('purchase.not_pending');
      }

      const result = await this.payment.charge({
        userId,
        amount: purchase.amount,
        description: `book:${purchase.bookId}`,
      });
      purchase.status = result.success ? PurchaseStatus.PAID : PurchaseStatus.FAILED;
      purchase.txnId = result.txnId;
      purchase.paidAt = result.success ? new Date() : null;
      await manager.save(purchase);

      // To'lov tarixi va chek `payme_transactions` dan quriladi,
      // mock esa hech narsa yozmasdi — stagingda xaridlar tarixi
      // bo'sh qolardi (mobil feedback #6). Faqat mock yo'li:
      // marshrut `NonProductionGuard` bilan himoyalangan.
      if (result.success) {
        await recordMockPayment(manager, {
          orderType: PaymeOrderType.BOOK,
          orderId: purchase.id,
          userId: purchase.userId,
          amountSom: purchase.amount,
        });
      }

      // Promokod foydalanishi ham shu yerda yopiladi: aks holda
      // stagingda xarid o'tsa ham kod `PENDING` bo'lib qolardi va
      // adminkadagi hisob nolda turardi.
      if (result.success) {
        await this.promos.markPaid(purchase.id, purchase.txnId, manager);
      } else {
        await this.promos.markFailed(purchase.id, manager);
      }

      return { dto: PurchaseDto.from(purchase), failed: !result.success };
    });

    if (failed) {
      throw new BadRequestException('purchase.payment_failed');
    }
    return dto;
  }

  /**
   * To'lov provayderi (Payme) uchun buyurtma ma'lumoti. Buyurtma topilmasa
   * `null`. `amountSom` — kitob narxining snapshot'i (xarid summasi, so'mda).
   * Fiskalizatsiya maydonlari (title/mxik/package/vat) kitobdan olinadi.
   */
  async getPaymentInfo(purchaseId: string): Promise<PaymentInfo | null> {
    const purchase = await this.repo.findOne({
      where: { id: purchaseId },
      relations: { book: true },
      // Fiskal maydonlar entity'da `select: false` — chek uchun ular
      // aniq so'ralishi kerak (ommaviy javoblarga chiqmasin deb).
      select: {
        id: true,
        userId: true,
        amount: true,
        status: true,
        format: true,
        book: {
          id: true,
          title: true,
          mxikCode: true,
          packageCode: true,
          vatPercent: true,
        },
      },
    });
    if (!purchase) {
      return null;
    }
    const book = purchase.book;
    return {
      userId: purchase.userId,
      amountSom: purchase.amount,
      status: purchase.status,
      title:
        localize(book?.title, 'uz') +
        (purchase.format ? RECEIPT_FORMAT_SUFFIX[purchase.format] : ''),
      mxikCode: book?.mxikCode ?? null,
      packageCode: book?.packageCode ?? null,
      vatPercent: book?.vatPercent ?? null,
    };
  }

  /**
   * Buyurtmadagi kitob **hali ham** sotuvdami (to'lovdan oldin, B6).
   *
   * `create` buni yaratish paytida tekshiradi, lekin checkout ochiq
   * turganda kitob obunaga o'tishi yoki nashrdan olinishi mumkin.
   * O'chirilgan kitob ham sotilmaydi (`withDeleted` emas).
   */
  async isBookStillSold(purchaseId: string): Promise<boolean> {
    const purchase = await this.repo.findOne({
      where: { id: purchaseId },
      select: { id: true, bookId: true },
    });
    if (!purchase) return false;
    const book = await this.bookRepo.findOne({
      where: { id: purchase.bookId },
      select: { id: true, status: true, accessType: true },
    });
    return book?.status === BookStatus.PUBLISHED && book.accessType === BookAccessType.PURCHASE;
  }

  /**
   * To'lov provayderi (Payme) xaridni to'langan deb belgilaydi. Idempotent:
   * allaqachon PAID bo'lsa jimgina qaytadi. Qator pessimistic_write qulf bilan
   * o'qiladi (double-perform himoyasi). `confirm`dan farqi — mock charge yo'q.
   */
  async markPaidByProvider(purchaseId: string, txnId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const purchase = await manager.findOne(Purchase, {
        where: { id: purchaseId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!purchase) {
        throw new NotFoundException('purchase.not_found');
      }
      if (purchase.status === PurchaseStatus.PAID) {
        return;
      }
      if (purchase.status !== PurchaseStatus.PENDING) {
        throw new BadRequestException('purchase.not_pending');
      }
      purchase.status = PurchaseStatus.PAID;
      purchase.txnId = txnId;
      purchase.paidAt = new Date();
      await manager.save(purchase);
      await this.promos.markPaid(purchase.id, txnId, manager);
    });
  }

  /**
   * To'lov provayderi (Payme) xaridni bekor qiladi (qaytarish — Payme
   * CancelTransaction, -2). PAID bo'lsa FAILED'ga o'tkaziladi (egalik olib
   * tashlanadi). Idempotent.
   *
   * **Diqqat — buni "faqat faollashgan buyurtmani bekor qilsin" deb
   * o'zgartirmang.** `PerformTransaction` endi tranzaksiyani `COMPLETED` deb
   * yozib commit qilgandan **keyin** faollashtiradi, shuning uchun bekor
   * qilish faollashtirish bilan poygaga tushishi mumkin. Poyganing xavfsizligi
   * aynan shu metodning `PENDING` buyurtmani ham terminal holatga o'tkazishiga
   * tayanadi: aks holda bekor qilish o'tib ketib, keyin faollashtirish
   * yakunlanar va foydalanuvchi puli qaytarilganidan keyin ham kirishni
   * saqlab qolardi.
   */
  async revokeByProvider(purchaseId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const purchase = await manager.findOne(Purchase, {
        where: { id: purchaseId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!purchase || purchase.status === PurchaseStatus.FAILED) {
        return;
      }
      purchase.status = PurchaseStatus.FAILED;
      purchase.paidAt = null;
      await manager.save(purchase);
      // Pul qaytdi (yoki to'lov o'tmadi): promokod foydalanishi
      // hisobotdan chiqadi va kod yana bo'shaydi.
      await this.promos.markRefunded(purchase.id, manager);
    });
  }

  /** Foydalanuvchining xaridlari. */
  /**
   * Foydalanuvchining xaridlari — **egalik holati** (ilova kitobga
   * kirishni shundan biladi, `payments.service.ts` izohi).
   *
   * `PENDING` chiqmaydi (mobil feedback #3). Sabab: har "To'lash"
   * bosilishi yangi buyurtma yaratadi va **shunday bo'lishi
   * kerak** — Payme `CreateTransaction` ni o'sha `order_id` uchun
   * `CREATED` tranzaksiya bo'lsa rad etadi
   * (`payme-merchant.service.ts` `assertNoActiveTransaction`),
   * ya'ni buyurtmani qayta ishlatish tashlab ketilgan kassadan
   * keyin to'lovni butunlay imkonsiz qilardi. Demak dublikat
   * yozuvlar emas, **ro'yxatning ko'rinishi** tuzatiladi.
   *
   * `PENDING` ni yashirish ma'lumot yo'qotmaydi: buyurtma id'si
   * uni yaratgan javobda qaytadi, to'lovning taqdiri esa
   * `GET /payments/me` da ko'rinadi (u `payme_transactions` dan
   * quriladi va muddati o'tgan urinishni `FAILED` qilib
   * ko'rsatadi). `FAILED` bu yerda qoladi — muvaffaqiyatsiz
   * urinish foydalanuvchi uchun ma'noli.
   */
  async listMine(userId: string): Promise<PurchaseDto[]> {
    const purchases = await this.repo.find({
      where: { userId, status: Not(PurchaseStatus.PENDING) },
      order: { createdAt: 'DESC' },
    });
    return purchases.map((p) => PurchaseDto.from(p));
  }
}
