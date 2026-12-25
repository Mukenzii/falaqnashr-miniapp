import { ConfigService } from '@nestjs/config';
import { UsersService } from '@modules/users/users.service';
import { normalizePhone, TelegramBotService } from './telegram-bot.service';
import { TelegramUpdate } from './telegram-bot.types';

describe('TelegramBotService', () => {
  const registerFromTelegramContact = jest.fn();
  const usersService = { registerFromTelegramContact } as unknown as UsersService;
  const config = {
    get: (key: string) =>
      ({
        'oauth.telegram.botToken': '123:TEST',
        'oauth.telegram.miniAppUrl': 'https://app.example.uz/miniapp/',
      })[key],
  } as unknown as ConfigService;
  const service = new TelegramBotService(config, usersService);

  const fetchMock = jest.fn();
  const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));
  const from = { id: 777, first_name: 'Ali', last_name: 'Valiyev', language_code: 'en' };
  const update = (message: object): TelegramUpdate =>
    ({
      update_id: 1,
      message: { message_id: 1, from, chat: { id: 777, type: 'private' }, ...message },
    }) as TelegramUpdate;

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchMock as unknown as typeof fetch;
    registerFromTelegramContact.mockResolvedValue({ user: { id: 'u1' }, isNew: true });
  });

  it('asks for the phone number with a share-contact button on /start', async () => {
    await service.handleUpdate(update({ text: '/start' }));

    expect(sent()).toHaveLength(1);
    expect(sent()[0].chat_id).toBe(777);
    expect(sent()[0].text).toContain('Enter your phone number to sign up');
    expect(sent()[0].reply_markup.keyboard[0][0]).toEqual({
      text: 'Phone number',
      request_contact: true,
    });
    expect(registerFromTelegramContact).not.toHaveBeenCalled();
  });

  it('registers the shared number with the Telegram name and sends the Mini App button', async () => {
    await service.handleUpdate(
      update({ contact: { phone_number: '998 90 123 45 67', user_id: 777 } }),
    );

    expect(registerFromTelegramContact).toHaveBeenCalledWith('+998901234567', '777', 'Ali Valiyev');
    expect(sent()).toHaveLength(2);
    expect(sent()[0].reply_markup).toEqual({ remove_keyboard: true });
    expect(sent()[1].reply_markup.inline_keyboard[0][0]).toEqual({
      text: 'Open',
      web_app: { url: 'https://app.example.uz/miniapp/' },
    });
  });

  it("refuses someone else's contact and asks again", async () => {
    await service.handleUpdate(
      update({ contact: { phone_number: '+998901234567', user_id: 555 } }),
    );
    await service.handleUpdate(update({ contact: { phone_number: '+998901234567' } }));

    expect(registerFromTelegramContact).not.toHaveBeenCalled();
    expect(sent()).toHaveLength(2);
    expect(sent()[0].reply_markup.keyboard[0][0].request_contact).toBe(true);
  });

  it('refuses a number outside Uzbekistan and asks again', async () => {
    await service.handleUpdate(update({ contact: { phone_number: '+79001234567', user_id: 777 } }));

    expect(registerFromTelegramContact).not.toHaveBeenCalled();
    expect(sent()[0].reply_markup.keyboard[0][0].request_contact).toBe(true);
  });

  it('ignores groups, channels and other bots', async () => {
    await service.handleUpdate({
      update_id: 2,
      message: { message_id: 1, from, chat: { id: -100, type: 'group' }, text: '/start' },
    });
    await service.handleUpdate(update({ from: { ...from, is_bot: true }, text: '/start' }));
    await service.handleUpdate({ update_id: 3 });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('speaks the language of the Telegram client, Uzbek by default', async () => {
    await service.handleUpdate(update({ from: { ...from, language_code: 'ru' }, text: 'hi' }));
    await service.handleUpdate(update({ from: { ...from, language_code: undefined }, text: 'hi' }));

    expect(sent()[0].reply_markup.keyboard[0][0].text).toBe('Номер телефона');
    expect(sent()[1].reply_markup.keyboard[0][0].text).toBe('Telefon raqami');
  });

  it('does not throw when registration or Telegram fails', async () => {
    registerFromTelegramContact.mockRejectedValueOnce(new Error('db down'));
    await expect(
      service.handleUpdate(update({ contact: { phone_number: '+998901234567', user_id: 777 } })),
    ).resolves.toBeUndefined();

    fetchMock.mockResolvedValueOnce({ ok: false, status: 429 });
    await expect(service.handleUpdate(update({ text: '/start' }))).resolves.toBeUndefined();
  });

  it('normalizes phone numbers', () => {
    expect(normalizePhone('998901234567')).toBe('+998901234567');
    expect(normalizePhone('+998 (90) 123-45-67')).toBe('+998901234567');
    expect(normalizePhone('')).toBe('');
  });
});
