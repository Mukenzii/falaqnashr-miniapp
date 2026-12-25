import { QueryFailedError } from 'typeorm';

/** PostgreSQL unikallik buzilishi kodi. */
const UNIQUE_VIOLATION = '23505';

/**
 * Xato aynan shu indeks bo'yicha unikallik buzilishimi.
 *
 * Nega kerak: parallel so'rovlar "o'qib, keyin yozish" tekshiruvini
 * chetlab o'tadi — ikkisi ham "yo'q" deb o'qiydi. Shunday hollarda
 * yagona ishonchli hakam — baza cheklovi, uni esa **indeks nomi
 * bo'yicha** aniqlash kerak: boshqa cheklov buzilgani jimgina
 * "hammasi joyida" deb o'tib ketmasligi uchun.
 */
export function isUniqueViolation(err: unknown, indexName: string): boolean {
  if (!(err instanceof QueryFailedError)) {
    return false;
  }
  const driver = err.driverError as { code?: string; constraint?: string } | undefined;
  return driver?.code === UNIQUE_VIOLATION && driver?.constraint === indexName;
}
