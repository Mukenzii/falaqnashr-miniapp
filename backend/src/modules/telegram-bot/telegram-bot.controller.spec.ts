import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TelegramBotController } from './telegram-bot.controller';
import { TelegramBotService } from './telegram-bot.service';
import { TelegramUpdate } from './telegram-bot.types';

describe('TelegramBotController', () => {
  const handleUpdate = jest.fn();
  const bot = { handleUpdate } as unknown as TelegramBotService;
  const configWith = (secret?: string) => ({ get: () => secret }) as unknown as ConfigService;
  const update = { update_id: 1 } as TelegramUpdate;

  beforeEach(() => jest.clearAllMocks());

  it('passes an update that carries the right secret', async () => {
    const controller = new TelegramBotController(configWith('secret-secret-secret'), bot);

    await expect(controller.webhook('secret-secret-secret', update)).resolves.toEqual({ ok: true });
    expect(handleUpdate).toHaveBeenCalledWith(update);
  });

  it('answers 404 to a wrong or missing secret', async () => {
    const controller = new TelegramBotController(configWith('secret-secret-secret'), bot);

    await expect(controller.webhook('wrong', update)).rejects.toThrow(NotFoundException);
    await expect(controller.webhook(undefined, update)).rejects.toThrow(NotFoundException);
    expect(handleUpdate).not.toHaveBeenCalled();
  });

  it('is off when no secret is configured', async () => {
    const controller = new TelegramBotController(configWith(undefined), bot);

    await expect(controller.webhook('', update)).rejects.toThrow(NotFoundException);
    expect(handleUpdate).not.toHaveBeenCalled();
  });
});
