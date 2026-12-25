/**
 * Query satridagi boolean qiymat.
 *
 * **Har doim xom qiymat bilan chaqirilsin** — `@Transform` dagi
 * `value` emas, `obj[key]`:
 *
 * ```ts
 * @Transform(({ obj, key }) => parseQueryBool(obj[key]))
 * @IsBoolean()
 * hasNote?: boolean;
 * ```
 *
 * Sababi: `app.module.ts` dagi `ValidationPipe`
 * `transformOptions.enableImplicitConversion: true` bilan ishlaydi,
 * ya'ni maydonning e'lon qilingan turi (`boolean`) bo'yicha
 * class-transformer qiymatni **`@Transform` dan oldin** o'giradi:
 * `'false'` → `Boolean('false')` → `true`. Natijada `?x=false`
 * filtrni o'chirish o'rniga **yoqib** yuborardi. `value` ga qarasa
 * har qanday tekshiruv shu o'girilgan qiymatni ko'radi, xom
 * obyektdan o'qish esa buni aylanib o'tadi.
 *
 * Jonli serverda tekshirilgan (iqtiboslar `?hasNote=false`).
 *
 * Noma'lum qiymat `undefined` qaytaradi, `false` emas: `@IsOptional()`
 * uni "berilmagan" deb o'tkazib yuboradi, ya'ni `?x=hmm` jimgina
 * filtrni teskarisiga aylantirmaydi.
 */
export function parseQueryBool(raw: unknown): boolean | undefined {
  if (raw === true || raw === 'true') return true;
  if (raw === false || raw === 'false') return false;
  return undefined;
}
