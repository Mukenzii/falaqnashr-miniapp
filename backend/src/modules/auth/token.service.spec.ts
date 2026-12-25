import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { Role } from '@common/enums';
import { RedisService } from '@redis';
import { RefreshToken } from './entities/refresh-token.entity';
import { RevokeReason } from './revoke-reason.enum';
import { TokenService } from './token.service';

const CONFIG: Record<string, string> = {
  'jwt.accessSecret': 'access-secret',
  'jwt.refreshSecret': 'refresh-secret',
  'jwt.accessExpiresIn': '15m',
  'jwt.refreshExpiresIn': '30d',
};

describe('TokenService', () => {
  const jwtService = new JwtService({});
  const config = { get: (key: string) => CONFIG[key] } as unknown as ConfigService;

  /** Soddalashtirilgan in-memory `refresh_tokens` jadvali. */
  let rows: RefreshToken[];
  let userActive = true;
  /** DB'da `revokedAt` NULL, TypeORM `create` esa uni belgilamaydi — ikkisi ham "bekor qilinmagan". */
  const isActive = (r: RefreshToken) => !r.revokedAt && r.expiresAt.getTime() > Date.now();
  const refreshRepo = {
    create: (x: Partial<RefreshToken>) => ({ ...x }) as RefreshToken,
    save: jest.fn(async (row: RefreshToken) => {
      if (!rows.includes(row)) rows.push(row);
      return row;
    }),
    findOne: jest.fn(async ({ where }: any) => {
      // `killedSince`: qurilma rotatsiyadan keyin chiqarilganmi.
      if (where.revokedReason) {
        const reasons: RevokeReason[] =
          typeof where.revokedReason === 'string'
            ? [where.revokedReason]
            : where.revokedReason._value;
        const sameDevice = (r: RefreshToken) =>
          typeof where.deviceId === 'string' ? r.deviceId === where.deviceId : !r.deviceId;
        const since: Date = where.revokedAt._value;
        return (
          rows.find(
            (r) =>
              r.userId === where.userId &&
              sameDevice(r) &&
              reasons.includes(r.revokedReason!) &&
              !!r.revokedAt &&
              r.revokedAt.getTime() >= since.getTime(),
          ) ?? null
        );
      }
      const match = (r: RefreshToken) => r.userId === where.userId && r.jti === where.jti;
      // `revokedAt: IsNull()` berilgan so'rov — faqat faol yozuv; aks holda har qanday.
      const onlyActive = 'revokedAt' in where;
      return rows.find((r) => match(r) && (!onlyActive || isActive(r))) ?? null;
    }),
    find: jest.fn(async () => rows.filter((r) => !r.jti && isActive(r))),
    update: jest.fn(async (where: any, patch: Partial<RefreshToken>) => {
      const ids: string[] | undefined = where.id?._value;
      rows
        .filter((r) =>
          ids
            ? ids.includes(r.id)
            : r.userId === where.userId && r.deviceId === where.deviceId && isActive(r),
        )
        .forEach((r) => Object.assign(r, patch));
      return { affected: 0 } as any;
    }),
    // `isUserActive`: faol foydalanuvchi — bitta qator.
    manager: { query: jest.fn(async () => (userActive ? [{}] : [])) },
  } as unknown as Repository<RefreshToken>;

  const service = new TokenService(
    jwtService,
    config,
    refreshRepo,
    {} as RedisService,
    {
      touch: jest.fn(),
    } as never,
    { run: (_userId: string, fn: () => unknown) => fn() } as never,
  );
  const payload = { sub: 'u1', role: Role.USER, deviceId: 'dev-1' };

  const decode = (token: string) => jwtService.decode(token) as Record<string, number & string>;

  /** Token rotatsiyasini 61 soniya orqaga suradi — grace oynasi tugagan holat. */
  const expireGrace = (token: string) => {
    const row = rows.find((r) => r.jti === decode(token).jti);
    if (row?.revokedAt) row.revokedAt = new Date(Date.now() - 61_000);
  };

  beforeEach(() => {
    rows = [];
    jest.clearAllMocks();
  });

  describe('issueTokenPair', () => {
    it('config muddatlarini beradi: access 15 daqiqa, refresh 30 kun', async () => {
      const { accessToken, refreshToken } = await service.issueTokenPair(payload);

      const access = decode(accessToken);
      const refresh = decode(refreshToken);
      expect(access.exp - access.iat).toBe(15 * 60);
      expect(refresh.exp - refresh.iat).toBe(30 * 24 * 60 * 60);
    });

    it('refresh token jti bilan imzolanadi va DB yozuviga yoziladi', async () => {
      const { refreshToken } = await service.issueTokenPair(payload);

      const jti = decode(refreshToken).jti;
      expect(jti).toBeDefined();
      expect(rows).toHaveLength(1);
      expect(rows[0].jti).toBe(jti);
      expect(rows[0].deviceId).toBe('dev-1');
    });
  });

  describe('rotateTokens', () => {
    it('aynan shu jti yozuvi bekor qilinadi, boshqa sessiyaga tegilmaydi', async () => {
      const first = await service.issueTokenPair(payload);
      const second = await service.issueTokenPair({ ...payload, deviceId: 'dev-2' });
      const firstJti = decode(first.refreshToken).jti;

      await service.rotateTokens(first.refreshToken);

      const rotated = rows.find((r) => r.jti === firstJti)!;
      const untouched = rows.find((r) => r.jti === decode(second.refreshToken).jti)!;
      expect(rotated.revokedAt).toBeInstanceOf(Date);
      expect(untouched.revokedAt).toBeFalsy();
    });

    it("rotatsiyadan keyin eski refresh token o'ladi (grace oynasi tugagach)", async () => {
      const { refreshToken } = await service.issueTokenPair(payload);
      await service.rotateTokens(refreshToken);
      expireGrace(refreshToken);

      await expect(service.rotateTokens(refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('yangi token rotatsiyadan keyin ham ishlaydi', async () => {
      const first = await service.issueTokenPair(payload);
      const second = await service.rotateTokens(first.refreshToken);

      await expect(service.rotateTokens(second.refreshToken)).resolves.toBeDefined();
    });

    it('bir foydalanuvchining boshqa sessiyasi tokeni qabul qilinmaydi (bcrypt-72 regressiyasi)', async () => {
      // Bir xil user + bir xil sub — JWT'ning birinchi 72 bayti bir xil bo'ladi.
      const a = await service.issueTokenPair(payload);
      await service.issueTokenPair(payload);
      await service.rotateTokens(a.refreshToken); // a bekor qilindi
      expireGrace(a.refreshToken);

      // a hali ham boshqa faol yozuvga "mos" kelmasligi kerak.
      await expect(service.rotateTokens(a.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it("jti'siz eski token endi qabul qilinmaydi — 401", async () => {
      const legacyToken = await jwtService.signAsync(payload, {
        secret: CONFIG['jwt.refreshSecret'],
        expiresIn: '30d',
      });

      await expect(service.rotateTokens(legacyToken)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('yaroqsiz imzo — 401', async () => {
      await expect(service.rotateTokens('buzilgan.token.qiymati')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe("grace-period (tarmoqda javob yo'qolgan holat)", () => {
    it('rotatsiyadan keyin 60s ichida eski token yana ishlaydi', async () => {
      const first = await service.issueTokenPair(payload);
      await service.rotateTokens(first.refreshToken);

      // Javob klientga yetmadi — klient o'sha eski tokenni qayta yuboradi
      const retry = await service.rotateTokens(first.refreshToken);

      expect(retry.accessToken).toBeDefined();
      expect(retry.refreshToken).toBeDefined();
    });

    it('grace oynasida voris bekor qilinmaydi (ikkala klient ham ishlaydi)', async () => {
      const first = await service.issueTokenPair(payload);
      const second = await service.rotateTokens(first.refreshToken);
      const secondJti = decode(second.refreshToken).jti;

      await service.rotateTokens(first.refreshToken); // grace

      const successor = rows.find((r) => r.jti === secondJti)!;
      expect(successor.revokedAt).toBeFalsy();
      await expect(service.rotateTokens(second.refreshToken)).resolves.toBeDefined();
    });

    it('60 soniyadan keyin eski token endi ishlamaydi', async () => {
      const first = await service.issueTokenPair(payload);
      await service.rotateTokens(first.refreshToken);

      // Rotatsiya vaqtini 61 soniya orqaga suramiz
      const jti = decode(first.refreshToken).jti;
      rows.find((r) => r.jti === jti)!.revokedAt = new Date(Date.now() - 61_000);

      await expect(service.rotateTokens(first.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('SESSION_REPLACED (boshqa qurilmada login)', () => {
    it('qurilma limiti tufayli bekor qilingan token aniq kod qaytaradi', async () => {
      const first = await service.issueTokenPair(payload);
      const jti = decode(first.refreshToken).jti;
      const row = rows.find((r) => r.jti === jti)!;
      row.revokedAt = new Date();
      row.revokedReason = RevokeReason.DEVICE_LIMIT;

      await expect(service.rotateTokens(first.refreshToken)).rejects.toMatchObject({
        response: { code: 'SESSION_REPLACED', message: 'auth.session_replaced' },
      });
    });

    it("o'sha qurilmadan qayta login (RELOGIN) SESSION_REPLACED bermaydi — grace ishlaydi", async () => {
      const first = await service.issueTokenPair(payload);
      const jti = decode(first.refreshToken).jti;
      const row = rows.find((r) => r.jti === jti)!;
      // Apple/Google login enforceDeviceLimit orqali bekor qildi.
      row.revokedAt = new Date();
      row.revokedReason = RevokeReason.RELOGIN;

      // Poygaga tushgan refresh yiqilmasligi va yangi juftlik olishi kerak.
      const renewed = await service.rotateTokens(first.refreshToken);
      expect(renewed.accessToken).toBeTruthy();
      expect(renewed.refreshToken).toBeTruthy();
    });

    it('RELOGIN grace oynasi tugagach oddiy 401 beradi (SESSION_REPLACED emas)', async () => {
      const first = await service.issueTokenPair(payload);
      const row = rows.find((r) => r.jti === decode(first.refreshToken).jti)!;
      row.revokedAt = new Date();
      row.revokedReason = RevokeReason.RELOGIN;
      expireGrace(first.refreshToken);

      await expect(service.rotateTokens(first.refreshToken)).rejects.toMatchObject({
        response: { message: 'auth.invalid_token' },
      });
    });

    it('rotatsiyadan keyin qurilma limit bilan chiqarilsa — eski token grace olmaydi', async () => {
      const first = await service.issueTokenPair(payload);
      const second = await service.rotateTokens(first.refreshToken); // first: ROTATED
      const current = rows.find((r) => r.jti === decode(second.refreshToken).jti)!;
      // "Qurilmalar soni to'ldi" oynasida shu qurilma tanlandi.
      current.revokedAt = new Date();
      current.revokedReason = RevokeReason.DEVICE_LIMIT;

      await expect(service.rotateTokens(first.refreshToken)).rejects.toMatchObject({
        response: { code: 'SESSION_REPLACED' },
      });
    });

    it('rotatsiyadan keyin logout qilinsa — eski token bilan qaytib kirib bo‘lmaydi', async () => {
      const first = await service.issueTokenPair(payload);
      const second = await service.rotateTokens(first.refreshToken);
      const current = rows.find((r) => r.jti === decode(second.refreshToken).jti)!;
      current.revokedAt = new Date();
      current.revokedReason = RevokeReason.LOGOUT;

      await expect(service.rotateTokens(first.refreshToken)).rejects.toMatchObject({
        response: { message: 'auth.invalid_token' },
      });
    });

    it('deviceId siz sessiya: begona sessiyaning chiqarilishi grace’ni buzmaydi', async () => {
      const bare = { sub: 'u1', role: Role.USER };
      const first = await service.issueTokenPair(bare);
      await service.rotateTokens(first.refreshToken); // first: ROTATED
      const other = await service.issueTokenPair(bare); // boshqa brauzer
      const otherRow = rows.find((r) => r.jti === decode(other.refreshToken).jti)!;
      otherRow.revokedAt = new Date();
      otherRow.revokedReason = RevokeReason.DEVICE_LIMIT;

      await expect(service.rotateTokens(first.refreshToken)).resolves.toBeDefined();
    });

    it('bloklangan foydalanuvchi refresh qilolmaydi (faol token bilan ham)', async () => {
      const first = await service.issueTokenPair(payload);
      userActive = false;
      try {
        await expect(service.rotateTokens(first.refreshToken)).rejects.toMatchObject({
          response: { message: 'auth.invalid_token' },
        });
      } finally {
        userActive = true;
      }
    });

    it('deviceId siz sessiya: "hamma joydan chiqish"dan keyin grace yo‘q', async () => {
      const bare = { sub: 'u1', role: Role.USER };
      const first = await service.issueTokenPair(bare);
      const second = await service.rotateTokens(first.refreshToken);
      const current = rows.find((r) => r.jti === decode(second.refreshToken).jti)!;
      current.revokedAt = new Date();
      current.revokedReason = RevokeReason.LOGOUT;

      await expect(service.rotateTokens(first.refreshToken)).rejects.toMatchObject({
        response: { message: 'auth.invalid_token' },
      });
    });

    it('logout qilingan token umumiy 401 beradi (SESSION_REPLACED emas)', async () => {
      const first = await service.issueTokenPair(payload);
      const jti = decode(first.refreshToken).jti;
      const row = rows.find((r) => r.jti === jti)!;
      row.revokedAt = new Date();
      row.revokedReason = RevokeReason.LOGOUT;

      await expect(service.rotateTokens(first.refreshToken)).rejects.toMatchObject({
        response: { message: 'auth.invalid_token' },
      });
    });
  });
  describe('enforceDeviceLimit — bekor qilish sababi', () => {
    it("o'sha qurilmadan qayta login RELOGIN deb belgilanadi, DEVICE_LIMIT emas", async () => {
      const first = await service.issueTokenPair(payload);
      const row = rows.find((r) => r.jti === decode(first.refreshToken).jti)!;

      await service.enforceDeviceLimit(payload.sub, payload.deviceId, 2);

      expect(row.revokedReason).toBe(RevokeReason.RELOGIN);
      expect(row.revokedAt).toBeInstanceOf(Date);
    });
  });
});
