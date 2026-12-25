import { ConflictException } from '@nestjs/common';
import { AuthProvider } from '@common/enums';
import { UsersService } from './users.service';

/**
 * `isNew` — Meta "Complete Registration" eventi uchun: faqat aynan shu
 * chaqiruvda yaratilgan foydalanuvchida `true`.
 */
describe('UsersService — isNew belgisi', () => {
  function build(found: { phone?: any; google?: any; email?: any } = {}) {
    const repo = {
      findOne: jest.fn(),
      create: jest.fn((v) => ({ ...v })),
      save: jest.fn(async (v) => ({ id: 'yangi', ...v })),
    };
    const service = new UsersService(repo as never, {} as never, {} as never, {} as never);
    jest.spyOn(service, 'findByPhone').mockResolvedValue(found.phone ?? null);
    jest.spyOn(service, 'findByGoogleId').mockResolvedValue(found.google ?? null);
    jest.spyOn(service, 'findByEmail').mockResolvedValue(found.email ?? null);
    return { service, repo };
  }

  const google = { provider: AuthProvider.GOOGLE, providerId: 'g-1', email: 'a@b.uz' } as never;

  it('telefon: yangi akkaunt — true, mavjud — false', async () => {
    expect((await build().service.loginOrRegisterByPhone('+998900000001', 'Ali')).isNew).toBe(true);
    const existing = { id: 'u', phoneVerifiedAt: new Date() };
    const res = await build({ phone: existing }).service.loginOrRegisterByPhone('+998900000001');
    expect(res).toEqual({ user: existing, isNew: false });
  });

  it('telefon: parallel so‘rov yaratib ulgurgan bo‘lsa — false', async () => {
    const { service, repo } = build();
    repo.save.mockRejectedValueOnce({ code: '23505' });
    (service.findByPhone as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'boshqa' });
    const res = await service.loginOrRegisterByPhone('+998900000001', 'Ali');
    expect(res).toEqual({ user: { id: 'boshqa' }, isNew: false });
  });

  it('telefon: mavjud raqamga qayta ro‘yxatdan o‘tish — 409 (o‘zgarmagan)', async () => {
    await expect(
      build({ phone: { id: 'u' } }).service.loginOrRegisterByPhone('+998900000001', 'Ali'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('Google: yangi — true; provider yoki email bo‘yicha topilgan — false', async () => {
    expect((await build().service.findOrCreateBySocial(google)).isNew).toBe(true);
    expect((await build({ google: { id: 'u' } }).service.findOrCreateBySocial(google)).isNew).toBe(
      false,
    );
    expect(
      (await build({ email: { id: 'u', role: 'USER' } }).service.findOrCreateBySocial(google))
        .isNew,
    ).toBe(false);
  });
});

describe('Ijtimoiy kirish — email bo‘yicha ulanish himoyasi', () => {
  it('admin akkauntiga avtomatik ulanmaydi', async () => {
    const repo = { create: jest.fn((v) => v), save: jest.fn() };
    const service = new UsersService(repo as never, {} as never, {} as never, {} as never);
    jest.spyOn(service, 'findByGoogleId').mockResolvedValue(null);
    jest.spyOn(service, 'findByEmail').mockResolvedValue({ id: 'a', role: 'ADMIN' } as never);
    await expect(
      service.findOrCreateBySocial({
        provider: AuthProvider.GOOGLE,
        providerId: 'g',
        email: 'admin@falaq.uz',
      } as never),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
  });
});
