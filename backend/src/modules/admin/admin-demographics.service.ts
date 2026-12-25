import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Role } from '@common/enums';
import { LocalizedText } from '@common/localization';
import { User } from '@modules/users/entities/user.entity';
import { Gender } from '@modules/users/survey/gender.enum';
import { AGE_GROUPS, AgeGroupKey, currentYearTashkent } from '@modules/users/survey/survey.rules';
import { SettingsService } from '@modules/settings/settings.service';
import { RegionsService } from '@modules/settings/regions.service';
import { parseSurvey } from '@modules/settings/survey';
import { DemographicsQueryDto } from './dto/demographics-query.dto';

/** Havolasiz kelganlar (`users.source_code IS NULL`) — `listUsers` bilan bir xil. */
const NO_SOURCE = 'none';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Faqat sana bo'lsa — o'sha kunning Toshkent bo'yicha boshi. */
function rangeStart(value: string): Date {
  return new Date(DATE_ONLY.test(value) ? `${value}T00:00:00+05:00` : value);
}

/**
 * `to` — **shu kun ham kiradi**. Faqat sana berilsa (`2026-12-31`)
 * keyingi kunning boshigacha (`<`): aks holda `<= 2026-12-31`
 * yarim tunni bildirib, oxirgi kun butunlay tushib qolardi.
 * Vaqt bilan berilsa — o'sha lahzagacha, shu jumladan.
 */
function rangeEnd(value: string): Date {
  if (DATE_ONLY.test(value)) return new Date(rangeStart(value).getTime() + DAY_MS);
  return new Date(new Date(value).getTime() + 1);
}

interface Bucket<K extends string = string> {
  key: K;
  count: number;
}

interface LabeledBucket extends Bucket {
  /** Sozlamadagi joriy nom; ro'yxatdan topilmasa `null` (eski/o'chirilgan kod). */
  name: LocalizedText | null;
}

export interface DemographicsReport {
  /** Tanlangan davrda ro'yxatdan o'tganlar. */
  total: number;
  /** Ulardan so'rovnomani yuborgan yoki o'tkazib yuborganlar. */
  surveyed: number;
  ageGroups: Bucket<AgeGroupKey>[];
  gender: Bucket<Gender | 'unknown'>[];
  regions: LabeledBucket[];
  heardFrom: LabeledBucket[];
}

/**
 * Demografiya hisoboti (B12, taqdimot 3.7–3.8).
 *
 * Har bir taqsimot **bitta** `GROUP BY` so'rovi; javob berilmagan
 * qatorlar `unknown` kalitiga tushadi — ulush hisoblanganda
 * maxraj `total` bo'lishi uchun.
 */
@Injectable()
export class AdminDemographicsService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly settings: SettingsService,
    private readonly regionsService: RegionsService,
  ) {}

  async report(query: DemographicsQueryDto): Promise<DemographicsReport> {
    const currentYear = currentYearTashkent();

    const [total, surveyed, ages, genders, regions, heardFrom] = await Promise.all([
      this.base(query).getCount(),
      this.base(query).andWhere('user.surveyCompletedAt IS NOT NULL').getCount(),
      this.groupBy(query, this.ageBucketSql(), { year: currentYear }),
      this.groupBy(query, 'user.gender'),
      this.groupBy(query, 'user.regionCode'),
      this.groupBy(query, 'user.heardFrom'),
    ]);

    return {
      total,
      surveyed,
      ageGroups: this.ordered(ages, [...AGE_GROUPS.map((g) => g.key), 'unknown']),
      gender: this.ordered(genders, [Gender.MALE, Gender.FEMALE, 'unknown']),
      regions: await this.labelRegions(regions),
      heardFrom: await this.labelHeardFrom(heardFrom),
    };
  }

  /** Oddiy foydalanuvchilar, davr va manba filtri bilan. */
  private base(query: DemographicsQueryDto): SelectQueryBuilder<User> {
    const qb = this.users
      .createQueryBuilder('user')
      .where('user.role = :role', { role: Role.USER });
    if (query.from) qb.andWhere('user.createdAt >= :from', { from: rangeStart(query.from) });
    if (query.to) qb.andWhere('user.createdAt < :to', { to: rangeEnd(query.to) });
    if (query.source) {
      if (query.source === NO_SOURCE) qb.andWhere('user.sourceCode IS NULL');
      else qb.andWhere('user.sourceCode = :source', { source: query.source.trim().toLowerCase() });
    }
    return qb;
  }

  /**
   * `null` qiymat `unknown` ga aylanadi. Ifoda taxallus bilan
   * tanlanib, taxallus bo'yicha guruhlanadi (CLAUDE.md: xom ifoda).
   */
  private async groupBy(
    query: DemographicsQueryDto,
    expression: string,
    params: Record<string, unknown> = {},
  ): Promise<Bucket[]> {
    const rows = await this.base(query)
      .select(`COALESCE((${expression})::text, 'unknown')`, 'bucket')
      .addSelect('COUNT(*)', 'count')
      .setParameters(params)
      .groupBy('bucket')
      .getRawMany<{ bucket: string; count: string }>();
    return rows.map((row) => ({ key: row.bucket, count: Number(row.count) }));
  }

  /** `AGE_GROUPS` dan quriladi — chegaralar bitta joyda. */
  private ageBucketSql(): string {
    const age = ':year - user.birthYear';
    const cases = AGE_GROUPS.filter((group) => Number.isFinite(group.max))
      .map((group) => `WHEN ${age} <= ${group.max} THEN '${group.key}'`)
      .join(' ');
    const last = AGE_GROUPS[AGE_GROUPS.length - 1].key;
    return `CASE WHEN user.birthYear IS NULL THEN NULL ${cases} ELSE '${last}' END`;
  }

  /** Kalitlarni belgilangan tartibda, bo'sh guruhlarni `0` bilan. */
  private ordered<K extends string>(rows: Bucket[], keys: readonly K[]): Bucket<K>[] {
    const counts = new Map(rows.map((row) => [row.key, row.count]));
    return keys.map((key) => ({ key, count: counts.get(key) ?? 0 }));
  }

  private async labelRegions(rows: Bucket[]): Promise<LabeledBucket[]> {
    const regions = await this.regionsService.all();
    const names = new Map(regions.map((region) => [region.code, region.name]));
    return this.byCount(rows).map((row) => ({ ...row, name: names.get(row.key) ?? null }));
  }

  private async labelHeardFrom(rows: Bucket[]): Promise<LabeledBucket[]> {
    const survey = parseSurvey(await this.settings.get('survey'));
    const labels = new Map(survey.heardFromOptions.map((option) => [option.code, option.label]));
    return this.byCount(rows).map((row) => ({ ...row, name: labels.get(row.key) ?? null }));
  }

  /** Ko'pdan kamga; `unknown` doim oxirida. */
  private byCount(rows: Bucket[]): Bucket[] {
    return [...rows].sort((a, b) => {
      if (a.key === 'unknown') return 1;
      if (b.key === 'unknown') return -1;
      return b.count - a.count;
    });
  }
}
