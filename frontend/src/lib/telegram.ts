/** Thin layer over the Telegram Mini App SDK. Also works in a plain browser. */
interface TgWebApp {
  platform?: string;
  initData: string;
  initDataUnsafe: { user?: { language_code?: string; first_name?: string }; start_param?: string };
  colorScheme: 'light' | 'dark';
  ready(): void;
  expand(): void;
  openLink(url: string): void;
  showAlert?(message: string): void;
  setHeaderColor?(color: string): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  HapticFeedback?: { impactOccurred(style: 'light' | 'medium'): void };
}

const tg: TgWebApp | undefined = (window as unknown as { Telegram?: { WebApp?: TgWebApp } }).Telegram
  ?.WebApp;

/** Whether the app runs inside Telegram (signed initData is present). */
export const inTelegram = Boolean(tg?.initData);
export const initData = tg?.initData ?? '';
export const platform = tg?.platform ?? '';
export const startParam = tg?.initDataUnsafe?.start_param;

export function initTelegram(): void {
  if (!tg) return;
  tg.ready();
  tg.expand();
  if (inTelegram) document.documentElement.dataset.theme = tg.colorScheme;
}

/** API language (content and error messages) from the Telegram language; English by default. */
export function apiLang(): 'uz' | 'ru' | 'en' {
  const code = tg?.initDataUnsafe?.user?.language_code ?? '';
  if (code.startsWith('uz')) return 'uz';
  if (code.startsWith('ru')) return 'ru';
  return 'en';
}

export function openExternal(url: string): void {
  if (inTelegram && tg) tg.openLink(url);
  else window.open(url, '_blank', 'noopener');
}

export function haptic(): void {
  tg?.HapticFeedback?.impactOccurred('light');
}

export const backButton = inTelegram && tg ? tg.BackButton : null;
