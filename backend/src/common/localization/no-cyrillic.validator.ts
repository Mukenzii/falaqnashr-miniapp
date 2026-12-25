import { registerDecorator, ValidationOptions } from 'class-validator';

/**
 * Lotin yozuvidagi matnda kirill harfi bor-yo'qligini tekshiradi.
 *
 * Diapazonlar: asosiy kirill bloki (U+0400–U+04FF) va kengaytmasi
 * (U+0500–U+052F). O'zbek kirilliga xos `ҳ қ ғ ў` birinchi blokda —
 * alohida sanab o'tilmaydi.
 */
// Escape bilan yozilgan: literal belgilar bo'lsa, fayl muharrir
// yoki kodlash o'zgarishidan omon qolmasa diapazon **jimgina**
// torayib qolardi va bironta test yiqilmasdi.
const CYRILLIC = /[\u0400-\u052F]/;

export const hasCyrillic = (value: string): boolean => CYRILLIC.test(value);

/**
 * `uz` (lotin) maydonida kirill harfi bo'lmasligini talab qiladi
 * (mobil javobi 2026-11-07 §3).
 *
 * **Nega faqat bir tomonlama.** Kirill maydonida lotin harfi
 * bo'lishi **xato emas**: brend, nom yoki tirnoqqa olingan atama
 * kirill matnda ham lotin yozuvida qoladi ("Falaq Pro", "iOS").
 * Teskari holat esa har doim xato — lotin maydoniga kirill matn
 * tushsa, ilova rus tilini tanlagan foydalanuvchiga ham, lotin
 * yozuvini tanlaganiga ham o'qilmaydigan matn ko'rsatadi
 * (mobil hisoboti 2026-11-05 §1.3: banner `subtitle.uz` da kirill
 * matn chiqqan).
 *
 * **Nega validatsiya, tuzatish emas.** Avtomatik transliteratsiya
 * qilib qo'yish mumkindek ko'rinadi, lekin u `uz-Cyrl` maydonini
 * ham jimgina "to'g'rilab" yuborardi va admin nimani xato
 * yozganini bilmasdi. Bu yerda muammo — ikki maydon **o'rni
 * almashtirilgani**, ya'ni odam tuzatishi kerak.
 *
 * Bo'sh qiymatga tegilmaydi: majburiylikni `@IsNotEmpty()`,
 * turni `@IsString()` hal qiladi — har bir qoida bitta narsani
 * aytadi.
 */
export function IsLatinScript(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol): void => {
    registerDecorator({
      // Xato xabari kaliti shu nomdan quriladi:
      // `validation.isLatinScript` (`i18nValidationExceptionFactory`).
      name: 'isLatinScript',
      target: target.constructor,
      propertyName: propertyName as string,
      options,
      validator: {
        validate(value: unknown): boolean {
          return typeof value !== 'string' || !hasCyrillic(value);
        },
      },
    });
  };
}
