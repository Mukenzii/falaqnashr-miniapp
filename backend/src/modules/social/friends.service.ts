import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaginatedResult, PaginationDto } from '@common/dto';
import { GamificationSettingsService } from '@modules/gamification/gamification-settings.service';
import { Friendship } from './friendship.entity';

export interface FriendRow {
  userId: string;
  fullName: string | null;
  avatarUrl: string | null;
  /** Daraja **raqami** (narvondagi o'rni); daraja berilmagan bo'lsa 1. */
  level: number;
  streak: number;
  since: Date;
}

interface FriendQueryRow {
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  level_code: string | null;
  streak_current: number | null;
  since: Date;
}

/**
 * Do'stlar ro'yxati (BACKEND_API.md §3.13).
 *
 * Q7: do'st faqat taklif havolasi orqali qo'shiladi, shuning uchun
 * bu yerda faqat o'qish va o'chirish bor.
 */
@Injectable()
export class FriendsService {
  constructor(
    @InjectRepository(Friendship)
    private readonly friendships: Repository<Friendship>,
    private readonly settings: GamificationSettingsService,
  ) {}

  async list(userId: string, query: PaginationDto): Promise<PaginatedResult<FriendRow>> {
    // Hisob ham **aynan shu filtr** bilan: o'chirilgan akkauntni
    // ro'yxat ko'rsatmaydi, hisob esa ko'rsatsa, ilovada "1 do'st"
    // yozuvi ostida bo'sh ro'yxat chiqardi.
    const counted: { total: string }[] = await this.friendships.query(
      `SELECT count(*)::bigint AS total
         FROM friendships f
         JOIN users u ON u.id = f.friend_id AND u.deleted_at IS NULL
        WHERE f.user_id = $1::uuid`,
      [userId],
    );
    const total = Number(counted[0]?.total ?? 0);
    if (total === 0) {
      return new PaginatedResult<FriendRow>([], 0, query.page, query.limit);
    }

    // Xom so'rov: uchta jadvaldan (`users`, `user_gamification`,
    // `friendships`) faqat oltita ustun kerak, entity grafi esa
    // har qatorga ortiqcha yuk bo'lardi.
    const rows: FriendQueryRow[] = await this.friendships.query(
      `SELECT f.friend_id        AS user_id,
              u."fullName"       AS full_name,
              u."avatarUrl"      AS avatar_url,
              g.level_code       AS level_code,
              g.streak_current   AS streak_current,
              f.created_at       AS since
         FROM friendships f
         JOIN users u ON u.id = f.friend_id AND u.deleted_at IS NULL
         LEFT JOIN user_gamification g ON g.user_id = f.friend_id
        WHERE f.user_id = $1::uuid
        ORDER BY f.created_at DESC
        LIMIT $2 OFFSET $3`,
      [userId, query.limit, query.skip],
    );

    const levels = await this.settings.getLevels();
    const levelNumber = new Map(levels.map((level) => [level.code, level.number]));

    const items = rows.map((row) => ({
      userId: row.user_id,
      fullName: row.full_name,
      avatarUrl: row.avatar_url,
      level: (row.level_code ? levelNumber.get(row.level_code) : undefined) ?? 1,
      streak: row.streak_current ?? 0,
      since: row.since,
    }));

    return new PaginatedResult(items, total, query.page, query.limit);
  }

  /**
   * Do'stlikni ikki tomondan ham uzadi.
   *
   * Bir tomonlama o'chirish "men uni ko'rmayman, u meni ko'radi"
   * holatini yasardi — reytingda ham shunday nomutanosiblik
   * paydo bo'lardi.
   */
  async remove(userId: string, friendId: string): Promise<void> {
    await this.friendships.delete([
      { userId, friendId },
      { userId: friendId, friendId: userId },
    ]);
  }
}
