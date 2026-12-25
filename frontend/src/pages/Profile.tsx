import { useAuth } from '../auth/AuthContext';
import { GuestPrompt } from '../auth/LoginGate';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { State } from '../components/BookCard';
import { api } from '../lib/api';
import { items, som, tx } from '../lib/format';
import { payWithPayme } from '../lib/payment';
import type { Me, Plan, Subscription } from '../lib/types';

const PROVIDER_LABEL: Record<string, string> = {
  PHONE: 'Phone',
  GOOGLE: 'Google',
  APPLE: 'Apple',
  TELEGRAM: 'Telegram',
};

function ProfileInner() {
  const auth = useAuth();
  const qc = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);

  const me = useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/users/me') });
  const subs = useQuery({
    queryKey: ['subscriptions'],
    queryFn: async () => items<Subscription>(await api<unknown>('/subscriptions/me')),
  });
  const plans = useQuery({
    queryKey: ['plans'],
    queryFn: async () => items<Plan>(await api<unknown>('/subscriptions/plans')),
  });

  const active = subs.data?.find((s) => s.status === 'ACTIVE');

  const subscribe = useMutation({
    mutationFn: async (planId: string) => {
      const order = await api<{ id: string }>('/subscriptions/subscribe', {
        method: 'POST',
        body: { planId },
      });
      return payWithPayme('subscription', order.id);
    },
    onSuccess: (paid) => {
      setNotice(paid ? 'Subscription activated.' : 'Payment was not confirmed.');
      void qc.invalidateQueries({ queryKey: ['subscriptions'] });
    },
    onError: (err) => setNotice(err instanceof Error ? err.message : 'Something went wrong'),
  });

  return (
    <>
      <h1>Profile</h1>
      <State loading={me.isLoading} error={me.error} />
      {me.data && (
        <section className="panel">
          <strong>{me.data.fullName ?? 'User'}</strong>
          {(me.data.linkedAccounts ?? []).map((a) => (
            <div key={a.provider} className="kv">
              <span>{PROVIDER_LABEL[a.provider] ?? a.provider}</span>
              <span className="muted">{a.identifier}</span>
            </div>
          ))}
        </section>
      )}

      <h2>Subscription</h2>
      {notice && <p className="notice">{notice}</p>}
      {active ? (
        <section className="panel">
          <strong>Subscription active</strong>
          {active.expiresAt && (
            <span className="muted">
              until {new Date(active.expiresAt).toLocaleDateString('en-GB')}
            </span>
          )}
        </section>
      ) : (
        <>
          <State loading={plans.isLoading} error={plans.error} />
          {plans.data?.map((p) => (
            <section key={p.id} className="panel">
              <strong>{tx(p.name ?? p.title)}</strong>
              {tx(p.description) && <span className="muted">{tx(p.description)}</span>}
              <button
                className="btn"
                disabled={subscribe.isPending}
                onClick={() => subscribe.mutate(p.id)}
              >
                {subscribe.isPending ? 'Waiting for payment…' : `${som(p.price)} / ${p.periodDays} days`}
              </button>
            </section>
          ))}
        </>
      )}

      <button className="btn btn-ghost" onClick={() => void auth.signOut()}>
        Sign out
      </button>
    </>
  );
}

/** Guests see the same log-in prompt the mobile app shows. */
export function Profile() {
  const { status } = useAuth();
  return status === 'guest' ? <GuestPrompt /> : <ProfileInner />;
}
