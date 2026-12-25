import { Controller, Get, Header, HttpStatus, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public, ResponseMessage } from '@common/decorators';
import { AppConfigService } from './app-config.service';

@ApiTags('settings')
@Controller('app-config')
export class AppConfigController {
  constructor(private readonly appConfigService: AppConfigService) {}

  @Public()
  @ApiOperation({
    summary: 'Ilova konfiguratsiyasi',
    description:
      "Ochiq settings kalitlaridan yig'iladi. `If-None-Match` bilan kelsa va " +
      "configVersion o'zgarmagan bo'lsa — 304. Shaxsiy qiymatlar bu yerda emas.",
  })
  @ApiOkResponse({ description: 'Konfiguratsiya (`configVersion` bilan)' })
  @Header('Cache-Control', 'no-cache')
  @Get()
  @ResponseMessage('common.ok')
  async getAppConfig(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { etag, config } = await this.appConfigService.build();
    res.setHeader('ETag', etag);

    if (matchesEtag(req.headers['if-none-match'], etag)) {
      res.status(HttpStatus.NOT_MODIFIED);
      return undefined;
    }

    return config;
  }
}

/**
 * `If-None-Match` bir nechta ETag yuborishi mumkin (`a, b`), va weak
 * belgisi (`W/`) solishtirishda hisobga olinmaydi.
 */
function matchesEtag(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  if (header.trim() === '*') return true;

  const normalize = (value: string) => value.trim().replace(/^W\//, '');
  const target = normalize(etag);

  return header.split(',').some((candidate) => normalize(candidate) === target);
}
