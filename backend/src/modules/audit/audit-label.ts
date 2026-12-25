import { LocalizedText, localize } from '@common/localization';

/**
 * `audit_logs.entity_label` — `varchar(200)`. Kesilmasa butun amal
 * jurnal yozuvi tufayli `500` bilan yiqilardi.
 */
const LABEL_MAX = 200;

/**
 * Audit jurnali uchun odam o'qiydigan nom.
 *
 * Tarjimalanadigan sarlavhani (`LocalizedText`) o'zbekchada oladi;
 * o'zbekchasi bo'lmasa `localize` mavjud tilga tushadi. Nom umuman
 * bo'lmasa yoki faqat bo'shliqdan iborat bo'lsa — `fallback`
 * (odatda ID), chunki jurnalda bo'sh ustun qolgandan ko'ra ID
 * ko'ringani yaxshi.
 */
export function auditLabel(text: LocalizedText | null | undefined, fallback: string): string {
  const name = localize(text, 'uz').trim();
  return (name || fallback).slice(0, LABEL_MAX);
}
