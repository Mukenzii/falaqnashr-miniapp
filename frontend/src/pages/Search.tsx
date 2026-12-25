import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookRow, State } from '../components/BookCard';
import { api } from '../lib/api';
import { items } from '../lib/format';
import type { Book } from '../lib/types';

export function Search() {
  const [params] = useSearchParams();
  const categoryId = params.get('categoryId');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');

  // Debounce so a request is not sent on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);

  const enabled = Boolean(categoryId) || q.length >= 2;
  const result = useQuery({
    queryKey: ['search', categoryId, q],
    enabled,
    queryFn: async () => {
      if (categoryId) {
        const search = q ? `&search=${encodeURIComponent(q)}` : '';
        return items<Book>(await api<unknown>(`/books?categoryId=${categoryId}&limit=40${search}`));
      }
      const data = await api<{ books?: unknown }>(`/search?q=${encodeURIComponent(q)}&limit=40`);
      return items<Book>(data?.books);
    },
  });

  return (
    <>
      <h1>{params.get('name') ?? 'Search'}</h1>
      <input
        className="input"
        type="search"
        placeholder="Book or author"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus={!categoryId}
        aria-label="Search"
      />
      {enabled ? (
        <>
          <State
            loading={result.isLoading}
            error={result.error}
            empty={result.data?.length === 0 ? 'Nothing found' : undefined}
          />
          <div className="list">{result.data?.map((b) => <BookRow key={b.id} book={b} />)}</div>
        </>
      ) : (
        <p className="muted center">Type at least 2 letters</p>
      )}
    </>
  );
}
