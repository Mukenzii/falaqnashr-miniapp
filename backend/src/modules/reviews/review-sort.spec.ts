import { ReviewSort, reviewOrder } from './review-sort.enum';

describe('reviewOrder', () => {
  it('standart — yangi sharhlar birinchi', () => {
    expect(reviewOrder(undefined)).toEqual({ createdAt: 'DESC', id: 'DESC' });
  });

  it('`oldest` — eski birinchi', () => {
    expect(reviewOrder(ReviewSort.OLDEST)).toEqual({ createdAt: 'ASC', id: 'ASC' });
  });

  /**
   * Baho teng bo'lsa yangi sharh ustun: aks holda tartib
   * barqaror bo'lmas va sahifalar orasida qator takrorlanardi.
   */
  it('baho bo‘yicha saralashda ikkinchi kalit — sana', () => {
    expect(reviewOrder(ReviewSort.RATING_HIGH)).toEqual({
      rating: 'DESC',
      createdAt: 'DESC',
      id: 'DESC',
    });
    expect(reviewOrder(ReviewSort.RATING_LOW)).toEqual({
      rating: 'ASC',
      createdAt: 'DESC',
      id: 'DESC',
    });
  });

  /**
   * `createdAt` unikal emas (ommaviy import bir xil `now()` yozadi),
   * `rating` esa butunlay takrorlanadi — unikal kalit bo'lmasa
   * varaqlashda sharh ikki marta chiqib, boshqasi ko'rinmasdi.
   */
  it('har bir tartibda oxirgi kalit — unikal `id`', () => {
    for (const sort of [undefined, ...Object.values(ReviewSort)]) {
      const keys = Object.keys(reviewOrder(sort));
      expect(keys[keys.length - 1]).toBe('id');
    }
  });

  it('`helpful` oq ro\'yxatda yo\'q ("Foydali" bandi bilan keladi)', () => {
    expect(Object.values(ReviewSort)).not.toContain('helpful');
  });
});
