import { AccessResult, AccessService } from './access.service';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookAccessType } from '@modules/catalog/books/book-access-type.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { Book } from '@modules/catalog/books/book.entity';

/** Oflayn tinglash faqat obunada (B8, taqdimot 3.3). */
describe('Audio oflayn — obuna imtiyozi', () => {
  const SUB_END = new Date('2027-01-02T00:00:00Z');

  /** `audioSub` — audioni qamraydigan obuna; `ebookOnly` — faqat e-kitobli eski tarif. */
  const build = (opts: { audioSub?: boolean; ebookOnly?: boolean; paid?: boolean } = {}) =>
    new AccessService(
      { hasPaid: jest.fn().mockResolvedValue(opts.paid ?? false) } as never,
      {
        getActive: jest
          .fn()
          .mockResolvedValue(opts.audioSub || opts.ebookOnly ? { expiresAt: SUB_END } : null),
        getActiveExpiryForFormat: jest.fn(async (_u: string, format: BookFormat) =>
          opts.audioSub || (opts.ebookOnly && format === BookFormat.EBOOK) ? SUB_END : null,
        ),
      } as never,
      {} as never,
      { get: () => [] } as never,
    );
  const book = (accessType: BookAccessType) =>
    ({ id: 'b1', status: BookStatus.PUBLISHED, accessType }) as Book;

  const grant = async (
    accessType: BookAccessType,
    format: BookFormat,
    opts: Parameters<typeof build>[0],
  ) => {
    const service = build(opts);
    const access = await service.resolveAccess('u1', book(accessType), format);
    return service.resolveOfflineGrant('u1', 'b1', format, access);
  };

  it('bepul audiokitob, obunasiz — onlayn ochiq, oflayn yo‘q', async () => {
    const service = build();
    const access = await service.resolveAccess('u1', book(BookAccessType.FREE), BookFormat.AUDIO);

    expect(access).toMatchObject({ allowed: true, grantedBy: 'FREE' });
    await expect(
      service.resolveOfflineGrant('u1', 'b1', BookFormat.AUDIO, access),
    ).resolves.toEqual({ allowed: false, expiresAt: null });
  });

  it('bepul audiokitob, audio obuna — oflayn, lekin obuna tugashigacha', async () => {
    await expect(grant(BookAccessType.FREE, BookFormat.AUDIO, { audioSub: true })).resolves.toEqual(
      { allowed: true, expiresAt: SUB_END },
    );
  });

  it('faqat e-kitobli obuna audioni oflaynga ochmaydi', async () => {
    await expect(
      grant(BookAccessType.FREE, BookFormat.AUDIO, { ebookOnly: true }),
    ).resolves.toMatchObject({ allowed: false });
  });

  it('bepulga o‘tkazilgan kitobning audio xaridori — oflayn, muddatsiz', async () => {
    await expect(grant(BookAccessType.FREE, BookFormat.AUDIO, { paid: true })).resolves.toEqual({
      allowed: true,
      expiresAt: null,
    });
  });

  it('sotib olingan audio — obunasiz ham oflayn', async () => {
    await expect(
      grant(BookAccessType.PURCHASE, BookFormat.AUDIO, { paid: true }),
    ).resolves.toMatchObject({ allowed: true });
  });

  it('obuna kitobi — obuna muddatigacha oflayn', async () => {
    await expect(
      grant(BookAccessType.SUBSCRIPTION, BookFormat.AUDIO, { audioSub: true }),
    ).resolves.toEqual({ allowed: true, expiresAt: SUB_END });
  });

  it('e-kitob cheklanmaydi', async () => {
    await expect(grant(BookAccessType.FREE, BookFormat.EBOOK, {})).resolves.toMatchObject({
      allowed: true,
    });
  });

  it('kirish yo‘q — oflayn ham yo‘q', async () => {
    const denied: AccessResult = { allowed: false, accessExpiresAt: null };

    await expect(
      build().resolveOfflineGrant('u1', 'b1', BookFormat.AUDIO, denied),
    ).resolves.toEqual({ allowed: false, expiresAt: null });
  });
});
