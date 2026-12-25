/**
 * EPUB mundarija (TOC) tiplari — bog'liqliksiz (entity/DTO ham import qila oladi,
 * jszip kabi og'ir paketlar kirmaydi). Ajratish logikasi `epub-toc.util.ts`да.
 */

/**
 * Mundarija elementi. `anchor` — bob boshidan toza-matn parchasi (reader
 * `tozaMatn.indexOf(anchor)` bilan topadi); `percent` — bob kitobning necha
 * foizida (zaxira sakrash).
 */
export interface TocEntry {
  title: string;
  anchor: string;
  percent: number;
}

export type TocSource = 'nav' | 'ncx' | 'headings' | 'template' | 'empty';

export interface TocResult {
  toc: TocEntry[];
  source: TocSource;
}
