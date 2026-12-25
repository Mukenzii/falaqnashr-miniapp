import { HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AppConfigController } from './app-config.controller';
import { AppConfigService, buildEtag } from './app-config.service';

describe('AppConfigController', () => {
  const ETAG = buildEtag(7);

  let headers: Record<string, string>;
  let status: number | undefined;
  let res: Response;
  let controller: AppConfigController;

  const req = (ifNoneMatch?: string) =>
    ({ headers: ifNoneMatch === undefined ? {} : { 'if-none-match': ifNoneMatch } }) as Request;

  beforeEach(() => {
    headers = {};
    status = undefined;
    res = {
      setHeader: (name: string, value: string) => {
        headers[name] = value;
      },
      status: (code: number) => {
        status = code;
        return res;
      },
    } as unknown as Response;

    const service = {
      build: async () => ({ etag: ETAG, config: { configVersion: 7, streak: {} } }),
    } as unknown as AppConfigService;

    controller = new AppConfigController(service);
  });

  it('ETag qaytaradi va konfiguratsiyani beradi', async () => {
    const config = await controller.getAppConfig(req(), res);

    expect(headers.ETag).toBe(ETAG);
    expect(config).toEqual({ configVersion: 7, streak: {} });
    expect(status).toBeUndefined();
  });

  describe('304 qaytaradi', () => {
    it.each([
      ['aynan bir xil ETag', ETAG],
      ["weak belgisi yo'q", '"cfg-7"'],
      ['bir nechta qiymat ichida', '"cfg-6", W/"cfg-7"'],
      ['yulduzcha', '*'],
    ])('%s', async (_name, header) => {
      const config = await controller.getAppConfig(req(header), res);

      expect(status).toBe(HttpStatus.NOT_MODIFIED);
      expect(config).toBeUndefined();
      expect(headers.ETag).toBe(ETAG);
    });
  });

  describe('200 qaytaradi', () => {
    it.each([
      ['boshqa versiya', 'W/"cfg-6"'],
      ["header yo'q", undefined],
      ["bo'sh header", ''],
    ])('%s', async (_name, header) => {
      await controller.getAppConfig(req(header), res);

      expect(status).toBeUndefined();
    });
  });
});
