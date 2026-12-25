import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job } from 'bullmq';
import { And, Between, In, LessThan, MoreThan, Repository } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { License } from '@modules/licensing/license.entity';
import { ReadingProgress } from '@modules/library/reading-progress.entity';
import { AccessService } from '@modules/access/access.service';
import { Notification } from './notification.entity';
import { NotificationType } from './notification-type.enum';
import { NotificationsService } from './notifications.service';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { SettingsService } from '@modules/settings/settings.service';
import { inQuietHours, parseNotificationRules } from './notification-settings';
import { numberPlaceholders, segmentFilter } from './segment';
import { NotificationTemplateService } from './notification-template.service';
import {
  ADMIN_SEND_JOB,
  AdminSendJobData,
  BROADCAST_JOB,
  BroadcastJobData,
  LICENSE_EXPIRY_JOB,
  LICENSE_EXPIRY_WARN_DAYS,
  NOTIFICATIONS_QUEUE,
  REMINDER_IDLE_DAYS,
  REMINDER_JOB,
  SUBSCRIPTION_EXPIRY_JOB,
  TEMPLATE_SEND_JOB,
  TemplateSendJobData,
} from './notifications.constants';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Asia/Tashkent — UTC+5, yozgi vaqt yo'q. */
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;
/**
 * Jim soatlardan keyingi push ishining id qo'shimchasi.
 *
 * Ish ma'lumoti bir xil, shuning uchun uni rejimdan **id
 * orqali** ajratamiz: aks holda ikkinchi yurish in-app
 * yozuvlarni takrorlardi.
 *
 * Ichida `:` **bo'lmasligi** kerak: BullMQ ikki qismli id'ni
 * rad etadi (`Custom Id cannot contain :`) va kechiktirilgan
 * push umuman navbatga tushmasdi.
 */
const PUSH_SUFFIX = '-push';
/** Broadcast'da foydalanuvchilar shu hajmda bo'lib-bo'lib o'qiladi. */
const USER_BATCH = 500;
/** Skanerlar bitta yugurishda ko'pi bilan shuncha qatorni qayta ishlaydi. */
const SCAN_BATCH = 5000;

/**
 * Bildirishnoma background ishlari: hammaga yuborish (batch) va kunlik
 * litsenziya muddati skaneri. Har foydalanuvchi sozlamasi hurmat qilinadi.
 */
@Processor(NOTIFICATIONS_QUEUE)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(License)
    private readonly licenseRepo: Repository<License>,
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(ReadingProgress)
    private readonly progressRepo: Repository<ReadingProgress>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    private readonly notifications: NotificationsService,
    private readonly access: AccessService,
    private readonly settings: SettingsService,
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly queue: Queue,
    private readonly templates: NotificationTemplateService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === BROADCAST_JOB) {
      return this.broadcast(job.data as BroadcastJobData);
    }
    if (job.name === LICENSE_EXPIRY_JOB) {
      return this.scanExpiringLicenses();
    }
    if (job.name === REMINDER_JOB) {
      return this.scanIdleReading();
    }
    if (job.name === SUBSCRIPTION_EXPIRY_JOB) {
      return this.scanExpiringSubscriptions();
    }
    if (job.name === ADMIN_SEND_JOB) {
      return this.adminSend(job.data as AdminSendJobData, job.id ?? '');
    }
    if (job.name === TEMPLATE_SEND_JOB) {
      const data = job.data as TemplateSendJobData;
      await this.templates.send(data.code, data.userId, data.vars);
      return;
    }
  }

  /**
   * Obuna muddati ogohlantirishi (§4.2 `SUBSCRIPTION_EXPIRY`).
   *
   * Necha kun oldin — sozlamadagi
   * `types[SUBSCRIPTION_EXPIRY].params.days` (yagona manba,
   * standart 3). Matn ham shablondan: bu yerda faqat "kimga va
   * qachon" hal qilinadi.
   *
   * Takror yubormaslik uchun shablonning `dailyLimit` iga
   * tayanmaymiz — u kunlik, ogohlantirish esa obuna davrida
   * **bir marta** bo'lishi kerak. Shuning uchun oxirgi
   * oyna ichida shu turdagi yozuv bor-yo'qligi tekshiriladi.
   *
   * **Faqat avtomatik yangilanmaydigan** obunalar (2026-11-05):
   * avtomatik yangilanadiganlar `SUBSCRIPTION_RENEW_SOON` oladi
   * ("yangilanadi"), bu shablon esa "tugaydi, uzaytiring" deydi —
   * ikkisi bir odamga ketsa qarama-qarshi bo'lardi. Ilgari bu filtr
   * ataylab yo'q edi, chunki avtomatik uzaytirish umuman yo'q edi.
   *
   * Filtr **rubilnikka bog'langan**: `subscription.autoRenew.isEnabled`
   * o'chirilgan bo'lsa yangilash yurishi umuman bo'lmaydi, ya'ni
   * `autoRenew: true` qatorlar na yangilanar, na ogohlantirish olardi —
   * foydalanuvchi kirishni jimgina yo'qotardi.
   */
  /**
   * Avtomatik yangilash rubilnigi (`subscription.autoRenew.isEnabled`).
   *
   * Sozlama o'qilmasa `false` deb qaraladi — o'shanda ogohlantirish
   * **hammaga** ketadi. Bu xavfsiz tomon: ortiqcha ogohlantirish
   * jimgina yo'qolgan kirishdan yaxshi.
   */
  private async isAutoRenewEnabled(): Promise<boolean> {
    try {
      const value = (await this.settings.get('subscription')) as {
        autoRenew?: { isEnabled?: unknown };
      } | null;
      return value?.autoRenew?.isEnabled === true;
    } catch {
      return false;
    }
  }

  private async scanExpiringSubscriptions(): Promise<void> {
    const rules = parseNotificationRules(await this.settings.get('notificationTemplates'));
    const days = rules.types.get(NotificationType.SUBSCRIPTION_EXPIRY)?.days ?? 3;
    const autoRenewEnabled = await this.isAutoRenewEnabled();

    const now = new Date();
    const cutoff = new Date(now.getTime() + days * DAY_MS);
    const rows: { user_id: string; expires_at: Date; plan: LocalizedText }[] =
      await this.userRepo.query(
        `SELECT DISTINCT ON (s."userId")
                s."userId" AS user_id, s."expiresAt" AS expires_at, p.name AS plan
           FROM user_subscriptions s
           JOIN subscription_plans p ON p.id = s."planId"
          WHERE s.status = 'ACTIVE'
            AND s.deleted_at IS NULL
            AND ($5::boolean = false OR s."autoRenew" = false)
            AND s."expiresAt" BETWEEN $1::timestamptz AND $2::timestamptz
            -- Obunani muddatidan oldin uzaytirgan odamda **ikkita**
            -- faol qator bo'ladi: eskisi o'z muddati bilan qoladi,
            -- yangisi uning ustiga qo'yiladi (confirm da
            -- startsAt = eskisining expiresAt i). Eskisiga qarab
            -- yuborsak, kirishi yana bir oy davom etadigan odamga
            -- "obunangiz tugayapti" degan xabar ketardi.
            AND NOT EXISTS (
              SELECT 1 FROM user_subscriptions later
               WHERE later."userId" = s."userId"
                 AND later.status = 'ACTIVE'
                 AND later.deleted_at IS NULL
                 AND later."expiresAt" > s."expiresAt"
            )
            AND NOT EXISTS (
              SELECT 1 FROM notifications n
               WHERE n."userId" = s."userId"
                 AND n.type = 'SUBSCRIPTION_EXPIRY'
                 AND n.created_at >= $1::timestamptz - ($3 || ' days')::interval
            )
          -- Bir foydalanuvchida bir xil muddatli ikkita qator
          -- qolsa ham bitta ogohlantirish ketsin: NOT EXISTS
          -- bitta so'rov ichida hali yozilmagan qatorlarni
          -- ko'rmaydi.
          ORDER BY s."userId", s."expiresAt" DESC
          LIMIT $4`,
        [now, cutoff, String(days + 1), SCAN_BATCH, autoRenewEnabled],
      );

    let sent = 0;
    for (const row of rows) {
      const left = Math.max(1, Math.ceil((row.expires_at.getTime() - now.getTime()) / DAY_MS));
      const result = await this.templates.send('SUBSCRIPTION_EXPIRY', row.user_id, {
        days: left,
        // Ko'p tilli: tarif nomi ham qabul qiluvchining tilida.
        plan: row.plan ?? { uz: '' },
        date: row.expires_at.toISOString().slice(0, 10),
      });
      if (result.sent) sent += 1;
    }

    if (rows.length > 0) {
      this.logger.log(`Obuna muddati skaneri: ${rows.length} qator, ${sent} ogohlantirish`);
    }
  }

  /**
   * Adminning kengaytirilgan yuborishi (§8).
   *
   * Jim soatlarda (§4.3) in-app yozuv **darhol** yaratiladi,
   * push esa oraliq tugaganda alohida ish bilan yuboriladi:
   * tungi push foydalanuvchini uyg'otardi, ertalab kelgan
   * bildirishnoma esa o'z vaqtida.
   */
  private async adminSend(data: AdminSendJobData, jobId: string): Promise<void> {
    const pushOnly = jobId.endsWith(PUSH_SUFFIX);
    const quiet = pushOnly ? null : await this.quietDelay();
    const mode = quiet ? 'IN_APP' : pushOnly ? 'PUSH' : 'BOTH';

    // Kechiktirilgan push **segmentni qaytadan hisoblamaydi**:
    // birinchi yurishda in-app yozuv olganlarga yuboriladi.
    // Aks holda oraliqda segmentga kirgan odam (obuna sotib
    // olgan, muallifni kuzata boshlagan) ortida hech narsa
    // yo'q push olar, chiqib ketgani esa yozuvi bor-u pushsiz
    // qolardi.
    const filter = pushOnly
      ? this.deliveredFilter(data)
      : segmentFilter(data.segment, data.level ?? undefined);
    // Raqamlash **birdan**: so'rovga faqat shu parametrlar
    // beriladi, `LIMIT`/`OFFSET` esa konstanta va ichki
    // hisoblagich. Noto'g'ri boshlansa, parametri bor
    // segmentlar ($2 so'ralib, bitta qiymat berilgani uchun)
    // har urinishda yiqilar va hech kim xabar olmasdi.
    const where = numberPlaceholders(filter.where, 1);
    let skip = 0;
    let sent = 0;

    for (;;) {
      const rows: { id: string }[] = await this.userRepo.query(
        `SELECT u.id
           FROM users u
          WHERE u."isActive" = true AND u.deleted_at IS NULL AND ${where}
          ORDER BY u.created_at ASC
          LIMIT ${USER_BATCH} OFFSET ${skip}`,
        filter.params,
      );
      if (!rows.length) break;

      sent += await this.notifications.sendRich(
        rows.map((row) => row.id),
        data,
        mode,
      );
      skip += rows.length;
    }

    // `mode` — **bu yurishning** yetkazish rejimi (jim soatlar va
    // kechiktirilgan push uchun), `channels` **emas**. Ikkisi logda
    // yonma-yon va nomi bilan chiqadi: adminka ishchisi `BOTH` ni
    // `channels` deb o'qib, "`IN_APP_ONLY` hisobga olinmadi" deb
    // o'ylagan edi (2026-11-06). Push esa aynan `data.push` bilan
    // boshqariladi — `sendRich` dagi darvoza.
    const channels = data.push ? 'PUSH_AND_IN_APP' : 'IN_APP_ONLY';
    this.logger.log(
      `Admin yuborish (segment ${data.segment.type}, channels ${channels}, ` +
        `yurish ${mode}): ${sent} foydalanuvchiga yetkazildi`,
    );

    if (quiet && data.push) {
      // Push jim soatlardan keyin — qabul qiluvchilar shu
      // yurishda yozuv olganlar bo'yicha aniqlanadi.
      await this.queue.add(ADMIN_SEND_JOB, data, {
        jobId: `${data.id}${PUSH_SUFFIX}`,
        delay: quiet,
        removeOnComplete: true,
        removeOnFail: 100,
      });
      this.logger.log(`Push jim soatlar tufayli ${Math.round(quiet / 60000)} daqiqaga surildi`);
    }
  }

  /**
   * Birinchi yurishda shu yuborishdan in-app yozuv olganlar.
   *
   * Aynan `send_id` bo'yicha. Tur va vaqt bo'yicha taxmin
   * qilish yaramasdi: o'sha oynadagi boshqa yuborish yoki
   * tizim bildirishnomasi ham mos kelib, push begona
   * odamlarga ketardi.
   */
  private deliveredFilter(data: AdminSendJobData): { where: string; params: unknown[] } {
    return {
      where: `EXISTS (
        SELECT 1 FROM notifications n
         WHERE n."userId" = u.id
           AND n.send_id = $$::uuid)`,
      params: [data.id],
    };
  }

  /**
   * Hozir jim soatlar bo'lsa — oraliq tugashigacha qolgan ms,
   * aks holda `null`.
   */
  private async quietDelay(): Promise<number | null> {
    const rules = parseNotificationRules(await this.settings.get('notificationTemplates'));
    const quiet = rules.limits.quietHours;
    if (!quiet.isEnabled) return null;

    // Oraliq Asia/Tashkent bo'yicha (§4.3).
    const now = new Date();
    const local = new Date(now.getTime() + TASHKENT_OFFSET_MS);
    const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
    if (!inQuietHours(quiet, minutes)) return null;

    const until = quiet.toMinutes > minutes ? quiet.toMinutes : quiet.toMinutes + 24 * 60;
    return (until - minutes) * 60 * 1000;
  }

  /** Hammaga yuborish — foydalanuvchilar batch'lab o'qiladi (xotira barqaror). */
  private async broadcast(data: BroadcastJobData): Promise<void> {
    let skip = 0;
    let sent = 0;
    for (;;) {
      const users = await this.userRepo.find({
        where: { isActive: true },
        select: { id: true },
        order: { createdAt: 'ASC' },
        skip,
        take: USER_BATCH,
      });
      if (users.length === 0) {
        break;
      }
      // Butun partiyani ~3 so'rovda yuboramiz (per-user N+1 emas).
      sent += await this.notifications.sendBatch(
        users.map((u) => u.id),
        data.type,
        data.title,
        data.body,
        data.refId,
      );
      skip += users.length;
    }
    this.logger.log(`Broadcast yakunlandi: ${sent} foydalanuvchiga yuborildi`);
  }

  /**
   * Muddati LICENSE_EXPIRY_WARN_DAYS ichida tugaydigan litsenziyalar uchun
   * ogohlantirish. Takror yubormaslik uchun oxirgi 7 kunda shu kitob bo'yicha
   * LICENSE_EXPIRY yuborilgan bo'lsa o'tkazib yuboriladi.
   */
  private async scanExpiringLicenses(): Promise<void> {
    const now = new Date();
    const cutoff = new Date(now.getTime() + LICENSE_EXPIRY_WARN_DAYS * DAY_MS);
    const expiring = await this.licenseRepo.find({
      where: { expiresAt: Between(now, cutoff) },
      take: SCAN_BATCH,
    });

    // Dedup'ni bitta so'rovda yig'amiz (qator-bo'yicha findOne N+1 emas).
    const seen = await this.recentlyNotified(
      NotificationType.LICENSE_EXPIRY,
      expiring.map((l) => l.userId),
      now,
    );

    let sent = 0;
    for (const license of expiring) {
      if (seen.has(`${license.userId}|${license.bookId}`)) {
        continue;
      }
      const days = Math.max(1, Math.ceil((license.expiresAt.getTime() - now.getTime()) / DAY_MS));
      const ok = await this.notifications.sendToUser(
        license.userId,
        NotificationType.LICENSE_EXPIRY,
        {
          uz: 'Litsenziya muddati tugayapti',
          'uz-Cyrl': 'Литсензия муддати тугаяпти',
          ru: 'Срок лицензии истекает',
          en: 'License is expiring',
        },
        {
          uz: `Kitobingizning offline kirish muddati ${days} kundan so'ng tugaydi. Internetga ulanib yangilang.`,
          'uz-Cyrl': `Китобингизнинг офлайн кириш муддати ${days} кундан сўнг тугайди. Интернетга уланиб янгиланг.`,
          ru: `Офлайн-доступ к книге истекает через ${days} дн. Подключитесь к интернету, чтобы продлить.`,
          en: `Your offline access to the book expires in ${days} day(s). Connect to the internet to renew.`,
        },
        license.bookId,
      );
      if (ok) sent++;
    }
    this.logger.log(`Litsenziya skaneri: ${expiring.length} tekshirildi, ${sent} ogohlantirildi`);
  }

  /**
   * "Davom ettiring" eslatmasi. Boshlangan (1–99%), lekin REMINDER_IDLE_DAYS dan
   * beri harakatsiz turgan kitoblar bo'yicha — **har foydalanuvchiga bitta**
   * xabar (eng oxirgi o'qilgan kitob haqida), haftada ko'pi bilan bir marta.
   * Foydalanuvchi hozir kitobga kira olmasa (obuna tugagan, kitob chop etilmagan)
   * eslatma yuborilmaydi — kirishni `AccessService` hal qiladi.
   */
  private async scanIdleReading(): Promise<void> {
    const now = new Date();
    const idleBefore = new Date(now.getTime() - REMINDER_IDLE_DAYS * DAY_MS);
    const idle = await this.progressRepo.find({
      where: {
        // Foiz endi o'nlik: `Between(1, 99)` (0,1) va (99,100) oraliqlarini
        // tushirib qoldirardi — 700 betli kitobning 4 beti = 0.57%.
        percent: And(MoreThan(0), LessThan(100)),
        updatedAt: LessThan(idleBefore),
      },
      // Eng yaqinda o'qilgan birinchi — foydalanuvchi uchun aynan shu kitob tanlanadi.
      order: { updatedAt: 'DESC' },
      take: SCAN_BATCH,
    });

    // Foydalanuvchi bo'yicha guruhlash (tartib saqlanadi: eng yaqin o'qilgan birinchi).
    const byUser = new Map<string, ReadingProgress[]>();
    for (const progress of idle) {
      const list = byUser.get(progress.userId);
      if (list) list.push(progress);
      else byUser.set(progress.userId, [progress]);
    }

    // Dedup foydalanuvchi bo'yicha: oxirgi 7 kunda REMINDER olgan bo'lsa — o'tkazamiz.
    const recentlyReminded = await this.recentlyNotifiedUsers(
      NotificationType.REMINDER,
      [...byUser.keys()],
      now,
    );

    const books = await this.loadBooks([...new Set(idle.map((p) => p.bookId))]);

    let sent = 0;
    for (const [userId, progresses] of byUser) {
      if (recentlyReminded.has(userId)) {
        continue;
      }
      const progress = await this.pickAccessibleProgress(userId, progresses, books);
      if (!progress) {
        continue;
      }
      const ok = await this.notifications.sendToUser(
        userId,
        NotificationType.REMINDER,
        {
          uz: "O'qishni davom ettiring",
          'uz-Cyrl': 'Ўқишни давом эттиринг',
          ru: 'Продолжите чтение',
          en: 'Continue reading',
        },
        {
          uz: `Boshlagan kitobingiz sizni kutyapti — ${progress.percent}% o'qildi.`,
          'uz-Cyrl': `Бошлаган китобингиз сизни кутяпти — ${progress.percent}% ўқилди.`,
          ru: `Начатая книга ждёт вас — прочитано ${progress.percent}%.`,
          en: `Your book is waiting — ${progress.percent}% read.`,
        },
        progress.bookId,
      );
      if (ok) sent++;
    }
    this.logger.log(
      `Eslatma skaneri: ${idle.length} qator, ${byUser.size} foydalanuvchi, ${sent} eslatma yuborildi`,
    );
  }

  /**
   * Foydalanuvchining harakatsiz kitoblari ichidan **hozir kirishi mumkin**
   * bo'lgan birinchisini tanlaydi (ro'yxat eng yaqin o'qilgan birinchi tartibda).
   * Hech biriga kira olmasa (masalan obuna tugagan) — null.
   */
  private async pickAccessibleProgress(
    userId: string,
    progresses: ReadingProgress[],
    books: Map<string, Book>,
  ): Promise<ReadingProgress | null> {
    for (const progress of progresses) {
      const book = books.get(progress.bookId);
      // Format ham tekshiriladi: audio obunachiga ocholmaydigan e-kitob
      // haqida "davom ettiring" eslatmasi ketmasin.
      if (book && (await this.access.canAccess(userId, book, progress.format))) {
        return progress;
      }
    }
    return null;
  }

  /** Kitoblarni bitta so'rovda olib `bookId → Book` xaritasiga yig'adi. */
  private async loadBooks(bookIds: string[]): Promise<Map<string, Book>> {
    if (bookIds.length === 0) {
      return new Map();
    }
    const books = await this.bookRepo.find({ where: { id: In(bookIds) } });
    return new Map(books.map((b) => [b.id, b]));
  }

  /**
   * Oxirgi 7 kunda shu turdagi bildirishnoma olgan foydalanuvchilar to'plami
   * (refId'dan qat'i nazar — foydalanuvchi bo'yicha dedup).
   */
  private async recentlyNotifiedUsers(
    type: NotificationType,
    userIds: string[],
    now: Date,
  ): Promise<Set<string>> {
    if (userIds.length === 0) {
      return new Set();
    }
    const recent = await this.notificationRepo.find({
      where: {
        type,
        userId: In(userIds),
        createdAt: MoreThan(new Date(now.getTime() - 7 * DAY_MS)),
      },
      select: { userId: true },
    });
    return new Set(recent.map((n) => n.userId));
  }

  /**
   * Berilgan foydalanuvchilarga oxirgi 7 kunda shu turdagi yuborilgan
   * bildirishnomalarni bitta so'rovda olib `userId|refId` Set'iga yig'adi
   * (dedup uchun — qator-bo'yicha findOne o'rniga).
   */
  private async recentlyNotified(
    type: NotificationType,
    userIds: string[],
    now: Date,
  ): Promise<Set<string>> {
    if (userIds.length === 0) {
      return new Set();
    }
    const recent = await this.notificationRepo.find({
      where: {
        type,
        userId: In([...new Set(userIds)]),
        createdAt: MoreThan(new Date(now.getTime() - 7 * DAY_MS)),
      },
      select: { userId: true, refId: true },
    });
    return new Set(recent.map((n) => `${n.userId}|${n.refId}`));
  }
}
