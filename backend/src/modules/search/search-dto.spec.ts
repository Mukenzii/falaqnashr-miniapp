import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { SearchQueryDto } from './dto/search.dto';

describe('SearchQueryDto', () => {
  const check = (q: unknown) =>
    validateSync(
      plainToInstance(SearchQueryDto, { q }, { enableImplicitConversion: true }) as object,
      { whitelist: true, forbidNonWhitelisted: true },
    );

  // Bo'sh so'rov o'tkazilsa, qidiruv sharti umuman qo'shilmay, butun
  // katalog "natija" bo'lib qaytardi.
  it.each(['', '   '])('bo‘sh so‘rov rad etiladi: %p', (q) => {
    expect(check(q)).not.toHaveLength(0);
  });

  it('oddiy so‘rov o‘tadi', () => {
    expect(check('Binaf')).toHaveLength(0);
  });
});
