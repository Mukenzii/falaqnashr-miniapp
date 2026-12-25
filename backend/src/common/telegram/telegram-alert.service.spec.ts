import { ConfigService } from '@nestjs/config';
import { TelegramAlertService } from './telegram-alert.service';

describe('TelegramAlertService', () => {
  const CONFIG: Record<string, string> = {
    'telegram.botToken': 'bot-token',
    'telegram.chatId': '-100123',
    'app.env': 'production',
  };
  const configWith = (over: Record<string, string> = {}) =>
    ({ get: (k: string) => ({ ...CONFIG, ...over })[k] }) as unknown as ConfigService;

  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('productionda xabar yuboradi', () => {
    new TelegramAlertService(configWith()).alert('k', 'Sarlavha', ['qator']);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/botbot-token/sendMessage');
    const body = JSON.parse(init.body);
    expect(body.chat_id).toBe('-100123');
    expect(body.text).toContain('Sarlavha');
    expect(body.text).toContain('qator');
  });

  it("bir xil kalit throttling qilinadi — uzoq nosozlikda guruh to'lib ketmaydi", () => {
    const service = new TelegramAlertService(configWith());

    for (let i = 0; i < 50; i++) {
      service.alert('sms-failed', 'SMS', [`urinish ${i}`]);
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('turli kalitlar alohida yuboriladi', () => {
    const service = new TelegramAlertService(configWith());

    service.alert('sms-failed', 'SMS', []);
    service.alert('unhandled-exception', 'Xato', []);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('dev muhitda yubormaydi', () => {
    new TelegramAlertService(configWith({ 'app.env': 'development' })).alert('k', 'T', []);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("token/chatId sozlanmagan bo'lsa yubormaydi", () => {
    new TelegramAlertService(configWith({ 'telegram.botToken': '' })).alert('k', 'T', []);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("topicId berilsa xabar o'sha mavzuga yuboriladi (forum guruh)", () => {
    new TelegramAlertService(configWith({ 'telegram.topicId': '5' })).alert('k', 'T', []);

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.message_thread_id).toBe(5);
  });

  it("topicId berilmasa message_thread_id yuborilmaydi (General'ga tushadi)", () => {
    new TelegramAlertService(configWith()).alert('k', 'T', []);

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).not.toHaveProperty('message_thread_id');
  });

  it("yaroqsiz topicId e'tiborsiz qoldiriladi, xabar baribir ketadi", () => {
    new TelegramAlertService(configWith({ 'telegram.topicId': 'abc' })).alert('k', 'T', []);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).not.toHaveProperty('message_thread_id');
  });

  it('Telegram xatosi chaqiruvchini yiqitmaydi', () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    expect(() => new TelegramAlertService(configWith()).alert('k', 'T', [])).not.toThrow();
  });
});
