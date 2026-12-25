/** Proyeksiya yordamchilari: faqat-server maydonlarni kesish va ro'yxatlarni filtrlash. */

/**
 * Berilgan maydonlarni ko'chiradi — mavjud bo'lmaganini tashlab ketadi.
 * Bitta ham maydon topilmasa `undefined`: app-config'da bo'sh blok
 * qolmasin (ilova uni "sozlangan, lekin bo'sh" deb o'qib qolardi).
 */
export function pick<T extends object>(source: T | null | undefined, keys: readonly string[]): any {
  if (!isObject(source)) return undefined;

  const result: Record<string, any> = {};
  for (const key of keys) {
    if (key in source) result[key] = (source as any)[key];
  }
  return Object.keys(result).length ? result : undefined;
}

/** Berilgan maydonlarni olib tashlaydi (faqat-server maydonlar uchun). */
export function omit<T extends object>(source: T | null | undefined, keys: readonly string[]): any {
  if (!isObject(source)) return source ?? undefined;

  const result: Record<string, any> = { ...(source as any) };
  for (const key of keys) delete result[key];
  return result;
}

/**
 * `isActive: false` elementlarni tashlaydi; maydon yo'q bo'lsa faol deb
 * olinadi. Obyekt bo'lmagan element (masalan `null`) ham tashlanadi —
 * aks holda u ommaviy javobga `null` bo'lib chiqib, ilovaning parseri
 * yiqilardi.
 */
export function activeOnly(list: any): any[] {
  return asArray(list).filter((item) => isObject(item) && (item as any).isActive !== false);
}

/** `sortOrder` bo'yicha tartiblaydi (yo'q bo'lsa — joyida qoladi). */
export function bySortOrder(list: any[]): any[] {
  return [...list].sort((a, b) => (a?.sortOrder ?? 0) - (b?.sortOrder ?? 0));
}

export function asArray(value: any): any[] {
  return Array.isArray(value) ? value : [];
}

export function isObject(value: any): value is object {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Massivdan `code` bo'yicha elementni topadi (`earnRules` hosilalari uchun). */
export function byCode(list: any, code: string): any {
  return asArray(list).find((item) => item?.code === code);
}

/**
 * `undefined` qiymatli maydonlarni tashlab, obyektni yig'adi — saqlanmagan
 * kalit app-config'da bo'sh blok qoldirmasin.
 */
export function compact(source: Record<string, any>): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined) result[key] = value;
  }
  return result;
}
