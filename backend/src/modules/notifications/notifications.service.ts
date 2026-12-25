import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { In, IsNull, Repository } from 'typeorm';
import { PaginatedResult, PaginationDto } from '@common/dto';
import {
  CONTENT_LOCALES,
  ContentLocale,
  DEFAULT_CONTENT_LOCALE,
  LocalizedText,
  localize,
} from '@common/localization';
import { User } from '@modules/users/entities/user.entity';
import { Device } from '@modules/devices/device.entity';
import { auditLabel } from '@modules/audit/audit-label';
import { AuditService } from '@modules/audit/audit.service';
import { parseLevelRules } from '@modules/gamification/level-rules';
import { SettingsService } from '@modules/settings/settings.service';
import { Book } from '@modules/catalog/books/book.entity';
import { ADMIN_SEND_VARS, templatePlaceholders } from './template-vars';
import { Notification } from './notification.entity';
import { EYEBROW_MAX, TITLE_MAX, clamp, render } from './notification-template.service';
import { isAllowedDeepLink } from './deep-link';
import { LevelBound, SegmentType, numberPlaceholders, segmentFilter } from './segment';
import { NotificationPreference } from './notification-preference.entity';
import {
  BOOKLESS_TYPES,
  NotificationCategory,
  NotificationSubtype,
  NotificationType,
  categoryOf,
} from './notification-type.enum';
import { FcmService } from './fcm.service';
import {
  ADMIN_SEND_JOB,
  AdminSendJobData,
  BROADCAST_JOB,
  BroadcastJobData,
  NOTIFICATIONS_QUEUE,
} from './notifications.constants';
import {
  AdminSendNotificationDto,
  AdminSendResultDto,
  BroadcastDto,
  NotificationDto,
  NotificationFilter,
  SendSegmentDto,
  UpdatePreferencesDto,
} from './dto/notification.dto';

/**
 * Bildirishnoma yuboruvchisi (§3.25) — ilova shu nomni
 * ko'rsatadi.
 */
const SENDER_NAME = 'Falaq Nashr';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
    @InjectRepository(NotificationPreference)
    private readonly prefRepo: Repository<NotificationPreference>,
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly queue: Queue<BroadcastJobData | AdminSendJobData>,
    private readonly fcm: FcmService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    // Admin tarqatmasidagi `{bookTitle}` ni to'ldirish uchun (§7.3).
    @InjectRepository(Book)
    private readonly books: Repository<Book>,
  ) {}

  /** LocalizedText'ni foydalanuvchi tiliga hal qiladi (fallback uz). */
  private resolveLang(language: string | null | undefined): ContentLocale {
    return CONTENT_LOCALES.includes(language as ContentLocale)
      ? (language as ContentLocale)
      : DEFAULT_CONTENT_LOCALE;
  }

  /**
   * Tokenlar ro'yxatiga push yuboradi (parallel) va yaroqsiz (UNREGISTERED)
   * tokenlarni `devices` jadvalidan tozalaydi — aks holda ular har broadcast'da
   * qayta urinilib, behuda so'rov va log toshqini hosil qiladi. Yuborishga
   * urinilgan token sonini qaytaradi.
   */
  private async pushToTokens(
    tokens: string[],
    title: string,
    body: string,
    data: Record<string, string>,
  ): Promise<number> {
    if (tokens.length === 0) {
      return 0;
    }
    const results = await Promise.all(
      tokens.map((token) => this.fcm.sendToToken(token, title, body, data)),
    );
    const stale = tokens.filter((_, i) => results[i] === 'invalid-token');
    if (stale.length > 0) {
      // Faqat **token** bo'shatiladi, qator o'chirilmaydi
      // (`PUSH-DUPLICATE-FIX.md` §5.3 ikkalasiga ham ruxsat
      // beradi). Qatorda qurilmaning RSA ochiq kaliti bor va
      // litsenziya shunga tayanadi: uni o'chirsak, push tokeni
      // eskirgani uchun foydalanuvchi **yuklab olingan
      // kitobini ocholmay qolardi** (`license.device_not_found`).
      // Eskirgan token esa kitob o'qishga umuman aloqasiz.
      await this.deviceRepo.update({ fcmToken: In(stale) }, { fcmToken: null });
      this.logger.debug(`${stale.length} yaroqsiz FCM token bo'shatildi.`);
    }
    return tokens.length;
  }

  // ── Foydalanuvchi ───────────────────────────────────────────────

  /** Mening bildirishnomalarim (sahifalangan, yangi birinchi). */
  async listMine(
    userId: string,
    pagination: PaginationDto,
    filter?: NotificationFilter,
  ): Promise<PaginatedResult<NotificationDto>> {
    const [items, total] = await this.repo.findAndCount({
      // `userId` spreaddan **keyin**: filtr qaytargan obyekt uni
      // tasodifan bosib keta olmasin.
      where: filterWhere(filter).map((condition) => ({ ...condition, userId })),
      order: { createdAt: 'DESC' },
      skip: pagination.skip,
      take: pagination.limit,
    });
    return new PaginatedResult(
      items.map((n) => NotificationDto.from(n)),
      total,
      pagination.page,
      pagination.limit,
    );
  }

  /** O'qilmaganlar soni (badge). */
  unreadCount(userId: string): Promise<number> {
    return this.repo.count({ where: { userId, isRead: false } });
  }

  /** Bittasini o'qilgan deb belgilash. */
  async markRead(userId: string, id: string): Promise<NotificationDto> {
    const notification = await this.repo.findOne({ where: { id, userId } });
    if (!notification) {
      throw new NotFoundException('notification.not_found');
    }
    notification.isRead = true;
    await this.repo.save(notification);
    return NotificationDto.from(notification);
  }

  /** Hammasini o'qilgan deb belgilash. */
  async markAllRead(userId: string): Promise<void> {
    await this.repo.update({ userId, isRead: false }, { isRead: true });
  }

  /** Sozlamalarim (yozuv bo'lmasa — hammasi yoqiq). */
  async getPreferences(userId: string): Promise<UpdatePreferencesDto> {
    const pref = await this.prefRepo.findOne({ where: { userId } });
    return { enabled: pref?.enabled ?? true, disabledTypes: pref?.disabledTypes ?? [] };
  }

  /** Sozlamalarni yangilash (qisman upsert — faqat berilgan maydon). */
  async updatePreferences(
    userId: string,
    dto: UpdatePreferencesDto,
  ): Promise<UpdatePreferencesDto> {
    const pref =
      (await this.prefRepo.findOne({ where: { userId } })) ??
      this.prefRepo.create({ userId, enabled: true, disabledTypes: [] });
    if (dto.enabled !== undefined) pref.enabled = dto.enabled;
    if (dto.disabledTypes !== undefined) pref.disabledTypes = dto.disabledTypes;
    await this.prefRepo.save(pref);
    return { enabled: pref.enabled, disabledTypes: pref.disabledTypes };
  }

  // ── Yuborish ────────────────────────────────────────────────────

  /** Admin: hammaga yuborishni navbatga qo'yadi (og'ir ish — background). */
  async broadcast(dto: BroadcastDto): Promise<void> {
    await this.queue.add(
      BROADCAST_JOB,
      {
        type: dto.type,
        title: dto.title,
        body: dto.body,
        refId: dto.refId,
      },
      { removeOnComplete: true, removeOnFail: 100 },
    );
  }

  /**
   * Admin: kengaytirilgan yuborish (§8).
   *
   * Og'ir ish navbatda: segment yuz minglab odamni qamrashi
   * mumkin. Bu yerda faqat tekshiruv, taxminiy son va navbatga
   * qo'yish bo'ladi, shuning uchun adminka darhol javob oladi.
   */
  async adminSend(dto: AdminSendNotificationDto, adminId: string): Promise<AdminSendResultDto> {
    this.validateSegment(dto.segment);
    this.validateLinks(dto);
    // Kichik tur **faqat `NEW_BOOK` turida** (`notification-type.enum.ts`):
    // uchala qiymat ham yangi kitob xabarining ichki farqi. Boshqa
    // turga yozilsa, ilova `PROMO` ni "so'ragan kitobingiz chiqdi"
    // ikonkasi bilan ko'rsatardi.
    if (dto.subtype && dto.type !== NotificationType.NEW_BOOK) {
      throw new BadRequestException('notification.subtype_requires_new_book');
    }
    await this.assertPlaceholders(dto);

    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (scheduledAt && scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestException('notification.scheduled_in_past');
    }

    // Daraja bazada kod va yong'oq soni bilan saqlanadi,
    // segmentda esa raqam: sozlamadagi ro'yxat ularni bog'laydi.
    const level =
      dto.segment.type === 'LEVEL' ? await this.levelBound(dto.segment.minLevel ?? 1) : null;

    const estimatedRecipients = await this.countSegment(dto.segment, level);
    const id = randomUUID();

    await this.queue.add(
      ADMIN_SEND_JOB,
      {
        id,
        type: dto.type,
        category: dto.category ?? null,
        subtype: dto.subtype ?? null,
        eyebrow: dto.eyebrow ?? null,
        title: dto.title,
        body: dto.body,
        imageUrl: dto.imageUrl ?? null,
        refId: dto.refId ?? null,
        deepLink: dto.deepLink?.trim() || null,
        meta: dto.meta ?? [],
        actions: (dto.actions ?? []).map((action) => ({
          label: action.label,
          deepLink: action.deepLink.trim(),
        })),
        segment: { ...dto.segment },
        level,
        push: dto.channels === 'PUSH_AND_IN_APP',
      } satisfies AdminSendJobData,
      {
        jobId: id,
        delay: scheduledAt ? scheduledAt.getTime() - Date.now() : undefined,
        removeOnComplete: true,
        removeOnFail: 100,
      },
    );

    // Bitta harakat bilan o'n minglab odamga xabar ketadi —
    // jurnalsiz qolmasin.
    await this.audit.record({
      actorId: adminId,
      action: 'NOTIFICATION_SEND',
      entityType: 'NOTIFICATION',
      entityId: id,
      entityLabel: auditLabel(dto.title, id),
      after: {
        type: dto.type,
        segment: dto.segment.type,
        channels: dto.channels,
        estimatedRecipients,
        scheduledAt: scheduledAt?.toISOString() ?? null,
      },
    });

    return {
      id,
      status: scheduledAt ? 'SCHEDULED' : 'QUEUED',
      estimatedRecipients,
      scheduledAt: scheduledAt?.toISOString() ?? null,
    };
  }

  /** Segmentning qo'shimcha maydonlari (§8 jadvali). */
  private validateSegment(segment: SendSegmentDto): void {
    const required: Partial<Record<SegmentType, boolean>> = {
      TIER: !!segment.tiers?.length,
      LANGUAGE: !!segment.languages?.length,
      LEVEL: segment.minLevel !== undefined,
      BOOK_READERS: !!segment.bookId,
      AUTHOR_FOLLOWERS: !!segment.authorId,
    };
    if (required[segment.type] === false) {
      throw new BadRequestException('notification.segment_incomplete');
    }
  }

  /**
   * Havolalar oq ro'yxatdanmi.
   *
   * Ilova havola bo'yicha navigatsiya qiladi, ya'ni bu kod ishga
   * tushirish nuqtasi: `javascript:` yoki `data:` havolasi
   * adminka orqali kirib qolmasligi kerak.
   */
  private validateLinks(dto: AdminSendNotificationDto): void {
    const links = [dto.deepLink ?? '', ...(dto.actions ?? []).map((action) => action.deepLink)];
    if (!links.every((link) => isAllowedDeepLink(link))) {
      throw new BadRequestException('notification.deep_link_not_allowed');
    }
  }

  /**
   * `minLevel` ning sozlamadagi tarjimasi: chegara yong'oq va
   * shu darajadan yuqori kodlar.
   *
   * Sozlama **to'g'ridan-to'g'ri** o'qiladi, `GamificationModule`
   * orqali emas: u allaqachon `NotificationsModule` ni import
   * qiladi (yutuq bildirishnomalari uchun), teskari yo'nalish
   * aylanma bog'liqlik bo'lardi.
   */
  private async levelBound(minLevel: number): Promise<LevelBound> {
    const { levels } = parseLevelRules(await this.settings.get('levels'));
    const target = levels.find((level) => level.number === minLevel);
    // Ro'yxatda yo'q daraja **rad etiladi**. Aks holda chegara
    // nolga tushar, segment esa `TRUE` ga aylanib, "7-darajadan
    // yuqori" deb mo'ljallangan kampaniya **butun bazaga**
    // ketardi — eng xavfli jimgina kengayish.
    if (!target) {
      throw new BadRequestException('notification.level_not_found');
    }
    return {
      minAcorns: target.minAcorns,
      codes: levels.filter((level) => level.number >= minLevel).map((level) => level.code),
    };
  }

  /** Segmentdagi faol foydalanuvchilar soni (taxminiy). */
  private async countSegment(
    segment: SendSegmentDto,
    level: LevelBound | null,
  ): Promise<number | null> {
    const filter = segmentFilter(segment, level ?? undefined);
    try {
      const rows = await this.userRepo.query(
        `SELECT COUNT(*)::int AS total
           FROM users u
          WHERE u."isActive" = true AND u.deleted_at IS NULL
            AND ${numberPlaceholders(filter.where, 1)}`,
        filter.params,
      );
      return Number(rows?.[0]?.total ?? 0);
    } catch (error) {
      // Son — faqat ma'lumot uchun (§8: "taxminiy, `null` bo'lishi
      // mumkin"). Uning xatosi yuborishni to'xtatmasin.
      this.logger.error('Segment sanalmadi', error as Error);
      return null;
    }
  }

  /**
   * Bitta foydalanuvchiga yuboradi: sozlamasini hurmat qiladi, in-app yozuvni
   * saqlaydi va (sozlangan bo'lsa) qurilmalariga push yuboradi.
   */
  async sendToUser(
    userId: string,
    type: NotificationType,
    title: LocalizedText,
    body: LocalizedText,
    refId?: string,
  ): Promise<boolean> {
    const pref = await this.prefRepo.findOne({ where: { userId } });
    // Global o'chirilgan yoki shu tur o'chirilgan — yubormaymiz (in-app ham, push ham).
    if (pref && pref.enabled === false) {
      return false;
    }
    if (pref?.disabledTypes.includes(type)) {
      return false;
    }

    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: { id: true, language: true },
    });
    const lang = this.resolveLang(user?.language);
    const t = localize(title, lang);
    const b = localize(body, lang);

    // Bir marta hisoblanadi va ikkala kanalda ham ishlatiladi: saqlangan
    // qator bilan push bir-biriga zid `refId` bermasin.
    const ref = bookRefOnly(type, refId);
    await this.repo.save(this.repo.create({ userId, type, title: t, body: b, refId: ref }));

    if (this.fcm.configured) {
      const devices = await this.deviceRepo.find({ where: { userId } });
      const data: Record<string, string> = ref ? { refId: ref, type } : { type };
      const tokens = Array.from(
        new Set(devices.map((d) => d.fcmToken).filter((tok): tok is string => !!tok)),
      );
      await this.pushToTokens(tokens, t, b, data);
    }
    return true;
  }

  /**
   * Adminning kengaytirilgan xabarini bir partiyaga yetkazadi (§8).
   *
   * `mode` — nima yuboriladi: `BOTH` (odatdagi), `IN_APP` (jim
   * soatlar — push keyinroq) yoki `PUSH` (jim soatlardan keyingi
   * ikkinchi yurish, in-app yozuv allaqachon bor).
   */
  /**
   * Biriktirilgan kitobning ko'p tilli sarlavhasi.
   *
   * Bitta so'rov: tarqatma til bo'yicha guruhlanadi, kitob esa
   * hamma uchun bitta.
   */
  private async bookTitleFor(bookId: string): Promise<LocalizedText | null> {
    const book = await this.books.findOne({
      where: { id: bookId },
      select: { id: true, title: true },
    });
    return book?.title ?? null;
  }

  /**
   * Matndagi `{x}` lar to'ldirilishini kafolatlaydi (§7.3).
   *
   * Bu yo'lda server **faqat kitob** o'zgaruvchilarini
   * (`{bookTitle}`, `{bookId}`) va faqat kitob biriktirilganda
   * to'ldiradi. Shuning uchun uchta shart tekshiriladi:
   *
   * 1. nom ruxsat etilganlar ichida (`{title}` — `GIFT_READY` ning
   *    o'zgaruvchisi, bu yerda to'ldirilmaydi);
   * 2. tur kitob havolasini **ko'taradi** — `bookRefOnly`
   *    `BOOKLESS_TYPES` da `refId` ni tashlab yuboradi, ya'ni
   *    `type: SYSTEM` + `refId` da `{bookTitle}` baribir
   *    to'ldirilmasdi;
   * 3. kitob **bazada bor** — o'chirilgan yoki noto'g'ri `refId`
   *    da matn qavslari bilan ketardi. Tekshiruv so'rov paytida,
   *    ya'ni admin darhol xato oladi (navbatdagi ish jimgina
   *    yiqilmaydi).
   *
   * `{name}` yo'q: tarqatma til bo'yicha guruhlab, bitta `INSERT`
   * bilan yoziladi.
   */
  private async assertPlaceholders(dto: AdminSendNotificationDto): Promise<void> {
    const used = templatePlaceholders(dto as unknown as Record<string, any>);
    if (!used.size) return;

    const carriesBook = !BOOKLESS_TYPES.includes(dto.type);
    const allowed: readonly string[] = dto.refId && carriesBook ? ADMIN_SEND_VARS : [];
    const unknown = [...used].filter((name) => !allowed.includes(name)).sort();
    const list = (names: readonly string[]) => names.map((name) => `{${name}}`).join(', ');

    if (unknown.length) {
      throw new BadRequestException({
        message: !carriesBook
          ? `${dto.type} turi kitob havolasini ko'tarmaydi, shuning uchun o'zgaruvchi ` +
            `to'ldirilmaydi. Olib tashlang: ${list(unknown)}`
          : dto.refId
            ? `Bu yo'lda faqat ${list(ADMIN_SEND_VARS)} to'ldiriladi. ` +
              `Noma'lum: ${list(unknown)}`
            : "O'zgaruvchi ishlatish uchun kitobni biriktiring (`refId`) — aks holda matn " +
              `qavslari bilan boradi. Topildi: ${list(unknown)}`,
        code: 'NOTIFICATION_PLACEHOLDER_NOT_SUPPORTED',
      });
    }

    if (!(await this.books.exists({ where: { id: dto.refId as string } }))) {
      throw new BadRequestException({
        message: "Biriktirilgan kitob topilmadi — o'zgaruvchi to'ldirilmasdi.",
        code: 'NOTIFICATION_BOOK_NOT_FOUND',
      });
    }
  }

  async sendRich(
    userIds: string[],
    job: AdminSendJobData,
    mode: 'BOTH' | 'IN_APP' | 'PUSH' = 'BOTH',
  ): Promise<number> {
    if (!userIds.length) return 0;

    const allowed = await this.allowedUsers(userIds, job.type);
    if (!allowed.length) return 0;

    const byLang = await this.groupByLanguage(allowed);
    const ref = bookRefOnly(job.type, job.refId ?? undefined);
    // Kitob biriktirilgan bo'lsa matndagi `{bookTitle}`/`{bookId}`
    // to'ldiriladi (§7.3). Ilgari bu yo'lda **hech narsa** o'rniga
    // qo'yilmasdi: admin shablon katalogidagi matnni
    // (`«{bookTitle}» endi audio formatda`) ko'chirib yuborsa,
    // foydalanuvchi aynan shu qavslarni ko'rardi.
    //
    // `{name}` bu yerda **yo'q**: tarqatma til bo'yicha guruhlab,
    // bitta `INSERT` bilan yoziladi, har foydalanuvchi uchun alohida
    // render qilish esa 50 000 kishilik yuborishni sekinlashtirardi.
    const bookTitle = ref ? await this.bookTitleFor(ref) : null;

    for (const [lang, ids] of byLang) {
      const vars = bookTitle
        ? { bookTitle: localize(bookTitle, lang), bookId: ref as string }
        : null;
      /** Render + ustun chegarasiga qisqartirish. */
      const fill = (text: string, max?: number): string => {
        const rendered = vars ? render(text, vars) : text;
        return max === undefined ? rendered : clamp(rendered, max);
      };

      // `clamp` **majburiy**: `title` 200, `eyebrow` 100 belgi
      // (`varchar` kengligi) va DTO shuncha bilan tekshiriladi —
      // lekin `{bookTitle}` **tekshiruvdan keyin** qo'yiladi. 190
      // belgilik sarlavha + 60 belgilik kitob nomi `INSERT` ni
      // yiqitar va **butun tarqatma** ishi to'xtab, BullMQ uni
      // o'sha ma'lumot bilan qayta urinib yurardi.
      const title = clamp(fill(localize(job.title, lang)), TITLE_MAX);
      const body = fill(localize(job.body, lang));

      if (mode !== 'PUSH') {
        // `orIgnore` — `(userId, send_id)` unikal indeksi bilan
        // birga: ish uzilib qayta yuborilsa, allaqachon yozilgan
        // foydalanuvchiga ikkinchi bildirishnoma yaratilmaydi.
        await this.repo
          .createQueryBuilder()
          .insert()
          .into(Notification)
          .values(
            ids.map((userId) => ({
              userId,
              sendId: job.id,
              type: job.type,
              title,
              body,
              refId: ref,
              category: (job.category as NotificationCategory | null) ?? null,
              // Kichik tur (D9-7): `AUTHOR_FOLLOWERS` segmentiga
              // yuborilgan "yangi kitob" xabarini ilova
              // `AUTHOR_NEW_RELEASE` deb ajrata oladi.
              subtype: (job.subtype as NotificationSubtype | null) ?? null,
              eyebrow: job.eyebrow ? fill(localize(job.eyebrow, lang), EYEBROW_MAX) : null,
              imageUrl: job.imageUrl,
              // Chiplar, tugmalar va havolalar ham render qilinadi:
              // shablon katalogidagi `falaq://book/{bookId}` ni
              // ko'chirgan admin aks holda o'lik havola yuborardi.
              meta: job.meta.length ? job.meta.map((item) => fill(localize(item, lang))) : null,
              actions: job.actions.length
                ? job.actions.map((action) => ({
                    label: fill(localize(action.label, lang)),
                    deepLink: fill(action.deepLink),
                  }))
                : null,
              deepLink: job.deepLink ? fill(job.deepLink) : job.deepLink,
              sender: SENDER_NAME,
            })),
          )
          .orIgnore()
          .execute();
      }

      if (mode !== 'IN_APP' && job.push && this.fcm.configured) {
        const devices = await this.deviceRepo.find({
          where: { userId: In(ids) },
          select: { fcmToken: true },
        });
        const tokens = Array.from(
          new Set(devices.map((d) => d.fcmToken).filter((tok): tok is string => !!tok)),
        );
        const data: Record<string, string> = ref
          ? { refId: ref, type: job.type }
          : { type: job.type };
        if (job.deepLink) data.deepLink = job.deepLink;
        await this.pushToTokens(tokens, title, body, data);
      }
    }
    return allowed.length;
  }

  /** Sozlamasi ruxsat beradigan foydalanuvchilar. */
  private async allowedUsers(userIds: string[], type: NotificationType): Promise<string[]> {
    const prefs = await this.prefRepo.find({
      where: { userId: In(userIds) },
      select: { userId: true, enabled: true, disabledTypes: true },
    });
    const blocked = new Set(
      prefs
        .filter((p) => p.enabled === false || p.disabledTypes.includes(type))
        .map((p) => p.userId),
    );
    return userIds.filter((id) => !blocked.has(id));
  }

  /** Foydalanuvchilarni afzal tili bo'yicha guruhlaydi (ko'pi bilan 4 guruh). */
  private async groupByLanguage(userIds: string[]): Promise<Map<ContentLocale, string[]>> {
    const users = await this.userRepo.find({
      where: { id: In(userIds) },
      select: { id: true, language: true },
    });
    const byLang = new Map<ContentLocale, string[]>();
    for (const user of users) {
      const lang = this.resolveLang(user.language);
      const group = byLang.get(lang);
      if (group) group.push(user.id);
      else byLang.set(lang, [user.id]);
    }
    return byLang;
  }

  /**
   * Bir guruh foydalanuvchiga bitta xabarni yuboradi (broadcast batch'i).
   * Sozlamalar, in-app yozuvlar va qurilmalar **partiya** so'rovlari bilan
   * olinadi — `sendToUser`'ni N marta chaqirishdagi N+1 o'rniga ~3 so'rov.
   */
  async sendBatch(
    userIds: string[],
    type: NotificationType,
    title: LocalizedText,
    body: LocalizedText,
    refId?: string,
  ): Promise<number> {
    if (userIds.length === 0) {
      return 0;
    }

    // Global o'chirgan yoki shu turni o'chirgan foydalanuvchilarni bitta so'rovda topamiz.
    const prefs = await this.prefRepo.find({
      where: { userId: In(userIds) },
      select: { userId: true, enabled: true, disabledTypes: true },
    });
    const blocked = new Set(
      prefs
        .filter((p) => p.enabled === false || p.disabledTypes.includes(type))
        .map((p) => p.userId),
    );
    const allowed = userIds.filter((id) => !blocked.has(id));
    if (allowed.length === 0) {
      return 0;
    }

    // Foydalanuvchilarni afzal tili bo'yicha guruhlaymiz (ko'pi bilan 4 guruh).
    const users = await this.userRepo.find({
      where: { id: In(allowed) },
      select: { id: true, language: true },
    });
    const byLang = new Map<ContentLocale, string[]>();
    for (const u of users) {
      const lang = this.resolveLang(u.language);
      const group = byLang.get(lang);
      if (group) group.push(u.id);
      else byLang.set(lang, [u.id]);
    }

    const ref = bookRefOnly(type, refId);
    const data: Record<string, string> = ref ? { refId: ref, type } : { type };
    let pushTokens = 0;
    // Har til guruhi uchun bitta INSERT + push (tarjimani bir marta hal qilamiz).
    for (const [lang, ids] of byLang) {
      const t = localize(title, lang);
      const b = localize(body, lang);
      await this.repo.insert(
        ids.map((userId) => ({ userId, type, title: t, body: b, refId: ref })),
      );
      if (this.fcm.configured) {
        const devices = await this.deviceRepo.find({
          where: { userId: In(ids) },
          select: { fcmToken: true },
        });
        const tokens = Array.from(
          new Set(devices.map((d) => d.fcmToken).filter((tok): tok is string => !!tok)),
        );
        pushTokens += await this.pushToTokens(tokens, t, b, data);
      }
    }
    // Diagnostika: nechta in-app, nechta push-token, FCM yoqilganmi.
    this.logger.log(
      `sendBatch: ${allowed.length} in-app, ${pushTokens} push-token, FCM=${this.fcm.configured}`,
    );
    return allowed.length;
  }
}

/**
 * `refId` ni turga qarab tozalaydi.
 *
 * Ilova `refId` ni **kitob id** deb oladi va `GET /books/:refId` ni
 * yuklaydi (§3.25). Kitobga bog'liq bo'lmagan turda (yutuq, obuna
 * muddati, tizim xabari) u yerga boshqa resurs id'si tushib qolsa,
 * ilova mavjud bo'lmagan kitobni so'rab, bildirishnomani ocholmaydi.
 * Manzil bunday turlarda faqat `deepLink` da bo'ladi.
 */
function bookRefOnly(type: NotificationType, refId?: string): string | null {
  if (!BOOKLESS_TYPES.includes(type)) {
    return refId ?? null;
  }
  if (refId) {
    // Jim tashlab yuborish xavfsiz (50 000 kishilik tarqatma bitta
    // noto'g'ri maydon tufayli yarmida to'xtamasin), lekin iz qolsin.
    new Logger('NotificationRef').warn(
      `${type} turida refId berilgan (${refId}) — tashlab yuborildi, manzil deepLink da bo'lishi kerak`,
    );
  }
  return null;
}

/**
 * `?filter=` ni `where` shartlariga aylantiradi (**YOKI** bilan
 * birlashadigan ro'yxat).
 *
 * Kategoriya odatda turdan hosil qilinadi va saqlanmaydi. Qo'lda
 * yuborishda esa admin uni almashtira oladi (§8) va u ustunga
 * yoziladi. Shuning uchun tab ikkita shartdan iborat: ustun aniq
 * shu kategoriya **yoki** ustun bo'sh va tur shu kategoriyaga
 * tushadi. Faqat turga qarasak, admin ko'chirgan xabar o'zi
 * tanlagan tabda ko'rinmasdi.
 */
function filterWhere(filter?: NotificationFilter): Record<string, unknown>[] {
  switch (filter) {
    case NotificationFilter.UNREAD:
      return [{ isRead: false }];
    case NotificationFilter.NEWS:
      return byCategory(NotificationCategory.NEWS);
    case NotificationFilter.ACHIEVEMENTS:
      return byCategory(NotificationCategory.ACHIEVEMENTS);
    default:
      return [{}];
  }
}

function byCategory(category: NotificationCategory): Record<string, unknown>[] {
  return [{ category }, { category: IsNull(), type: In(typesInCategory(category)) }];
}

/** Shu kategoriyaga tushadigan turlar. */
function typesInCategory(category: NotificationCategory): NotificationType[] {
  return Object.values(NotificationType).filter((type) => categoryOf(type) === category);
}
