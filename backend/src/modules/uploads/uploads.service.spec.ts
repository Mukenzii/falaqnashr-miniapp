import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import sharp from 'sharp';
import { UploadsService } from './uploads.service';
import { StorageService } from '@storage';
import { MAX_UPLOAD_BYTES, PNG, SVG } from './upload-folder';

describe('UploadsService', () => {
  let uploaded: { key: string; contentType: string; body: Buffer } | null;
  let storage: StorageService;
  let service: UploadsService;

  const file = (over: Partial<Express.Multer.File>): Express.Multer.File =>
    ({
      originalname: 'icon.png',
      mimetype: PNG,
      size: 1024,
      buffer: Buffer.alloc(0),
      ...over,
    }) as Express.Multer.File;

  const png = async () =>
    sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } })
      .png()
      .toBuffer();

  beforeEach(() => {
    uploaded = null;
    storage = {
      upload: jest.fn(async (params: any) => {
        uploaded = params;
        return `https://cdn.falaq.uz/${params.key}`;
      }),
    } as any;
    service = new UploadsService(storage);
  });

  it('fayl yuborilmasa 400', async () => {
    await expect(service.upload(undefined)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('hajm chegarasidan oshsa 413', async () => {
    await expect(service.upload(file({ size: MAX_UPLOAD_BYTES + 1 }))).rejects.toBeInstanceOf(
      PayloadTooLargeException,
    );
  });

  it("noma'lum papka 400", async () => {
    await expect(service.upload(file({}), '../etc')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('avatars papkasi SVG qabul qilmaydi', async () => {
    await expect(
      service.upload(file({ mimetype: SVG, originalname: 'a.svg' }), 'avatars'),
    ).rejects.toThrow(/avatars/);
  });

  describe('rastr', () => {
    it('webp ga qayta kodlanadi va kalit papka ostiga tushadi', async () => {
      const result = await service.upload(file({ buffer: await png() }), 'badges');

      expect(uploaded!.contentType).toBe('image/webp');
      expect(uploaded!.key).toMatch(/^v2\/badges\/[0-9a-f-]{36}\.webp$/);
      expect(result.url).toBe(`https://cdn.falaq.uz/${uploaded!.key}`);
      expect(result.name).toBe('icon.png');
      expect(result.size).toBe(uploaded!.body.byteLength);
    });

    it("rasm bo'lmagan fayl PNG deb atalsa ham rad etiladi", async () => {
      await expect(
        service.upload(file({ buffer: Buffer.from('bu rasm emas') }), 'badges'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('SVG', () => {
    it('tozalanib, svg sifatida saqlanadi', async () => {
      const source =
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><path d="M0 0"/></svg>';

      const result = await service.upload(
        file({ mimetype: SVG, originalname: 'moon.svg', buffer: Buffer.from(source) }),
        'badges',
      );

      expect(uploaded!.contentType).toBe(SVG);
      expect(uploaded!.key).toMatch(/^v2\/badges\/[0-9a-f-]{36}\.svg$/);
      expect(uploaded!.body.toString()).not.toContain('alert');
      expect(result.mimeType).toBe(SVG);
    });

    it("SVG bo'lmagan mazmun svg deb atalsa rad etiladi", async () => {
      await expect(
        service.upload(
          file({ mimetype: SVG, originalname: 'x.svg', buffer: Buffer.from('<html/>') }),
          'badges',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  it('papka berilmasa standart papkaga tushadi', async () => {
    await service.upload(file({ buffer: await png() }));

    expect(uploaded!.key).toMatch(/^v2\/gamification\//);
  });
});
