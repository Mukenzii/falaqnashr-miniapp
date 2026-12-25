import { verifiedEmail } from './verified-email';

describe('verifiedEmail', () => {
  it('faqat tasdiqlangan email qaytadi', () => {
    expect(verifiedEmail('a@b.uz', true)).toBe('a@b.uz');
    expect(verifiedEmail('a@b.uz', 'true')).toBe('a@b.uz'); // Apple
    expect(verifiedEmail('a@b.uz', false)).toBeNull();
    expect(verifiedEmail('a@b.uz', undefined)).toBeNull();
    expect(verifiedEmail(undefined, true)).toBeNull();
  });
});
