import { BadRequestException } from '@nestjs/common';
import { TrafficSourcesService } from './traffic-sources.service';

/**
 * Manba kampaniyalari: havola qurilishi, kodni o'zgartirish
 * cheklovi va ko'rsatkichlar.
 */
describe('TrafficSourcesService', () => {
  // Har test uchun **yangi** obyekt: service yuklangan qatorni
  // o'zgartiradi (TypeORM uslubi), umumiy fixture bo'lsa testlar
  // bir-biriga ta'sir qilardi.
  const makeSource = () => ({
    id: 'src-1',
    code: 'instagram-dekabr',
    name: 'Instagram — dekabr',
    promoCodeId: null,
    note: null,
    isActive: true,
    createdAt: new Date('2026-12-01'),
    updatedAt: new Date('2026-12-01'),
  });

  function build(
    overrides: {
      userCount?: number;
      findOne?: jest.Mock;
      save?: jest.Mock;
      /** Xaridlar: [tushum qatorlari, to'lovchi juftlari]. */
      purchaseRows?: unknown[][];
      /** Obunalar: [tushum qatorlari, to'lovchi juftlari]. */
      subRows?: unknown[][];
      /** Sovg'alar: [tushum qatorlari, to'lovchi juftlari]. */
      giftRows?: unknown[][];
    } = {},
  ) {
    const audit = { record: jest.fn() };
    const source = makeSource();
    const sources = {
      findOne: overrides.findOne ?? jest.fn().mockResolvedValue(source),
      save: overrides.save ?? jest.fn().mockImplementation((s) => ({ ...source, ...s })),
      create: jest.fn().mockImplementation((s) => s),
      createQueryBuilder: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      softRemove: jest.fn(),
    };

    const qbReturning = (rows: () => unknown[]) => {
      const qb: Record<string, jest.Mock> = {};
      for (const m of [
        'select',
        'addSelect',
        'innerJoin',
        'where',
        'andWhere',
        'groupBy',
        'withDeleted',
        'distinct',
      ]) {
        qb[m] = jest.fn().mockReturnValue(qb);
      }
      qb.getRawMany = jest.fn().mockImplementation(async () => rows());
      return qb;
    };

    const userQb = qbReturning(() =>
      overrides.userCount ? [{ code: source.code, count: String(overrides.userCount) }] : [],
    );
    // Har chaqiruvda navbatdagi javob: avval tushum, keyin to'lovchilar.
    const queue = (list: unknown[][]) => {
      let i = 0;
      return () => list[i++] ?? [];
    };
    const purchaseQb = qbReturning(queue(overrides.purchaseRows ?? []));
    const subQb = qbReturning(queue(overrides.subRows ?? []));

    const service = new TrafficSourcesService(
      sources as never,
      { createQueryBuilder: jest.fn().mockReturnValue(userQb) } as never,
      { createQueryBuilder: jest.fn().mockReturnValue(purchaseQb) } as never,
      {
        createQueryBuilder: jest.fn().mockReturnValue(subQb),
        // Sovg'a tushumi (B13): [tushum qatorlari, to'lovchi juftlari].
        manager: {
          createQueryBuilder: jest
            .fn()
            .mockReturnValue(qbReturning(queue(overrides.giftRows ?? []))),
        },
      } as never,
      audit as never,
      { get: jest.fn().mockReturnValue('https://falaqnashr.uz') } as never,
    );
    return { service, sources, audit };
  }

  it('havolani `/ochish` sahifasidan quradi', () => {
    // Yangi yo'l qo'shilsa iOS AASA va ilova build'i ham kerak
    // bo'lardi (QR-DEEPLINK-SPEC.md) — shuning uchun query.
    const { service } = build();

    expect(service.buildLink('instagram-dekabr')).toBe(
      'https://falaqnashr.uz/ochish?manba=instagram-dekabr&utm_source=instagram-dekabr',
    );
  });

  it('`utm_source` ham beriladi — marketing vositalari uchun', () => {
    const { service } = build();

    expect(service.buildLink('a-b')).toContain('utm_source=a-b');
  });

  it('band kod bilan kampaniya yaratilmaydi', async () => {
    const { service, sources } = build();

    await expect(
      service.createSource({ code: 'instagram-dekabr', name: 'Takror' }, 'admin-1'),
    ).rejects.toThrow(BadRequestException);
    expect(sources.save).not.toHaveBeenCalled();
  });

  it('foydalanuvchilar kelgan kampaniyaning kodi o‘zgarmaydi', async () => {
    // Havola allaqachon ulashilgan va eski kod `users.source_code`
    // da yozilgan — kodni almashtirish tarixni uzardi.
    const { service, sources } = build({ userCount: 12 });

    await expect(service.updateSource('src-1', { code: 'yangi-kod' }, 'admin-1')).rejects.toThrow(
      'traffic.code_in_use',
    );
    expect(sources.save).not.toHaveBeenCalled();
  });

  it('hech kim kelmagan kampaniyaning kodi o‘zgaradi', async () => {
    const findOne = jest
      .fn()
      .mockResolvedValueOnce(makeSource()) // findById
      .mockResolvedValueOnce(null); // assertCodeFree
    const { service, sources } = build({ userCount: 0, findOne });

    await service.updateSource('src-1', { code: 'yangi-kod' }, 'admin-1');

    expect(sources.save).toHaveBeenCalledWith(expect.objectContaining({ code: 'yangi-kod' }));
  });

  it('o‘zgarishlar audit jurnaliga yoziladi', async () => {
    const { service, audit } = build();

    await service.removeSource('src-1', 'admin-1');

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DELETE',
        entityType: 'TRAFFIC_SOURCE',
        entityLabel: 'instagram-dekabr',
        actorId: 'admin-1',
      }),
    );
  });

  it('xarid ham, obuna ham qilgan odam bir marta sanaladi', async () => {
    // Ilgari ikki so'rovning `COUNT(DISTINCT)` lari qo'shilardi:
    // 1 ta ro'yxatdan o'tgan odam "2 ta to'lovchi" bo'lib chiqardi.
    const code = 'instagram-dekabr';
    const { service } = build({
      userCount: 1,
      purchaseRows: [[{ code, revenue: '50000' }], [{ code, userId: 'u-1' }]],
      subRows: [[{ code, revenue: '169999' }], [{ code, userId: 'u-1' }]],
    });

    const dto = await service.getOne('src-1');

    expect(dto.usersCount).toBe(1);
    expect(dto.payingUsersCount).toBe(1);
    expect(dto.revenueSom).toBe(219_999);
  });

  it('sovg‘a xaridi (B13) xaridorning kampaniyasi tushumiga qo‘shiladi', async () => {
    const code = 'instagram-dekabr';
    const { service } = build({
      userCount: 2,
      subRows: [[{ code, revenue: '29999' }], [{ code, userId: 'u-1' }]],
      giftRows: [[{ code, revenue: '169999' }], [{ code, userId: 'u-2' }]],
    });

    const dto = await service.getOne('src-1');

    expect(dto.revenueSom).toBe(199_998);
    expect(dto.payingUsersCount).toBe(2);
  });

  it('o‘chirilgan kampaniyaning kodi qayta ishlatilmaydi', async () => {
    // Foydalanuvchida faqat kod yozilgan — yangi kampaniya eskisining
    // odamlari va tushumini o'ziniki qilib ko'rsatardi.
    const findOne = jest.fn().mockResolvedValue({ ...makeSource(), deletedAt: new Date() });
    const { service } = build({ findOne });

    await expect(
      service.createSource({ code: 'instagram-dekabr', name: 'Qayta' }, 'admin-1'),
    ).rejects.toThrow('traffic.code_taken');
    expect(findOne).toHaveBeenCalledWith(expect.objectContaining({ withDeleted: true }));
  });

  it('`none` kampaniya kodi bo‘la olmaydi', async () => {
    // `?source=none` — "manbasi yo'qlar" filtri.
    const { service, sources } = build({ findOne: jest.fn().mockResolvedValue(null) });

    await expect(service.createSource({ code: 'none', name: 'Hech' }, 'admin-1')).rejects.toThrow(
      'traffic.invalid_code',
    );
    expect(sources.save).not.toHaveBeenCalled();
  });

  it('PATCH dagi `null` majburiy maydonni o‘zgartirmaydi', async () => {
    // Aks holda baza NOT NULL xatosi bilan 500 qaytarardi.
    const { service, sources } = build();

    await service.updateSource(
      'src-1',
      { name: null as never, isActive: null as never },
      'admin-1',
    );

    expect(sources.save).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Instagram — dekabr', isActive: true }),
    );
  });
});
