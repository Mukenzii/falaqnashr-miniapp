/**
 * Google and Apple sign-in for the web. Each needs a web client id of its own
 * (`VITE_GOOGLE_CLIENT_ID`, `VITE_APPLE_CLIENT_ID`) with this site's address
 * allowed at the provider; the mobile app's ids only work inside the mobile app.
 */
const GOOGLE_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const APPLE_ID = import.meta.env.VITE_APPLE_CLIENT_ID;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error('Could not reach the sign-in service.'));
    document.head.append(el);
  });
}

interface GoogleApi {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (r: { credential?: string }) => void }): void;
      prompt(listener?: (n: { isNotDisplayed(): boolean; isSkippedMoment(): boolean }) => void): void;
    };
  };
}
interface AppleApi {
  auth: {
    init(options: { clientId: string; scope: string; redirectURI: string; usePopup: boolean }): void;
    signIn(): Promise<{
      authorization: { id_token?: string };
      user?: { name?: { firstName?: string; lastName?: string } };
    }>;
  };
}

export async function googleIdToken(): Promise<string> {
  if (!GOOGLE_ID) throw new Error('Google sign-in is not set up for the Mini App yet.');
  await loadScript('https://accounts.google.com/gsi/client');
  const google = (window as unknown as { google: GoogleApi }).google;
  return new Promise<string>((resolve, reject) => {
    const failed = () => reject(new Error('Failed to retrieve Google identity token'));
    google.accounts.id.initialize({
      client_id: GOOGLE_ID,
      callback: (r) => (r.credential ? resolve(r.credential) : failed()),
    });
    google.accounts.id.prompt((n) => {
      if (n.isNotDisplayed() || n.isSkippedMoment()) failed();
    });
  });
}

export async function appleIdentityToken(): Promise<{ identityToken: string; fullName?: string }> {
  if (!APPLE_ID) throw new Error('Apple sign-in is not set up for the Mini App yet.');
  await loadScript(
    'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js',
  );
  const apple = (window as unknown as { AppleID: AppleApi }).AppleID;
  apple.auth.init({
    clientId: APPLE_ID,
    scope: 'name email',
    redirectURI: window.location.origin + window.location.pathname,
    usePopup: true,
  });
  const result = await apple.auth.signIn().catch(() => null);
  const identityToken = result?.authorization.id_token;
  if (!identityToken) throw new Error('Failed to retrieve Apple identity token');
  const name = result?.user?.name;
  const fullName = [name?.firstName, name?.lastName].filter(Boolean).join(' ') || undefined;
  return { identityToken, fullName };
}
