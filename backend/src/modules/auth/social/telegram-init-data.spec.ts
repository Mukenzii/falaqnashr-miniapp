import { createHmac } from 'crypto';
import { verifyTelegramInitData } from './telegram-init-data';

const BOT_TOKEN = '123456:TEST-TOKEN';
const NOW = new Date('2026-12-18T12:00:00Z');
const NOW_SEC = Math.floor(NOW.getTime() / 1000);

/** Builds `initData` signed the way the Telegram client does. */
function sign(fields: Record<string, string>, token = BOT_TOKEN): string {
  const dataCheckString = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', secret).update(dataCheckString).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

const user = (extra: object = {}) =>
  JSON.stringify({ id: 987654321, first_name: 'Ali', last_name: 'Valiyev', ...extra });

describe('verifyTelegramInitData', () => {
  it('returns the user from correctly signed initData', () => {
    const initData = sign({
      auth_date: String(NOW_SEC - 30),
      query_id: 'AAH',
      user: user({ username: 'ali' }),
    });
    expect(verifyTelegramInitData(initData, BOT_TOKEN, 3600, NOW)).toEqual({
      id: '987654321',
      fullName: 'Ali Valiyev',
      username: 'ali',
      authDate: new Date((NOW_SEC - 30) * 1000),
    });
  });

  it('rejects data signed with another bot token', () => {
    const initData = sign({ auth_date: String(NOW_SEC), user: user() }, '999:OTHER');
    expect(verifyTelegramInitData(initData, BOT_TOKEN, 3600, NOW)).toBeNull();
  });

  it('rejects a user changed after signing', () => {
    const params = new URLSearchParams(sign({ auth_date: String(NOW_SEC), user: user() }));
    params.set('user', user({ id: 1 }));
    expect(verifyTelegramInitData(params.toString(), BOT_TOKEN, 3600, NOW)).toBeNull();
  });

  it('rejects an expired auth_date', () => {
    const initData = sign({ auth_date: String(NOW_SEC - 3601), user: user() });
    expect(verifyTelegramInitData(initData, BOT_TOKEN, 3600, NOW)).toBeNull();
  });

  it('rejects an auth_date in the future', () => {
    const initData = sign({ auth_date: String(NOW_SEC + 600), user: user() });
    expect(verifyTelegramInitData(initData, BOT_TOKEN, 3600, NOW)).toBeNull();
  });

  it('rejects a missing or malformed hash', () => {
    expect(verifyTelegramInitData(`auth_date=${NOW_SEC}`, BOT_TOKEN, 3600, NOW)).toBeNull();
    expect(verifyTelegramInitData(`auth_date=${NOW_SEC}&hash=zz`, BOT_TOKEN, 3600, NOW)).toBeNull();
    expect(verifyTelegramInitData('', BOT_TOKEN, 3600, NOW)).toBeNull();
  });

  it('rejects data without a user field (e.g. sent on behalf of a channel)', () => {
    const initData = sign({ auth_date: String(NOW_SEC) });
    expect(verifyTelegramInitData(initData, BOT_TOKEN, 3600, NOW)).toBeNull();
  });
});
