import { Role } from '@common/enums';
import { AuditLogDto } from './audit-log.dto';
import { AuditLog } from '../audit-log.entity';

describe('AuditLogDto.from', () => {
  const log = (actor: any): AuditLog =>
    ({
      id: 'al-1',
      actor,
      actorId: actor?.id ?? null,
      action: 'UPDATE',
      entityType: 'SETTING',
      entityId: 'levels',
      entityLabel: 'Darajalar',
      before: null,
      after: [],
      reason: null,
      ip: '84.54.70.12',
      userAgent: 'Mozilla/5.0',
      createdAt: new Date('2026-10-23T06:00:00Z'),
    }) as AuditLog;

  it("aktorning faqat to'rtta maydoni qaytadi", () => {
    const dto = AuditLogDto.from(
      log({
        id: 'a1',
        fullName: 'Dilshod Karimov',
        email: 'dilshod@falaq.uz',
        role: Role.SUPER_ADMIN,
        phone: '+998901234567',
        googleId: 'g-123',
        passwordHash: 'secret',
      }),
    );

    expect(dto.actor).toEqual({
      id: 'a1',
      fullName: 'Dilshod Karimov',
      email: 'dilshod@falaq.uz',
      role: Role.SUPER_ADMIN,
    });
    expect(JSON.stringify(dto)).not.toContain('998901234567');
    expect(JSON.stringify(dto)).not.toContain('secret');
  });

  it('tizim amalida aktor null', () => {
    expect(AuditLogDto.from(log(null)).actor).toBeNull();
  });
});
