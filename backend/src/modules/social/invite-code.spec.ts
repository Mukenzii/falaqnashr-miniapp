import { INVITE_CODE_LENGTH, generateInviteCode, normalizeInviteCode } from './invite-code';

describe('generateInviteCode', () => {
  it("belgilangan uzunlikda va chalkash belgilarsiz bo'ladi", () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateInviteCode();
      expect(code).toHaveLength(INVITE_CODE_LENGTH);
      expect(code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]+$/);
    }
  });
});

describe('normalizeInviteCode', () => {
  it("kichik harf va bo'sh joyni tozalaydi", () => {
    expect(normalizeInviteCode('  arj7k2 ')).toBe('ARJ7K2');
  });

  it("alifboda yo'q belgi yoki noto'g'ri uzunlik — null", () => {
    expect(normalizeInviteCode('ARJ7K')).toBeNull();
    expect(normalizeInviteCode('ARJ7K22')).toBeNull();
    // `0`, `O`, `1`, `I`, `L` alifboda yo'q.
    expect(normalizeInviteCode('ALI7K2')).toBeNull();
    expect(normalizeInviteCode('AR-7K2')).toBeNull();
  });
});
