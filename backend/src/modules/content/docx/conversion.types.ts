/**
 * Word (DOC/DOCX) → EPUB konvertatsiya natijasi haqidagi ma'lumot — asset'da
 * saqlanadi (`encrypted_assets.conversion`), admin panel ko'rsatadi.
 *
 * Alohida faylda — entity va DTO `mammoth`/`jszip`ni tortmasdan import qilsin.
 */
export interface AssetConversionInfo {
  /** Admin yuklagan asl faylning MIME turi (doc/docx). */
  sourceMime: string;
  /** Asl fayl hajmi, bayt. */
  sourceSizeBytes: number;
  /** Hosil bo'lgan EPUB'dagi boblar (spine hujjatlari) soni. */
  chapters: number;
  /** Hujjatdan ajratilgan rasmlar soni. */
  images: number;
  /**
   * Uslub xaritasida topilmagan Word uslublari — matn yo'qolmaydi (oddiy
   * paragraf bo'lib qoladi), lekin admin xaritani to'ldirishi mumkin.
   */
  unrecognisedStyles: string[];
  /** Boshqa ogohlantirishlar (takrorsiz). */
  warnings: string[];
  /** Konvertatsiya vaqti (ISO). */
  convertedAt: string;
}
