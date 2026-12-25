import { useAuth } from '../auth/AuthContext';
import { GuestPrompt } from '../auth/LoginGate';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BookRow, State } from '../components/BookCard';
import { api } from '../lib/api';
import { items } from '../lib/format';
import type { Book } from '../lib/types';

const TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'NOW_READING', label: 'Reading' },
  { key: 'PURCHASED', label: 'Purchased' },
  { key: 'SAVED', label: 'Saved' },
  { key: 'FINISHED', label: 'Finished' },
];

function LibraryInner() {
  const [tab, setTab] = useState('ALL');
  const q = useQuery({
    queryKey: ['library', tab],
    queryFn: async () => items<Book>(await api<unknown>(`/library?tab=${tab}&limit=50`)),
  });

  return (
    <>
      <h1>Library</h1>
      <div className="chips">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`chip ${tab === t.key ? 'chip-on' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <State
        loading={q.isLoading}
        error={q.error}
        empty={q.data?.length === 0 ? 'No books here yet' : undefined}
      />
      <div className="list">{q.data?.map((b) => <BookRow key={b.id} book={b} />)}</div>
    </>
  );
}

/** Guests see the same log-in prompt the mobile app shows. */
export function Library() {
  const { status } = useAuth();
  return status === 'guest' ? <GuestPrompt /> : <LibraryInner />;
}
