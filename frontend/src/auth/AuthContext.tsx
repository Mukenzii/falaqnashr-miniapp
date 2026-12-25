import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, setSignedOutHandler, tokenStore } from '../lib/api';
import { deviceId, registerDevice } from '../lib/device';
import { initData, inTelegram, startParam } from '../lib/telegram';
import type { AuthResult } from '../lib/types';
import { appleIdentityToken, googleIdToken } from './social';

/**
 * loading: checking the session
 * auth:    the sign-in screens, the same ones the mobile app has
 * guest:   browsing without an account ("Continue as guest")
 * ready:   signed in
 */
type Status = 'loading' | 'auth' | 'guest' | 'ready';

interface AuthValue {
  status: Status;
  /** Sends the SMS code. Returns the code itself only on the test server. */
  sendOtp(phone: string, fullName?: string): Promise<string | null>;
  verifyOtp(phone: string, code: string): Promise<void>;
  loginWithGoogle(): Promise<void>;
  loginWithApple(): Promise<void>;
  continueAsGuest(): void;
  /** Opens the sign-in screens (used by the guest prompt). */
  showLogin(): void;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(Ctx)!;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');

  /** Stores the session; inside Telegram also links the Telegram account for next time. */
  const finish = useCallback(async (result: AuthResult, linkTelegram: boolean) => {
    tokenStore.set(result.tokens);
    if (linkTelegram && inTelegram) {
      await api('/auth/link/telegram', { method: 'POST', body: { initData } }).catch(() => undefined);
    }
    // Device registration is needed to fetch content; it must not block sign-in.
    registerDevice().catch(() => undefined);
    setStatus('ready');
  }, []);

  const boot = useCallback(async () => {
    try {
      if (tokenStore.get()) {
        await api('/users/me');
        registerDevice().catch(() => undefined);
        setStatus('ready');
        return;
      }
    } catch {
      tokenStore.set(null);
    }
    if (inTelegram) {
      // An account already linked to this Telegram user signs in silently.
      try {
        const result = await api<AuthResult>('/auth/telegram', {
          method: 'POST',
          auth: false,
          body: { initData, deviceId: deviceId(), createIfMissing: false, source: startParam },
        });
        await finish(result, false);
        return;
      } catch {
        // Not linked yet (or unavailable): fall through to the normal sign-in screens.
      }
    }
    setStatus('auth');
  }, [finish]);

  useEffect(() => {
    setSignedOutHandler(() => setStatus('auth'));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void boot();
  }, [boot]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      sendOtp: async (phone, fullName) => {
        const data = await api<{ code?: string | number } | null>('/auth/otp/request', {
          method: 'POST',
          auth: false,
          body: { phone, ...(fullName ? { fullName } : {}) },
        });
        return data?.code != null ? String(data.code) : null;
      },
      verifyOtp: async (phone, code) => {
        const result = await api<AuthResult>('/auth/otp/verify', {
          method: 'POST',
          auth: false,
          body: { phone, code, deviceId: deviceId() },
        });
        await finish(result, true);
      },
      loginWithGoogle: async () => {
        const idToken = await googleIdToken();
        const result = await api<AuthResult>('/auth/google', {
          method: 'POST',
          auth: false,
          body: { idToken, deviceId: deviceId(), source: startParam },
        });
        await finish(result, true);
      },
      loginWithApple: async () => {
        const { identityToken, fullName } = await appleIdentityToken();
        const result = await api<AuthResult>('/auth/apple', {
          method: 'POST',
          auth: false,
          body: { identityToken, fullName, deviceId: deviceId(), source: startParam },
        });
        await finish(result, true);
      },
      continueAsGuest: () => setStatus('guest'),
      showLogin: () => setStatus('auth'),
      signOut: async () => {
        await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
        tokenStore.set(null);
        setStatus('auth');
      },
    }),
    [status, finish],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
