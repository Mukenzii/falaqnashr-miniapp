import { envValidationSchema } from './env.validation';

/**
 * `REDIS_DB` — muhitlarni ajratish kaliti.
 *
 * Nega test: prod va staging bitta Redis serverini bo'lishadi.
 * Kalit tushib qolsa ikkalasi ham `db 0` ga tushadi va staging
 * prod keshiga (`cache:*`) yozib, prod navbatidagi ishni olib
 * bajarib yuborardi — jimgina, xatosiz.
 */
describe('REDIS_DB', () => {
  const base = {
    DB_HOST: 'localhost',
    DB_USERNAME: 'postgres',
    DB_PASSWORD: 'x',
    DB_NAME: 'falaq',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
  };

  it('berilmasa 0 bo‘ladi — mavjud muhitlar o‘zgarmaydi', () => {
    const { error, value } = envValidationSchema.validate(base, { allowUnknown: true });
    expect(error).toBeUndefined();
    expect(value.REDIS_DB).toBe(0);
  });

  it('0–15 oralig‘idagi qiymatni qabul qiladi', () => {
    const { error, value } = envValidationSchema.validate(
      { ...base, REDIS_DB: '1' },
      { allowUnknown: true },
    );
    expect(error).toBeUndefined();
    expect(value.REDIS_DB).toBe(1);
  });

  it('oraliqdan tashqarisini rad etadi', () => {
    for (const bad of ['16', '-1', 'abc']) {
      const { error } = envValidationSchema.validate(
        { ...base, REDIS_DB: bad },
        { allowUnknown: true },
      );
      expect(error).toBeDefined();
    }
  });
});
