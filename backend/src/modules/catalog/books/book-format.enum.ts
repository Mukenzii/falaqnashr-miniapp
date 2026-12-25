/**
 * Kitob formati. Bir kitob bir nechta formatda bo'lishi mumkin (audio + e-kitob).
 * Har format alohida `BookEdition` yozuvi sifatida saqlanadi.
 */
export enum BookFormat {
  AUDIO = 'AUDIO',
  EBOOK = 'EBOOK',
}
