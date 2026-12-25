import { BadRequestException } from '@nestjs/common';
import { ValidationError } from 'class-validator';
import { I18nContext } from 'nestjs-i18n';

/**
 * Global ValidationPipe uchun exceptionFactory — class-validator xato
 * xabarlarini i18n (uz/uz-Cyrl/ru/en) orqali tarjima qiladi.
 *
 * Har DTO'ga tegmasdan ishlaydi: constraint NOMI (isEmail, matches,
 * minLength, whitelistValidation...) `validation.<nom>` i18n kalitiga
 * bog'lanadi, `{property}` (maydon nomi/yo'li) bilan. Tarjima topilmasa —
 * `validation.unknown` (generik localized). Default INGLIZCHA hech qachon
 * qaytmaydi.
 */

interface FlatError {
  property: string;
  constraint: string;
}

/** Ichma-ich (@ValidateNested) xatolarni yo'l bilan yassilaydi: `editions.0.format`. */
function flatten(errors: ValidationError[], parent = ''): FlatError[] {
  const out: FlatError[] = [];
  for (const err of errors) {
    const path = parent ? `${parent}.${err.property}` : err.property;
    if (err.constraints) {
      for (const constraint of Object.keys(err.constraints)) {
        out.push({ property: path, constraint });
      }
    }
    if (err.children?.length) {
      out.push(...flatten(err.children, path));
    }
  }
  return out;
}

export function i18nValidationExceptionFactory(errors: ValidationError[]): BadRequestException {
  const i18n = I18nContext.current();
  const flat = flatten(errors);

  const messages = flat.map(({ property, constraint }) => {
    if (i18n) {
      const key = `validation.${constraint}`;
      const translated = i18n.t(key, { args: { property } });
      if (typeof translated === 'string' && translated !== key) {
        return translated;
      }
      // Constraint xaritada yo'q — generik localized xabar.
      const unknownKey = 'validation.unknown';
      const unknown = i18n.t(unknownKey, { args: { property } });
      if (typeof unknown === 'string' && unknown !== unknownKey) {
        return unknown;
      }
    }
    // i18n konteksti yo'q (kutilmagan) — uz fallback (inglizcha emas).
    return `${property} qiymati noto'g'ri`;
  });

  return new BadRequestException(messages.length ? messages : ['Validation failed']);
}
