import { Link } from 'react-router-dom';
import { authorsLine, priceLabel, tx } from '../lib/format';
import type { Book } from '../lib/types';

export function Cover({ book }: { book: Book }) {
  return book.coverUrl ? (
    <img className="cover" src={book.coverUrl} alt="" loading="lazy" />
  ) : (
    <div className="cover cover-empty">{tx(book.title).slice(0, 1)}</div>
  );
}

export function BookCard({ book }: { book: Book }) {
  return (
    <Link className="card" to={`/book/${book.id}`}>
      <Cover book={book} />
      <div className="card-title">{tx(book.title)}</div>
      <div className="card-sub">{authorsLine(book)}</div>
      <div className="card-price">{priceLabel(book)}</div>
    </Link>
  );
}

export function BookRow({ book }: { book: Book }) {
  const percent = book.myProgress?.percent;
  return (
    <Link className="row" to={`/book/${book.id}`}>
      <Cover book={book} />
      <div className="row-body">
        <div className="card-title">{tx(book.title)}</div>
        <div className="card-sub">{authorsLine(book)}</div>
        {typeof percent === 'number' && percent > 0 ? (
          <div className="progress" aria-label={`${Math.round(percent)}%`}>
            <div style={{ width: `${Math.min(100, percent)}%` }} />
          </div>
        ) : (
          <div className="card-price">{priceLabel(book)}</div>
        )}
      </div>
    </Link>
  );
}

export function State({ loading, error, empty }: { loading?: boolean; error?: unknown; empty?: string }) {
  if (loading) return <div className="spinner" aria-label="Loading" />;
  if (error) return <p className="error center">{error instanceof Error ? error.message : 'Error'}</p>;
  if (empty) return <p className="muted center">{empty}</p>;
  return null;
}
