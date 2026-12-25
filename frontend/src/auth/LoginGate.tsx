import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { openExternal, platform } from '../lib/telegram';
import { useAuth } from './AuthContext';

/**
 * The sign-in screens. They follow the mobile app's own pages one to one:
 * Log in, Create an account, and Enter the SMS code (same fields, order,
 * texts, images and buttons).
 */

const TERMS = 'https://falaqnashr.uz/terms';
const PRIVACY = 'https://falaqnashr.uz/privacy';
const NAME_CHARS = /[^a-zA-Zа-яА-ЯёЁўЎқҚғҒҳҲ'‘’ʻʼ\s]/g;
const NAME_LETTERS = /[^a-zA-Zа-яА-ЯёЁўЎқҚғҒҳҲ'‘’ʻʼ]/g;
const RESEND_SECONDS = 80;
// The mobile app shows the Apple button on iOS only.
const SHOW_APPLE = platform === 'ios' || /iPhone|iPad|iPod/.test(navigator.userAgent);

type Page = { name: 'login' } | { name: 'signup' } | { name: 'verify'; phone: string; fullName?: string; demoCode: string | null };

export function LoginGate({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === 'loading') return <div className="spinner" aria-label="Loading" />;
  if (status === 'auth') return <AuthScreens />;
  return <>{children}</>;
}

/** Digits only, shown as `00 000 00 00`. */
function maskPhone(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 9);
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
}
const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong');

function AuthScreens() {
  const auth = useAuth();
  const [page, setPage] = useState<Page>({ name: 'login' });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      setToast(message(err));
    } finally {
      setBusy(false);
    }
  };
  const sendOtp = (phone: string, fullName?: string) =>
    run(async () => {
      const demoCode = await auth.sendOtp(phone, fullName);
      setPage({ name: 'verify', phone, fullName, demoCode });
    });
  const social = {
    busy,
    onGoogle: () => void run(auth.loginWithGoogle),
    onApple: () => void run(auth.loginWithApple),
  };

  return (
    <>
      {page.name === 'login' && (
        <LoginPage busy={busy} social={social} onSubmit={sendOtp} onSignUp={() => setPage({ name: 'signup' })} />
      )}
      {page.name === 'signup' && (
        <SignUpPage busy={busy} social={social} onSubmit={sendOtp} onLogin={() => setPage({ name: 'login' })} />
      )}
      {page.name === 'verify' && (
        <VerifyPage
          page={page}
          onBack={() => setPage(page.fullName ? { name: 'signup' } : { name: 'login' })}
          onLogin={() => setPage({ name: 'login' })}
          onToast={setToast}
        />
      )}
      {toast && (
        <div className="auth-toast" role="alert">
          {toast}
        </div>
      )}
    </>
  );
}

interface Social {
  busy: boolean;
  onGoogle(): void;
  onApple(): void;
}

function Shell(props: {
  hero: string;
  leading?: ReactNode;
  trailing: ReactNode;
  children: ReactNode;
  bottom: ReactNode;
}) {
  return (
    <div className="auth">
      <header className="auth-top">
        {props.leading ?? (
          <span className="auth-brand">
            <img src="auth/app_logo.png" alt="" width="32" height="32" />
            Falaq Nashr
          </span>
        )}
        {props.trailing}
      </header>
      <div className="auth-body">
        <div className="auth-hero" aria-hidden="true">
          <img src={props.hero} alt="" />
        </div>
        {props.children}
      </div>
      <footer className="auth-bottom">{props.bottom}</footer>
    </div>
  );
}

const Heading = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <>
    <h1 className="auth-title">{title}</h1>
    <p className="auth-subtitle">{subtitle}</p>
  </>
);

function Field(props: {
  label: string;
  value: string;
  onChange(value: string): void;
  placeholder: string;
  prefix?: string;
  error?: string | null;
  type?: 'tel' | 'text';
}) {
  return (
    <label className="auth-field">
      <span className="auth-label">{props.label}</span>
      <span className={`auth-input ${props.error ? 'auth-input-error' : ''}`}>
        {props.prefix && <span className="auth-prefix">{props.prefix}</span>}
        <input
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={props.placeholder}
          type={props.type ?? 'text'}
          inputMode={props.type === 'tel' ? 'numeric' : undefined}
          autoComplete={props.type === 'tel' ? 'tel-national' : 'name'}
          autoCorrect="off"
          aria-invalid={Boolean(props.error)}
        />
      </span>
      {props.error && <span className="auth-error">{props.error}</span>}
    </label>
  );
}

function SocialButtons({ busy, onGoogle, onApple }: Social) {
  return (
    <>
      <div className="auth-or">
        <span>or</span>
      </div>
      <div className="auth-social">
        {SHOW_APPLE && (
          <button type="button" className="auth-social-btn" disabled={busy} onClick={onApple}>
            <img className="auth-apple" src="auth/apple.svg" alt="" width="20" height="20" />
            Sign up Apple
          </button>
        )}
        <button type="button" className="auth-social-btn" disabled={busy} onClick={onGoogle}>
          <img src="auth/google.svg" alt="" width="20" height="20" />
          Sign up Google
        </button>
      </div>
    </>
  );
}

const Terms = () => (
  <p className="auth-terms">
    By using Falaq Nashr, you agree to the{' '}
    <button type="button" onClick={() => openExternal(TERMS)}>
      Terms
    </button>{' '}
    and{' '}
    <button type="button" onClick={() => openExternal(PRIVACY)}>
      Privacy Policy.
    </button>
  </p>
);

function GuestButton({ disabled }: { disabled: boolean }) {
  const { continueAsGuest } = useAuth();
  return (
    <button type="button" className="auth-ghost auth-wide" disabled={disabled} onClick={continueAsGuest}>
      Continue as guest
    </button>
  );
}

function LoginPage(props: {
  busy: boolean;
  social: Social;
  onSubmit(phone: string): void;
  onSignUp(): void;
}) {
  const [phone, setPhone] = useState('');
  const digits = phone.replace(/\D/g, '');
  const submit = () => props.onSubmit(`+998${digits}`);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (digits.length === 9 && !props.busy) submit();
      }}
    >
      <Shell
        hero="auth/mascot_login.png"
        trailing={
          <button type="button" className="auth-ghost" onClick={props.onSignUp}>
            Create an account
          </button>
        }
        bottom={
          <>
            <button className="auth-primary" disabled={digits.length < 9 || props.busy}>
              {props.busy ? <span className="auth-spinner" aria-label="Loading" /> : 'Log in'}
            </button>
            <GuestButton disabled={props.busy} />
            <Terms />
          </>
        }
      >
        <Heading title="Log in" subtitle="Enter your phone number to log in" />
        <Field
          label="Phone number"
          placeholder="00 000 00 00"
          prefix="+998"
          type="tel"
          value={phone}
          onChange={(v) => setPhone(maskPhone(v))}
        />
        <SocialButtons {...props.social} />
      </Shell>
    </form>
  );
}

function SignUpPage(props: {
  busy: boolean;
  social: Social;
  onSubmit(phone: string, fullName: string): void;
  onLogin(): void;
}) {
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const digits = phone.replace(/\D/g, '');
  const ready = digits.length === 9 && name.trim().length > 0 && !props.busy;

  const submit = () => {
    const fullName = name.trim();
    if (fullName.replace(NAME_LETTERS, '').length < 3) {
      setNameError('Name must consist of at least 3 letters');
      return;
    }
    props.onSubmit(`+998${digits}`, fullName);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) submit();
      }}
    >
      <Shell
        hero="auth/mascot_signup.png"
        trailing={
          <button type="button" className="auth-ghost" onClick={props.onLogin}>
            Log in
          </button>
        }
        bottom={
          <>
            <button className="auth-primary" disabled={!ready}>
              {props.busy ? <span className="auth-spinner" aria-label="Loading" /> : 'Create an account'}
            </button>
            <GuestButton disabled={props.busy} />
            <Terms />
          </>
        }
      >
        <Heading title="Welcome to Falaq Nashr" subtitle="Enter your phone number to sign up" />
        <Field
          label="Enter your full name"
          placeholder="Full name"
          value={name}
          error={nameError}
          onChange={(v) => {
            setName(v.replace(NAME_CHARS, ''));
            setNameError(null);
          }}
        />
        <Field
          label="Phone number"
          placeholder="00 000 00 00"
          prefix="+998"
          type="tel"
          value={phone}
          onChange={(v) => setPhone(maskPhone(v))}
        />
        <SocialButtons {...props.social} />
      </Shell>
    </form>
  );
}

function VerifyPage(props: {
  page: Extract<Page, { name: 'verify' }>;
  onBack(): void;
  onLogin(): void;
  onToast(text: string): void;
}) {
  const auth = useAuth();
  const { phone, fullName } = props.page;
  const [demoCode, setDemoCode] = useState(props.page.demoCode);
  const length = demoCode && demoCode.length >= 4 ? demoCode.length : 5;
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  const input = useRef<HTMLInputElement>(null);
  const sending = useRef(false);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  const verify = async (value: string) => {
    if (value.length < length || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await auth.verifyOtp(phone, value);
    } catch (err) {
      setError(message(err) || 'Code is incorrect');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const resend = async () => {
    setSeconds(RESEND_SECONDS);
    try {
      setDemoCode(await auth.sendOtp(phone, fullName));
      props.onToast('The code was sent again');
    } catch (err) {
      props.onToast(message(err));
    }
  };

  const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void verify(code);
      }}
    >
      <Shell
        hero="auth/mascot_verify.png"
        leading={
          <button type="button" className="auth-back" aria-label="Back" disabled={busy} onClick={props.onBack}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        }
        trailing={
          <button type="button" className="auth-ghost" disabled={busy} onClick={props.onLogin}>
            Log in
          </button>
        }
        bottom={
          <>
            <button className="auth-primary" disabled={busy || code.length < length}>
              {busy ? <span className="auth-spinner" aria-label="Loading" /> : 'Verify number'}
            </button>
            <Terms />
          </>
        }
      >
        <Heading
          title="Enter the SMS code"
          subtitle={`We just sent a verification code to your phone number *** ${phone.slice(-4)}, enter it below:`}
        />
        {demoCode && <p className="auth-demo">Verification code: {demoCode}</p>}

        <div className={`auth-otp ${error ? 'auth-otp-error' : ''}`} onClick={() => input.current?.focus()}>
          <input
            ref={input}
            aria-label="Code"
            value={code}
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={length}
            onChange={(e) => {
              const next = e.target.value.replace(/\D/g, '').slice(0, length);
              setCode(next);
              setError(null);
              void verify(next);
            }}
          />
          {Array.from({ length }, (_, i) => (
            <span key={i} className={`auth-otp-cell ${i === code.length ? 'auth-otp-active' : ''}`} aria-hidden="true">
              {code[i] ?? ''}
            </span>
          ))}
        </div>
        {error && <p className="auth-otp-message">{error}</p>}

        <p className="auth-resend">
          <span>Didn't get?</span>{' '}
          {seconds > 0 ? (
            <span className="auth-resend-wait">
              Send code again after: <b>{clock}</b>
            </span>
          ) : (
            <button type="button" onClick={() => void resend()}>
              Resend code
            </button>
          )}
        </p>
      </Shell>
    </form>
  );
}

/** Shown to guests on pages that need an account (same text as the mobile app). */
export function GuestPrompt() {
  const { showLogin } = useAuth();
  return (
    <div className="guest-prompt">
      <h1>Log in</h1>
      <p className="muted">Log in or create a new account to access this feature.</p>
      <button className="btn" onClick={showLogin}>
        Log in / Sign up
      </button>
    </div>
  );
}
