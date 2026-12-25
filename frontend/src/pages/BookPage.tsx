import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Cover, State } from '../components/BookCard';
import { api } from '../lib/api';
import { authorsLine, duration, items, som, tx } from '../lib/format';
import { payWithPayme } from '../lib/payment';
import { haptic } from '../lib/telegram';
import type { Book, Subscription } from '../lib/types';

type PurchaseFormat = 'EBOOK' | 'AUDIO' | 'BOTH';
interface Purchase {
  id: string;
  bookId: string;
  status: string;
  format: PurchaseFormat | null;
}

export function BookPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const auth = useAuth();
  const guest = auth.status === 'guest';

  const book = useQuery({ queryKey: ['book', id], queryFn: () => api<Book>(`/books/${id}`) });
  const purchases = useQuery({
    queryKey: ['purchases'],
    queryFn: async () => items<Purchase>(await api<unknown>('/purchases/me')),
    enabled: !guest,
  });
  const subs = useQuery({
    queryKey: ['subscriptions'],
    queryFn: async () => items<Subscription>(await api<unknown>('/subscriptions/me')),
    enabled: !guest,
  });

  const save = useMutation({
    mutationFn: (saved: boolean) =>
      api(`/books/${id}/save`, { method: saved ? 'DELETE' : 'POST' }),
    onSuccess: () => {
      haptic();
      void qc.invalidateQueries({ queryKey: ['book', id] });
      void qc.invalidateQueries({ queryKey: ['library'] });
    },
  });

  const buy = useMutation({
    mutationFn: async (format: PurchaseFormat) => {
      const order = await api<Purchase>('/purchases', {
        method: 'POST',
        body: { bookId: id, format },
      });
      return payWithPayme('book', order.id);
    },
    onSuccess: (paid) => {
      setNotice(paid ? 'Payment received. The book is in your library.' : 'Payment was not confirmed.');
      void qc.invalidateQueries({ queryKey: ['purchases'] });
      void qc.invalidateQueries({ queryKey: ['library'] });
    },
    onError: (err) => setNotice(err instanceof Error ? err.message : 'Something went wrong'),
  });

  if (!book.data) return <State loading={book.isLoading} error={book.error} />;
  const b = book.data;

  const paidFormats = (purchases.data ?? [])
    .filter((p) => p.bookId === b.id && p.status === 'PAID')
    .map((p) => p.format ?? 'BOTH');
  const subscribed = (subs.data ?? []).some((s) => s.status === 'ACTIVE');
  const owned =
    b.accessType === 'FREE' ||
    (b.accessType === 'SUBSCRIPTION' && subscribed) ||
    paidFormats.length > 0;

  const has = (f: 'EBOOK' | 'AUDIO') => b.editions.some((e) => e.format === f);
  const paidFor = (f: 'EBOOK' | 'AUDIO') => paidFormats.includes(f) || paidFormats.includes('BOTH');
  const open = b.accessType === 'FREE' || (b.accessType === 'SUBSCRIPTION' && subscribed);
  const canRead = has('EBOOK') && (open || paidFor('EBOOK'));
  const canListen = has('AUDIO') && (open || paidFor('AUDIO'));

  const offers: Array<{ format: PurchaseFormat; label: string; price: number }> = [];
  if (b.accessType === 'PURCHASE' && !owned) {
    if (b.ebookPrice) offers.push({ format: 'EBOOK', label: 'E-book', price: b.ebookPrice });
    if (b.audioPrice) offers.push({ format: 'AUDIO', label: 'Audio', price: b.audioPrice });
    if (b.price)
      offers.push({ format: 'BOTH', label: offers.length ? 'Both' : 'Buy', price: b.price });
  }

  return (
    <>
      <div className="book-head">
        <Cover book={b} />
        <div>
          <h1>{tx(b.title)}</h1>
          <p className="muted">{authorsLine(b)}</p>
          {b.reviewCount > 0 && (
            <p className="muted">
              ★ {Number(b.avgRating).toFixed(1)} · {b.reviewCount} reviews
            </p>
          )}
          <div className="chips">
            {b.editions.map((e) => (
              <span key={e.id} className="chip chip-static">
                {e.format === 'AUDIO'
                  ? `Audio${e.durationSeconds ? ' · ' + duration(e.durationSeconds) : ''}`
                  : `E-book${e.pageCount ? ' · ' + e.pageCount + ' pages' : ''}`}
              </span>
            ))}
          </div>
        </div>
      </div>

      {notice && <p className="notice">{notice}</p>}

      <div className="actions">
        {canRead && (
          <Link className="btn" to={`/book/${b.id}/read`}>
            Read
          </Link>
        )}
        {canListen && (
          <Link className={canRead ? 'btn btn-ghost' : 'btn'} to={`/book/${b.id}/listen`}>
            Listen
          </Link>
        )}
        {offers.map((o) => (
          <button
            key={o.format}
            className="btn"
            disabled={buy.isPending}
            onClick={() => (guest ? auth.showLogin() : buy.mutate(o.format))}
          >
            {buy.isPending ? 'Waiting for payment…' : `${o.label} — ${som(o.price)}`}
          </button>
        ))}
        {b.accessType === 'SUBSCRIPTION' && !subscribed && (
          <p className="notice">This book is included in the subscription. Subscribe in the Profile tab.</p>
        )}
        <button
          className="btn btn-ghost"
          disabled={save.isPending}
          onClick={() => (guest ? auth.showLogin() : save.mutate(b.isSaved))}
        >
          {b.isSaved ? 'Remove from saved' : 'Save for later'}
        </button>
      </div>

      {tx(b.description) && (
        <section>
          <h2>About the book</h2>
          <p className="description">{tx(b.description)}</p>
        </section>
      )}
    </>
  );
}
