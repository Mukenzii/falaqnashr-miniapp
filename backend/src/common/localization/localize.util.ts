import { I18nContext } from 'nestjs-i18n';
import { CONTENT_LOCALES, ContentLocale, LocalizedText } from './content-locale';

/** Joriy so'rov tili (nestjs-i18n konteksti). Resolver topa olmasa undefined. */
export function currentLang(): string | undefined {
  return I18nContext.current()?.lang;
}

/**
 * Tarjimalanadigan maydondan kerakli tildagi matnni qaytaradi.
 * Tartib: so'ralgan til → mavjud locale'lar (uz, uz-Cyrl, ru, en) → ''.
 *
 * @example
 * localize(book.title, currentLang()) // app uchun bitta string
 */
export function localize(value: LocalizedText | null | undefined, lang?: string): string {
  if (!value) return '';

  const requested = lang as ContentLocale | undefined;
  if (requested && value[requested]) {
    return value[requested]!;
  }

  for (const locale of CONTENT_LOCALES) {
    if (value[locale]) return value[locale]!;
  }

  return '';
}
