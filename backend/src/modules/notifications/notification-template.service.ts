import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { ContentLocale, LocalizedText, localize } from '@common/localization';
import { SettingsService } from '@modules/settings/settings.service';
import { Book } from '@modules/catalog/books/book.entity';
import { Device } from '@modules/devices/device.entity';
import { User } from '@modules/users/entities/user.entity';
import { Notification, NotificationAction } from './notification.entity';
import { NotificationPreference } from './notification-preference.entity';
import { BOOKLESS_TYPES, NotificationSubtype, NotificationType } from './notification-type.enum';
import { FcmService } from './fcm.service';
import {
  NotificationRules,
  NotificationTemplate,
  inQuietHours,
  parseNotificationRules,
} from './notification-settings';

/** Kesh muddati (ms) — boshqa sozlama servislari bilan bir xil. */
const CACHE_TTL_MS = 60_000;

/** Asia/Tashkent — UTC+5, yozgi vaqt yo'q. */
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Bildirishnoma yuboruvchisi (§3.25). */
const SENDER_NAME = 'Falaq Nashr';

/**
 * Ismi yo'q foydalanuvchiga murojaat.
 *
 * Telefon bilan ro'yxatdan o'tgan odam ismini kiritmasligi mumkin,
 * matn esa "Tabriklaymiz, {name}!" bo'lib qolmasligi kerak.
 */
const NO_NAME: LocalizedText = {
  uz: 'kitobxon',
  'uz-Cyrl': 'китобхон',
  ru: 'читатель',
  en: 'reader',
};

/** `notifications` ustunlari kengligi. */
export const TITLE_MAX = 200;
export const EYEBROW_MAX = 100;

/**
 * Shablon o'zgaruvchisi.
 *
 * `LocalizedText` ham mumkin: kitob nomi yoki tarif nomi
 * **qabul qiluvchining tilida** qo'yilishi kerak, chaqiruvchi
 * esa u tilni bilmaydi. Shuning uchun tarjima shu yerda, matn
 * render qilinadigan joyda bajariladi — aks holda ruscha
 * jumlaga o'zbekcha kitob nomi tushib qolardi.
 */
export type TemplateVar = string | number | LocalizedText;
export type TemplateVars = Readonly<Record<string, TemplateVar>>;

export interface TemplateSendResult {
  sent: boolean;
  pushed: boolean;
  /** Nega yuborilmadi — jurnal va test uchun. */
  reason?: 'INACTIVE' | 'UNKNOWN_CODE' | 'OPTED_OUT' | 'DAILY_LIMIT';
}

/**
 * Avtomatik bildirishnomalar — `notificationTemplates.templates`
 * (`commerce-notifications-support.md` §4.2).
 *
 * Nega alohida servis: matn, havola, rasm va cheklovlar bitta
 * joyda bo'lishi kerak. Har chaqiruvchi (sharhga javob, obuna
 * muddati, yutuqlar) o'zicha matn yozsa, admin sozlamadan
 * o'zgartirgani hech qayerga ta'sir qilmasdi — hujjat esa aynan
 * buni va'da qiladi.
 *
 * Bu servis **cheklovlarni ham o'zi qo'llaydi**: foydalanuvchi
 * turni o'chirgan bo'lsa yubormaydi, shablonning kunlik
 * chegarasini (`dailyLimit`) hisoblaydi, jim soatlarda push
 * o'rniga faqat in-app yozuv qoldiradi va gamifikatsiya
 * push'larini kunlik chegara bilan cheklaydi.
 */
@Injectable()
export class NotificationTemplateService {
  private readonly logger = new Logger(NotificationTemplateService.name);
  private cache?: { rules: NotificationRules; expiresAt: number };

  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
    @InjectRepository(NotificationPreference)
    private readonly prefRepo: Repository<NotificationPreference>,
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    private readonly settings: SettingsService,
    private readonly fcm: FcmService,
  ) {}

  /**
   * Shablon bo'yicha bitta foydalanuvchiga yuboradi.
   *
   * Xato tashlamaydi: bildirishnoma — yon oqim, uning muammosi
   * sharhga javob berish yoki obunani uzaytirishni to'xtatmasligi
   * kerak. Natija qaytariladi va chaqiruvchi xohlasa jurnalga
   * yozadi.
   */
  async send(code: string, userId: string, vars: TemplateVars = {}): Promise<TemplateSendResult> {
    try {
      return await this.deliver(code, userId, vars);
    } catch (error) {
      this.logger.error(`Shablon yuborilmadi (${code}, ${userId})`, error as Error);
      return { sent: false, pushed: false };
    }
  }

  private async deliver(
    code: string,
    userId: string,
    rawVars: TemplateVars,
  ): Promise<TemplateSendResult> {
    const rules = await this.rules();
    const template = rules.templates.get(code);
    if (!template) return { sent: false, pushed: false, reason: 'UNKNOWN_CODE' };
    if (!template.isActive) return { sent: false, pushed: false, reason: 'INACTIVE' };

    if (!(await this.allowed(userId, template.type))) {
      return { sent: false, pushed: false, reason: 'OPTED_OUT' };
    }
    if (await this.overDailyLimit(userId, template)) {
      return { sent: false, pushed: false, reason: 'DAILY_LIMIT' };
    }

    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: { id: true, language: true, fullName: true },
    });
    const lang = (user?.language as ContentLocale) ?? 'uz';
    // `{name}` — qabul qiluvchining ismi. Har shablonda ishlatish
    // mumkin (§4.2 jadvali uni **har bir** kodda sanab o'tadi), ya'ni
    // uni chaqiruvchilardan talab qilish xato bo'lardi: admin matnga
    // `{name}` yozishi bilan jumla literal "{name}" bilan ketardi.
    // Chaqiruvchi ataylab boshqa qiymat bergan bo'lsa, o'shasi
    // ustun turadi.
    // `||` ataylab, `??` emas: eski va ijtimoiy kirish orqali
    // kelgan qatorlarda `fullName` **bo'sh satr** bo'lishi mumkin
    // va u holda matn "Tabriklaymiz, !" bo'lib chiqardi.
    const vars = localizeVars({ name: user?.fullName || NO_NAME, ...rawVars }, lang);

    // Ustun kengligi (`varchar`) chegarasi shu yerda qo'llanadi:
    // shablon matni + almashtirilgan qiymat (kitob nomi, tarif)
    // undan oshsa, `INSERT` yiqilar va bildirishnoma
    // **jimgina yo'qolardi** — `send()` xatoni yutadi.
    const title = clamp(render(localize(template.title, lang), vars), TITLE_MAX);
    const body = render(localize(template.body, lang), vars);
    const deepLink = template.deepLink ? render(template.deepLink, vars) : null;
    // `refId` ni ilova **kitob id** deb oladi va
    // `GET /books/:refId` ni yuklaydi (§3.25), shuning uchun
    // kitobga bog'liq bo'lmagan turda u bo'sh qolishi kerak.
    const bookId =
      typeof vars.bookId === 'string' && !BOOKLESS_TYPES.includes(template.type)
        ? vars.bookId
        : null;

    const push = await this.pushAllowed(userId, template, rules);
    const pushedAt = push ? new Date() : null;

    const notification = await this.repo.save(
      this.repo.create({
        userId,
        type: template.type,
        templateCode: code,
        // `subtype` = shablon kodi, agar u e'lon qilingan kichik
        // turlardan bo'lsa (D9-7, mobil feedback §2.1). Ilova
        // noma'lum `type` ni ikonkasiz "unknown" deb ko'rsatadi,
        // shuning uchun `NEW_BOOK` ning ichki farqi aynan shu
        // maydonda.
        //
        // Shablonlardan ikkitasi to'ldiradi: `NEW_AUDIO_EDITION` va
        // `BOOK_REQUEST_FULFILLED`. `AUTHOR_NEW_RELEASE` ga shablon
        // yo'q — kuzatilayotgan muallifning kitobi **admin
        // yuborishi** orqali ketadi (`AUTHOR_FOLLOWERS` segmenti),
        // o'sha yerda `subtype` qo'lda beriladi.
        subtype: subtypeOf(code),
        title,
        body,
        // Ilova `refId` ni kitob id deb oladi (§3.25), shuning
        // uchun faqat kitobga oid shablonlarda to'ldiriladi.
        refId: bookId,
        eyebrow: template.eyebrow
          ? clamp(render(localize(template.eyebrow, lang), vars), EYEBROW_MAX)
          : null,
        imageUrl: await this.imageFor(template, vars),
        actions: this.actionsFor(template, lang, vars),
        deepLink,
        sender: SENDER_NAME,
        pushedAt,
      }),
    );

    if (push) {
      const data: Record<string, string> = { type: template.type };
      // Push bilan kelgan bildirishnomada ham kichik tur bo'lsin:
      // ro'yxat API'sida bor, push'da yo'q bo'lsa faqat push ko'rgan
      // ilova ikonkani tanlay olmasdi.
      if (notification.subtype) data.subtype = notification.subtype;
      if (bookId) data.refId = bookId;
      if (deepLink) data.deepLink = deepLink;
      const delivered = await this.pushTo(userId, title, body, data);
      if (!delivered) {
        // Token umuman bo'lmasa chegarani yemasin.
        await this.repo.update({ id: notification.id }, { pushedAt: null });
        return { sent: true, pushed: false };
      }
    }
    return { sent: true, pushed: push };
  }

  /** Foydalanuvchi shu turni o'chirmaganmi. */
  private async allowed(userId: string, type: NotificationType): Promise<boolean> {
    const pref = await this.prefRepo.findOne({ where: { userId } });
    if (!pref) return true;
    if (pref.enabled === false) return false;
    return !pref.disabledTypes.includes(type);
  }

  /** Shablonning kunlik chegarasi (§4.2 `dailyLimit`). */
  private async overDailyLimit(userId: string, template: NotificationTemplate): Promise<boolean> {
    if (template.dailyLimit === null) return false;

    const { from, to } = tashkentDay(new Date());
    const sent = await this.repo.count({
      where: { userId, templateCode: template.code, createdAt: Between(from, to) },
    });
    return sent >= template.dailyLimit;
  }

  /**
   * Push yuborilsinmi: jim soatlar va gamifikatsiya chegarasi
   * (§4.3).
   *
   * In-app yozuv har holda yaratiladi — foydalanuvchi ilovani
   * ochganda uni ko'radi.
   */
  private async pushAllowed(
    userId: string,
    template: NotificationTemplate,
    rules: NotificationRules,
  ): Promise<boolean> {
    if (!this.fcm.configured) return false;

    // `REMINDER` — istisno: vaqtni foydalanuvchining o'zi
    // tanlagan (§4.3).
    if (template.type !== NotificationType.REMINDER) {
      const local = new Date(Date.now() + TASHKENT_OFFSET_MS);
      const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
      if (inQuietHours(rules.limits.quietHours, minutes)) return false;
    }

    if (template.type === NotificationType.ACHIEVEMENT) {
      const cap = rules.limits.gamificationPushMaxPerDay;
      if (cap <= 0) return false;

      const { from, to } = tashkentDay(new Date());
      const pushed = await this.repo.count({
        where: {
          userId,
          type: NotificationType.ACHIEVEMENT,
          pushedAt: Between(from, to),
        },
      });
      if (pushed >= cap) return false;
    }
    return true;
  }

  /** Rasm manbai (§4.2). */
  private async imageFor(
    template: NotificationTemplate,
    vars: TemplateVars,
  ): Promise<string | null> {
    switch (template.imageSource) {
      case 'CUSTOM':
        return template.imageUrl || null;
      case 'BOOK_COVER': {
        if (typeof vars.bookId !== 'string') return null;
        const book = await this.bookRepo.findOne({
          where: { id: vars.bookId },
          select: { id: true, coverUrl: true },
        });
        return book?.coverUrl ?? null;
      }
      // `BADGE_ICON` va `AVATAR` manzilini chaqiruvchi biladi:
      // nishon ikonkasi sozlamada, avatar esa do'stning
      // profilida. Tayyor manzil `vars.imageUrl` da keladi.
      case 'BADGE_ICON':
      case 'AVATAR':
        return typeof vars.imageUrl === 'string' ? vars.imageUrl : null;
      default:
        return null;
    }
  }

  private actionsFor(
    template: NotificationTemplate,
    lang: ContentLocale,
    vars: TemplateVars,
  ): NotificationAction[] | null {
    if (!template.actions.length) return null;
    return template.actions.map((action) => ({
      label: render(localize(action.label, lang), vars),
      deepLink: render(action.deepLink, vars),
    }));
  }

  /** `false` — yuboriladigan token topilmadi. */
  private async pushTo(
    userId: string,
    title: string,
    body: string,
    data: Record<string, string>,
  ): Promise<boolean> {
    const devices = await this.deviceRepo.find({
      where: { userId },
      select: { fcmToken: true },
    });
    const tokens = Array.from(
      new Set(devices.map((device) => device.fcmToken).filter((tok): tok is string => !!tok)),
    );
    if (!tokens.length) return false;

    const results = await Promise.all(
      tokens.map((token) => this.fcm.sendToToken(token, title, body, data)),
    );
    const stale = tokens.filter((_, index) => results[index] === 'invalid-token');
    if (stale.length) {
      // Faqat token bo'shatiladi: qatorda litsenziya kaliti bor.
      await this.deviceRepo.update({ fcmToken: In(stale) }, { fcmToken: null });
    }
    return results.some((result) => result === 'sent');
  }

  private async rules(): Promise<NotificationRules> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.rules;
    }
    const rules = parseNotificationRules(await this.settings.get('notificationTemplates'));
    this.cache = { rules, expiresAt: Date.now() + CACHE_TTL_MS };
    return rules;
  }
}

/**
 * Shablon kodi e'lon qilingan kichik turlardan biri bo'lsa — o'shasi.
 *
 * Nega xarita emas, to'g'ridan-to'g'ri tekshiruv: shartnoma
 * "`subtype` = shablon `code`" deyadi (D9-7), ya'ni ikkinchi
 * xarita ikkisi ajralib ketishiga yo'l qo'yardi.
 */
function subtypeOf(code: string): NotificationSubtype | null {
  return (Object.values(NotificationSubtype) as string[]).includes(code)
    ? (code as NotificationSubtype)
    : null;
}

/**
 * `{x}` o'rin egallovchilarini qiymat bilan almashtiradi.
 *
 * Noma'lum o'zgaruvchi **o'z holicha qoldiriladi**: bo'sh satr
 * qo'ysak, "Yangi daraja: !" kabi buzuq matn chiqardi va sabab
 * ko'rinmasdi.
 */
export function render(text: string, vars: TemplateVars): string {
  return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) =>
    // `key in vars` emas: u prototip zanjirini ham ko'radi va
    // `{constructor}` yoki `{toString}` yozilgan shablon
    // matnga `function Object() { [native code] }` ni qo'yardi.
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match,
  );
}

/** Ko'p tilli qiymatlarni qabul qiluvchining tiliga o'giradi. */
function localizeVars(
  vars: TemplateVars,
  lang: ContentLocale,
): Readonly<Record<string, string | number>> {
  const resolved: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(vars)) {
    resolved[key] = typeof value === 'object' && value !== null ? localize(value, lang) : value;
  }
  return resolved;
}

/** Ustunga sig'adigan uzunlikka qisqartiradi. */
export function clamp(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Toshkent kunining boshlanishi va oxiri (UTC da). */
function tashkentDay(now: Date): { from: Date; to: Date } {
  const local = new Date(now.getTime() + TASHKENT_OFFSET_MS);
  const startLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const from = new Date(startLocal - TASHKENT_OFFSET_MS);
  return { from, to: new Date(from.getTime() + 24 * 60 * 60 * 1000) };
}
