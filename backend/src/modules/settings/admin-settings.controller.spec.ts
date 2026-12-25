import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { REGIONS_DEFAULT } from './defaults/regions.defaults';
import { AdminSettingsController } from './admin-settings.controller';
import { SettingsService } from './settings.service';
import { AuditService } from '@modules/audit/audit.service';
import { AuditAction, AuditEntityType } from '@modules/audit/audit.enum';
import { UpdateSettingDto } from './dto/update-setting.dto';

describe('AdminSettingsController', () => {
  const ACTOR = '11111111-1111-1111-1111-111111111111';
  const req = { ip: '84.54.70.12', get: () => 'Mozilla/5.0' } as unknown as Request;

  let stored: Record<string, any>;
  let settings: jest.Mocked<Pick<SettingsService, 'get' | 'findRow' | 'getMany' | 'set'>>;
  let audit: jest.Mocked<Pick<AuditService, 'record'>>;
  let controller: AdminSettingsController;
  let regionsInvalidate: jest.Mock;

  const dto = (value: any, reason?: string): UpdateSettingDto =>
    Object.assign(new UpdateSettingDto(), { value, reason });

  beforeEach(() => {
    stored = { levels: [{ code: 'DONISHMAND', minAcorns: 5000 }] };
    settings = {
      get: jest.fn(async (key: string) => stored[key] ?? null),
      findRow: jest.fn(async (key: string) => (key in stored ? { key, value: stored[key] } : null)),
      getMany: jest.fn(async (keys: readonly string[]) =>
        Object.fromEntries(keys.filter((k) => k in stored).map((k) => [k, stored[k]])),
      ),
      set: jest.fn(async (key: string, value: any) => {
        stored[key] = value;
        return { key, value };
      }),
    } as any;
    audit = { record: jest.fn(async () => undefined) } as any;
    regionsInvalidate = jest.fn();
    controller = new AdminSettingsController(
      settings as any,
      audit as any,
      { invalidate: jest.fn() } as any,
      { invalidate: regionsInvalidate } as any,
    );
  });

  describe("noma'lum kalit", () => {
    it('GET da 400 beradi', async () => {
      await expect(controller.getSettingByKey('foo')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('PUT da 400 beradi va hech narsa saqlanmaydi', async () => {
      await expect(
        controller.updateSetting('__proto__', dto({}), ACTOR, req),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(settings.set).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  it('saqlanmagan kalit uchun value: null qaytadi', async () => {
    await expect(controller.getSettingByKey('streak')).resolves.toEqual({
      key: 'streak',
      value: null,
    });
  });

  it("mavjud kalit yangilanganda audit UPDATE bo'ladi va eski qiymat yoziladi", async () => {
    const after = [{ code: 'DONISHMAND', minAcorns: 3000 }];

    const result = await controller.updateSetting(
      'levels',
      dto(after, 'Q1 qarori: Donishmand chegarasi 3 000'),
      ACTOR,
      req,
    );

    expect(result).toEqual({ key: 'levels', value: after });
    expect(audit.record).toHaveBeenCalledWith({
      actorId: ACTOR,
      action: AuditAction.UPDATE,
      entityType: AuditEntityType.SETTING,
      entityId: 'levels',
      entityLabel: 'Darajalar',
      before: [{ code: 'DONISHMAND', minAcorns: 5000 }],
      after,
      reason: 'Q1 qarori: Donishmand chegarasi 3 000',
      ip: '84.54.70.12',
      userAgent: 'Mozilla/5.0',
    });
  });

  it("birinchi saqlashda audit CREATE bo'ladi, sabab bo'lmasa null", async () => {
    await controller.updateSetting('streak', dto({ freezeMax: 2 }), ACTOR, req);

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: AuditAction.CREATE, before: null, reason: null }),
    );
  });

  it("qiymati null bo'lgan kalitni yangilash CREATE emas, UPDATE", async () => {
    stored.streak = null;

    await controller.updateSetting('streak', dto({ freezeMax: 2 }), ACTOR, req);

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: AuditAction.UPDATE, before: null }),
    );
  });

  describe('invariantlar', () => {
    it("saqlangan kod yo'qolsa 400, hech narsa saqlanmaydi", async () => {
      stored.badges = [{ code: 'FIRST_STEP' }, { code: 'REVIEWER' }];

      await expect(
        controller.updateSetting('badges', dto([{ code: 'FIRST_STEP' }]), ACTOR, req),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(settings.set).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("xatolar javobda errors[] bo'lib ketadi", async () => {
      stored.badges = [{ code: 'A' }, { code: 'B' }];

      const error = await controller
        .updateSetting('badges', dto([]), ACTOR, req)
        .catch((e: BadRequestException) => e);

      expect((error as BadRequestException).getResponse()).toEqual({
        message: [expect.stringContaining('"A"'), expect.stringContaining('"B"')],
      });
    });

    it("havola uchun boshqa kalitlar o'qiladi", async () => {
      stored.rewards = { catalog: [{ code: 'FREEZE_1' }] };

      await controller.updateSetting(
        'giftBoxes',
        dto([{ code: 'BOX', contents: [{ rewardCode: 'FREEZE_1' }] }]),
        ACTOR,
        req,
      );

      expect(settings.getMany).toHaveBeenCalledWith(['rewards']);
      expect(settings.set).toHaveBeenCalled();
    });
  });

  describe("o'zgarmagan qiymat", () => {
    it('saqlanmaydi, audit yozilmaydi (maydon tartibi farq qilsa ham)', async () => {
      stored.subscription = { a: 1, b: { c: [1, 2] } };

      const result = await controller.updateSetting(
        'subscription',
        dto({ b: { c: [1, 2] }, a: 1 }),
        ACTOR,
        req,
      );

      expect(result).toEqual({ key: 'subscription', value: { a: 1, b: { c: [1, 2] } } });
      expect(settings.set).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it("massiv tartibi o'zgarsa — bu o'zgarish, saqlanadi", async () => {
      stored.levels = [{ code: 'A' }, { code: 'B' }];

      await controller.updateSetting('levels', dto([{ code: 'B' }, { code: 'A' }]), ACTOR, req);

      expect(settings.set).toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalled();
    });
  });

  it('viloyat sozlamasi saqlanganda kesh tozalanadi', async () => {
    // Aks holda admin yangi viloyatni saqlab, 60 soniya davomida
    // uni profilga qo'yolmasdi: `app-config` ko'rsatardi, `PATCH
    // /users/me` esa rad etardi.
    await controller.updateSetting('regions', { value: REGIONS_DEFAULT } as never, 'admin-1', {
      ip: '127.0.0.1',
      get: () => undefined,
    } as never);

    expect(regionsInvalidate).toHaveBeenCalled();
  });
});
