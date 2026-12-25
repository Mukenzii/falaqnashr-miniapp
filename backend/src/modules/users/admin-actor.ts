import { ApiProperty } from '@nestjs/swagger';
import { In, Repository } from 'typeorm';
import { User } from './entities/user.entity';

/**
 * Amalni bajargan admin — panel jadvalida ko'rsatiladigan shakl.
 *
 * Panel faqat ID oladigan bo'lsa, "kim qildi" ustunida "admin"
 * deb yozishdan boshqa chorasi qolmaydi (admin panel hisoboti,
 * 2026-11-15). Shuning uchun operator qarorini saqlaydigan har
 * bir maydon shu obyektni qaytaradi.
 */
export interface AdminActorView {
  id: string;
  fullName: string | null;
}

/** Yuqoridagi shaklning Swagger ta'rifi. */
export class AdminActorDto implements AdminActorView {
  @ApiProperty() id: string;
  @ApiProperty({ type: String, nullable: true }) fullName: string | null;
}

/** `audit_logs.entity_label` ustuni chidaydigan uzunlik. */
const LABEL_MAX = 200;

/**
 * Audit jurnalida foydalanuvchini nomlaydi.
 *
 * Ism yo'q bo'lsa telefon, u ham yo'q bo'lsa ID — jurnalda
 * "kimga" ustuni hech qachon bo'sh qolmasligi kerak, aks holda
 * operator yozuvni o'qib hech narsa tushunmaydi (admin panel
 * hisoboti, 2026-11-15).
 *
 * `??` emas, **`||`**: faqat bo'shliqdan iborat ism (`'  '`)
 * `@Length(2, 120)` dan o'tib ketadi va `??` uni "bor" deb
 * hisoblar, natijada yorliq ko'rinishda bo'sh bo'lardi.
 *
 * Kesish — oxirgi himoya: `fullName` ustuni `varchar(120)`,
 * ya'ni bu yo'ldan chegara oshmaydi, lekin chaqiruvchi yorliqni
 * boshqa matn bilan qo'shsa (`setBadge` da shunday) chegara
 * `audit_logs.entity_label` ning `varchar(200)` i bo'lib qoladi.
 */
export function userLabel(user: Pick<User, 'id' | 'fullName' | 'phone'>): string {
  const name = user.fullName?.trim() || user.phone?.trim() || user.id;
  return name.slice(0, LABEL_MAX);
}

/** Bitta foydalanuvchi qatorini `AdminActorView` ga o'giradi. */
export function actorView(user: User | null | undefined): AdminActorView | null {
  return user ? { id: user.id, fullName: user.fullName ?? null } : null;
}

/**
 * ID'lar to'plamini bir so'rovda yechadi.
 *
 * Ro'yxat endpointlari uchun: har qator uchun alohida `findOne`
 * qilinsa, 20 ta g'olibli sahifa 20 ta qo'shimcha so'rov berardi.
 *
 * O'chirilgan adminlar ham olinadi (`withDeleted`): ishdan
 * ketgan operatorning qarori jurnalda egasiz qolmasligi kerak.
 */
export async function actorMap(
  repo: Repository<User>,
  ids: readonly (string | null | undefined)[],
): Promise<ReadonlyMap<string, AdminActorView>> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  if (!unique.length) {
    return new Map();
  }

  const rows = await repo.find({
    where: { id: In(unique) },
    select: { id: true, fullName: true },
    withDeleted: true,
  });

  return new Map(rows.map((row) => [row.id, { id: row.id, fullName: row.fullName ?? null }]));
}
