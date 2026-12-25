import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { BookCard, State } from '../components/BookCard';
import { api } from '../lib/api';
import { items, tx } from '../lib/format';
import { openExternal } from '../lib/telegram';
import type { Banner, Book, Category } from '../lib/types';

function Shelf({ title, path }: { title: string; path: string }) {
  const q = useQuery({ queryKey: ['shelf', path], queryFn: () => api<unknown>(path) });
  const books = items<Book>(q.data);
  if (!q.isLoading && !q.error && books.length === 0) return null;
  return (
    <section>
      <h2>{title}</h2>
      <State loading={q.isLoading} error={q.error} />
      <div className="shelf">
        {books.map((b) => (
          <BookCard key={b.id} book={b} />
        ))}
      </div>
    </section>
  );
}

export function Home() {
  const navigate = useNavigate();
  const banners = useQuery({ queryKey: ['banners'], queryFn: () => api<unknown>('/banners') });
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: () => api<unknown>('/categories?limit=50'),
  });

  const openBanner = (b: Banner) => {
    if (b.targetBookId) navigate(`/book/${b.targetBookId}`);
    else if (b.targetUrl) openExternal(b.targetUrl);
  };

  return (
    <>
      <h1>Falaq Nashr</h1>
      {items<Banner>(banners.data).length > 0 && (
        <div className="banners">
          {items<Banner>(banners.data).map((b) => (
            <button
              key={b.id}
              className="banner"
              style={{ background: b.backgroundColor ?? undefined }}
              onClick={() => openBanner(b)}
            >
              {b.imageUrl && <img src={b.imageUrl} alt="" />}
              <span className="banner-text">
                <strong>{tx(b.title)}</strong>
                <small>{tx(b.subtitle)}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      {items<Category>(categories.data).length > 0 && (
        <div className="chips">
          {items<Category>(categories.data).map((c) => (
            <Link key={c.id} className="chip" to={`/search?categoryId=${c.id}&name=${encodeURIComponent(tx(c.name))}`}>
              {tx(c.name)}
            </Link>
          ))}
        </div>
      )}
      <Shelf title="New books" path="/books/new?limit=12" />
      <Shelf title="Popular" path="/books/popular?limit=12" />
      <Shelf title="Recommended" path="/books/recommended?limit=12" />
    </>
  );
}
