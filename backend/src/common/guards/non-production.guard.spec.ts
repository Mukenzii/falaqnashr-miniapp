import { ConfigService } from '@nestjs/config';
import { NotFoundException } from '@nestjs/common';
import { NonProductionGuard } from './non-production.guard';

describe('NonProductionGuard', () => {
  const guard = (env?: string) =>
    new NonProductionGuard({ get: () => env } as unknown as ConfigService);

  it('productionda 404 (endpoint borligi ham oshkor qilinmaydi)', () => {
    expect(() => guard('production').canActivate()).toThrow(NotFoundException);
  });

  it.each(['development', 'test'])("%s da o'tkazadi", (env) => {
    expect(guard(env).canActivate()).toBe(true);
  });

  // Fail-closed: shart "production emas" bo'lganda NODE_ENV berilmasa yoki
  // noto'g'ri bo'lsa marshrut jimgina ochilib ketardi.
  it.each([undefined, '', 'staging', 'prod', 'PRODUCTION'])(
    "noma'lum muhitda (%s) ham yopiq",
    (env) => {
      expect(() => guard(env).canActivate()).toThrow(NotFoundException);
    },
  );
});
