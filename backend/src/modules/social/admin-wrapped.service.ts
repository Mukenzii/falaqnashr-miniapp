import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { AuditRecord, AuditService } from '@modules/audit/audit.service';
import { User } from '@modules/users/entities/user.entity';
import { WrappedRun, WrappedRunState } from './wrapped-run.entity';
import { WrappedService } from './wrapped.service';
import { SocialSettingsService } from './social-settings.service';
import { WRAPPED_QUEUE, WRAPPED_RECOMPUTE_JOB } from './social.constants';

/**
 * Yurish "tirik" ekanini bildiradigan chegaralar.
 *
 * `RUNNING` har partiyada `updated_at` ni yangilaydi, ya'ni bu
 * chegara **ishning umumiy davomiyligi emas**, ikki partiya
 * orasidagi jimlik. Jarayon yiqilsa (deploy, OOM) qator
 * yangilanmay qoladi va yurish tashlandiq deb qaraladi.
 *
 * `QUEUED` uchun chegara qisqaroq: navbatdagi ish darhol
 * boshlanishi kerak. Uni ham chegaralash shart — aks holda
 * `queue.add` xato bersa (Redis uzilgan), qator abadiy
 * `QUEUED` bo'lib qolar va o'sha yilni boshqa hech qachon
 * hisoblab bo'lmasdi.
 */
const STALE_RUNNING_MS = 15 * 60 * 1000;
const STALE_QUEUED_MS = 5 * 60 * 1000;

/** `eligibleUsers` keshi: panel har 3 soniyada so'raydi. */
const ELIGIBLE_CACHE_MS = 60_000;

export interface WrappedStatusView {
  year: number;
  state: WrappedRunState;
  lastRunAt: Date | null;
  lastRunBy: string | null;
  computedUsers: number | null;
  eligibleUsers: number | null;
  error: string | null;
}

/**
 * Yil yakunini qayta hisoblash (`social.md` §11).
 *
 * Hisoblash og'ir (har foydalanuvchi uchun bir nechta
 * agregat so'rov), shuning uchun u navbatda bajariladi.
 * Adminka tugmani bosgandan keyin holatni so'rab turadi —
 * holat esa bazada, jarayon qayta ishga tushsa ham
 * yo'qolmaydi.
 */
@Injectable()
export class AdminWrappedService {
  private readonly logger = new Logger(AdminWrappedService.name);
  private readonly eligibleCache = new Map<number, { value: number; expiresAt: number }>();

  constructor(
    @InjectRepository(WrappedRun)
    private readonly runs: Repository<WrappedRun>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectQueue(WRAPPED_QUEUE)
    private readonly queue: Queue,
    private readonly wrapped: WrappedService,
    private readonly settings: SocialSettingsService,
    private readonly audit: AuditService,
  ) {}

  /** `GET /admin/wrapped/status` (§11.1). */
  async status(year: number): Promise<WrappedStatusView> {
    const run = await this.runs.findOne({ where: { year } });
    const computedUsers = await this.wrapped.computedCount(year);

    // Hech hisoblanmagan bo'lsa raqamlar `null` (404 emas):
    // panel bu holatni "hali ishga tushirilmagan" deb
    // ko'rsatadi.
    if (!run && computedUsers === 0) {
      return {
        year,
        state: WrappedRunState.IDLE,
        lastRunAt: null,
        lastRunBy: null,
        computedUsers: null,
        eligibleUsers: null,
        error: null,
      };
    }

    return {
      year,
      state: run?.state ?? WrappedRunState.IDLE,
      lastRunAt: run?.lastRunAt ?? null,
      lastRunBy: await this.adminName(run?.lastRunBy ?? null),
      computedUsers,
      eligibleUsers: await this.eligibleUsers(year),
      error: run?.error ?? null,
    };
  }

  /** `POST /admin/wrapped/recompute` (§11.2). */
  async enqueue(
    year: number,
    adminId: string,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<WrappedStatusView> {
    const run = await this.runs.findOne({ where: { year } });
    if (this.isBusy(run)) {
      throw new BadRequestException('social.wrapped_already_running');
    }

    await this.runs.save(
      this.runs.create({
        year,
        state: WrappedRunState.QUEUED,
        lastRunBy: adminId,
        error: null,
      }),
    );

    try {
      await this.queue.add(
        WRAPPED_RECOMPUTE_JOB,
        { year },
        {
          // `jobId` — yil bo'yicha: tugmani ikki marta bossa ham
          // navbatda bitta ish turadi. **Yiqilgani saqlanmaydi**
          // (`removeOnFail: true`): BullMQ mavjud id bilan yangi
          // ish qo'shmaydi, ya'ni yiqilgan ish o'sha id'ni band
          // qilib tursa, keyingi urinishlar jimgina hech narsa
          // qilmasdi — panel esa abadiy kutardi.
          jobId: `wrapped-${year}`,
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    } catch (error) {
      // Navbat ko'tarilmasa (Redis uzilgan) qator `QUEUED` da
      // qolib ketar va o'sha yil abadiy bloklanardi.
      await this.runs.update(
        { year },
        { state: WrappedRunState.FAILED, error: (error as Error).message },
      );
      throw error;
    }

    await this.audit.record({
      actorId: adminId,
      action: 'WRAPPED_RECOMPUTE',
      entityType: 'WRAPPED',
      entityId: String(year),
      entityLabel: String(year),
      after: { year },
      ...context,
    });

    return this.status(year);
  }

  /**
   * Hozir ishlayaptimi.
   *
   * Hech bir holat **abadiy emas**: ish yiqilsa yoki navbatga
   * umuman tushmasa, qator o'sha holatda qolib ketar va o'sha
   * yilni boshqa hech qachon qayta hisoblab bo'lmasdi.
   */
  private isBusy(run: WrappedRun | null): boolean {
    if (!run) return false;

    const limit =
      run.state === WrappedRunState.QUEUED
        ? STALE_QUEUED_MS
        : run.state === WrappedRunState.RUNNING
          ? STALE_RUNNING_MS
          : null;
    if (limit === null) return false;

    const age = Date.now() - (run.updatedAt?.getTime() ?? 0);
    return age < limit;
  }

  /** Navbatdagi ish chaqiradi (holatni yuritadi). */
  async run(year: number): Promise<void> {
    await this.runs.update({ year }, { state: WrappedRunState.RUNNING, error: null });
    try {
      const computed = await this.wrapped.recompute(year, () =>
        // Partiyadan keyin `updated_at` yangilanadi — yurish
        // tirik ekani shundan bilinadi.
        this.runs.update({ year }, { state: WrappedRunState.RUNNING }).then(() => undefined),
      );
      await this.runs.update(
        { year },
        { state: WrappedRunState.IDLE, lastRunAt: new Date(), error: null },
      );
      this.logger.log(`Yil yakuni yurishi tugadi (${year}): ${computed} ta foydalanuvchi.`);
    } catch (error) {
      // Xato **saqlanadi**: panel uni ko'rsatadi, aks holda
      // admin tugmani bosib, hech narsa bo'lmaganini ko'rib
      // turardi.
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Yil yakuni qayta hisoblanmadi (${year})`, error as Error);
      try {
        await this.runs.update(
          { year },
          { state: WrappedRunState.FAILED, lastRunAt: new Date(), error: message },
        );
      } catch (writeError) {
        // Baza yiqilgan bo'lsa holatni yoza olmaymiz. Xato
        // yuqoriga **chiqmasin**: u ishni "failed" qilar va
        // BullMQ uni o'sha `jobId` bilan ushlab qolardi.
        this.logger.error(`Holat yozilmadi (${year})`, writeError as Error);
      }
    }
  }

  /**
   * `minActivityMinutes` dan o'tganlar — **keshlab**.
   *
   * Panel bu javobni har 3 soniyada so'raydi, hisob esa butun
   * yillik `daily_activity` ni guruhlaydi. Aynan qayta hisoblash
   * ketayotgan paytda bu bazani ikki tomondan yuklardi, raqam
   * esa sekin o'zgaradi.
   */
  private async eligibleUsers(year: number): Promise<number> {
    const cached = this.eligibleCache.get(year);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const rules = await this.settings.getWrapped();
    const value = await this.wrapped.eligibleCount(year, rules.minActivityMinutes);
    this.eligibleCache.set(year, { value, expiresAt: Date.now() + ELIGIBLE_CACHE_MS });
    return value;
  }

  private async adminName(adminId: string | null): Promise<string | null> {
    if (!adminId) return null;
    const admin = await this.users.findOne({
      where: { id: adminId },
      select: { id: true, fullName: true },
      withDeleted: true,
    });
    return admin?.fullName ?? null;
  }
}
