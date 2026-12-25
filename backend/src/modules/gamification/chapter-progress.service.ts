import { Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { expectedBookSeconds } from './expected-reading-time';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { AntiCheatRules } from './anti-cheat';
import {
  ChapterSpan,
  audioChapterSpans,
  ebookChapterSpans,
  isChapterFinished,
} from './chapter-coverage';

/** Bitta bob bo'yicha hisob. */
export interface FinishedChapter {
  chapterIndex: number;
  attributedSeconds: number;
  expectedSeconds: number;
}

/**
 * Bob tugatilganini aniqlaydi (BACKEND_API.md §4.3).
 *
 * Qoplama **vaqt** bilan o'lchanadi: o'sha bobda o'tgan qabul
 * qilingan soniyalar kutilganining `minChapterCoverage` ulushiga
 * yetishi kerak. Vaqt allaqachon anti-cheat filtridan o'tgan, ya'ni
 * mundarijani bosib o'tib bobni "tugatgan" qilib bo'lmaydi —
 * ilovaning `chaptersCompleted` xabari esa faqat maslahat.
 */
@Injectable()
export class ChapterProgressService {
  private readonly logger = new Logger(ChapterProgressService.name);

  /**
   * O'lchovsizligi haqida ogohlantirilgan nashrlar.
   *
   * Ogohlantirish har heartbeat'da takrorlansa (bir soatlik o'qish
   * — 60 ta bir xil qator) jurnal foydasiz bo'lib qolardi.
   */
  private readonly warnedEditions = new Set<string>();

  /**
   * Shu nashrda qoplamaga yetgan boblarni qaytaradi.
   *
   * `candidates` — tekshirish kerak bo'lgan boblar (heartbeat'dagi
   * bob va ilova aytgan `chaptersCompleted`). Butun mundarijani
   * har heartbeat'da tekshirish shart emas.
   */
  async findFinished(
    em: EntityManager,
    input: {
      userId: string;
      editionId: string;
      format: BookFormat;
      candidates: readonly number[];
      rules: AntiCheatRules;
    },
  ): Promise<FinishedChapter[]> {
    if (!input.candidates.length) {
      return [];
    }

    const spans = await this.chapterSpans(em, input.editionId, input.format, input.rules);
    if (!spans.length) {
      return [];
    }

    const attributed = await this.attributedSeconds(
      em,
      input.userId,
      input.editionId,
      spans
        .filter((span) => input.candidates.includes(span.chapterIndex))
        .map((s) => s.chapterIndex),
    );
    const finished: FinishedChapter[] = [];

    for (const chapterIndex of new Set(input.candidates)) {
      const span = spans.find((entry) => entry.chapterIndex === chapterIndex);
      if (!span) {
        continue;
      }
      const seconds = attributed.get(chapterIndex) ?? 0;
      if (isChapterFinished(seconds, span.expectedSeconds, input.rules.minChapterCoverage)) {
        finished.push({
          chapterIndex,
          attributedSeconds: seconds,
          expectedSeconds: span.expectedSeconds,
        });
      }
    }
    return finished;
  }

  /**
   * Nashrning bob uzunliklari.
   *
   * AUDIO — har bobning o'lchangan davomiyligi; EBOOK — mundarija
   * foizlari kitobning kutilgan o'qish vaqtiga nisbatlanadi.
   */
  private async chapterSpans(
    em: EntityManager,
    editionId: string,
    format: BookFormat,
    rules: AntiCheatRules,
  ): Promise<ChapterSpan[]> {
    if (format === BookFormat.AUDIO) {
      const chapters = await em.find(EncryptedAsset, {
        where: { editionId, kind: AssetKind.CONTENT },
        select: { id: true, order: true, durationSeconds: true },
        order: { order: 'ASC' },
      });
      return audioChapterSpans(chapters);
    }

    const edition = await em.findOne(BookEdition, {
      where: { id: editionId },
      select: { id: true, bookId: true, toc: true } as never,
    });
    if (!edition) {
      return [];
    }

    const totalSeconds = await expectedBookSeconds(em, {
      bookId: edition.bookId,
      secondsPerPage: rules.ebookSecondsPerPage,
    });
    if (totalSeconds === null) {
      // O'lchov yo'q: admin `estimatedReadingMinutes` ni
      // to'ldirmagan va kitobning audio nashri ham yo'q. Taxmin
      // qilish — yong'oqni bepul tarqatish, shuning uchun bob
      // tugatish hisoblanmaydi va sabab jurnalga yoziladi.
      if (!this.warnedEditions.has(editionId)) {
        this.warnedEditions.add(editionId);
        this.logger.warn(
          `Nashr ${editionId}: kutilgan o'qish vaqti yo'q — ` +
            '`estimatedReadingMinutes`, `pageCount` va audio nashri davomiyligi, ' +
            'uchalasi ham bo‘sh. Bob tugatish o‘tkazib yuborildi.',
        );
      }
      return [];
    }
    return ebookChapterSpans(edition.toc, totalSeconds);
  }

  /**
   * Bob bo'yicha iste'mol qilingan kontent soniyalari.
   *
   * `content_seconds` null bo'lsa (shu ustun qo'shilishidan oldin
   * yozilgan oraliq) devor vaqti olinadi: ikkisi e-kitob uchun
   * baribir teng.
   */
  private async attributedSeconds(
    em: EntityManager,
    userId: string,
    editionId: string,
    chapters: readonly number[],
  ): Promise<Map<number, number>> {
    if (!chapters.length) {
      return new Map();
    }

    // So'rov **faqat tekshirilayotgan boblar** bilan cheklangan:
    // u har heartbeat'da, foydalanuvchi qulfi ostida ishlaydi, va
    // butun tarixni guruhlash vaqt o'tgani sayin sekinlashib
    // borardi.
    const rows = await em.query(
      `SELECT i.chapter_index AS chapter,
              SUM(COALESCE(i.content_seconds, EXTRACT(EPOCH FROM (i.to_at - i.from_at))))::int AS seconds
         FROM activity_intervals i
         JOIN activity_sessions s ON s.id = i.session_id
        WHERE i.user_id = $1::uuid
          AND s.edition_id = $2::uuid
          AND i.chapter_index = ANY($3::int[])
        GROUP BY i.chapter_index`,
      [userId, editionId, chapters],
    );

    return new Map(
      (rows as Array<{ chapter: number; seconds: number }>).map((row) => [
        Number(row.chapter),
        Number(row.seconds),
      ]),
    );
  }
}
