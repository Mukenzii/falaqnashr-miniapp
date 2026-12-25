import { EntityManager } from 'typeorm';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookV2Meta } from '@modules/catalog/books/book-v2-meta.entity';

/**
 * Kitobning kutilgan iste'mol vaqti (soniya) — `BOOK_FINISHED` va
 * `CHAPTER_FINISHED` uchun yagona manba (BACKEND_API.md §4.3).
 *
 * Ikki joyda kerak: `book-progress.service.ts` kitobni,
 * `chapter-progress.service.ts` esa bob oralig'ini o'lchaydi.
 * Ilgari mantiq ikkalasida alohida yozilgan va **ikkalasida bir
 * xil kamchilik** bor edi, shuning uchun bitta joyga chiqarildi.
 *
 * ## Nega format hisobga olinmaydi
 *
 * Qiymat **kitobga** tegishli, sessiya formatiga emas. Sababi
 * `consumedSeconds`: u shu kitob bo'yicha **ikkala formatdagi**
 * vaqtni qo'shadi (yarmini tinglab, yarmini o'qigan odam kitobni
 * bir marta tugatadi, `BOOK:{userId}:{bookId}`). Agar kutilgan
 * vaqt formatga qarab o'zgarsa, bir xil iste'mol turli o'lchov
 * bilan baholanardi — va foydalanuvchi arzonini tanlab, oxirgi
 * heartbeat'ni o'sha formatdan yuborardi. Hisob ikki tomondan
 * ham formatdan xoli bo'lishi kerak.
 *
 * ## Tartib
 *
 * 1. `ebookReadingMinutes` — adminning aniq qiymati. Boshqa
 *    hech narsa bilan solishtirilmaydi: admin ataylab yozgan
 *    o'lchovni server o'zidan qattiqlashtirmasligi kerak.
 * 2. Bo'lmasa — `max(pageCount × secondsPerPage, audio
 *    durationSeconds)`, mavjud bo'lganlaridan.
 * 3. Ikkalasi ham bo'sh — `null`, tugatish **tasdiqlanmaydi**:
 *    taxmin qilish yong'oqni tekinga tarqatish bo'lardi.
 *
 * Nega `max`: `currentPercent` ni ilova yuboradi, ya'ni vaqt
 * ulushi `BOOK_FINISHED` uchun **serverdagi yagona himoya**
 * (`rules-engine.service.ts`). Ikki o'lchov bir-biriga mos
 * kelmaganda qattiqrog'ini olish — yong'oq haqiqiy sovrinlarga
 * almashinadigan joyda to'g'ri standart.
 *
 * `max` yana bitta teshikni yopadi: audio nashri butun kitobni
 * qoplashi **kafolatlanmagan**. Stagingdagi "test" kitobida u 24
 * soniya, ya'ni audio yolg'iz o'lchov bo'lganda 100 betli kitobni
 * 7 soniya o'qib "tugatish" mumkin edi.
 *
 * ## Kutilgan vaqt hech qachon pasaymaydi
 *
 * Sahifalar bosqichi 2026-10-31 da qo'shildi: usiz manbasi bo'sh
 * kitob **abadiy tugatilmas** edi — foydalanuvchi 100% o'qib ham
 * `BOOK_FINISHED` olmasdi, serverda esa faqat WARN qolardi
 * (stagingda 2026-10-30 da aynan shu, 23 marta). Prodda bu
 * jimgina ishlaydigan tuzoq: admin bitta maydonni to'ldirmasa,
 * kitob gamifikatsiyadan butunlay tushib qoladi.
 *
 * Qo'shish **hech qaysi kitobning chegarasini pasaytirmaydi**:
 * admin qiymati bor bo'lsa — eski holdek o'sha; bo'lmasa `max`
 * eski yolg'iz audio qiymatidan kichik bo'la olmaydi. Faqat
 * ilgari `null` bo'lganlar o'lchovga ega bo'ladi.
 *
 * `§4.3` matn uzunligidan (`charsPerMinute`) hisoblashni aytadi,
 * lekin loyihada matn uzunligi saqlanmaydi; sahifalar soni esa
 * `book_editions.pageCount` da bor. To'liq aniqlik uchun
 * `content.processor.ts` EPUB belgilar sonini yozishi kerak.
 */
export async function expectedBookSeconds(
  em: EntityManager,
  input: { bookId: string; secondsPerPage: number },
): Promise<number | null> {
  const meta = await em.findOne(BookV2Meta, {
    where: { bookId: input.bookId },
    select: { bookId: true, ebookReadingMinutes: true } as never,
  });
  if (meta?.ebookReadingMinutes) {
    return meta.ebookReadingMinutes * 60;
  }

  // Ikkala o'lchov bitta so'rovdan: nashrlar kam (formatga bitta).
  const editions = await em.find(BookEdition, {
    where: { bookId: input.bookId },
    select: { id: true, format: true, durationSeconds: true, pageCount: true } as never,
  });

  const audioSeconds = editions.find(
    (edition) => edition.format === BookFormat.AUDIO,
  )?.durationSeconds;
  const pageCount = editions.find((edition) => edition.format === BookFormat.EBOOK)?.pageCount;

  // `0` va `null` bir xil — o'lchov yo'q deb qaraladi.
  const measures = [
    pageCount && pageCount > 0 ? pageCount * input.secondsPerPage : null,
    audioSeconds && audioSeconds > 0 ? audioSeconds : null,
  ].filter((value): value is number => value !== null);

  return measures.length ? Math.max(...measures) : null;
}
